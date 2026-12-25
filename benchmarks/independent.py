"""Independent form generator for external-layout tests. Does not use sheet.py.

Each case generates a different exam with one to four panels, one shared
alignment convention, and a mix of fully marked, blank, and double-marked rows.
"""
import argparse
import csv
import random
from pathlib import Path

import cv2
import numpy as np

from benchmarks.evaluate import photograph
from omr_grader.engine import OMRConfig, grade_image


def create_form(seed, *, bordered=True, geometry=None):
    rng = random.Random(seed)
    columns = rng.randint(1, 4)
    centred = rng.choice([True, False])
    uniform = rng.choice([True, False])
    choices = rng.randint(3, 7)
    rows = rng.randint(5, 45)
    dx = rng.randint(34, 53)
    dy = rng.randint(35, 55)
    rx = round(min(dx, dy) * rng.uniform(.24, .31))
    ry = max(8, round(rx * rng.uniform(.82, 1.04)))
    border = rng.randint(2, 4)
    line = rng.choice([1, 2, 2, 3])
    tone = rng.randint(20, 110)
    width = dx * choices
    span = width + 84
    image = np.full((dy * rows + 290, span * columns + 90, 3), 255, np.uint8)
    font = cv2.FONT_HERSHEY_SIMPLEX
    cv2.putText(image, "EXAM", (48, 60), font, 1, (30, 30, 30), 2, cv2.LINE_AA)
    counts, answers, key = [], [], []
    for panel in range(columns):
        left = 94 + panel * span
        top = 152
        if bordered:
            cv2.rectangle(image, (left, top), (left + width, top + dy * rows), (40, 40, 40), border)
        for c in range(choices):
            cv2.putText(image, chr(65 + c), (left + round((c + .5) * dx) - 6, top - 12),
                        font, .55, (50, 50, 50), 1, cv2.LINE_AA)
        for r in range(rows):
            n = choices if uniform else rng.randint(2, choices)
            key.append(rng.randrange(n))
            counts.append(n)
            selected = sorted(rng.sample(range(n), rng.choices([0, 1, 2], [5, 90, 5])[0]))
            answers.append(selected)
            y = top + round((r + .5) * dy)
            cv2.putText(image, str(len(answers)), (left - 45, y + 4), font, .55, (55, 55, 55), 1, cv2.LINE_AA)
            for c in range(n):
                x = left + round((c + .5) * dx + ((choices - n) * dx / 2 if centred else 0))
                xy = (x + rng.randint(-1, 1), y + rng.randint(-1, 1))
                if geometry is not None:
                    geometry.setdefault("bubbles", []).append((*xy, rx, ry))
                cv2.ellipse(image, xy, (rx, ry), 0, 0, 360, (tone,) * 3, line, cv2.LINE_AA)
                if c in selected:
                    shade = rng.randint(8, 95)
                    centre = (xy[0] + rng.randint(-1, 1), xy[1] + rng.randint(-1, 1))
                    cv2.ellipse(image, centre, (rx-2, ry-2), 0, 0, 360, (shade,) * 3, -1, cv2.LINE_AA)
    return image, counts, answers, key, columns, centred, line


def evaluate_external(seed, level, *, bordered=True):
    image, counts, answers, key, columns, centred, line = create_form(seed, bordered=bordered)
    photo = image if level == "scan" else photograph(image, seed + 101, level)
    result = grade_image(photo, OMRConfig(auto_detect=True, answer_key=key, marks_wrong=.25),
                         include_stages=False)
    read = [q.selected for q in result.questions]
    layout = (result.option_counts == counts
              and result.grid_sizes == [len(counts) // columns] * columns)
    expected = max(0, sum(1 if picks == [answer] else -.25 if picks else 0
                          for picks, answer in zip(answers, key)))
    status = "rejected"
    if result.ok:
        status = "exact" if layout and read == answers and result.marks == expected else "misread"
    errors = [str(i + 1) for i, (a, b) in enumerate(zip(answers, read)) if a != b]
    return dict(seed=seed, level=level, columns=columns, centred=int(centred), line=line,
                questions=len(counts), options=max(counts), status=status, layout=int(layout),
                wrong=" ".join(errors), expected_marks=expected,
                marks=result.marks if result.ok else "", rows=len(result.option_counts), reason=result.error or "")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--start", type=int, default=0)
    parser.add_argument("--cases", type=int, default=100)
    parser.add_argument("--level", choices=["normal", "difficult", "scan", "all"], default="all")
    parser.add_argument("--borderless", action="store_true", help="Generate panels without printed frames")
    args = parser.parse_args()
    cv2.setNumThreads(1)
    with args.output.open("x", newline="") as handle:
        for i in range(args.cases):
            level = ("normal", "difficult", "scan")[i % 3] if args.level == "all" else args.level
            row = evaluate_external(args.start + i, level, bordered=not args.borderless)
            if i == 0:
                writer = csv.DictWriter(handle, fieldnames=row)
                writer.writeheader()
            writer.writerow(row)
            if i % 5 == 0:
                handle.flush()


if __name__ == "__main__":
    main()
