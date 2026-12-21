"""End-to-end checks of multi-column grading, printing, and exports."""
import io
import zipfile

import cv2
import numpy as np
import pandas as pd
import pytest

from omr_grader.engine import OMRConfig, grade_image, read_marked_key
from omr_grader.service import batch_report, batch_zip, grade_bytes, unique_names
from omr_grader.sheet import fill_sheet, make_sheet
from test_engine import phone_photo, random_answers, variable_grid


@pytest.mark.parametrize("q,c", [(31, 3), (60, 4), (100, 5), (150, 4), (200, 10)])
def test_long_sheet(q, c):
    key = random_answers(q, c, q)
    picks = [[i] for i in key]
    picks[0] = []
    picks[-1] = [0, 1]
    sheet = fill_sheet(make_sheet(q, c), q, c, picks)
    photo = phone_photo(sheet, seed=q, angle=-7)
    result = grade_image(photo, OMRConfig(auto_detect=True, answer_key=key))
    assert result.ok, result.error
    assert [r.selected for r in result.questions] == picks
    assert len(result.grid_sizes) > 1
    assert sum(result.grid_sizes) == q
    assert result.correct == q - 2
    assert result.grade_box_found


@pytest.mark.parametrize("q", [8, 100, 200])
def test_print_mixed(q):
    counts = [2 + i % 4 for i in range(q)]
    key = [n - 1 for n in counts]
    cfg = OMRConfig(questions=q, choices=5, answer_key=key, expected_counts=counts)
    sheet = make_sheet(q, 5, option_counts=counts)
    photo = fill_sheet(sheet, q, 5, [[k] for k in key])
    result = grade_image(photo, cfg)
    assert result.ok, result.error
    assert result.correct == q
    assert result.option_counts == counts
    cfg.expected_counts = [5] * q
    rejected = grade_image(photo, cfg)
    assert not rejected.ok


def test_stacked_grids():
    upper = variable_grid([3, 4, 3], [[1], [3], [2]])
    lower = variable_grid([4, 2, 4], [[0], [1], [1]])
    result = grade_image(np.vstack([upper, lower]), OMRConfig(auto_detect=True, answer_key=[1, 3, 2, 0, 1, 1]))
    assert result.ok and result.grid_sizes == [3, 3] and result.correct == 6


def test_manual_blank_rectangle():
    image = np.full((600, 500, 3), 255, np.uint8)
    cv2.rectangle(image, (50, 50), (450, 550), (0, 0, 0), 4)
    assert not grade_image(image, OMRConfig()).ok


def test_batch_archives_and_duplicate_names():
    names = unique_names(["a.jpg", "A.png", "a.jpg", "a (2).png"])
    assert len(set(n.casefold().split(".")[0] for n in names)) == 4
    cfg = OMRConfig(auto_detect=True, answer_key=[0, 1, 2])
    good = grade_image(variable_grid([3] * 3, [[0], [1], [2]]), cfg)
    other = grade_image(variable_grid([4] * 3, [[0], [1], [2]]), cfg)
    bad = grade_bytes(b"not a photo", cfg)
    report = batch_report(zip(names, [good, good, other, bad]))
    assert report.table["Needs review"].tolist() == [False, False, True, True]
    with zipfile.ZipFile(io.BytesIO(report.archive)) as z:
        assert z.testzip() is None
        assert len(z.namelist()) == 8
        assert pd.read_csv(z.open("questions/a.csv"))["Options"].tolist() == [3, 3, 3]
        assert len(pd.read_csv(z.open("results.csv"))) == 4
        analysis = pd.read_csv(z.open("question_analysis.csv"))
        assert analysis["Responses"].tolist() == [3, 3, 3]
        assert analysis["Correct %"].tolist() == [100, 100, 100]
    with zipfile.ZipFile(io.BytesIO(batch_zip([("a.jpg", good), ("a.png", good)]))) as z:
        assert len(set(z.namelist())) == 6


def test_review_updates_score_and_exports():
    cfg = OMRConfig(auto_detect=True, answer_key=[0, 1, 2], marks_wrong=.5)
    image = variable_grid([3] * 3, [[0], [], [0, 1]])
    original = grade_image(image, cfg)
    changed = grade_image(image, cfg, reviews={2: [1], 3: []})
    assert original.marks == .5 and changed.marks == 2
    assert not np.array_equal(original.annotated, changed.annotated)
    assert changed.questions[1].detected == []
    assert changed.questions[1].selected == [1]
    report = batch_report([("first.jpg", original), ("second.jpg", changed)])
    assert report.table["Needs review"].tolist() == [True, False]
    with zipfile.ZipFile(io.BytesIO(report.archive)) as z:
        table = pd.read_csv(z.open("questions/second.csv"))
        assert table["Detected"].tolist() == ["A", "-", "A, B"]
        assert table["Marked"].tolist() == ["A", "B", "-"]
    with pytest.raises(ValueError):
        grade_image(image, cfg, reviews={3: [3]})


