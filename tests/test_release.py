"""Release checks use tiny in-memory packages and recorded aapt2 output."""
from io import BytesIO
from zipfile import ZipFile

import pytest

from android.verify_release import verify_assets, verify_badging

GRADLE = """
    applicationId 'com.example'
    versionCode 18
    versionName '0.18.0'
    minSdk 26
    targetSdk 35
"""
BADGING = """package: name='com.example' versionCode='18' versionName='0.18.0'
minSdkVersion:'26'
targetSdkVersion:'35'
uses-permission: name='android.permission.CAMERA'
"""


@pytest.mark.parametrize("label", ["minSdkVersion", "sdkVersion"])
def test_badging(label):
    report = verify_badging(BADGING.replace("minSdkVersion", label), GRADLE)
    assert report["permissions"] == ["android.permission.CAMERA"]
    assert report["versionName"] == "0.18.0"


@pytest.mark.parametrize("output", [
    BADGING + "uses-permission: name='android.permission.INTERNET'\n",
    BADGING + "uses-permission-sdk-23: name='android.permission.INTERNET'\n",
    BADGING.replace("com.example", "com.other"),
    BADGING.replace("'18'", "'19'"),
    BADGING.replace("0.18.0", "0.17.0"),
    BADGING.replace("'26'", "'27'"),
    BADGING.replace("'35'", "'36'"),
    "",
])
def test_reject_wrong_build_or_permissions(output):
    with pytest.raises(ValueError):
        verify_badging(output, GRADLE)


def test_asset_inventory(tmp_path):
    source = tmp_path / "engine.py"
    source.write_bytes(b"current")
    expected = {"assets/engine.py": source}
    with ZipFile(BytesIO(), "w") as archive:
        archive.writestr("AndroidManifest.xml", b"manifest")
        archive.writestr("classes.dex", b"app")
        with pytest.raises(ValueError, match="Asset list"):
            verify_assets(archive, expected)
        archive.writestr("assets/engine.py", b"current")
        verify_assets(archive, expected)
        source.write_bytes(b"changed")
        with pytest.raises(ValueError, match="Asset differs"):
            verify_assets(archive, expected)
        archive.writestr("assets/stale.js", b"extra")
        with pytest.raises(ValueError, match="Asset list"):
            verify_assets(archive, expected)
        with pytest.warns(UserWarning, match="Duplicate"):
            archive.writestr("assets/stale.js", b"duplicate")
        with pytest.raises(ValueError, match="Duplicate entries"):
            verify_assets(archive, expected)

def test_asset_comparison_checks_the_last_chunk(tmp_path):
    source = tmp_path / "weights.onnx"
    data = b"x" * (2 * 1024 * 1024 + 17)
    source.write_bytes(data)
    with ZipFile(BytesIO(), "w") as archive:
        archive.writestr("classes.dex", b"code")
        archive.writestr("AndroidManifest.xml", b"manifest")
        archive.writestr("assets/weights.onnx", data[:-1] + b"y")
        with pytest.raises(ValueError, match="Asset differs"):
            verify_assets(archive, {"assets/weights.onnx": source})

def test_incomplete_model_downloads_are_not_assets(tmp_path):
    from android.verify_release import sources
    folder = tmp_path / "omr_grader/camera/studio/ocr/enhanced"
    folder.mkdir(parents=True)
    (folder / "model.onnx").write_bytes(b"complete")
    (folder / "model.onnx-123.partial").write_bytes(b"incomplete")
    expected = sources(tmp_path)
    assert "assets/studio/ocr/enhanced/model.onnx" in expected
    assert not any(name.endswith(".partial") for name in expected)
