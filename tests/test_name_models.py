"""Offline model acquisition must validate bytes and preserve a working file."""
import hashlib
import pytest

from android import fetch_name_models as models


def entry(data=b"model"):
    return dict(path="onnx/encoder.onnx", bytes=len(data),
                sha256=hashlib.sha256(data).hexdigest(),
                url="https://huggingface.co/example/pinned/model.onnx")


def test_model_cache_is_verified_and_repaired(tmp_path, monkeypatch):
    calls = []

    def download(url, destination):
        calls.append(url)
        destination.write_bytes(b"model")

    monkeypatch.setattr(models, "download_asset", download)
    models.fetch_entry(entry(), tmp_path)
    models.fetch_entry(entry(), tmp_path)
    assert len(calls) == 1
    target = tmp_path / "onnx/encoder.onnx"
    target.write_bytes(b"broke")
    models.fetch_entry(entry(), tmp_path)
    assert len(calls) == 2 and target.read_bytes() == b"model"


def test_bad_download_preserves_existing_file(tmp_path, monkeypatch):
    target = tmp_path / "onnx/encoder.onnx"
    target.parent.mkdir()
    target.write_bytes(b"previous")
    monkeypatch.setattr(models, "download_asset", lambda _, path: path.write_bytes(b"wrong"))
    with pytest.raises(ValueError, match="checksum"):
        models.fetch_entry(entry(), tmp_path)
    assert target.read_bytes() == b"previous"
    assert not list(tmp_path.rglob("*.partial"))


@pytest.mark.parametrize("change", [dict(path="../escape"), dict(url="http://example.com/model")])
def test_invalid_model_source_is_rejected(tmp_path, monkeypatch, change):
    def unexpected(*_):
        pytest.fail("An invalid model source attempted a download")
    monkeypatch.setattr(models, "download_asset", unexpected)
    with pytest.raises(ValueError):
        models.fetch_entry(entry() | change, tmp_path)
