"""Audit the original RC1 rejections with the generator's camera geometry.

Geometry is for evaluation only. It is never passed to the reader.
Run with python -m benchmarks.rejections dist/rc1.csv dist/rc2.csv
"""
import argparse
from collections import Counter
import csv
from pathlib import Path

import cv2
import numpy as np

from benchmarks.independent import create_form, photograph


def visibility(seed):
    geometry = {}
    image, *_ = create_form(seed, bordered=bool(seed % 2), geometry=geometry)
    if seed % 3:
        image = photograph(image, seed + 101, ("scan", "normal", "difficult")[seed % 3],
                           geometry=geometry)
    bubbles = np.asarray(geometry["bubbles"], dtype=np.float32)
    xy = bubbles[:, :2]
    theta = np.arange(128) * np.pi / 64
    ring = np.float32(np.stack((np.cos(theta), np.sin(theta)), axis=1))
    edges = xy[:, None] + ring * bubbles[:, None, 2:]
    transform = geometry.get("transform", np.eye(3))

    def clipped(pts):
        mapped = cv2.perspectiveTransform(pts.reshape(1, -1, 2), transform)
        return np.any(mapped < 0) or np.any(mapped > np.array(image.shape[1::-1]) - 1)

    if clipped(xy):
        return "centre clipped"
    return "outline clipped" if clipped(edges) else "visible"


def load(path):
    with path.open(encoding="utf-8-sig", newline="") as handle:
        return {int(row["seed"]): row for row in csv.DictReader(handle)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    parser.add_argument("--output", type=Path, default=Path("dist/rejection-audit.csv"))
    args = parser.parse_args()
    cv2.setNumThreads(1)
    before, after = load(args.before), load(args.after)
    counts = Counter()
    with args.output.open("w", newline="") as out:
        writer = csv.writer(out)
        writer.writerow(["seed", "border", "level", "questions", "visibility", "original_error",
                         "new_status", "new_error"])
        for seed, original in before.items():
            if original["status"] != "rejected":
                continue
            row = after[seed]
            if any(original[k] != row[k] for k in ("border", "level", "questions")):
                raise ValueError(f"Different test input for seed {seed}")
            crop = visibility(seed)
            counts[crop, row["status"]] += 1
            writer.writerow([seed, row["border"], row["level"], row["questions"], crop,
                             original["error"], row["status"], row["error"]])
    print(counts)
