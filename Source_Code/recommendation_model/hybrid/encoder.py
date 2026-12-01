from hashlib import file_digest
import os
from pathlib import Path

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

MODEL = 'intfloat/multilingual-e5-small'
REVISION = '6a0d452a575215f80b8f66276dd4ee5d504942c6'
MODELS = {
    'int8': ('model_qint8_avx512_vnni.onnx', 'dd476dd0c2514e9b9be83aeb3853fac0763e0bdf4a71645407587d77c48a2d88'),
    'fp32': ('model.onnx', 'ca456c06b3a9505ddfd9131408916dd79290368331e7d76bb621f1cba6bc8665'),
}
TOKENIZER_HASH = '0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39'
DIMENSIONS = 384
MAX_LENGTH = 128
BATCH_SIZE = 32


def sha256(path):
    with path.open('rb') as handle:
        return file_digest(handle, 'sha256').hexdigest()


def encoder_spec(variant):
    filename, digest = MODELS[variant]
    return {
        'model': MODEL, 'revision': REVISION, 'variant': variant, 'prefix': 'query: ',
        'dimensions': DIMENSIONS, 'max_length': MAX_LENGTH, 'filename': filename,
        'sha256': digest, 'tokenizer_sha256': TOKENIZER_HASH,
    }


def check_encoder(directory, spec):
    for name, expected in ((spec['filename'], spec['sha256']), ('tokenizer.json', spec['tokenizer_sha256'])):
        path = directory / name
        if not path.is_file() or sha256(path) != expected:
            raise ValueError(f'Encoder file missing or checksum mismatch: {path}')


class Encoder:
    def __init__(self, directory: Path, spec, threads):
        tokenizer = Tokenizer.from_file(str(directory / 'tokenizer.json'))
        tokenizer.no_padding()
        tokenizer.enable_truncation(max_length=spec['max_length'])
        self.tokenizer = tokenizer
        self.pad = tokenizer.token_to_id('<pad>')
        if self.pad is None:
            raise ValueError('E5 tokenizer has no padding token')
        self.spec = spec
        options = ort.SessionOptions()
        self.batch_size = BATCH_SIZE
        if os.environ.get('RECOMMENDATION_LOW_MEMORY') == 'true':
            options.enable_cpu_mem_arena = False
            options.enable_mem_pattern = False
            self.batch_size = 8
        options.intra_op_num_threads = threads
        options.inter_op_num_threads = 1
        options.add_session_config_entry('session.intra_op.allow_spinning', '0')
        self.session = ort.InferenceSession(
            str(directory / spec['filename']), sess_options=options, providers=['CPUExecutionProvider'],
        )
        self.inputs = {item.name for item in self.session.get_inputs()}

    def vectors(self, texts, progress=False):
        cleaned = [text.strip() for text in texts]
        pool = list(dict.fromkeys(text for text in cleaned if text))
        embeddings = np.empty((len(pool), self.spec['dimensions']), dtype=np.float32)
        tokens = self.tokenizer.encode_batch([self.spec['prefix'] + text for text in pool])
        order = sorted(range(len(tokens)), key=lambda position: len(tokens[position].ids))
        for start in range(0, len(order), self.batch_size):
            group = order[start:start + self.batch_size]
            size = max(len(tokens[index].ids) for index in group)
            input_ids = np.full((len(group), size), self.pad, dtype=np.int64)
            mask = np.zeros_like(input_ids)
            for row, index in enumerate(group):
                values = tokens[index].ids
                input_ids[row, :len(values)] = values
                mask[row, :len(values)] = 1
            inputs = {'input_ids': input_ids, 'attention_mask': mask, 'token_type_ids': np.zeros_like(mask)}
            hidden = self.session.run(['last_hidden_state'], {name: inputs[name] for name in self.inputs})[0]
            vectors = (hidden * mask[..., None].astype(np.float32)).sum(axis=1)
            norms = np.linalg.norm(vectors, axis=1, keepdims=True)
            if not np.isfinite(norms).all() or np.any(norms == 0):
                raise ValueError('E5 produced an invalid vector')
            embeddings[group] = vectors / norms
            if progress and (start % 2048 == 0 or start + self.batch_size >= len(order)):
                print(f'Encoded {min(start + self.batch_size, len(order)):,} / {len(order):,} unique captions', flush=True)
        result = np.full((len(cleaned), self.spec['dimensions']), np.nan, dtype=np.float32)
        by_text = {text: index for index, text in enumerate(pool)}
        matched = [index for index, text in enumerate(cleaned) if text]
        result[matched] = embeddings[[by_text[cleaned[index]] for index in matched]]
        return result
