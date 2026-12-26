"""Streamlit transport for the shared Studio. No global student data."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import cv2
import numpy as np
import streamlit as st
from streamlit.components.v1 import declare_component
from .camera.studio_engine import scan
from .guided_camera import decode_photo
from .engine import read_marked_key

_component = declare_component("exam_studio", path=str(Path(__file__).with_name("camera") / "studio"))
_model_setup = ThreadPoolExecutor(max_workers=1, thread_name_prefix="name-model-setup")


@st.cache_resource(show_spinner=False)
def _prepare_name_models():
    from android.fetch_name_models import ensure
    return _model_setup.submit(ensure)


def classic_catalog(cfg, single=None, report=None):
    """Expose original session summaries; never regrade them for the catalogue."""
    records = []
    if single and single.get("config") == repr(cfg):
        records.append({k: v for k, v in single.items() if k != "config"})
    if report is not None:
        for row in report.table.to_dict("records"):
            def number(key):
                value = row.get(key)
                return float(value) if value is not None and np.isfinite(value) else None
            records.append(dict(id=row["File"], name=row["File"], roll="", score=number("Marks"),
                                total=number("Total"), percent=number("Percentage"),
                                review=bool(row["Needs review"])))
    key = "".join(chr(65 + i) for i in cfg.answer_key) if cfg and cfg.answer_key else ""
    return dict(classicTools=True, exams=[dict(id="web-session", name="Classic web session",
                session=True, questions=len(key), records=records)] if key or records else [])


def studio_job(photo, job):
    if job.get("mode") == "teacher" and job.get("workspaceKey") is True:
        key = read_marked_key(photo)
        return dict(answers=key.answers, counts=key.counts, grids=key.grid_sizes)
    if job.get("mode") != "studio":
        raise ValueError("Choose a supported scan operation.")
    return scan(photo, job)


def render_studio(cfg=None, workspace=None, active=True):
    preparation = _prepare_name_models()
    if not preparation.done():
        st.caption("Enhanced English handwriting checks are preparing. You can enter student names manually.")
    elif preparation.exception() is not None:
        st.warning("Enhanced English handwriting checks are unavailable. Use manual name entry for now.")
        if st.button("Retry enhanced handwriting setup", key="retry_name_models"):
            _prepare_name_models.clear()
            st.rerun()
    last = st.session_state.get("studio_reply")
    classic = None
    if cfg and cfg.answer_key:
        classic = dict(key="".join(chr(65+i) for i in cfg.answer_key),
                       points=cfg.marks_correct, penalty=cfg.marks_wrong,
                       grids=cfg.expected_grids,
                       counts=cfg.expected_counts or ([] if cfg.auto_detect else [cfg.choices]*len(cfg.answer_key)))
    job = _component(reply=last, classic=classic, workspace=workspace, active=active,
                     key="exam_studio_v1", default=None)
    if not isinstance(job, dict) or not isinstance(job.get("id"), str):
        return
    if last and last["id"] == job["id"]:
        return
    if isinstance(job.get("workspace"), dict):
        if st.session_state.get("workspace_action") == job["id"]:
            return
        request = job["workspace"]
        if request.get("action") == "openClassic" and request.get("target") in {"setup", "scan", "results", "data"}:
            st.session_state.workspace_action = job["id"]
            st.session_state.workspace_navigation = "scan" if request.get("recordId") == "single" else request["target"]
            st.rerun()
        return
    try:
        photo = cv2.imdecode(np.frombuffer(decode_photo(job["image"]), np.uint8), cv2.IMREAD_COLOR)
        if photo is None:
            raise ValueError("Upload a readable JPEG.")
        reply = studio_job(photo, job)
    except ValueError as exc:
        reply = {"error": str(exc)}
    except (KeyError, TypeError, OverflowError, cv2.error):
        reply = {"error": "Invalid scan. Check the photo and layout."}
    st.session_state.studio_reply = dict(reply, id=job["id"])
    st.rerun()
