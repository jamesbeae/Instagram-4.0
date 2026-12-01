from functools import lru_cache

import numpy as np
from implicit.cpu.als import AlternatingLeastSquares
from scipy.sparse import csr_matrix


def choose_candidates(newest, trained, limit, recency=None):
    """Reserve one quarter for eligible, popular items learned in train."""
    slots = limit // 4
    chosen = set(newest[:limit - slots])
    extra = [item for item in trained if item not in chosen][:slots]
    chosen.update(extra)
    for item in newest:
        if len(chosen) == limit:
            break
        chosen.add(item)
    return sorted(chosen, key=recency, reverse=True)


def normalize(scores):
    valid = np.isfinite(scores)
    normalized = np.zeros(len(scores), dtype=np.float32)
    if valid.any():
        values = scores[valid]
        low, high = values.min(), values.max()
        normalized[valid] = (values - low) / (high - low) if high > low else 0.5
    return normalized, valid


def rank(semantic, collaborative, history_count, public, weight, minimum, k):
    """Rank candidates preordered by newest first, including for score ties."""
    text_score, has_text = normalize(semantic)
    als_score, has_als = normalize(collaborative)
    usable = (has_text & (weight < 1)) | (has_als & (weight > 0))
    if history_count < minimum or not usable.any():
        return np.flatnonzero(public)[:k], None
    combined = (1 - weight) * text_score + weight * als_score
    eligible = np.flatnonzero(usable)
    order = eligible[np.argsort(-combined[eligible], kind='stable')[:k]]
    return order, combined[order]


def semantic_scores(history, candidates):
    history = history[np.isfinite(history).all(axis=1)]
    empty = np.full(len(candidates), np.nan, dtype=np.float32)
    if not len(history):
        return empty
    profile = history.mean(axis=0)
    length = np.linalg.norm(profile)
    return candidates @ (profile / length) if length > 0 else empty


class Collaborative:
    def __init__(self, directory):
        self.model = AlternatingLeastSquares.load(directory / 'als.npz')
        self.model.num_threads = 1
        with np.load(directory / 'id_maps.npz', allow_pickle=False) as maps:
            self.columns = {str(post): column for column, post in enumerate(maps['post_ids'])}
            self.users = {str(user): row for row, user in enumerate(maps['user_ids'])}
        if len(self.columns) != len(self.model.item_factors) or len(self.users) != len(self.model.user_factors):
            raise ValueError('ALS factors and ID maps disagree')
        self.model.YtY
        self.model.XtX
        self._user_factor = lru_cache(maxsize=4096)(self._user_factor)
        self._item_factor = lru_cache(maxsize=8192)(self._item_factor)

    def history_columns(self, post_ids):
        return tuple(sorted({self.columns[str(post)] for post in post_ids if str(post) in self.columns}))

    @staticmethod
    def _row(indices, width):
        return csr_matrix(
            (np.ones(len(indices), dtype=np.float32), (np.zeros(len(indices), dtype=np.intp), indices)),
            shape=(1, width),
        )

    def _user_factor(self, columns):
        return self.model.recalculate_user(0, self._row(columns, len(self.columns)))

    def _fold(self, gram, known, added):
        # Checkpoint factors already contribute a unit of confidence to the Gram matrix.
        # Factors for new items/users are outside that matrix and contribute full confidence.
        alpha = self.model.alpha
        system = gram + self.model.regularization * np.eye(self.model.factors, dtype=gram.dtype)
        system += (alpha - 1) * (known.T @ known) + alpha * (added.T @ added)
        target = alpha * (known.sum(axis=0) + added.sum(axis=0))
        return np.linalg.solve(system, target)

    def user_factor(self, post_ids, item_vector):
        columns = self.history_columns(post_ids)
        extra = [item_vector(post) for post in post_ids if str(post) not in self.columns]
        extra = [vector for vector in extra if vector is not None]
        if extra:
            return self._fold(self.model.YtY, self.model.item_factors[list(columns)], np.asarray(extra))
        return self._user_factor(columns) if columns else None

    def item_vector(self, liker_ids, liker_history=None):
        known, inferred = [], []
        for user in {str(user_id) for user_id in liker_ids}:
            if user in self.users:
                known.append(self.users[user])
            elif liker_history is not None:
                columns = self.history_columns(liker_history(user))
                if columns:
                    inferred.append(columns)
        if not (known or inferred):
            return None
        return self._item_factor(tuple(sorted(known)), tuple(sorted(inferred)))

    def _item_factor(self, users, inferred):
        if inferred:
            added = np.asarray([self._user_factor(columns) for columns in inferred])
            return self._fold(self.model.XtX, self.model.user_factors[list(users)], added)
        return self.model.recalculate_item(0, self._row(users, len(self.users)))

    @staticmethod
    def scores(profile, items):
        result = np.full(len(items), np.nan, dtype=np.float32)
        if profile is not None:
            indices = [index for index, vector in enumerate(items) if vector is not None]
            if indices:
                result[indices] = np.asarray([items[index] for index in indices]) @ profile
        return result
