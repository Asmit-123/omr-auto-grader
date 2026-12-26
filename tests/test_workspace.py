"""The unified interface delegates to existing readers and preserves original scores."""
from pathlib import Path
from types import SimpleNamespace

import cv2
import pandas as pd
import pytest

from omr_grader.engine import OMRConfig, read_marked_key
from omr_grader.studio import classic_catalog, studio_job

ROOT = Path(__file__).parent / "fixtures/workspace"


@pytest.mark.parametrize("file", ["key.png", "uncertain-key.png"])
def test_shared_teacher_key_transport_uses_original_reader(file):
    photo = cv2.imread(str(ROOT / file))
    original = read_marked_key(photo)
    result = studio_job(photo, {"mode": "teacher", "workspaceKey": True})
    assert result == dict(answers=original.answers, counts=original.counts, grids=original.grid_sizes)
    if file.startswith("uncertain"):
        assert [i + 1 for i, answer in enumerate(result["answers"]) if answer is None] == [3, 8]


def test_catalogue_displays_original_values_including_unreadable_sheets():
    cfg = OMRConfig(questions=2, choices=4, answer_key=[0, 1])
    single = dict(id="single", name="Student", score=1.2345, total=2, percent=61.725,
                  review=True, config=repr(cfg))
    report = SimpleNamespace(table=pd.DataFrame([
        {"File": "saved.jpg", "Marks": .6789, "Total": 2, "Percentage": 33.945, "Needs review": False},
        {"File": "bad.jpg", "Marks": None, "Total": None, "Percentage": None, "Needs review": True},
    ]))
    rows = classic_catalog(cfg, single, report)["exams"][0]["records"]
    assert [r["score"] for r in rows] == [1.2345, .6789, None]
    assert [r["review"] for r in rows] == [True, False, True]
    assert single["config"] == repr(cfg)
    assert classic_catalog(None, single)["exams"] == []


def test_transport_rejects_unrecognized_operation():
    with pytest.raises(ValueError, match="supported"):
        studio_job(None, {"mode": "unknown"})