def test_unresolved_master_rows_and_layout_check():
    master = read_marked_key(variable_grid([3, 4, 3], [[0], [], [0, 1]]))
    assert master.answers == [0, None, None]
    assert master.counts == [3, 4, 3]
    cfg = OMRConfig(auto_detect=True, answer_key=[0, 0, 0],
                    expected_counts=master.counts, expected_grids=master.grid_sizes)
    assert not grade_image(variable_grid([3, 3, 3], [[0], [0], [0]]), cfg).ok
    assert grade_image(variable_grid([3, 4, 3], [[0], [0], [0]]), cfg).ok


def test_long_marked_key():
    key = random_answers(200, 5, 91)
    sheet = fill_sheet(make_sheet(200, 5), 200, 5, [[a] for a in key])
    master = read_marked_key(phone_photo(sheet, seed=15))
    assert master.answers == key
    assert master.grid_sizes == [50] * 4


@pytest.mark.parametrize("seed", [179, 185, 241, 275, 1353])
def test_boundary_mark_regressions(seed):
    from benchmarks.evaluate import evaluate
    result = evaluate(seed, "difficult")
    assert result["status"] == "exact", result


def test_faint_pencil_and_uncertain_master():
    key = random_answers(60, 4, 7)
    sheet = fill_sheet(make_sheet(60, 4), 60, 4, [[a] for a in key], darkness=125)
    photo = phone_photo(sheet, seed=5)
    result = grade_image(photo, OMRConfig(auto_detect=True, answer_key=key))
    assert result.correct == 60
    assert all(q.review_reason for q in result.questions)
    assert read_marked_key(photo).answers == [None] * 60


@pytest.mark.parametrize("choices", [2, 4, 10])
def test_single_question_custom(choices):
    img = fill_sheet(make_sheet(1, choices), 1, choices, [[1]])
    result = grade_image(img, OMRConfig(questions=1, choices=choices, answer_key=[1]))
    assert result.correct == 1


@pytest.mark.parametrize("seed", [20770, 20946, 21279, 21311, 22026, 23375])
def test_distorted_column_boundaries(seed):
    from benchmarks.evaluate import evaluate
    assert evaluate(seed, "normal", True, 20000)["status"] == "exact"


@pytest.mark.parametrize("seed", [30786, 32932, 33187, 33506, 33508, 33521, 33542, 33555, 33572, 33585, 33592])
def test_missing_bubble_recovery(seed):
    from benchmarks.evaluate import evaluate
    assert evaluate(seed, "difficult", True, 30000)["status"] == "exact"


def test_centred_rows():
    image = np.full((500, 600, 3), 255, np.uint8)
    cv2.rectangle(image, (60, 50), (540, 450), (0, 0, 0), 3)
    counts = [2, 6, 4, 5, 3]
    for r, n in enumerate(counts):
        for i in range(n):
            x = 300 + (2*i - n + 1)*35
            cv2.circle(image, (x, 90 + 80*r), 19, (0, 0, 0), -1 if i == n-1 else 2)
    result = grade_image(image, OMRConfig(auto_detect=True, answer_key=[n-1 for n in counts]))
    assert result.ok and result.correct == 5 and result.option_counts == counts


@pytest.mark.parametrize("bordered", [True, False])
def test_classroom_example(bordered):
    from omr_grader.demo import classroom_example
    from omr_grader.service import decode_image
    with zipfile.ZipFile(io.BytesIO(classroom_example(bordered=bordered))) as archive:
        master = read_marked_key(decode_image(archive.read("teacher.png")))
        cfg = OMRConfig(auto_detect=True, answer_key=master.answers,
                        expected_counts=master.counts, expected_grids=master.grid_sizes)
        results = [grade_bytes(archive.read(f"students/{n}.png"), cfg) for n in "ABC"]
        assert [r.marks for r in results] == [100, 80, 60]
        assert results[1].skipped == results[1].multiple == 1


@pytest.mark.parametrize("seed,level", [(652, "difficult"), (1798, "difficult"), (3062, "scan"),
                                        (3914, "scan"), (5279, "scan"), (7312, "difficult"),
                                        (8608, "difficult"), (8815, "difficult")])
def test_thick_outlines_on_small_photo(seed, level):
    from benchmarks.independent import evaluate_external
    assert evaluate_external(seed, level)["status"] == "exact"


