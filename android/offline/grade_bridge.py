"""Offline entry point. Imported in a dedicated WebView worker, never a server."""
import json
import math
from pathlib import Path

import cv2
import numpy as np

from engine import OMRConfig, grade_image, parse_answer_key, read_marked_key


def run_job(payload):
    data = json.loads(payload)
    pixels = np.fromfile('/tmp/sheet.rgba', dtype=np.uint8)
    image = cv2.cvtColor(pixels.reshape(data["height"], data["width"], 4), cv2.COLOR_RGBA2BGR)
    del pixels
    if data["mode"] == "teacher":
        key = read_marked_key(image)
        return dict(answers=key.answers, counts=key.counts, grids=key.grid_sizes)

    answers = parse_answer_key(data["key"], None)
    correct, penalty = float(data["points"]), float(data["penalty"])
    if not (math.isfinite(correct) and math.isfinite(penalty) and 0 < correct <= 100 and 0 <= penalty <= 100):
        raise ValueError("Choose marks above zero and a non-negative penalty, both up to 100.")
    layout = data.get("layout") or {}
    cfg = OMRConfig(auto_detect=True, answer_key=answers,
                    expected_counts=layout.get("counts"), expected_grids=layout.get("grids"),
                    marks_correct=correct, marks_wrong=penalty, ink_level=int(data["ink"]))
    reviews = {int(n): picks for n, picks in data["reviews"].items()}
    result = grade_image(image, cfg, reviews=reviews, include_stages=False)
    if not result.ok:
        raise ValueError(result.error)
    cv2.cvtColor(result.annotated, cv2.COLOR_BGR2RGBA).tofile("/tmp/feedback.rgba")
    return dict(score=result.marks, total=result.total_marks, percent=result.percentage,
                grade=result.grade, correct=result.correct, wrong=result.wrong,
                blank=result.skipped, multiple=result.multiple, grids=result.grid_sizes,
                rows=[dict(number=q.number, count=len(q.fills), detected=q.detected,
                           selected=q.selected, answer=q.correct, status=q.status, marks=q.marks,
                           review=q.review_reason, confirmed=q.reviewed, outline=q.photo_outline) for q in result.questions])


def response(payload):
    try:
        return json.dumps(run_job(payload))
    except ValueError as error:
        return json.dumps({"error": str(error)})
    except cv2.error:
        return json.dumps({"error": "Unable to read this photo. Try a clearer image."})
    finally:
        Path("/tmp/sheet.rgba").unlink(missing_ok=True)
