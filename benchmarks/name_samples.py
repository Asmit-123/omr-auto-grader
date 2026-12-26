"""Download a reproducible English-name subset for local OCR evaluation.

Images remain in the ignored private directory. No student records are used.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen, urlretrieve
from urllib.error import HTTPError
from threading import Lock
from email.utils import parsedate_to_datetime
from datetime import datetime, timezone
import time

DATASET = "priyank-m/IAM_words_text_recognition"
NAMES = set("""John Brown Peter David Robert George Chris Charles James William
Mary Jane Richard Thomas Michael Smith Wilson Martin Paul Philip Elizabeth Anne
Marie Edward Lewis Arthur Henry Andrew Brian Alan Donald Frank Harry Graham Helen
Jack Joseph Kenneth Margaret Mark Patrick Raymond Roger Ronald Stephen Susan Walter""".upper().split())
_request_lock = Lock()
_next_request = 0.0
_rate_limits = 0


def rows(offset):
    global _next_request, _rate_limits
    url = ("https://datasets-server.huggingface.co/rows?dataset=" + DATASET
           + f"&config=default&split=test&offset={offset}&length=100")
    for attempt in range(5):
        with _request_lock:
            if _rate_limits >= 3:
                raise RuntimeError("Dataset rate limit reached. Retry the download later.")
            time.sleep(max(0, _next_request - time.monotonic()))
            _next_request = time.monotonic() + .8
        try:
            with urlopen(url, timeout=60) as response:
                return json.load(response)["rows"]
        except HTTPError as error:
            if error.code != 429 or attempt == 4:
                raise
            with _request_lock:
                _rate_limits += 1
                if _rate_limits >= 3:
                    raise
            retry = error.headers.get("Retry-After", "60")
            try:
                delay = float(retry) if retry.isdigit() else max(
                    0, (parsedate_to_datetime(retry) - datetime.now(timezone.utc)).total_seconds())
            except (ValueError, TypeError):
                delay = 60
            print(f"Dataset rate limit. Waiting {delay:g} seconds.", flush=True)
            with _request_lock:
                _next_request = max(_next_request, time.monotonic() + delay)


def fetch(output, stop, start=0):
    output.mkdir(parents=True, exist_ok=True)
    items = []
    with ThreadPoolExecutor(max_workers=2) as pool:
        for batch in pool.map(rows, range(start, stop, 100)):
            for entry in batch:
                row = entry["row"]
                if row["text"].upper() not in NAMES:
                    continue
                name = f"iam-{entry['row_idx']}.jpg"
                path = output / name
                urlretrieve(row["image"]["src"], path)
                items.append(dict(id=name, expected=row["text"], path=name,
                                  row=entry["row_idx"],
                                  sha256=hashlib.sha256(path.read_bytes()).hexdigest()))
    (output / "manifest.json").write_text(json.dumps(items, indent=2), encoding="utf-8")
    print(f"Saved {len(items)} name images from the first {stop} rows of {DATASET}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("private/name-evaluation"))
    parser.add_argument("--start", type=int, default=0)
    parser.add_argument("--stop", type=int, default=12000)
    args = parser.parse_args()
    if args.stop < 100 or args.stop > 50000 or args.stop % 100:
        parser.error("Use a multiple of 100 between 100 and 50000.")
    if args.start < 0 or args.start >= args.stop or args.start % 100:
        parser.error("Start must be a nonnegative multiple of 100 below stop.")
    fetch(args.output, args.stop, args.start)