def test_compact_batch_matches_single():
    cfg = OMRConfig(auto_detect=True, answer_key=[0, 1, 2])
    image = variable_grid([3] * 3, [[0], [1], [2]])
    bulk = grade_image(image, cfg, include_stages=False)
    full = grade_image(image, cfg)
    assert bulk.questions == full.questions
    assert bulk.stages == {} and bulk.warped is None
    assert np.array_equal(bulk.annotated, full.annotated)
    report = batch_report([("student.png", bulk)], compact=True)
    with zipfile.ZipFile(io.BytesIO(report.archive)) as archive:
        photo = archive.read("graded/student_graded.jpg")
        assert cv2.imdecode(np.frombuffer(photo, np.uint8), cv2.IMREAD_COLOR).shape == image.shape
    invalid = grade_image(image, OMRConfig(auto_detect=True, answer_key=[]), include_stages=False)
    assert not invalid.ok and not invalid.stages


@pytest.mark.parametrize("seed", [120491, 120537, 120855, 120877, 120977, 121091, 121105, 121789, 122291])
def test_partial_teacher_sheet_must_not_be_used(seed):
    from benchmarks.reference import compare
    result = compare(seed, "difficult")
    assert result["status"] == "rejected" and result["stage"] == "reference"


def test_unreadable_sibling_panel():
    form = variable_grid([3, 4, 3], [[0], [1], [2]])
    damaged = form.copy()
    damaged[60:-60, 70:-70] = 255
    photo = np.hstack([form, damaged])
    with pytest.raises(ValueError, match="Part of the teacher sheet"):
        read_marked_key(photo)
    result = grade_image(photo, OMRConfig(auto_detect=True, answer_key=[0, 1, 2]))
    assert not result.ok and not result.questions


@pytest.mark.parametrize("seed,level", [
    (14190, "normal"), (14532, "normal"),
    (13756, "difficult"), (14038, "difficult"),
])
def test_nested_frame_edges(seed, level):
    # Independent forms with one to four panels and competing border contours.
    from benchmarks.independent import evaluate_external

    outcome = evaluate_external(seed, level)
    assert outcome["status"] == "exact", outcome


def test_review_outline_tracks_bubbles_across_panels():
    from omr_grader.sheet import _panels

    counts = [i % 5 + 2 for i in range(200)]
    photo = make_sheet(200, 6, option_counts=counts)
    height, width = photo.shape[:2]
    result = grade_image(photo, OMRConfig(auto_detect=True, answer_key=[0]*200), include_stages=False)
    assert result.ok
    for start, end, x, y, dx, dy, _ in _panels(200, 6, width, height):
        for index in range(start, end):
            box = np.float32(result.questions[index].photo_outline) * np.float32([width, height])
            assert box.shape == (4, 2)
            cy = y + (index - start + .5)*dy
            for option in range(counts[index]):
                cx = x + (option + .5)*dx
                assert cv2.pointPolygonTest(box, (cx, cy), False) >= 0
            assert cv2.pointPolygonTest(box, (x + .5*dx, cy + dy), False) < 0


@pytest.mark.parametrize("columns,rows,choices,split", [(2, 10, 4, 5), (3, 8, 5, 4), (2, 12, 3, 4), (2, 9, 6, 3)])
def test_divided_columns_with_form_fields(columns, rows, choices, split):
    # Generate a numbered-column layout independently of the print template.
    # A horizontal rule midway through a column must not change reading order.
    width, step = choices * 50, 48
    sheet = np.full((rows * step + 370, columns * (width + 90) + 60, 3), 255, np.uint8)
    blue = (138, 88, 31)
    for x, y in [(40, 30), (sheet.shape[1] - 260, 30), (40, sheet.shape[0] - 100)]:
        cv2.rectangle(sheet, (x, y), (x + 220, y + 70), blue, 2)
    for i in range(4):
        # Booklet selector with room for a label above the bubbles.
        cv2.circle(sheet, (sheet.shape[1] - 230 + 50*i, 79), 13, blue, 2)
    for x in (63, 85):
        cv2.circle(sheet, (x, 60), 7, blue, 2)
    answers, counts = [], []
    for col in range(columns):
        left, top = 90 + col * (width + 90), 180
        cv2.rectangle(sheet, (left - 50, top - 40), (left + width, top + rows*step), blue, 3)
        cv2.line(sheet, (left, top - 40), (left, top + rows*step), blue, 2)
        for r in range(rows):
            y = top + r*step
            if r % split == 0:
                cv2.line(sheet, (left - 50, y), (left + width, y), blue, 2)
            n = choices if choices != 6 else choices - (r % 3)
            counts.append(n)
            pick = (r + col) % n
            answers.append(pick)
            for j in range(n):
                cv2.circle(sheet, (left + 25 + 50*j, y + step//2), 15, blue, -1 if j == pick else 2)
    cfg = OMRConfig(questions=len(answers), choices=choices, answer_key=answers,
                    expected_counts=counts if len(set(counts)) > 1 else None)
    result = grade_image(sheet, cfg)
    assert result.ok, result.error
    assert result.option_counts == counts
    assert result.grid_sizes == [rows] * columns
    assert [q.detected for q in result.questions] == [[a] for a in answers]
    assert read_marked_key(sheet).answers == answers
