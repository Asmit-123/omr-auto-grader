"""Printed tables with display-like fine stripes, labels and interior letters."""
import cv2
import numpy as np
import pytest

from omr_grader.engine import OMRConfig, _locate_grids, grade_image, read_marked_key


def screen_form(period=2.7):
    image = np.full((1100, 1100, 3), 255, np.uint8)
    answers = [[i % 4] if i not in (10, 14) else [] for i in range(20)]
    answers[6] = [1, 2]
    for panel in range(2):
        x = 70 + panel * 530
        cv2.rectangle(image, (x, 110), (x + 440, 910), (70,) * 3, 2)
        cv2.line(image, (x, 170), (x + 440, 170), (70,) * 3, 2)
        cv2.line(image, (x + 90, 170), (x + 90, 910), (70,) * 3, 2)
        for row in range(10):
            n, y = panel * 10 + row, 210 + row * 70
            cv2.putText(image, str(n + 1), (x + 20, y + 7), 0, .6, (80,) * 3, 2)
            for option in range(4):
                cx = x + 145 + option * 80
                cv2.circle(image, (cx, y), 22, (75,) * 3,
                           -1 if option in answers[n] else 2, cv2.LINE_AA)
                if option not in answers[n]:
                    cv2.putText(image, "ABCD"[option], (cx - 7, y + 7),
                                0, .55, (120,) * 3, 1, cv2.LINE_AA)
    stripes = 65 * np.sin(np.arange(image.shape[1]) * 2 * np.pi / period)
    image = np.clip(image.astype(float) + stripes[None, :, None], 0, 255).astype(np.uint8)
    return image, answers


@pytest.mark.parametrize("period", [2.2, 2.7, 3.3, 4.3])
def test_screen_pattern_recovery_preserves_every_mark_and_score(period):
    image, answers = screen_form(period)
    original = image.copy()
    for key in ([0] * 20, [3] * 20):
        result = grade_image(image, OMRConfig(auto_detect=True, answer_key=key,
                                             marks_wrong=.25), include_stages=False)
        assert result.ok, result.error
        assert result.grid_sizes == [10, 10]
        assert result.option_counts == [4] * 20
        assert [q.detected for q in result.questions] == answers
        assert result.marks == max(0, sum(1 if a == [k] else -.25 if a else 0
                                         for a, k in zip(answers, key)))
    assert np.array_equal(image, original)


def test_noise_recovery_is_used_and_teacher_blanks_stay_unresolved():
    image, answers = screen_form()
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    assert not _locate_grids(gray, recover_noise=False)[1]
    teacher = read_marked_key(image)
    assert teacher.grid_sizes == [10, 10]
    assert teacher.counts == [4] * 20
    assert teacher.answers == [a[0] if len(a) == 1 else None for a in answers]


@pytest.mark.parametrize("damage", ["cropped", "lost_option", "wrong_layout"])
def test_noise_recovery_cannot_bypass_layout_or_missing_bubbles(damage):
    image, _ = screen_form()
    counts = [4] * 20
    if damage == "cropped":
        image = image[250:]
    elif damage == "lost_option":
        cv2.circle(image, (215, 420), 29, (255,) * 3, -1)
    else:
        counts[3] = 3
    result = grade_image(image, OMRConfig(auto_detect=True, answer_key=[0] * 20,
                                         expected_counts=counts, expected_grids=[10, 10]),
                         include_stages=False)
    assert not result.ok
    assert not result.questions
