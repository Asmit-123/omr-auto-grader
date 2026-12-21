"""Rejection benchmark for irregular pen grids. Run with python -m benchmarks.freehand."""
import argparse
import random
from collections import Counter

import cv2
import numpy as np

from omr_grader.engine import OMRConfig, grade_image, read_marked_key

STYLES = ("plain", "numbered", "tilt", "drift", "gaps", "shadow", "combined", "wide")


def draw(seed, style):
    rng = random.Random(seed)
    panels = rng.randint(1, 3)
    sizes = [rng.randint(4, 10) for _ in range(panels)]
    choices = [rng.randint(3, 6) for _ in sizes]
    step = 68 if style == "wide" else 47
    width = 180 + sum((n-1)*step + 170 for n in choices)
    height = 230 + max(sizes)*58
    image = np.full((height, width), 238, np.uint8)
    pen = rng.randint(28, 92)
    key = []
    x0 = 140
    for length, n in zip(sizes, choices):
        y = 104
        drift = rng.choice((-6, 6)) if style == "drift" else rng.randint(-2, 2)
        for i in range(length):
            x = x0 + i*drift + rng.randint(-4, 4)
            pick = rng.randrange(n)
            k = len(key)
            picks = [] if k % 11 == 2 else [pick]
            if n >= 4 and k % 9 == 3:
                picks = sorted([pick, (pick+1) % n])
            key.append(pick if k % 3 else (pick+1) % n)
            if style in ("numbered", "combined"):
                cv2.putText(image, str(k+1)+".", (x-78, y+9),
                            cv2.FONT_HERSHEY_SIMPLEX, .78, pen, 2, cv2.LINE_AA)
            slope = rng.uniform(-2, 2)
            for j in range(n):
                cx = x + j*step + rng.randint(-4, 4)
                cy = y + j*slope + rng.randint(-3, 3)
                rx, ry = rng.randint(10, 13), rng.randint(9, 12)
                theta = np.arange(32)*np.pi/16
                radius = np.array([rng.uniform(.91, 1.09) for _ in theta])
                loop = np.rint(np.column_stack((cx+rx*radius*np.cos(theta),
                                                 cy+ry*radius*np.sin(theta)))).astype(np.int32)
                if j in picks:
                    cv2.fillPoly(image, [loop], pen)
                gap = 4 if style in ("gaps", "combined") and rng.random() < .2 else 0
                cv2.polylines(image, [loop[gap:]], not gap, pen, 2, cv2.LINE_AA)
            y += rng.randint(45, 70)
        x0 += (n-1)*step+170
    if style in ("tilt", "combined"):
        angle = rng.choice((-1, 1))*rng.uniform(4, 10)
        matrix = cv2.getRotationMatrix2D((width/2, height/2), angle, .88)
        image = cv2.warpAffine(image, matrix, (width, height), borderValue=238)
    if style in ("shadow", "combined"):
        image = (image*np.linspace(.62, 1, width)).astype(np.uint8)
        image = cv2.GaussianBlur(image, (5, 5), 1.1)
        image = cv2.imdecode(cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, 68])[1], 0)
    return cv2.cvtColor(image, cv2.COLOR_GRAY2BGR), key


def evaluate(seed, style):
    image, key = draw(seed, style)
    result = grade_image(image, OMRConfig(auto_detect=True, answer_key=key), include_stages=False)
    if result.ok:
        return "graded"
    # Both paths share layout detection. A rejected length mismatch may
    # still be accepted when reading a teacher sheet without a fixed key.
    try:
        read_marked_key(image)
    except ValueError:
        return "rejected"
    return "reference"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--start", type=int, default=0)
    parser.add_argument("--cases", type=int, default=20)
    args = parser.parse_args()
    cv2.setNumThreads(1)
    total = Counter()
    for style in STYLES:
        results = Counter()
        for seed in range(args.start, args.start + args.cases):
            status = evaluate(seed, style)
            results[status] += 1
            if status != "rejected":
                print(style, seed, status)
        total.update(results)
        print(style, dict(results), flush=True)
    print("Total", dict(total))
    if total["graded"] or total["reference"]:
        raise SystemExit(1)
