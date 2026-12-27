"""Losslessly repack an unsigned APK before signing in local manual builds.

Gradle uses AAPT's normal compression. This helper also handles older local
build scripts that previously rewrote all entries as ZIP_STORED.
"""
import argparse
from pathlib import Path
import shutil
import struct
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED, ZIP_STORED


def repack(source, destination):
    source, destination = Path(source), Path(destination)
    if source.resolve() == destination.resolve():
        raise ValueError("Input and output must be different files")
    with ZipFile(source) as src, ZipFile(destination, "w", compresslevel=6) as out:
        names = src.namelist()
        if len(names) != len(set(names)):
            raise ValueError("Duplicate APK entries")
        for original in src.infolist():
            name = original.filename
            if name.startswith("META-INF/"):
                raise ValueError("Repack unsigned APKs before signing")
            item = ZipInfo(name, original.date_time)
            item.external_attr = original.external_attr
            # Android reads resources.arsc directly. Keep it stored and aligned.
            item.compress_type = ZIP_STORED if name == "resources.arsc" else ZIP_DEFLATED
            if item.compress_type == ZIP_STORED:
                pad = (-(out.fp.tell() + 30 + len(name.encode("utf8")))) % 4
                if pad:
                    item.extra = struct.pack("<HH", 0xffff, pad) + bytes(pad)
            with src.open(original) as reader, out.open(item, "w") as writer:
                shutil.copyfileobj(reader, writer, 1024 * 1024)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    repack(args.source, args.destination)
