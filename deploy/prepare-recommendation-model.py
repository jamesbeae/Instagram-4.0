import argparse
from hashlib import file_digest
import json
from pathlib import Path
from shutil import copyfileobj
from tempfile import NamedTemporaryFile
from urllib.request import urlopen

import numpy as np


def digest(path):
    with path.open('rb') as source:
        return file_digest(source, 'sha256').hexdigest()


def download(model, revision, remote, destination, checksum):
    if destination.is_file() and digest(destination) == checksum:
        return
    url = f'https://huggingface.co/{model}/resolve/{revision}/{remote}?download=true'
    temporary = None
    try:
        with NamedTemporaryFile(dir=destination.parent, delete=False) as sink:
            temporary = Path(sink.name)
            with urlopen(url, timeout=60) as response:
                copyfileobj(response, sink)
        if digest(temporary) != checksum:
            raise ValueError(f'SHA-256 mismatch for {remote}')
        temporary.replace(destination)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def prepare(directory, source_manifest):
    manifest = json.loads(source_manifest.read_text(encoding='utf-8'))
    files = {name: checksum for name, checksum in manifest['files'].items()
             if name.startswith(('encoder/', 'hybrid/')) or name == 'requirements.txt'}
    for name, checksum in files.items():
        if not name.startswith('encoder/') and digest(directory / name) != checksum:
            raise ValueError(f'SHA-256 mismatch for {name}')
    spec = manifest['encoder']
    encoder = directory / 'encoder'
    encoder.mkdir(exist_ok=True)
    for filename, remote in ((spec['filename'], f"onnx/{spec['filename']}"), ('tokenizer.json', 'tokenizer.json')):
        download(spec['model'], spec['revision'], remote, encoder / filename, files[f'encoder/{filename}'])

    # The benchmark factors contain Bluesky IDs. The web loads its own UUID checkpoint.
    anchors = directory / 'als/anchors.npy'
    anchors.parent.mkdir(exist_ok=True)
    np.save(anchors, np.array([], dtype=str), allow_pickle=False)
    manifest['files'] = {**files, 'als/anchors.npy': digest(anchors)}
    (directory / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Prepare a verified inference bundle for the web container.')
    parser.add_argument('model_dir', type=Path)
    parser.add_argument('source_manifest', type=Path)
    args = parser.parse_args()
    prepare(args.model_dir, args.source_manifest)
