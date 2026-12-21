"""Borderless layouts, generated independently and through the print workflow."""
import cv2
import numpy as np
import pytest

from benchmarks.evaluate import photograph
from benchmarks.independent import create_form, evaluate_external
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


# Previously rejected photos. Keep the answers independent
# of the estimator, including blank rows and multiple marks.
@pytest.mark.parametrize("seed,level", [
    (48, "normal"), (51, "normal"),
    *((seed, "difficult") for seed in (1, 4, 14, 20, 22, 26, 27, 37, 42, 44, 48, 49, 51, 56, 57)),
    *((seed, "normal") for seed in (801, 818, 853)),
    *((seed, "difficult") for seed in (805, 830, 843, 844, 1610, 1611, 1632, 1658)),
])
def test_borderless_recovery(seed, level):
    sheet, counts, answers, key, columns, *_ = create_form(seed, bordered=False)
    image = photograph(sheet, seed + 101, level)
    cfg = OMRConfig(auto_detect=True, answer_key=key, marks_wrong=.25)
    result = grade_image(image, cfg)
    assert result.ok, result.error
    assert result.grid_sizes == [len(counts) // columns] * columns
    assert result.option_counts == counts
    assert [q.detected for q in result.questions] == answers
    expected = sum(1 if picks == [answer] else -.25 if picks else 0
                   for picks, answer in zip(answers, key))
    assert result.marks == max(0, expected)
    assert all(q.photo_outline for q in result.questions)
    marked = read_marked_key(image)
    assert marked.counts == counts
    assert marked.grid_sizes == result.grid_sizes
    assert all(value is None or [value] == picks for value, picks in zip(marked.answers, answers))


@pytest.mark.parametrize("seed,trim", [(51, 18), (801, 0), (1635, 0)])
def test_clipped_bubbles_still_rejected(seed, trim):
    sheet, _, _, key, *_ = create_form(seed, bordered=False)
    image = photograph(sheet, seed + 101, "difficult")
    if trim:
        image = image[:, :-trim]
    result = grade_image(image, OMRConfig(auto_detect=True, answer_key=key))
    assert not result.ok and not result.questions
    with pytest.raises(ValueError):
        read_marked_key(image)


@pytest.mark.parametrize("conflict", ["single", "shifted", "shortened", "late_conflict", "strict_single"])
def test_recovery_requires_agreement(monkeypatch, conflict):
    import omr_grader.engine as engine

    page = cv2.cvtColor(unframed([4]*5, [[0]]*5), cv2.COLOR_BGR2GRAY)
    first = engine._borderless_grids(page, [])
    assert first
    second = engine._borderless_grids(page, [])
    if conflict in ("shifted", "late_conflict"):
        second[0].quad[:, 0] += 15
    elif conflict == "shortened":
        second[0].rows[0].pop()
    else:
        second = []
    if conflict == "late_conflict":
        # The original pass and one extra contrast agree. A subsequent
        # disagreement must still veto the recovered layout.
        attempts = iter([[]]*5 + [engine._borderless_grids(page, []), second])
    elif conflict == "strict_single":
        first = []
        attempts = iter([[]]*9 + [engine._borderless_grids(page, [])])
    else:
        attempts = iter([second])
    monkeypatch.setattr(engine, "_borderless_grids", lambda *args, **kw: next(attempts, []))
    assert not engine._recover_panels(page, first)


def pen_sheet(missing=False):
    image = np.full((470, 850, 3), 225, np.uint8)
    pen = (94, 36, 42)
    for n in range(10):
        i = n % 5
        for j in range(4):
            if missing and (n, j) == (2, 3):
                continue
            x = 120 + 360*(n//5) + 3*i + (0, 36, 89, 132)[j]
            y = (89, 134, 208, 262, 319)[i] - i*j
            axes = (10 + (n+j)%3, 9 + (2*n+j)%3)
            cv2.ellipse(image, (x, y), axes, 12, 0, 360, pen, 2)
            if j != 1:
                continue
            if n == 5:
                for sign in (-1, 1):
                    cv2.line(image, (x-10, y-sign*16), (x+10, y+sign*16), pen, 2)
            elif n == 6:
                cv2.ellipse(image, (x, y), axes, 0, 0, 180, pen, -1)
            elif n == 8:
                cv2.circle(image, (x, y), 3, pen, -1)
            elif n != 3:
                cv2.ellipse(image, (x, y), axes, 12, 0, 360, pen, -1)
    return image


@pytest.mark.parametrize("missing", [False, True])
def test_unsupported_pen_grid_cannot_be_used_as_student_or_key(missing):
    image = pen_sheet(missing)
    for auto in [True, False]:
        cfg = OMRConfig(auto_detect=auto, questions=10, choices=4, answer_key=[1]*10)
        result = grade_image(image, cfg, include_stages=False)
        assert not result.ok and not result.questions
        assert "printed" in result.error
    with pytest.raises(ValueError, match="printed"):
        read_marked_key(image)


@pytest.mark.parametrize("style,seed", [
    ("plain", 6), ("numbered", 13), ("tilt", 15), ("drift", 6),
    ("gaps", 2), ("shadow", 15), ("combined", 2), ("wide", 9),
])
def test_irregular_pen_grid_cannot_pass_as_printed(style, seed):
    from benchmarks.freehand import evaluate
    assert evaluate(seed, style) == "rejected"


def test_wrong_key_still_shows_printed_row_positions():
    image = unframed([4]*10, [[1]]*10)
    cfg = OMRConfig(auto_detect=True, answer_key=[1]*9)
    result = grade_image(image, cfg, include_stages=False)
    assert not result.ok
    assert result.grid_sizes == [10]
    assert list(map(len, result.detected_centres)) == [4]*10
    assert np.allclose(result.detected_centres[5][0], [77, 293], atol=2)
