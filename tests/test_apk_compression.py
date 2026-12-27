from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED
import struct
import pytest
from android.compress_apk import repack


def test_repack_preserves_binary_assets_and_aligns_resources(tmp_path):
    source, result = tmp_path / "unsigned.apk", tmp_path / "compressed.apk"
    assets = {"assets/model.onnx": bytes(range(256)) * 4096,
              "assets/runtime.wasm": b"\x00asm" * 1000,
              "resources.arsc": b"resources", "classes.dex": b"dex\x00" * 100}
    with ZipFile(source, "w") as package:
        for name, data in assets.items():
            package.writestr(name, data)
    repack(source, result)
    with ZipFile(result) as package:
        assert {n: package.read(n) for n in package.namelist()} == assets
        assert package.getinfo("assets/model.onnx").compress_type == ZIP_DEFLATED
        assert package.getinfo("resources.arsc").compress_type == ZIP_STORED
        info = package.getinfo("resources.arsc")
        with result.open("rb") as handle:
            handle.seek(info.header_offset + 26)
            name_length, extra_length = struct.unpack("<HH", handle.read(4))
        assert (info.header_offset + 30 + name_length + extra_length) % 4 == 0
    assert result.stat().st_size < source.stat().st_size / 2


def test_repack_rejects_in_place_and_signed_input(tmp_path):
    source = tmp_path / "signed.apk"
    with pytest.raises(ValueError, match="different"):
        repack(source, source)
    with ZipFile(source, "w") as package:
        package.writestr("META-INF/CERT.RSA", b"signature")
    with pytest.raises(ValueError, match="before signing"):
        repack(source, tmp_path / "output.apk")
