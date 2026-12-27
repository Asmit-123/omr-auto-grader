"""Prepare identical full/core asset trees and an optional, pinned OCR ZIP."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]


def manifest(root=ROOT):
    folder = root / 'omr_grader/camera/studio/ocr'
    files = {}
    for p in sorted(folder.rglob('*')):
        if p.is_file() and p.suffix != '.partial' and '__pycache__' not in p.parts:
            name = 'studio/ocr/' + p.relative_to(folder).as_posix()
            files[name] = {'bytes': p.stat().st_size, 'sha256': hashlib.sha256(p.read_bytes()).hexdigest()}
    identity = hashlib.sha256(json.dumps(files, sort_keys=True).encode()).hexdigest()
    return {'format': 1, 'id': identity, 'files': files}


def prepare(edition, destination, pack=None):
    destination = Path(destination)
    if destination.exists() and any(destination.iterdir()):
        raise ValueError('Use an empty asset destination')
    for folder in (ROOT / 'android/offline', ROOT / 'omr_grader/camera'):
        for p in folder.rglob('*'):
            if not p.is_file() or '__pycache__' in p.parts or p.suffix in ('.pyc', '.partial'):
                continue
            name = p.relative_to(folder).as_posix()
            if edition == 'core' and name.startswith('studio/ocr/'):
                continue
            target = destination / name
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(p, target)
    shutil.copyfile(ROOT / 'omr_grader/engine.py', destination / 'engine.py')
    info = manifest()
    pinned = json.loads((ROOT / 'android/offline/ocr-pack.json').read_text(encoding='utf8'))
    if info != pinned:
        raise ValueError('OCR sources differ from the pinned manifest. Regenerate and review it.')
    shutil.copyfile(ROOT / 'android/offline/ocr-pack.json', destination / 'ocr-pack.json')
    if pack:
        pack = Path(pack)
        pack.parent.mkdir(parents=True, exist_ok=True)
        with ZipFile(pack, 'w', ZIP_DEFLATED, compresslevel=6) as archive:
            for name in info['files']:
                archive.write(ROOT / 'omr_grader/camera' / name, name)
    return info


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('edition', choices=['core', 'full'])
    parser.add_argument('destination', type=Path)
    parser.add_argument('--pack', type=Path)
    args = parser.parse_args()
    prepare(args.edition, args.destination, args.pack)
