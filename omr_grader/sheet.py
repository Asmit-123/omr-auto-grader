"""Generate A4 templates with one or more answer grids.

Questions run down each column before moving right. All question numbers
and choice labels sit outside the grid. Teacher and student templates can
have a different number of choices on each row.
"""
from __future__ import annotations

import random
from math import ceil
from typing import Optional, Sequence

import cv2
import numpy as np

LETTERS = "ABCDEFGHIJ"
GREY = (110, 110, 110)


def grid_box(questions: int, choices: int, width: int, height: int):
    """Grid rectangle: wide enough for the choices, as tall as the page allows."""
    col_w = min(190, (width - 360) / choices)
    gx0 = 230
    gx1 = int(gx0 + col_w * choices)
    gy0 = 380
    gy1 = height - 380
    return gx0, gx1, gy0, gy1


def bubble_radii(row_h: float, col_w: float):
    ry = int(min(row_h * 0.33, col_w * 0.30))
    rx = int(min(col_w * 0.38, ry * 1.5))
    return max(rx, 6), max(ry, 6)


def _panels(questions, choices, width, height):
    """Yield balanced columns with physical space for labels and a grade box."""
    columns = min(4, max(2, ceil(questions / 35)))
    col_width = (width - 100) / columns
    for n in range(columns):
        first = n * questions // columns
        stop = (n + 1) * questions // columns
        x = round(50 + col_width * n + 62)
        dx = min(80, (col_width - 74) / choices)
        dy = (height - 430) / (stop - first)
        radius = int(min(dx, dy) * .31)
        yield first, stop, x, 250, dx, dy, radius


def _long_sheet(questions, choices, title, width, height, option_counts, bordered):
    img = np.full((height, width, 3), 255, np.uint8)
    font = cv2.FONT_HERSHEY_SIMPLEX

    def label(text, x, y, size=.6, weight=1):
        tw = cv2.getTextSize(text, font, size, weight)[0][0]
        cv2.putText(img, text, (int(x - tw / 2), int(y)), font, size, GREY, weight, cv2.LINE_AA)

    title_width = cv2.getTextSize(title, font, 1, 2)[0][0]
    label(title, width / 2, 85, min(1.25, (width - 120) / max(1, title_width)), 2)
    label("Name", 95, 164, .75, 2)
    cv2.line(img, (155, 165), (width - 65, 165), GREY, 2)
    for first, stop, x, y, dx, dy, radius in _panels(questions, choices, width, height):
        if bordered:
            cv2.rectangle(img, (x, y), (round(x + dx * choices), round(y + dy * (stop - first))), GREY, 2)
        for c in range(choices):
            label(LETTERS[c], x + dx * (c + .5), y - 14, min(.65, dx / 43), 1)
        for i in range(first, stop):
            cy = round(y + dy * (i - first + .5))
            label(str(i + 1), x - 31, cy + 6, .56)
            for c in range(option_counts[i]):
                cv2.circle(img, (round(x + dx * (c + .5)), cy), radius, GREY, 2, cv2.LINE_AA)
    label("Fill each chosen bubble completely.", 295, height - 95, .75)
    label("GRADE", width - 456, height - 95, .68, 2)
    cv2.rectangle(img, (width - 390, height - 148), (width - 60, height - 48), GREY, 3)
    return img


