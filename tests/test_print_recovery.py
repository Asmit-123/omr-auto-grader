"""Regression cases for the second-pass printed sheet reader."""
import cv2
import numpy as np
import pytest

from benchmarks.independent import create_form, photograph
from omr_grader.engine import OMRConfig, grade_image


def sample(seed):
    image, counts, answers, _, columns, *_ = create_form(seed, bordered=bool(seed % 2))
    if seed % 3:
        image = photograph(image, seed + 101, ("scan", "normal", "difficult")[seed % 3])
    return image, counts, answers, columns


@pytest.mark.parametrize("seed", [131, 161, 884, 1296, 1595, 3923, 5657, 7367, 7505, 7991, 9427, 40774, 42341])
def test_recovery_independent_of_correct_answers(seed):
    image, counts, answers, columns = sample(seed)
    for key in ([0] * len(counts), [n - 1 for n in counts]):
        cfg = OMRConfig(auto_detect=True, answer_key=key, marks_wrong=.25)
        result = grade_image(image, cfg, include_stages=False, feedback=False)
        assert result.ok, result.error
        assert result.grid_sizes == [len(counts) // columns] * columns
        assert result.option_counts == counts
        assert [q.detected for q in result.questions] == answers
        assert [q.selected for q in result.questions] == answers
        assert result.marks == max(0, sum(1 if a == [k] else -.25 if a else 0
                                          for a, k in zip(answers, key)))
        for row in result.questions:
            assert len(row.photo_centres) == len(row.fills)
            assert np.all((np.array(row.photo_centres) > 0) & (np.array(row.photo_centres) < 1))


@pytest.mark.parametrize("seed", [266, 929, 4268, 7256, 8057])
def test_recovery_cannot_authorize_partial_or_bleeding_sheets(seed):
    image, counts, _, _ = sample(seed)
    cfg = OMRConfig(auto_detect=True, answer_key=[0] * len(counts))
    result = grade_image(image, cfg, include_stages=False)
    assert not result.ok and not result.questions


def test_recovery_preserves_layout_lock_and_feedback():
    image, counts, answers, columns = sample(131)
    key = [0] * len(counts)
    cfg = OMRConfig(auto_detect=True, answer_key=key, expected_counts=counts,
                    expected_grids=[len(counts) // columns] * columns)
    output = grade_image(image, cfg)
    assert output.ok and output.annotated.shape == image.shape
    assert [q.detected for q in output.questions] == answers
    wrong = [*counts]
    wrong[0] = 2 if counts[0] != 2 else 3
    cfg.expected_counts = wrong
    assert not grade_image(image, cfg, include_stages=False).ok
    cfg.expected_counts = counts
    cfg.expected_grids = [len(counts)]
    assert not grade_image(image, cfg, include_stages=False).ok


def test_uneven_scan_must_not_guess_missing_first_option():
    from omr_grader.engine import read_marked_key
    image, _, _, _ = sample(40774)
    with pytest.raises(ValueError):
        read_marked_key(image)


@pytest.mark.parametrize("seed,style", [(14, "plain"), (4, "tilt"), (1012, "numbered"),
                                        (1067, "gaps"), (1001, "drift")])
def test_irregular_loops_do_not_use_recovery(seed, style):
    from benchmarks.freehand import evaluate
    assert evaluate(seed, style) == "rejected"


def test_camera_visibility_is_independent_of_grade():
    from benchmarks.rejections import visibility
    assert visibility(131) == "visible"
    assert visibility(266) == "centre clipped"
    assert visibility(284) == "outline clipped"
