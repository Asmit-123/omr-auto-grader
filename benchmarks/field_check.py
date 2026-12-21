"""Compare de-identified, independently checked photos with automatic readings."""
import argparse
import csv
import json
from pathlib import Path
from collections import Counter

from omr_grader.engine import OMRConfig, parse_answer_key
from omr_grader.service import grade_bytes


def check(row, directory):
    """Use human labels for comparison only. They are never detector settings."""
    name = row["file"]
    if not name or Path(name).name != name or name in (".", "..") or "/" in name or "\\" in name:
        raise ValueError("Each file must be a filename in the photo folder.")
    counts = [int(x) for x in row["counts"].split()]
    answers = row["marked"].split()
    if not counts or len(answers) != len(counts) or any(n < 2 for n in counts):
        raise ValueError(f"Check counts and marked answers for {name}.")
    expected = []
    for token, count in zip(answers, counts):
        picks = [] if token == "-" else parse_answer_key(token.replace("+", " "), count)
        if len(picks) != len(set(picks)):
            raise ValueError(f"Repeated option in {name}.")
        expected.append(sorted(picks))
    # Use a neutral dummy key with one entry per expected question. The result
    # here evaluates recognition, never the student's score.
    result = grade_bytes((directory / name).read_bytes(),
                         OMRConfig(auto_detect=True, answer_key=[0]*len(counts)),
                         include_stages=False)
    if not result.ok:
        return {"file": name, "status": "rejected", "reason": result.error}
    wrong = [q.number for q, count, picks in zip(result.questions, counts, expected)
             if len(q.fills) != count or q.selected != picks]
    return {"file": name, "status": "misread" if wrong else "exact", "check_questions": wrong,
            "review_flags": [q.number for q in result.questions if q.review_reason]}


def evaluate(manifest, directory):
    with manifest.open(encoding="utf-8-sig", newline="") as handle:
        rows = list(csv.DictReader(handle))
    if not rows or len(set(r["file"] for r in rows)) != len(rows):
        raise ValueError("Provide one row per distinct photo.")
    results = [check(row, directory) for row in rows]
    return {"summary": dict(Counter(row["status"] for row in results)), "photos": results}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("manifest", type=Path)
    parser.add_argument("photos", type=Path)
    args = parser.parse_args()
    print(json.dumps(evaluate(args.manifest, args.photos), indent=2))
