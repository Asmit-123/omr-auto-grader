"""Borderless layouts, generated independently and through the print workflow."""
import cv2
import numpy as np
import pytest

from benchmarks.independent import evaluate_external
from omr_grader.engine import OMRConfig, grade_image, read_marked_key
from omr_grader.sheet import fill_sheet, make_sheet


def unframed(counts, answers, centred=False):
    image = np.full((80 + 46 * len(counts), 100 + 54 * max(counts), 3), 255, np.uint8)
    for i, count in enumerate(counts):
        x = 77 + (27 * (max(counts) - count) if centred else 0)
        for j in range(count):
            cv2.circle(image, (x + 54*j, 63 + 46*i), 14, (25, 25, 25),
                       -1 if j in answers[i] else 2)
    return image


@pytest.mark.parametrize("centred", [False, True])
def test_borderless_teacher_student_and_review(centred):
    counts = [2, 4, 6, 3, 5, 4]
    key = [n - 1 for n in counts]
    answers = [[n] for n in key]
    teacher = read_marked_key(unframed(counts, answers, centred))
    assert teacher.counts == counts and teacher.answers == key
    answers[1], answers[3] = [], [0, 1]
    cfg = OMRConfig(auto_detect=True, answer_key=key, expected_counts=teacher.counts,
                    expected_grids=teacher.grid_sizes)
    sheet = unframed(counts, answers, centred)
    result = grade_image(sheet, cfg, reviews={2: [3]})
    assert result.ok, result.error
    assert (result.correct, result.multiple) == (5, 1)
    assert [q.detected for q in result.questions] == answers
    for i, q in enumerate(result.questions):
        outline = np.float32(q.photo_outline) * np.float32(sheet.shape[1::-1])
        x = 77 + (27 * (max(counts) - counts[i]) if centred else 0)
        assert cv2.pointPolygonTest(outline, (x, 63 + i*46), False) >= 0
    assert not grade_image(sheet[:-80], cfg).ok


@pytest.mark.parametrize("questions,choices", [(3, 4), (10, 2), (20, 4), (30, 6),
                                                (60, 4), (100, 5), (200, 10)])
def test_borderless_print(questions, choices):
    counts = [2 + i % (choices-1) for i in range(questions)]
    key = [n - 1 for n in counts]
    sheet = make_sheet(questions, choices, option_counts=counts, bordered=False)
    filled = fill_sheet(sheet, questions, choices, [[k] for k in key])
    cfg = OMRConfig(questions=questions, choices=choices, expected_counts=counts, answer_key=key)
    result = grade_image(filled, cfg)
    assert result.ok, result.error
    assert result.correct == questions and result.option_counts == counts
    assert read_marked_key(filled).answers == key


@pytest.mark.parametrize("seed,level", [(0, "scan"), (1, "scan"), (2, "normal"), (5, "normal")])
def test_independent_borderless_layouts(seed, level):
    outcome = evaluate_external(seed, level, bordered=False)
    assert outcome["status"] == "exact", outcome


def test_difficult_double_mark_is_never_scored_as_single():
    outcome = evaluate_external(41, "difficult", bordered=False)
    assert outcome["status"] in {"exact", "rejected"}, outcome


def test_no_partial_grading_of_broken_rows():
    cfg = OMRConfig(auto_detect=True, answer_key=[1]*8)
    for col in (0, 2):
        sheet = unframed([5]*8, [[1]]*8)
        cv2.circle(sheet, (77 + 54*col, 63 + 3*46), 20, (255, 255, 255), -1)
        assert not grade_image(sheet, cfg).ok


def test_isolated_bubbles_are_not_an_exam():
    image = unframed([4, 4], [[], []])
    assert not grade_image(image, OMRConfig(auto_detect=True, answer_key=[0, 1])).ok
    with pytest.raises(ValueError):
        read_marked_key(image)
