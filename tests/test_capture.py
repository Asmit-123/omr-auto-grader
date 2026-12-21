from base64 import b64encode
from pathlib import Path

import pytest
from streamlit.testing.v1 import AppTest

from benchmarks.field_check import check, evaluate
from omr_grader.guided_camera import decode_photo

ROOT = Path(__file__).resolve().parents[1]


def test_camera_payload_round_trip():
    photo = (ROOT / "samples/sheet2.jpg").read_bytes()
    assert decode_photo(b64encode(photo).decode()) == photo


@pytest.mark.parametrize("photo", ["", "!%@#", "aGVsbG8=", None, 42])
def test_invalid_photo(photo):
    with pytest.raises(ValueError):
        decode_photo(photo)


def test_camera_mount():
    app = AppTest.from_file(str(ROOT / "app.py"), default_timeout=45).run()
    app.radio[0].set_value("Guided camera").run()
    assert not app.exception and not app.metric


def test_field_manifest():
    report = evaluate(ROOT / "examples/expected.csv", ROOT / "samples")
    assert report["summary"] == {"exact": 4}


def test_field_discrepancies():
    row = {"file": "sheet2.jpg", "counts": "5 5 5 5 5", "marked": "- E A C B+C"}
    result = check(row, ROOT / "samples")
    assert result["status"] == "misread" and result["check_questions"] == [1, 5]
    row["counts"] = "5 5 5"
    row["marked"] = "A B C"
    assert check(row, ROOT / "samples")["status"] == "rejected"
