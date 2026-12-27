import json
from zipfile import ZipFile
import pytest
from android import ocr_pack


def test_core_excludes_only_ocr_and_pack_preserves_full_bytes(tmp_path, monkeypatch):
    root = tmp_path / 'source'
    files = {'android/offline/index.html': b'grade', 'omr_grader/engine.py': b'engine',
             'omr_grader/camera/studio/studio.js': b'workspace',
             'omr_grader/camera/studio/ocr/model.onnx': bytes(range(256)) * 100}
    for name, data in files.items():
        p = root / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
    info = ocr_pack.manifest(root)
    (root / 'android/offline/ocr-pack.json').write_text(json.dumps(info))
    monkeypatch.setattr(ocr_pack, 'ROOT', root)
    monkeypatch.setattr(ocr_pack, 'manifest', lambda: info)
    core, full, pack = tmp_path / 'core', tmp_path / 'full', tmp_path / 'packages/ocr.zip'
    ocr_pack.prepare('core', core, pack)
    ocr_pack.prepare('full', full)
    with ZipFile(pack) as archive:
        assert set(archive.namelist()) == set(info['files'])
        for name in archive.namelist():
            assert archive.read(name) == (full / name).read_bytes()
            assert not (core / name).exists()
    for p in core.rglob('*'):
        if p.is_file():
            assert p.read_bytes() == (full / p.relative_to(core)).read_bytes()
    with pytest.raises(ValueError, match='empty'):
        ocr_pack.prepare('core', core)
