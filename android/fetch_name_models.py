"""Fetch pinned OCR assets at build time. Installed apps make no network calls."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen
from tempfile import NamedTemporaryFile
import shutil

ROOT = Path(__file__).resolve().parents[1]
PLAN = ROOT / "omr_grader/camera/studio/ocr/enhanced-model.json"
DESTINATION = PLAN.parent / "enhanced"


def download_asset(url, destination):
    with urlopen(url, timeout=90) as response, destination.open("wb") as output:
        shutil.copyfileobj(response, output, length=1024*1024)


def matches(path, entry):
    if not path.is_file() or path.stat().st_size != entry["bytes"]:
        return False
    with path.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    return digest == entry["sha256"]


def fetch_entry(entry, destination):
    relative = Path(entry["path"])
    if relative.is_absolute() or ".." in relative.parts:
        raise ValueError("Invalid model asset path")
    target = destination / relative
    if matches(target, entry):
        return
    if not entry["url"].startswith("https://huggingface.co/"):
        raise ValueError("Invalid model download source")
    target.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=target.parent, prefix=target.name + "-", suffix=".partial", delete=False) as part:
        temporary = Path(part.name)
    try:
        print(f"Fetching offline handwriting asset {entry['path']}", flush=True)
        download_asset(entry["url"], temporary)
        if not matches(temporary, entry):
            raise ValueError(f"Model checksum mismatch for {entry['path']}")
        temporary.replace(target)
    finally:
        temporary.unlink(missing_ok=True)


def ensure():
    plan = json.loads(PLAN.read_text(encoding="utf-8"))
    with ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(lambda entry: fetch_entry(entry, DESTINATION), plan["files"]))


if __name__ == "__main__":
    ensure()
