"""Compare the offline APK with this checkout and its Android build settings."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
from zipfile import ZipFile, ZIP_DEFLATED
from itertools import zip_longest

ROOT = Path(__file__).resolve().parents[1]


def sources(root=ROOT, edition='full'):
    expected = {"assets/engine.py": root / "omr_grader/engine.py"}
    for folder in (root / "android/offline", root / "omr_grader/camera"):
        for path in folder.rglob("*"):
            if not path.is_file() or "__pycache__" in path.parts or path.suffix == ".partial":
                continue
            name = "assets/" + path.relative_to(folder).as_posix()
            if edition == 'core' and name.startswith('assets/studio/ocr/'):
                continue
            if name in expected:
                raise ValueError(f"Colliding source assets: {name}")
            expected[name] = path
    return expected


def edition(archive):
    return 'full' if any(n.startswith('assets/studio/ocr/') for n in archive.namelist()) else 'core'


def verify_assets(archive, expected):
    names = [i.filename for i in archive.infolist() if not i.is_dir()]
    duplicates = [name for name, count in Counter(names).items() if count > 1]
    if duplicates:
        raise ValueError(f"Duplicate entries: {duplicates}")
    if not {"classes.dex", "AndroidManifest.xml"} <= set(names):
        raise ValueError("Missing Android manifest or executable")
    actual = {name for name in names if name.startswith("assets/")}
    if actual != set(expected):
        raise ValueError(f"Asset list differs: {sorted(actual.symmetric_difference(expected))}")
    for name, source in expected.items():
        with archive.open(name) as packaged, source.open("rb") as local:
            chunks = zip_longest(iter(lambda: packaged.read(1024*1024), b""),
                                 iter(lambda: local.read(1024*1024), b""))
            if any(left != right for left, right in chunks):
                raise ValueError(f"Asset differs: {name}")


def verify_badging(output, gradle):
    package = re.search(r"^package: (.*)$", output, re.M)
    if not package:
        raise ValueError("Missing package metadata")
    info = dict(re.findall(r"(\w+)='([^']+)'", package.group(1)))
    info.update(re.findall(r"^(minSdkVersion|sdkVersion|targetSdkVersion):'(\d+)'", output, re.M))
    # Older build tools label the minimum SDK as sdkVersion.
    info.setdefault("minSdkVersion", info.get("sdkVersion"))
    for setting, key in [("applicationId", "name"), ("versionCode", "versionCode"),
                         ("versionName", "versionName"), ("minSdk", "minSdkVersion"),
                         ("targetSdk", "targetSdkVersion")]:
        match = re.search(rf"^\s*{setting}\s+['\"]?([\w.-]+)", gradle, re.M)
        if not match or match.group(1) != info.get(key):
            raise ValueError(f"Mismatch in {setting}")
    permissions = re.findall(r"^\s*uses-(?:implied-)?permission[^:]*:\s+name='([^']+)'",
                             output, re.M)
    if set(permissions) != {"android.permission.CAMERA"}:
        raise ValueError(f"Expected camera permission only, got {permissions}")
    return {key: info[key] for key in ("name", "versionName", "versionCode", "minSdkVersion",
                                       "targetSdkVersion")} | {"permissions": sorted(set(permissions))}


def verify(apk, aapt2):
    with ZipFile(apk) as archive:
        variant = edition(archive)
        expected = sources(edition=variant)
        verify_assets(archive, expected)
        models = [i for i in archive.infolist() if i.filename.endswith('.onnx')]
        if (variant == 'full' and not models) or any(i.compress_type != ZIP_DEFLATED for i in models):
            raise ValueError("Expected losslessly compressed ONNX assets")
        model_bytes = sum(i.file_size for i in models)
        model_compressed_bytes = sum(i.compress_size for i in models)
        bad = archive.testzip()
        if bad:
            raise ValueError(f"Corrupt ZIP entry: {bad}")
    output = subprocess.run([str(aapt2), "dump", "badging", str(apk)], check=True,
                            capture_output=True, encoding="utf-8").stdout
    info = verify_badging(output, (ROOT / "android/app/build.gradle").read_text(encoding="utf8"))
    if variant == 'core' and apk.stat().st_size >= 50_000_000:
        raise ValueError('Core APK must be below 50 MB')
    return {**info, "edition": variant, "matched_assets": len(expected), "model_bytes": model_bytes,
            "model_compressed_bytes": model_compressed_bytes, "apk": apk.name,
            "bytes": apk.stat().st_size, "sha256": sha256(apk.read_bytes()).hexdigest()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path)
    parser.add_argument("--aapt2", default="aapt2", help="Path to Android SDK aapt2")
    args = parser.parse_args()
    print(json.dumps(verify(args.apk, args.aapt2), indent=2))
