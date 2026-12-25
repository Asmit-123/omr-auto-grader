"""Report evidence gaps for 1.0. Never infer device speed from desktop tests."""
import argparse
import csv
import hashlib
import json
import math
from collections import Counter
from pathlib import Path

from benchmarks.field_check import evaluate


def accuracy(statuses, minimum):
    counts = Counter(statuses)
    total = sum(counts.values())
    return dict(counts=dict(counts), total=total,
                exact_percent=round(100 * counts["exact"] / total, 3) if total else None,
                passed=(total >= minimum and counts["exact"] * 1000 >= total * 995
                        and counts["exact"] + counts["rejected"] == total))


def synthetic(path):
    with path.open(encoding="utf-8-sig", newline="") as src:
        rows = list(csv.DictReader(src))
    if {int(row["seed"]) for row in rows} != set(range(len(rows))):
        raise ValueError("Expected consecutive independent seeds starting at 0.")
    report = accuracy((r["status"] for r in rows), 10000)
    report["conditions"] = {
        level: accuracy((r["status"] for r in rows if r["level"] == level), 1)
        for level in ("scan", "normal", "difficult")}
    return report


def field(manifest, directory):
    # Run the recognition checks locally. Do not write student filenames to the report.
    photos = evaluate(manifest, directory)["photos"]
    hashes = {hashlib.sha256((directory / row["file"]).read_bytes()).digest() for row in photos}
    if len(hashes) != len(photos):
        raise ValueError("Duplicate photo content in field set.")
    return accuracy((r["status"] for r in photos), 500)


def device(path):
    with path.open(encoding="utf-8-sig", newline="") as src:
        rows = list(csv.DictReader(src))
    seconds = sorted(float(row["seconds"]) for row in rows)
    if not seconds or any(not math.isfinite(t) or t <= 0 for t in seconds):
        raise ValueError("Expected positive elapsed seconds.")
    models = {r["device"].strip() for r in rows}
    if len(models) != 1 or "" in models:
        raise ValueError("Use one named physical reference phone per report.")
    p95 = seconds[math.ceil(.95 * len(seconds)) - 1]
    return dict(model=models.pop(), scans=len(seconds), p95_seconds=p95,
                passed=len(seconds) >= 20 and p95 < 3 and all(r["status"] == "exact" for r in rows))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("synthetic_csv", type=Path)
    parser.add_argument("--field", nargs=2, type=Path, metavar=("MANIFEST", "PHOTO_FOLDER"))
    parser.add_argument("--device", type=Path)
    args = parser.parse_args()
    missing = {"passed": False, "evidence": "missing"}
    checks = {"synthetic": synthetic(args.synthetic_csv),
              "field": field(*args.field) if args.field else missing,
              "android": device(args.device) if args.device else missing}
    print(json.dumps(checks, indent=2))
    if not all(v["passed"] for v in checks.values()):
        raise SystemExit(1)