def make_sheet(questions: int, choices: int, title: str = "MULTIPLE CHOICE",
               width: int = 1240, height: int = 1754, *, option_counts=None, bordered=True) -> np.ndarray:
    """Blank A4 sheet at 150 dpi. Long exams flow into numbered columns."""
    if not 1 <= questions <= 200 or not 2 <= choices <= len(LETTERS):
        raise ValueError("Print 1 to 200 questions with 2 to 10 options.")
    counts = [choices] * questions if option_counts is None else list(option_counts)
    if len(counts) != questions or any(not 2 <= n <= choices for n in counts):
        raise ValueError("Supply one valid option count per question.")
    if questions > 30:
        return _long_sheet(questions, choices, title, width, height, counts, bordered)
    img = np.full((height, width, 3), 255, np.uint8)
    font = cv2.FONT_HERSHEY_SIMPLEX
    (tw, _), _ = cv2.getTextSize(title, font, 1.3, 3)
    cv2.putText(img, title, ((width - tw) // 2, 110), font, 1.3, (0, 0, 0), 3, cv2.LINE_AA)

    # name box
    cv2.putText(img, "Name", (110, 235), font, 0.9, GREY, 2, cv2.LINE_AA)
    cv2.rectangle(img, (230, 195), (width - 130, 250), GREY, 4)

    # answer grid
    gx0, gx1, gy0, gy1 = grid_box(questions, choices, width, height)
    row_h = (gy1 - gy0) / questions
    col_w = (gx1 - gx0) / choices
    if bordered:
        cv2.rectangle(img, (gx0, gy0), (gx1, gy1), GREY, 5)

    for c in range(choices):
        cx = int(gx0 + col_w * (c + 0.5))
        cv2.putText(img, LETTERS[c], (cx - 12, gy0 - 22), font, 0.9, GREY, 2, cv2.LINE_AA)
    rx, ry = bubble_radii(row_h, col_w)
    scale = 0.9 if questions <= 40 else 0.55
    for r in range(questions):
        cy = int(gy0 + row_h * (r + 0.5))
        label = str(r + 1)
        (lw, lh), _ = cv2.getTextSize(label, font, scale, 2)
        cv2.putText(img, label, (gx0 - 25 - lw, cy + lh // 2), font, scale, GREY, 2, cv2.LINE_AA)
        for c in range(counts[r]):
            cx = int(gx0 + col_w * (c + 0.5))
            cv2.ellipse(img, (cx, cy), (rx, ry), 0, 0, 360, GREY, 3, cv2.LINE_AA)

    # grade box
    bx1, by1 = width - 130, height - 120
    cv2.rectangle(img, (bx1 - 420, by1 - 190), (bx1, by1), GREY, 5)
    cv2.putText(img, "GRADE", (bx1 - 300, by1 + 60), font, 1.0, GREY, 3, cv2.LINE_AA)
    return img


def fill_sheet(sheet: np.ndarray, questions: int, choices: int, answers: Sequence[Optional[Sequence[int]]],
               darkness: int = 25, seed: int = 0) -> np.ndarray:
    """Simulate a student filling the sheet. answers[i] = list of chosen indices (None/[] = skipped)."""
    rng = random.Random(seed)
    img = sheet.copy()
    height, width = img.shape[:2]
    if questions > 30:
        for first, stop, x, y, dx, dy, radius in _panels(questions, choices, width, height):
            for i in range(first, stop):
                for c in answers[i] or []:
                    cx = round(x + dx * (c + .5)) + rng.randint(-1, 1)
                    cy = round(y + dy * (i - first + .5)) + rng.randint(-1, 1)
                    cv2.circle(img, (cx, cy), radius - 1, (darkness,) * 3, -1, cv2.LINE_AA)
        return img
    gx0, gx1, gy0, gy1 = grid_box(questions, choices, width, height)
    row_h = (gy1 - gy0) / questions
    col_w = (gx1 - gx0) / choices
    rx, ry = bubble_radii(row_h, col_w)
    for r, picks in enumerate(answers):
        for c in picks or []:
            cx = int(gx0 + col_w * (c + 0.5)) + rng.randint(-3, 3)
            cy = int(gy0 + row_h * (r + 0.5)) + rng.randint(-3, 3)
            cv2.ellipse(img, (cx, cy), (max(rx - 3, 3), max(ry - 3, 3)), 0, 0, 360, (darkness,) * 3, cv2.FILLED, cv2.LINE_AA)
    return img


def sheet_to_pdf_bytes(img: np.ndarray) -> bytes:
    """Wrap the sheet image in a single-page A4 PDF (no extra dependencies, uses Pillow)."""
    from io import BytesIO
    from PIL import Image

    pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
    buf = BytesIO()
    pil.save(buf, format="PDF", resolution=150.0)
    return buf.getvalue()
