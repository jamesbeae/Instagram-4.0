import argparse
from collections import Counter
from hmac import compare_digest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from threading import Lock
from uuid import UUID

import numpy as np
from implicit.cpu.als import AlternatingLeastSquares
from scipy.sparse import csr_matrix
from threadpoolctl import threadpool_limits


DEFAULT_BUNDLE = Path(__file__).resolve().parents[1] / 'recommendation_model'
MAX_BODY = 24 * 1024 * 1024

# Report 2.5.4, selected for the web after the three-way comparison.
# Preserve the original validation winner and test results in the offline bundle.
def web_weights():
    config = json.loads(Path(__file__).with_name('web-ranking.json').read_text(encoding='utf-8'))
    als, embedding = config['als_weight'], config['embedding_weight']
    if not (0 < als < 1 and embedding == round(1 - als, 2)
            and config['selected_after_comparison'] == f'als_weight_{als:.2f}'):
        raise ValueError('Invalid web ranking configuration')
    return als, embedding


def fit(destination, threads):
    rows = {(str(UUID(row['userId'])), str(UUID(row['postId']))) for row in json.load(sys.stdin)}
    if not rows:
        raise ValueError('Create some active likes on public posts before fitting project ALS')
    if destination.exists():
        raise FileExistsError(f'Choose a new ALS directory. Already exists: {destination}')
    users = sorted({user for user, _ in rows})
    posts = sorted({post for _, post in rows})
    user_index = {user: index for index, user in enumerate(users)}
    post_index = {post: index for index, post in enumerate(posts)}
    indices = [(user_index[user], post_index[post]) for user, post in rows]
    row_indices, column_indices = zip(*indices)
    matrix = csr_matrix((np.ones(len(rows), dtype=np.float32), (row_indices, column_indices)),
                        shape=(len(users), len(posts)))
    with threadpool_limits(limits=1, user_api='blas'):
        model = AlternatingLeastSquares(factors=64, regularization=0.05, alpha=20, iterations=20,
                                        random_state=42, num_threads=threads)
        model.fit(matrix, show_progress=False)
    if not (np.isfinite(model.item_factors).all() and np.isfinite(model.user_factors).all()):
        raise ValueError('The project ALS checkpoint contains invalid factors')
    popularity = Counter(post for _, post in rows)
    anchors = sorted(posts, key=lambda post: (-popularity[post], post))[:1000]
    destination.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix='.fit-', dir=destination.parent) as temporary:
        staging = Path(temporary) / 'checkpoint'
        staging.mkdir()
        model.save(staging / 'als.npz')
        np.savez_compressed(staging / 'id_maps.npz', user_ids=users, post_ids=posts)
        np.save(staging / 'anchors.npy', np.array(anchors), allow_pickle=False)
        staging.rename(destination)
    print(f'Fitted project ALS on {len(rows)} likes, {len(users)} users and {len(posts)} posts: {destination}')


class NoCollaborative:
    def user_factor(self, *_):
        return None

    def item_vector(self, *_):
        return None

    def scores(self, profile, items):
        return np.full(len(items), np.nan, dtype=np.float32)


