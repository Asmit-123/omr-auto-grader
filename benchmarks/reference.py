"""Check a teacher reference and a separately photographed student sheet."""
import argparse
import csv
from pathlib import Path
from random import Random

import cv2

from benchmarks.evaluate import photograph
from omr_grader.engine import OMRConfig, grade_image, read_marked_key
from omr_grader.sheet import fill_sheet, make_sheet


def compare(seed, level):
    rnd = Random(seed)
    q, options = rnd.randint(1, 200), rnd.randint(2, 10)
    mixed = rnd.choice([True, False])
    counts = [rnd.randint(2, options) if mixed else options for _ in range(q)]
    key = [rnd.randrange(n) for n in counts]
    responses = [[rnd.randrange(n)] for n in counts]
    if q >= 10:
        responses[0] = []
        responses[-1] = [0, 1]
    correct = sum(a == [k] for a, k in zip(responses, key))
    penalised = sum(bool(a) and a != [k] for a, k in zip(responses, key))
    expected = max(0, correct * 2 - penalised * .5)
    template = make_sheet(q, options, option_counts=counts)
    teacher = fill_sheet(template, q, options, [[k] for k in key], seed=seed, darkness=rnd.randint(15, 80))
    student = fill_sheet(template, q, options, responses, seed=seed + 1, darkness=rnd.randint(15, 80))
    data = dict(seed=seed, level=level, questions=q, choices=options, mixed=int(mixed),
                status="rejected", stage="reference", reason="", expected=expected, marks="")
    try:
        master = read_marked_key(photograph(teacher, seed, level))
    except ValueError as exc:
        return dict(data, reason=str(exc))
    if None in master.answers:
        return dict(data, reason="unresolved options")
    if master.answers != key or master.counts != counts:
        return dict(data, status="misread", reason="reference mismatch")
    cfg = OMRConfig(auto_detect=True, answer_key=master.answers, expected_counts=master.counts,
                    expected_grids=master.grid_sizes, marks_correct=2, marks_wrong=.5)
    data["stage"] = "student"
    result = grade_image(photograph(student, seed + 10000, level), cfg, include_stages=False)
    if not result.ok:
        return dict(data, reason=result.error)
    data["marks"] = result.marks
    if ([question.selected for question in result.questions] != responses or
            result.marks != expected or result.multiple != int(q >= 10) or result.correct != correct):
        return dict(data, status="misread", reason="student mismatch")
    return dict(data, status="exact")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--start", type=int, default=0)
    parser.add_argument("--cases", type=int, default=50)
    args = parser.parse_args()
    cv2.setNumThreads(1)
    with args.output.open("x", newline="") as handle:
        for i in range(args.cases):
            row = compare(args.start + i, "normal" if i % 2 == 0 else "difficult")
            if i == 0:
                writer = csv.DictWriter(handle, fieldnames=row)
                writer.writeheader()
            writer.writerow(row)
            if i % 5 == 0:
                handle.flush()
