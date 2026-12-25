"""Reproducible synthetic checks. Run as python -m benchmarks.evaluate."""
import argparse
import csv
import random
import time
from pathlib import Path

import cv2
import numpy as np

from omr_grader.engine import OMRConfig, grade_image
from omr_grader.sheet import fill_sheet, make_sheet


def photograph(sheet, seed, level, *, geometry=None):
    rnd = random.Random(seed)
    angle = rnd.uniform(-1, 1) * (8 if level == "normal" else 14)
    jitter = .035 if level == "normal" else .06
    scale = rnd.uniform(.85, 1.2) if level == "normal" else rnd.uniform(.55, .94)
    h, w = sheet.shape[:2]
    ow, oh = int(w * 1.52 * scale), int(h * 1.32 * scale)
    points = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    dst = (points - (w / 2, h / 2)) * scale
    dst += np.array([[rnd.uniform(-jitter, jitter) * w, rnd.uniform(-jitter, jitter) * h]
                     for _ in points]) * scale
    rot = cv2.getRotationMatrix2D((0, 0), angle, 1.)[:, :2]
    dst = np.float32(dst @ rot.T + (ow / 2, oh / 2))
    matrix = cv2.getPerspectiveTransform(points, dst)
    if geometry is not None:
        geometry["transform"] = matrix
    image = cv2.warpPerspective(cv2.cvtColor(sheet, cv2.COLOR_BGR2GRAY),
                                matrix, (ow, oh), borderValue=85)
    gradient = np.linspace(1., rnd.uniform(.68, .98) if level == "normal" else rnd.uniform(.42, .72),
                           ow, dtype=np.float32)
    noise = np.random.default_rng(seed).standard_normal((oh, ow), dtype=np.float32)
    image = (image * gradient + noise * rnd.uniform(2, 8)).clip(0, 255).astype(np.uint8)
    image = cv2.GaussianBlur(image, (5, 5), rnd.uniform(.45, .95 if level == "normal" else 1.3))
    _, encoded = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, rnd.randint(65, 96)])
    return cv2.imdecode(encoded, cv2.IMREAD_COLOR)


def evaluate(seed, level, exhaustive=False, offset=0, configured=False):
    rnd = random.Random(seed)
    q = rnd.choice([5, 10, 20, 30, 40, 41, 50, 60, 80, 100, 120, 150, 180, 200])
    c = rnd.choice([2, 3, 4, 4, 5, 5, 6, 8, 10])
    mixed = c > 2 and rnd.random() < .35
    if exhaustive:
        # 3,600 cases cover every printable size twice, with varying mark patterns.
        position = (seed - offset) % 3600
        q = 1 + position % 200
        c = 2 + (position // 200) % 9
        mixed = position >= 1800 and c > 2
    counts = [rnd.randint(2, c) if mixed else c for _ in range(q)]
    key = [rnd.randrange(n) for n in counts]
    answers = [sorted(rnd.sample(range(n), rnd.choices([0, 1, 2], [4, 93, 3])[0])) for n in counts]
    if exhaustive:
        if seed % 19 == 0:
            answers = [[] for _ in counts]
        elif seed % 17 == 0:
            answers = [[n - 1] for n in counts]
    sheet = fill_sheet(make_sheet(q, c, option_counts=counts), q, c, answers,
                       darkness=rnd.randint(12, 67), seed=seed)
    image = sheet if level == "scan" else photograph(sheet, seed, level)
    if configured:
        cfg = OMRConfig(questions=q, choices=c, answer_key=key, expected_counts=counts if mixed else None)
    else:
        cfg = OMRConfig(auto_detect=True, answer_key=key)
    result = grade_image(image, cfg)
    read = [question.selected for question in result.questions]
    status = "rejected"
    if result.ok:
        status = "exact" if read == answers and result.option_counts == counts else "misread"
    wrong = [str(i + 1) for i, (a, b) in enumerate(zip(read, answers)) if a != b]
    return dict(seed=seed, level=level, questions=q, choices=c, mixed=int(mixed), status=status,
                rows=len(result.option_counts), grids=len(result.grid_sizes), box=int(result.grade_box_found),
                layout=int(result.option_counts == counts), wrong=" ".join(wrong), reason=result.error or "")


def evaluate_sample(seed, level):
    """Transform a real project photo without regenerating its marks or layout."""
    samples = {
        "blank_template": [[], [], [], [], []],
        "sheet1": [[0], [2], [1], [3], [4]],
        "sheet2": [[1], [4], [0], [2], [1]],
        "sheet3": [[4], [2], [1], [2], [0]],
    }
    name = list(samples)[(seed // 2) % len(samples)]
    path = Path(__file__).resolve().parents[1] / "samples" / (name + ".jpg")
    image = photograph(cv2.imread(str(path)), seed, level)
    result = grade_image(image, OMRConfig(auto_detect=True))
    read = [q.selected for q in result.questions]
    layout_ok = result.option_counts == [5] * 5
    status = "rejected"
    if result.ok:
        status = "exact" if read == samples[name] and layout_ok else "misread"
    return dict(seed=seed, level=level, sample=name, status=status, layout=int(layout_ok),
                box=int(result.grade_box_found), wrong=str(read) if status == "misread" else "",
                reason=result.error or "")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--start", type=int, default=0)
    parser.add_argument("--cases", type=int, default=100)
    parser.add_argument("--seconds", type=float, default=0)
    parser.add_argument("--level", choices=["normal", "difficult", "both", "scan"], default="both")
    parser.add_argument("--exhaustive", action="store_true")
    parser.add_argument("--configured", action="store_true")
    parser.add_argument("--samples", action="store_true")
    args = parser.parse_args()
    cv2.setNumThreads(1)
    started = time.monotonic()
    with args.output.open("x", newline="") as handle:
        for i in range(args.cases):
            if args.seconds and time.monotonic() - started >= args.seconds:
                break
            level = ("normal" if i % 2 == 0 else "difficult") if args.level == "both" else args.level
            if args.samples:
                row = evaluate_sample(args.start + i, level)
            else:
                row = evaluate(args.start + i, level, args.exhaustive, args.start, args.configured)
            if not i:
                writer = csv.DictWriter(handle, fieldnames=row)
                writer.writeheader()
            writer.writerow(row)
            handle.flush()
    print(f"Finished in {time.monotonic() - started:.1f}s")


if __name__ == "__main__":
    main()
