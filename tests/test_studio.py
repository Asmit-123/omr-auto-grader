"""End to end checks for the shared, key-independent Studio reader."""
import cv2
import numpy as np
import pytest

from omr_grader.camera.studio_engine import scan
from omr_grader.engine import grade_image, OMRConfig


def registration_sheet():
    page = np.full((1980, 1400, 3), 255, np.uint8)
    for x, y, d in [(50, 50, 29), (1350, 50, 15), (1350, 1930, 15), (50, 1930, 15)]:
        cv2.rectangle(page, (x-d, y-d), (x+d, y+d), (0,)*3, -1)
    for i, digit in enumerate([0, 1, 2, 3]):
        for j in range(10):
            cv2.circle(page, (740+42*j, 180+48*i), 13, (0,)*3, -1 if j == digit else 2)
    cv2.rectangle(page, (180, 570), (1180, 1770), (0,)*3, 3)
    for i in range(10):
        for j in range(4):
            cv2.circle(page, (305+250*j, 630+120*i), 18, (0,)*3, -1 if j == i%4 else 3)
    return page


@pytest.mark.parametrize("turns", range(4))
def test_registration_roll_and_read_order(turns):
    page = np.ascontiguousarray(np.rot90(registration_sheet(), turns))
    result = scan(page, dict(count=10, digits=4))
    assert result["aligned"] and result["roll"] == "0123"
    assert [r["picks"] for r in result["rows"]] == [[i%4] for i in range(10)]
    assert all(r["confidence"] == "Clear" and len(r["centres"]) == 4 for r in result["rows"])


def test_ambiguous_roll_is_not_guessed():
    sheet = registration_sheet()
    cv2.circle(sheet, (740+42*3, 180), 13, (0,)*3, -1)
    assert not scan(sheet, dict(count=10, digits=4))["roll"]


def test_calibration_and_wrong_counts():
    image = registration_sheet()
    corners = [[.09,.25],[.91,.25],[.91,.94],[.09,.94]]
    result = scan(image, dict(count=10, corners=corners))
    assert result["grids"] == [10]
    for job in (dict(count=9), dict(count=10, corners=corners[::-1]), dict(count=201)):
        with pytest.raises(ValueError):
            scan(image, job)


def test_blurred_outlines_do_not_become_false_double_marks():
    from benchmarks.independent import create_form, photograph
    page, counts, *_ = create_form(7256, bordered=False)
    image = photograph(page, 7357, "difficult")
    result = grade_image(image, OMRConfig(auto_detect=True, answer_key=[0]*len(counts)),
                         include_stages=False, feedback=False)
    assert not result.ok and "interiors" in result.error
    from omr_grader.engine import read_marked_key
    with pytest.raises(ValueError, match="interiors"):
        read_marked_key(image)


def test_feedback_free_projection_matches_classic():
    page = registration_sheet()[505:-85, 75:-75]
    cfg = OMRConfig(auto_detect=True, answer_key=[1]*10)
    full = grade_image(page, cfg, include_stages=False)
    fast = grade_image(page, cfg, include_stages=False, feedback=False)
    assert full.ok and fast.ok and fast.annotated is None and full.annotated is not None
    assert fast.marks == full.marks and fast.questions == full.questions


def test_shadow_glare_and_erasure_review():
    from omr_grader.camera.studio_engine import _lighting, _read_roll
    white = np.full((240, 240), 255, np.uint8)
    assert not _lighting(white)[0].any()
    white[:200] = 165
    glare, shadow = _lighting(white)
    assert glare[-1].all() and shadow
    page = registration_sheet()
    page[:480] = (page[:480]*.56).astype(np.uint8)
    assert _read_roll(page, 4) == "0123"
    cv2.circle(page, (555, 630), 14, (207,)*3, -1)
    result = scan(page, dict(count=10, digits=4))
    assert result["rows"][0]["reason"]
    assert result["rows"][0]["picks"] == [0]


def test_confidence_does_not_depend_on_key():
    page = registration_sheet()[505:-85, 75:-75]
    results = [grade_image(page, OMRConfig(auto_detect=True, answer_key=[i]*10)) for i in [0, 1]]
    assert all(r.ok for r in results)
    assert [[q.detected, q.margin, q.confidence] for q in results[0].questions] == [
        [q.detected, q.margin, q.confidence] for q in results[1].questions]
