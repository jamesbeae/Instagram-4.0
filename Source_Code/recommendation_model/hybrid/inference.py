import argparse
import json
from pathlib import Path

import numpy as np
from threadpoolctl import threadpool_limits

from .encoder import Encoder, sha256
from .scoring import Collaborative, choose_candidates, normalize, rank, semantic_scores


class Bundle:
    def __init__(self, directory, threads=4):
        with (directory / 'manifest.json').open(encoding='utf-8') as file:
            self.manifest = json.load(file)
        if self.manifest['format'] != 2:
            raise ValueError('Unsupported bundle format')
        for name, expected in self.manifest['files'].items():
            path = directory / name
            if not path.is_file() or sha256(path) != expected:
                raise ValueError(f'Bundle file missing or checksum mismatch: {name}')
        self.directory = directory
        self.threads = threads
        self.encoder = None
        self.collaborative = None
        self.anchors = np.load(directory / 'als/anchors.npy', allow_pickle=False).tolist()

    def rankings(self, request):
        config = self.manifest['ranking']
        liked = {}
        for post in request['liked_posts']:
            liked.setdefault(str(post['id']), post)
        candidates = {}
        for post in request['candidates']:
            candidates.setdefault(str(post['id']), post)
        def recency(post_id):
            return candidates[post_id]['published_minute'], post_id

        newest = sorted(candidates, key=recency, reverse=True)
        # The live feed may resurface likes. The archived evaluation excludes them.
        include_liked = config.get('include_liked_posts', False)
        fallback = [post_id for post_id in newest if (include_liked or post_id not in liked)
                    and candidates[post_id]['visibility'] == 'public']
        if len(liked) < config['min_likes']:
            return self.result(fallback[:config['k']], None)
        anchors = [post_id for post_id in self.anchors if post_id in candidates]
        selected = choose_candidates(newest, anchors, config['candidate_limit'], recency)
        ids = selected if include_liked else [post_id for post_id in selected if post_id not in liked]
        public = np.array([candidates[post_id]['visibility'] == 'public' for post_id in ids], dtype=bool)
        semantic = als = np.full(len(ids), np.nan, dtype=np.float32)
        if ids:
            if self.encoder is None:
                self.encoder = Encoder(self.directory / 'encoder', self.manifest['encoder'], self.threads)
            recent = list(liked)[:config['history_limit']]
            texts = [liked[post_id].get('text') or '' for post_id in recent]
            texts.extend(candidates[post_id].get('text') or '' for post_id in ids)
            vectors = self.encoder.vectors(texts)
            histories = request.get('liker_histories', {})

            def item_vector(post_id):
                post = candidates.get(post_id, liked.get(post_id))
                liker_ids = post.get('liker_ids', [] if post_id in liked else None)
                if not isinstance(liker_ids, list):
                    raise ValueError(f'Candidate {post_id} must include a liker_ids list')
                return self.collaborative.item_vector(liker_ids, lambda user: histories.get(user, ()))

            with threadpool_limits(limits=1, user_api='blas'):
                if self.collaborative is None:
                    self.collaborative = Collaborative(self.directory / 'als')
                semantic = semantic_scores(vectors[:len(recent)], vectors[len(recent):])
                profile = self.collaborative.user_factor(recent, item_vector)
                als = self.collaborative.scores(profile, [item_vector(post_id) for post_id in ids])
        order, scores = rank(semantic, als, len(liked), public, config['als_weight'], config['min_likes'], config['k'])
        if scores is None:
            return self.result(fallback[:config['k']], None)
        normalized, available = normalize(als)
        return self.result([ids[index] for index in order], scores, normalized[order], available[order])

    def result(self, ids, scores, als=None, available=None):
        return {
            'model_version': self.manifest['model_version'],
            'source': 'newest_public' if scores is None else 'hybrid',
            'recommendations': [
                {'post_id': post_id, 'score': None if scores is None else float(scores[position]),
                 'als_score': 0.0 if als is None else float(als[position]),
                 'als_available': False if available is None else bool(available[position])}
                for position, post_id in enumerate(ids)
            ],
        }


def main():
    parser = argparse.ArgumentParser(description='Rank a JSON request with a local model bundle.')
    parser.add_argument('--bundle', type=Path, required=True)
    parser.add_argument('--request', type=Path, required=True)
    parser.add_argument('--threads', type=int, default=4)
    args = parser.parse_args()
    if args.threads < 1:
        parser.error('threads must be positive')
    with args.request.open(encoding='utf-8') as handle:
        request = json.load(handle)
    print(json.dumps(Bundle(args.bundle, args.threads).rankings(request), ensure_ascii=False, indent=2, allow_nan=False))


if __name__ == '__main__':
    main()
