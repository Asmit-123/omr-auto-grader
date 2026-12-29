import json
from zipfile import ZipFile, ZIP_DEFLATED
import pytest
from android.release_assembly import create, assemble


def artifacts(tmp_path):
    core, pack, full = (tmp_path / n for n in ['core.apk', 'pack.zip', 'full.apk'])
    shared = {'assets/engine.py': b'grade' * 100, 'classes.dex': b'class' * 100}
    models = {'studio/ocr/model.onnx': bytes(range(256)) * 100}
    for file, entries in [(core, shared), (pack, models),
                          (full, {**shared, **{'assets/' + n: d for n, d in models.items()}})]:
        with ZipFile(file, 'w', ZIP_DEFLATED, compresslevel=6) as archive:
            for name, data in entries.items():
                archive.writestr(name, data)
    return core, pack, full


def test_transport_reassembles_exact_container_bytes(tmp_path):
    core, pack, full = artifacts(tmp_path)
    recipe, result = tmp_path / 'recipe.json', tmp_path / 'result.apk'
    create(full, core, pack, recipe)
    assemble(recipe, core, pack, result)
    assert result.read_bytes() == full.read_bytes()


def test_transport_carries_a_new_small_launcher_icon(tmp_path):
    core, pack, full = artifacts(tmp_path)
    with ZipFile(full, 'a', ZIP_DEFLATED) as archive:
        archive.writestr('res/mipmap-mdpi-v4/ic_launcher.png', b'new icon' * 100)
    recipe, result = tmp_path / 'recipe.json', tmp_path / 'result.apk'
    create(full, core, pack, recipe)
    assemble(recipe, core, pack, result)
    assert result.read_bytes() == full.read_bytes()


def test_transport_rejects_wrong_payload_and_output_digest(tmp_path):
    core, pack, full = artifacts(tmp_path)
    recipe, result = tmp_path / 'recipe.json', tmp_path / 'result.apk'
    create(full, core, pack, recipe)
    info = json.loads(recipe.read_text())
    info['sha256'] = '0' * 64
    recipe.write_text(json.dumps(info))
    with pytest.raises(ValueError, match='differs from signed'):
        assemble(recipe, core, pack, result)
    info['parts'][1]['sha256'] = '0' * 64
    recipe.write_text(json.dumps(info))
    with pytest.raises(ValueError, match='compressed bytes'):
        assemble(recipe, core, pack, result)