def serve(model_dir, als_dir, host, port, threads):
    token = os.environ.get('RECOMMENDATION_SERVICE_TOKEN')
    if host not in ('127.0.0.1', 'localhost') and not token:
        raise ValueError('Set RECOMMENDATION_SERVICE_TOKEN before binding outside loopback')
    sys.path.insert(0, str(model_dir))
    from hybrid.inference import Bundle
    from hybrid.scoring import Collaborative
    from hybrid.encoder import Encoder, sha256

    als_weight, embedding_weight = web_weights()
    bundle = Bundle(model_dir, threads)
    default_limit = bundle.manifest['ranking']['candidate_limit']
    candidate_limit = int(os.environ.get('RECOMMENDATION_CANDIDATE_LIMIT', default_limit))
    if not 10 <= candidate_limit <= default_limit:
        raise ValueError(f'RECOMMENDATION_CANDIDATE_LIMIT must be between 10 and {default_limit}')
    bundle.manifest['ranking']['candidate_limit'] = candidate_limit
    bundle.manifest['ranking']['k'] = candidate_limit
    base_version = bundle.manifest['model_version']
    ranking = bundle.manifest['ranking']
    ranking.update(als_weight=0.0, embedding_weight=1.0, include_liked_posts=True)
    bundle.collaborative = NoCollaborative()
    bundle.anchors = []
    bundle.manifest['model_version'] = base_version + '-embedding'
    als_ready = False
    ranking_lock = Lock()

    def load_checkpoint():
        nonlocal als_ready
        if als_ready or not als_dir.is_dir():
            return
        with np.load(als_dir / 'id_maps.npz', allow_pickle=False) as maps:
            for name in ('user_ids', 'post_ids'):
                if not all(str(UUID(str(value))) == value for value in maps[name]):
                    raise ValueError('The project ALS checkpoint must use PostgreSQL UUIDs')
        with threadpool_limits(limits=1, user_api='blas'):
            collaborative = Collaborative(als_dir)
        anchors = np.load(als_dir / 'anchors.npy', allow_pickle=False).tolist()
        version = base_version + f'-als{als_weight:.2f}-uuid-' + sha256(als_dir / 'als.npz')[:12]
        ranking.update(als_weight=als_weight, embedding_weight=embedding_weight)
        bundle.collaborative, bundle.anchors, bundle.manifest['model_version'] = collaborative, anchors, version
        als_ready = True

    load_checkpoint()
    if os.environ.get('RECOMMENDATION_LOW_MEMORY') == 'true':
        bundle.encoder = Encoder(model_dir / 'encoder', bundle.manifest['encoder'], threads)

    class Handler(BaseHTTPRequestHandler):
        def reply(self, status, data):
            payload = json.dumps(data, allow_nan=False).encode('utf-8')
            self.send_response(status)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            try:
                self.wfile.write(payload)
            except (BrokenPipeError, ConnectionResetError):
                pass

        def authorized(self):
            if token and not compare_digest(self.headers.get('Authorization', '').encode(), ('Bearer ' + token).encode()):
                self.reply(401, {'message': 'Authentication required'})
                return False
            return True

        def do_GET(self):
            if not self.authorized():
                return
            if self.path != '/health':
                self.reply(404, {'message': 'Not found'})
                return
            if not als_ready and ranking_lock.acquire(blocking=False):
                try:
                    load_checkpoint()
                except (OSError, ValueError) as error:
                    self.log_error('Unable to load project ALS: %s', error)
                finally:
                    ranking_lock.release()
            self.reply(200, {'status': 'ok', 'als_ready': als_ready, 'anchor_ids': bundle.anchors,
                             'als_weight': ranking['als_weight'], 'embedding_weight': ranking['embedding_weight'],
                             'candidate_limit': candidate_limit, 'model_version': bundle.manifest['model_version']})

        def do_POST(self):
            if not self.authorized():
                return
            if self.path != '/rank':
                self.reply(404, {'message': 'Not found'})
                return
            if not ranking_lock.acquire(blocking=False):
                self.reply(503, {'message': 'Recommendation service is busy'})
                return
            try:
                length = int(self.headers.get('Content-Length', '0'))
                if not 0 < length <= MAX_BODY:
                    self.reply(413, {'message': 'Invalid ranking payload size'})
                    return
                request = json.loads(self.rfile.read(length))
                result = bundle.rankings(request)
            except (TypeError, AttributeError, KeyError, ValueError):
                self.reply(400, {'message': 'Invalid ranking payload'})
                return
            finally:
                ranking_lock.release()
            self.reply(200, result)

    with ThreadingHTTPServer((host, port), Handler) as server:
        print(f'Recommendation service on {host}:{port}, project ALS={als_ready}', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


def main():
    parser = argparse.ArgumentParser(description='Serve the application feed ranker or fit the initial UUID ALS checkpoint.')
    parser.add_argument('command', choices=('serve', 'fit'), nargs='?', default='serve')
    parser.add_argument('--bundle', type=Path, default=os.environ.get('RECOMMENDATION_MODEL_DIR') or DEFAULT_BUNDLE)
    parser.add_argument('--als-dir', type=Path, default=os.environ.get('RECOMMENDATION_ALS_DIR'))
    parser.add_argument('--bind', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=8010)
    parser.add_argument('--threads', type=int, default=4)
    args = parser.parse_args()
    if not 1 <= args.port <= 65535 or args.threads < 1:
        parser.error('Choose a valid port and a positive thread count')
    model_dir = args.bundle.resolve()
    als_dir = args.als_dir.resolve() if args.als_dir else model_dir / '.project-als'
    try:
        if args.command == 'fit':
            fit(als_dir, args.threads)
        else:
            serve(model_dir, als_dir, args.bind, args.port, args.threads)
    except (OSError, ValueError, KeyError) as error:
        parser.exit(1, f'{error}\n')


if __name__ == '__main__':
    main()
