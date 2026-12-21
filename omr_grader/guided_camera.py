"""Bind the shared capture screen to Streamlit, without streaming preview frames."""
import base64
import binascii
from pathlib import Path

import streamlit as st

ASSETS = Path(__file__).with_name("camera")


def _asset(name):
    return (ASSETS / name).read_text(encoding="utf-8")


_camera = st.components.v2.component(
    "omr_guided_camera",
    html=_asset("view.html"),
    css=_asset("view.css"),
    js=_asset("capture.js") + """
export default function(component) {
    return mountCamera(component.parentElement, photo => component.setStateValue("photo", photo));
}
""",
)


def decode_photo(photo):
    if not isinstance(photo, str) or not photo or len(photo) > 35_000_000:
        raise ValueError("Invalid or oversized camera photo.")
    try:
        raw = base64.b64decode(photo, validate=True)
    except (binascii.Error, ValueError) as error:
        raise ValueError("Camera image could not be decoded.") from error
    if len(raw) > 25 * 1024**2 or not raw.startswith(b"\xff\xd8") or not raw.endswith(b"\xff\xd9"):
        raise ValueError("Retake the photo or upload a JPEG under 25 MB.")
    return raw


def guided_camera():
    result = _camera(key="guided_photo", default={"photo": ""}, on_photo_change=lambda: None)
    if result.photo:
        try:
            return decode_photo(result.photo)
        except ValueError as error:
            st.error(str(error))
    return None
