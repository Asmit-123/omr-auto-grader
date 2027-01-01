from pathlib import Path
import pytest
from streamlit.testing.v1 import AppTest

APP = str(Path(__file__).resolve().parent.parent / "app.py")


@pytest.fixture(autouse=True)
def no_model_downloads(monkeypatch):
    """UI smoke tests use manual identities and need no external OCR downloads."""
    monkeypatch.setattr("android.fetch_name_models.ensure", lambda: None)


def test_app_boots():
    at = AppTest.from_file(APP, default_timeout=60).run()
    assert not at.exception, at.exception
    assert at.title[0].value == "OMR Sheet Auto-Grader"


def test_grades_project_sample_end_to_end():
    at = AppTest.from_file(APP, default_timeout=60).run()
    # radio[0] is the image source (main area), radio[1] the sheet type (sidebar)
    at.radio[0].set_value("Try a project sample").run()
    assert not at.exception, at.exception
    at.selectbox[0].set_value("sheet2").run()
    assert not at.exception, at.exception
    metrics = {m.label: m.value for m in at.metric}
    assert metrics["Marks"] == "3 / 5"
    assert metrics["Percentage"] == "60%"
    assert metrics["Grade"] == "B2"


def test_custom_sheet_and_bad_key():
    at = AppTest.from_file(APP, default_timeout=60).run()
    at.sidebar.radio[0].set_value("Custom sheet").run()
    assert not at.exception
    at.sidebar.text_area[0].set_value("A, B, Z").run()
    assert at.sidebar.error  # invalid key is reported, app does not crash


def test_auto_sample_preview_and_grade():
    at = AppTest.from_file(APP, default_timeout=60).run()
    at.sidebar.radio[0].set_value("Auto-detect layout").run()
    at.radio[0].set_value("Try a project sample").run()
    at.selectbox[0].set_value("sheet2").run()
    assert not at.exception and not at.metric
    assert any("5 questions" in m.value for m in at.markdown)
    at.sidebar.text_area[0].set_value("BEADC").run()
    assert not at.exception
    assert at.metric[0].value == "3 / 5"


def test_review_and_restore_sample():
    at = AppTest.from_file(APP, default_timeout=60).run()
    at.radio[0].set_value("Try a project sample").run()
    at.selectbox[0].set_value("sheet2").run()
    assert at.metric[0].value == "3 / 5"
    at.multiselect[0].set_value(["A"]).run()
    next(b for b in at.button if b.label == "Confirm answer").click().run()
    assert not at.exception
    assert at.metric[0].value == "2 / 5"
    next(b for b in at.button if b.label == "Restore detection").click().run()
    assert at.metric[0].value == "3 / 5"
    at.multiselect[0].set_value([]).run()
    next(b for b in at.button if b.label == "Confirm answer").click().run()
    assert at.metric[0].value == "2 / 5"
    at.selectbox[0].set_value("sheet1").run()
    assert not at.exception
    assert at.multiselect[0].value == ["A"]
    assert next(b for b in at.button if b.label == "Restore detection").disabled


def test_bad_key_length_does_not_grade():
    at = AppTest.from_file(APP, default_timeout=60).run()
    at.radio[0].set_value("Try a project sample").run()
    at.sidebar.text_area[0].set_value("AB").run()
    assert at.sidebar.error and not at.exception and not at.metric


def test_reference_key_upload_and_batch():
    at = AppTest.from_file(APP, default_timeout=60).run()
    at.sidebar.radio[0].set_value("Auto-detect layout").run()
    at.sidebar.checkbox[0].check().run()
    sample = (Path(APP).parent / "samples" / "sheet2.jpg").read_bytes()
    at.get("file_uploader")[0].upload("key.jpg", sample, "image/jpeg").run()
    assert not at.exception
    assert at.sidebar.text_area[0].value == "B, E, A, C, B"
    next(u for u in at.get("file_uploader") if u.key == "batch").set_value([
        ("a.jpg", sample, "image/jpeg"), ("a.jpg", sample, "image/jpeg"),
        ("bad.jpg", b"oops", "image/jpeg"),
    ]).run()
    assert not at.exception
    assert at.session_state.report.table["Marks"].tolist()[:2] == [5, 5]
    assert at.session_state.report.table["File"].tolist() == ["a.jpg", "a (2).jpg", "bad.jpg"]
    at.multiselect[0].set_value([]).run()
    next(b for b in at.button if b.label == "Confirm answer").click().run()
    assert not at.exception
    assert at.session_state.report.table["Marks"].tolist()[:2] == [4, 5]
    at.segmented_control(key="batch_filter").set_value("Unreadable").run()
    assert not at.exception
    assert next(w for w in at.selectbox if w.label == "Inspect a sheet").options == ["bad.jpg"]
    assert len(at.session_state.report.table) == 3


def test_print_custom_without_key():
    at = AppTest.from_file(APP, default_timeout=60).run()
    at.sidebar.radio[0].set_value("Custom sheet").run()
    at.sidebar.number_input[0].set_value(200).run()
    at.sidebar.checkbox[0].check().run()
    assert not at.exception and not at.sidebar.error
    assert len(at.get("download_button")) == 3
    at.sidebar.text_area[0].set_value("3, 2").run()
    assert not at.exception and at.sidebar.error
    assert len(at.get("download_button")) == 1


def test_borderless_print_and_upload():
    from omr_grader.engine import encode_png
    from omr_grader.sheet import fill_sheet, make_sheet

    at = AppTest.from_file(APP, default_timeout=60).run()
    at.sidebar.radio[0].set_value("Custom sheet").run()
    at.checkbox(key="print_borderless").check().run()
    at.sidebar.text_area[0].set_value("ABCD" * 5).run()
    image = fill_sheet(make_sheet(20, 4, bordered=False), 20, 4, [[i % 4] for i in range(20)])
    at.get("file_uploader")[0].upload("borderless.png", encode_png(image), "image/png").run()
    assert not at.exception and not at.error
    assert at.metric[0].value == "20 / 20"
