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
    if data["mode"] == "studio":
        from studio_engine import scan
        return scan(image, data)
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
    region = data.get("region")
    height, width = image.shape[:2]
    x, y, right, bottom = 0, 0, width, height
    if region is not None:
        if not (isinstance(region, list) and len(region) == 4 and all(type(i) is int for i in region)):
            raise ValueError("Invalid answer area.")
        x, y, right, bottom = region
        if not (0 <= x < right <= width and 0 <= y < bottom <= height
                and min(right-x, bottom-y) >= 64):
            raise ValueError("Select a larger answer area.")
    result = grade_image(image[y:bottom, x:right], cfg, reviews=reviews, include_stages=False)
    if not result.ok:
        return dict(error=result.error, keyLength=len(answers), grids=result.grid_sizes,
                    markers=[[[x+cx, y+cy] for cx, cy in row] for row in result.detected_centres])
    if region is not None:
        # Keep stored photos, review outlines and duplicate checks in full-page coordinates.
        for q in result.questions:
            if q.photo_outline:
                q.photo_outline = [[(x+u*(right-x))/width, (y+v*(bottom-y))/height]
                                   for u, v in q.photo_outline]
        image[y:bottom, x:right] = result.annotated
    cv2.cvtColor(image if region else result.annotated, cv2.COLOR_BGR2RGBA).tofile("/tmp/feedback.rgba")
    return dict(region=region, score=result.marks, total=result.total_marks, percent=result.percentage,
                grade=result.grade, correct=result.correct, wrong=result.wrong,
                blank=result.skipped, multiple=result.multiple, grids=result.grid_sizes,
                rows=[dict(number=q.number, count=len(q.fills), detected=q.detected,
                           selected=q.selected, answer=q.correct, status=q.status, marks=q.marks,
                           confidence=q.confidence, margin=q.margin, review=q.review_reason, confirmed=q.reviewed, outline=q.photo_outline) for q in result.questions])


def response(payload):
    try:
        return json.dumps(run_job(payload))
    except ValueError as error:
        return json.dumps({"error": str(error)})
    except cv2.error:
        return json.dumps({"error": "Unable to read this photo. Try a clearer image."})
    finally:
        Path("/tmp/sheet.rgba").unlink(missing_ok=True)
