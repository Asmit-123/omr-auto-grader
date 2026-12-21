"""Glue between the engine and the web UI: decoding uploads, result tables, CSV / ZIP exports."""
from __future__ import annotations

import io
import zipfile
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable, Optional

import cv2
import numpy as np
import pandas as pd

from .engine import GradeResult, OMRConfig, encode_png, grade_image

LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
SAMPLES_DIR = Path(__file__).resolve().parent.parent / "samples"


def decode_image(data: bytes) -> Optional[np.ndarray]:
    """Bytes -> BGR image (EXIF orientation is applied by OpenCV), or None if unreadable."""
    arr = np.frombuffer(data, dtype=np.uint8)
    if arr.size == 0:
        return None
    try:
        return cv2.imdecode(arr, cv2.IMREAD_COLOR)
    except cv2.error:
        return None


def grade_bytes(data: bytes, cfg: OMRConfig, *, reviews=None, include_stages=True) -> GradeResult:
    img = decode_image(data)
    if img is None:
        return GradeResult(ok=False, error="This file is not a readable image (use JPG or PNG).")
    return grade_image(img, cfg, reviews=reviews, include_stages=include_stages)


def _label(indices: list[int]) -> str:
    return ", ".join((LETTERS[i] if i < len(LETTERS) else str(i + 1)) for i in indices) if indices else "-"


def question_table(result: GradeResult) -> pd.DataFrame:
    rows = []
    for q in result.questions:
        rows.append({
            "Q": q.number,
            "Marked": _label(q.selected),
            "Options": len(q.fills),
            "Correct answer": _label([q.correct]),
            "Result": q.status.capitalize(),
            "Marks": q.marks,
            "Detected": _label(q.detected),
            "Review": "Confirmed" if q.reviewed else q.review_reason,
        })
    return pd.DataFrame(rows)


def summary_row(name: str, result: GradeResult) -> dict:
    if not result.ok:
        return {"File": name, "Status": "Could not read", "Marks": None, "Total": None, "Percentage": None,
                "Grade": "", "Correct": None, "Wrong": None, "Skipped": None, "Multiple marks": None,
                "Needs review": True, "Note": result.error}
    reasons = Counter(q.review_reason for q in result.questions if q.review_reason)
    needs_review = bool(reasons)
    note = [f"{count} {reason.lower()}" for reason, count in reasons.items()]
    confirmed = sum(q.reviewed for q in result.questions)
    if confirmed:
        note.append(f"{confirmed} reviewed")
    return {"File": name, "Status": "Graded", "Marks": result.marks, "Total": result.total_marks,
            "Percentage": result.percentage, "Grade": result.grade, "Correct": result.correct,
            "Wrong": result.wrong, "Skipped": result.skipped, "Multiple marks": result.multiple,
            "Needs review": needs_review, "Note": "; ".join(note)}


@dataclass
class BatchReport:
    table: pd.DataFrame
    archive: bytes
    questions: pd.DataFrame


def unique_names(names: Iterable[str]) -> list[str]:
    """Retain upload order and avoid collisions after stripping extensions."""
    result = []
    used = set()
    for name in names:
        file = Path(name.replace(chr(92), "/")).name
        stem = Path(file).stem or "sheet"
        suffix = Path(file).suffix
        candidate = stem
        number = 1
        while candidate.casefold() in used:
            number += 1
            candidate = f"{stem} ({number})"
        used.add(candidate.casefold())
        result.append(candidate + suffix)
    return result


def batch_report(results: Iterable[tuple[str, GradeResult]], *, compact=False) -> BatchReport:
    """Consume one sheet at a time. Retain only summary rows and encoded downloads."""
    buf = io.BytesIO()
    rows, layouts = [], []
    questions = {}
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for name, res in results:
            rows.append(summary_row(name, res))
            layouts.append((tuple(res.grid_sizes), tuple(res.option_counts)) if res.ok else None)
            if res.ok and res.annotated is not None:
                for q in res.questions:
                    totals = questions.setdefault(q.number, {
                        "Question": q.number, "Answer": _label([q.correct]), "Responses": 0,
                        "Correct": 0, "Wrong": 0, "Skipped": 0, "Multiple": 0, "Needs review": 0,
                    })
                    totals["Responses"] += 1
                    totals[q.status.capitalize()] += 1
                    totals["Needs review"] += int(bool(q.review_reason))
                stem = Path(name).stem
                if compact:
                    ok, data = cv2.imencode(".jpg", res.annotated, [cv2.IMWRITE_JPEG_QUALITY, 92])
                    if not ok:
                        raise ValueError(f"Could not encode feedback for {name}")
                    z.writestr(f"graded/{stem}_graded.jpg", data.tobytes(), compress_type=zipfile.ZIP_STORED)
                else:
                    z.writestr(f"graded/{stem}_graded.png", encode_png(res.annotated), compress_type=zipfile.ZIP_STORED)
                z.writestr(f"questions/{stem}.csv", question_table(res).to_csv(index=False))
            # Drop the last sheet before the iterator constructs its successor.
            del res
        # A batch uses one exam key. Warn if layouts disagree, including ties.
        frequencies = Counter(layout for layout in layouts if layout)
        total = sum(frequencies.values())
        for row, layout in zip(rows, layouts):
            if layout and frequencies[layout] * 2 <= total:
                row["Needs review"] = True
                row["Note"] = ". ".join(filter(None, (row["Note"], "Check layout against other sheets")))
        table = pd.DataFrame(rows)
        z.writestr("results.csv", table.to_csv(index=False))
        analysis = pd.DataFrame(questions.values())
        if not analysis.empty:
            analysis["Correct %"] = (100 * analysis["Correct"] / analysis["Responses"]).round(1)
            z.writestr("question_analysis.csv", analysis.to_csv(index=False))
    return BatchReport(table, buf.getvalue(), analysis)


def batch_zip(results: list[tuple[str, GradeResult]]) -> bytes:
    names = unique_names(name for name, _ in results)
    return batch_report((name, res) for name, (_, res) in zip(names, results)).archive


def sample_files() -> dict[str, Path]:
    if not SAMPLES_DIR.exists():
        return {}
    return {p.stem: p for p in sorted(SAMPLES_DIR.glob("sheet*.jpg"))}
