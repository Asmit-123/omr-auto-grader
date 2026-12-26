"""Create deterministic, mixed-option fixtures for the offline performance check."""
import argparse
import json
from pathlib import Path

import cv2

from omr_grader.sheet import make_sheet, fill_sheet


def generate(output):
    output.mkdir(parents=True, exist_ok=True)
    records = []
    for count in (10, 60, 200):
        counts = [2 + i % 4 for i in range(count)]
        answers = [[i % n] for i, n in enumerate(counts)]
        sheet = make_sheet(count, 5, option_counts=counts)
        image = fill_sheet(sheet, count, 5, answers)
        file = f"grade-{count}.png"
        if not cv2.imwrite(str(output / file), image):
            raise RuntimeError(f"Could not write {file}")
        correct = sum(picks == [0] for picks in answers)
        records.append(dict(file=file, count=count, counts=counts, answers=answers,
                            score=max(0, correct - .25 * (count - correct))))
    (output / "grading.json").write_text(json.dumps(records), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("private/performance"))
    generate(parser.parse_args().output)
