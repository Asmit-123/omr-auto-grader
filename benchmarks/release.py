"""Reproducible mixed print suite. Run from the repository root."""
import argparse
from collections import Counter
from functools import partial
from concurrent.futures import ProcessPoolExecutor
import csv
from pathlib import Path

import cv2
from benchmarks.independent import create_form, photograph
from omr_grader.engine import grade_image, OMRConfig


def check(seed, neutral=False):
    border = bool(seed % 2)
    level = ("scan", "normal", "difficult")[seed % 3]
    image, counts, answers, key, columns, *_ = create_form(seed, bordered=border)
    if level != "scan":
        image = photograph(image, seed + 101, level)
    if neutral:
        key = [0] * len(key)
    cfg = OMRConfig(auto_detect=True, answer_key=key, marks_wrong=.25)
    result = grade_image(image, cfg, include_stages=False, feedback=False)
    score = max(0, sum(1 if a == [k] else -.25 if a else 0 for a, k in zip(answers, key)))
    exact = (result.grid_sizes == [len(key)//columns]*columns and result.option_counts == counts
             and [q.detected for q in result.questions] == answers and result.marks == score)
    status = "rejected" if not result.ok else "exact" if exact else "misread"
    return seed, border, level, len(key), status, result.error


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--start", type=int, default=0)
    parser.add_argument("--neutral", action="store_true", help="Use all A answers, independently of marks")
    parser.add_argument("--cases", type=int, default=10000)
    parser.add_argument("--workers", type=int, default=5)
    parser.add_argument("--output", default="dist/release.csv")
    args = parser.parse_args()
    if args.start < 0 or args.cases < 1:
        parser.error("Provide a nonnegative start and positive case count.")
    Path(args.output).parent.mkdir(parents=True, exist_ok=True)
    totals = Counter()
    with open(args.output, "w", newline="") as out, ProcessPoolExecutor(
            args.workers, initializer=cv2.setNumThreads, initargs=(1,)) as pool:
        writer = csv.writer(out)
        writer.writerow(["seed", "border", "level", "questions", "status", "error"])
        for row in pool.map(partial(check, neutral=args.neutral), range(args.start, args.start + args.cases), chunksize=4):
            writer.writerow(row)
            totals[row[4]] += 1
            if (row[0]+1) % 100 == 0:
                out.flush()
                print(row[0]+1, totals, flush=True)
    print(totals)
