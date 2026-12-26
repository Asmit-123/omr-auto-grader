"""Streamlit transport for the shared Studio. No global student data."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import cv2
import numpy as np
import streamlit as st
from streamlit.components.v1 import declare_component
from .camera.studio_engine import scan
from .guided_camera import decode_photo

_component = declare_component("exam_studio", path=str(Path(__file__).with_name("camera") / "studio"))
_model_setup = ThreadPoolExecutor(max_workers=1, thread_name_prefix="name-model-setup")


@st.cache_resource(show_spinner=False)
def _prepare_name_models():
    from android.fetch_name_models import ensure
    return _model_setup.submit(ensure)


def render_studio(cfg=None):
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
    job = _component(reply=last, classic=classic, key="exam_studio_v1", default=None)
    if not isinstance(job, dict) or not isinstance(job.get("id"), str):
        return
    if last and last["id"] == job["id"]:
        return
    try:
        photo = cv2.imdecode(np.frombuffer(decode_photo(job["image"]), np.uint8), cv2.IMREAD_COLOR)
        if photo is None:
            raise ValueError("Upload a readable JPEG.")
        reply = scan(photo, job)
    except ValueError as exc:
        reply = {"error": str(exc)}
    except (KeyError, TypeError, OverflowError, cv2.error):
        reply = {"error": "Invalid scan. Check the photo and layout."}
    st.session_state.studio_reply = dict(reply, id=job["id"])
    st.rerun()
