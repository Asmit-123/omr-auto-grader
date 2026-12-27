"""Detect, rectify and grade one or more OMR panels in an upright photo.

Auto mode determines question and choice counts from visible outlines.
Custom mode verifies the detected layout and supports a fixed-grid fallback
for short uniform forms. See GradeResult.error when a layout is rejected.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional

import cv2
import numpy as np

STATUS_CORRECT = "correct"
STATUS_WRONG = "wrong"
STATUS_SKIPPED = "skipped"
STATUS_MULTIPLE = "multiple"

# BGR colours for the overlay (same scheme as the prototype)
GREEN = (0, 200, 0)
RED = (0, 0, 230)
YELLOW = (0, 220, 255)
ORANGE = (0, 140, 255)

MAX_RELIABLE_QUESTIONS = 30  # tested limit for one answer grid on a typical phone photo

GRADE_BANDS = [  # from Table 6 of the project report
    (90, "A1", "Outstanding"),
    (80, "A2", "Excellent"),
    (70, "B1", "Very Good"),
    (60, "B2", "Good"),
    (50, "C1", "Average"),
    (40, "C2", "Below Average"),
    (0, "D", "Unsatisfactory"),
]


def grade_for(percentage: float) -> tuple[str, str]:
    for lower, grade, remark in GRADE_BANDS:
        if percentage >= lower:
            return grade, remark
    return "D", "Unsatisfactory"


@dataclass
class OMRConfig:
    questions: int = 5
    choices: int = 5
    answer_key: list[int] = field(default_factory=lambda: [1, 4, 0, 3, 2])  # 0-based
    marks_correct: float = 1.0
    marks_wrong: float = 0.0  # marks deducted per wrong answer (negative marking)
    ink_level: int = 145  # lighting-normalised grey level (0-255) below which a pixel counts as pen ink
    interior: float = 0.55  # fraction of the bubble radius that is measured (keeps the outline out)
    min_fill: float = 0.20  # a bubble must be at least this inked to count as marked
    relative_fill: float = 0.35  # ...and at least this fraction of a typical filled bubble
    cell_px: int = 80  # size of one bubble cell in the flattened sheet
    max_side: int = 2800  # input images are scaled so the longer side is at most this

    auto_detect: bool = False
    expected_counts: Optional[list[int]] = None
    expected_grids: Optional[list[int]] = None

    def validate(self) -> None:
        if self.expected_counts is not None and not self.auto_detect:
            if len(self.expected_counts) != self.questions:
                raise ValueError("Enter one option count for each question.")
            if any(n < 2 or n > self.choices for n in self.expected_counts):
                raise ValueError(f"Option counts must be between 2 and {self.choices}.")
        if self.auto_detect:
            # Validate against the observed rows only after locating the bubbles.
            return
        if not 1 <= self.questions <= 200:
            raise ValueError("questions must be between 1 and 200")
        if not 2 <= self.choices <= 10:
            raise ValueError("choices must be between 2 and 10")
        if len(self.answer_key) != self.questions:
            raise ValueError(
                f"answer key has {len(self.answer_key)} entries but there are {self.questions} questions"
            )
        for i, a in enumerate(self.answer_key):
            if self.expected_counts and a >= self.expected_counts[i]:
                raise ValueError(f"Answer {i + 1} exceeds that row's option count.")
            if not 0 <= a < self.choices:
                raise ValueError(f"answer key entry {i + 1} is outside the {self.choices} available choices")


@dataclass
class QuestionResult:
    number: int  # 1-based
    status: str
    selected: list[int]  # 0-based indices of marked bubbles
    correct: int  # 0-based index of the right answer
    fills: list[float]
    marks: float
    detected: list[int] = field(default_factory=list)
    reviewed: bool = False
    uncertain: bool = False
    photo_outline: Optional[list[list[float]]] = None  # normalized corners in reading order

    # Distance to the nearest decision boundary in fill-fraction units.
    # This is a diagnostic, not a probability of correctness.
    margin: float = 0.0
    photo_centres: list = field(default_factory=list)

    @property
    def confidence(self):
        if self.uncertain or len(self.detected) != 1 or self.margin <= .10:
            return "Review"
        return "Clear" if self.margin >= .22 else "Check"

    @property
    def review_reason(self):
        if self.reviewed:
            return ""
        if self.uncertain:
            return "Borderline mark"
        if self.status == STATUS_SKIPPED:
            return "Blank"
        if self.status == STATUS_MULTIPLE:
            return "Multiple"
        return ""


@dataclass
class GradeResult:
    ok: bool
    error: Optional[str] = None
    questions: list[QuestionResult] = field(default_factory=list)
    correct: int = 0
    wrong: int = 0
    skipped: int = 0
    multiple: int = 0
    marks: float = 0.0
    total_marks: float = 0.0
    percentage: float = 0.0
    grade: str = ""
    remark: str = ""
    annotated: Optional[np.ndarray] = None  # original photo with feedback drawn on it
    warped: Optional[np.ndarray] = None  # flattened answer grid with feedback
    stages: dict[str, np.ndarray] = field(default_factory=dict)  # pipeline images for debugging
    grade_box_found: bool = False
    option_counts: list[int] = field(default_factory=list)
    grid_sizes: list[int] = field(default_factory=list)
    detected_centres: list[list[list[float]]] = field(default_factory=list)


# ----------------------------------------------------------------------------
# geometry helpers
# ----------------------------------------------------------------------------
def reorder(points: np.ndarray) -> np.ndarray:
    """Order 4 points as top-left, top-right, bottom-left, bottom-right (same as the prototype)."""
    pts = points.reshape(4, 2).astype(np.float32)
    out = np.zeros((4, 2), dtype=np.float32)
    s = pts.sum(axis=1)
    d = np.diff(pts, axis=1).ravel()
    out[0] = pts[np.argmin(s)]
    out[3] = pts[np.argmax(s)]
    out[1] = pts[np.argmin(d)]
    out[2] = pts[np.argmax(d)]
    return out


def _fit_frame(contour, corners):
    """Fit straight sides to the contour, excluding rounded or blurred corners."""
    points = contour.reshape(-1, 2).astype(np.float32)
    lines = []
    for a, b in zip(corners, np.roll(corners, -1, axis=0)):
        direction = b - a
        length = np.linalg.norm(direction)
        if length < 20:
            return corners
        tangent = direction / length
        normal = np.array([-tangent[1], tangent[0]])
        along = (points - a) @ tangent
        distance = np.abs((points - a) @ normal)
        edge = points[(along > .08 * length) & (along < .92 * length) & (distance < min(.035 * length + 10, 28))]
        if len(edge) < 8:
            return corners
        vx, vy, x, y = cv2.fitLine(edge, cv2.DIST_L2, 0, .01, .01).ravel()
        lines.append(np.float32([vy, -vx, vx*y - vy*x]))
    refined = []
    for i, line in enumerate(lines):
        x, y, z = np.cross(lines[i-1], line)
        if abs(z) < .5:
            return corners
        refined.append([x/z, y/z])
    result = np.float32(refined)
    return result if np.max(np.abs(result - corners)) < 30 else corners


def _quad_candidates(gray: np.ndarray, min_frac: float, max_frac: float, refine=False, alternates=None):
    """All convex 4-corner contours with a plausible area, biggest first (de-duplicated)."""
    h, w = gray.shape[:2]
    img_area = float(h * w)
    blur = cv2.GaussianBlur(gray, (5, 5), 1)

    edge_maps = []
    edges = cv2.Canny(blur, 10, 50)
    edge_maps.append(cv2.dilate(edges, np.ones((3, 3), np.uint8)))
    thr = cv2.adaptiveThreshold(blur, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 31, 10)
    edge_maps.append(thr)

    found: list[tuple[float, np.ndarray]] = []
    for em in edge_maps:
        contours, _ = cv2.findContours(em, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE if refine else cv2.CHAIN_APPROX_SIMPLE)
        for c in contours:
            area = cv2.contourArea(c)
            if area < min_frac * img_area or area > max_frac * img_area:
                continue
            peri = cv2.arcLength(c, True)
            approx = cv2.approxPolyDP(c, .02 * peri, True)
            if len(approx) == 4 and cv2.isContourConvex(approx):
                if refine:
                    approx = _fit_frame(c, approx.reshape(4, 2).astype(np.float32))
                    approx[:, 0] = np.clip(approx[:, 0], 0, w - 1)
                    approx[:, 1] = np.clip(approx[:, 1], 0, h - 1)
                found.append((area, reorder(approx)))

    found.sort(key=lambda t: t[0], reverse=True)
    unique: list[tuple[float, np.ndarray]] = []
    for area, quad in found:
        centre = quad.mean(axis=0)
        dup = False
        for index, (a2, q2) in enumerate(unique):
            if np.linalg.norm(centre - q2.mean(axis=0)) < 0.03 * max(h, w) and abs(area - a2) / a2 < 0.35:
                if alternates is not None:
                    alternates.setdefault(index, []).append((area, quad))
                dup = True
                break
        if not dup:
            unique.append((area, quad))
    return unique


def cell_size(quad: np.ndarray, cfg: OMRConfig) -> tuple[int, int]:
    """Cell width/height for the flattened grid, keeping the real aspect ratio of the printed cells."""
    tl, tr, bl, br = quad
    w = (np.linalg.norm(tr - tl) + np.linalg.norm(br - bl)) / 2
    h = (np.linalg.norm(bl - tl) + np.linalg.norm(br - tr)) / 2
    aspect = float(np.clip((w / cfg.choices) / max(h / cfg.questions, 1e-6), 0.25, 4.0))
    cw = int(round(cfg.cell_px * np.sqrt(aspect)))
    ch = int(round(cfg.cell_px / np.sqrt(aspect)))
    return max(cw, 20), max(ch, 20)


def _warp(img: np.ndarray, quad: np.ndarray, width: int, height: int) -> np.ndarray:
    dst = np.float32([[0, 0], [width, 0], [0, height], [width, height]])
    m = cv2.getPerspectiveTransform(quad, dst)
    return cv2.warpPerspective(img, m, (width, height))


def _bubble_blobs(warped_gray: np.ndarray, cfg: OMRConfig, cw: int, ch: int):
    """Bounding boxes (x, y, w, h) of bubble-like blobs inside a flattened grid."""
    thr = cv2.adaptiveThreshold(warped_gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 31, 8)
    # Remove the grid's own border (and any ruled lines): anything straight and longer than ~1.5 cells.
    horiz = cv2.morphologyEx(thr, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (int(cw * 1.5), 1)))
    vert = cv2.morphologyEx(thr, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, int(ch * 1.5))))
    lines = cv2.dilate(cv2.bitwise_or(horiz, vert), np.ones((3, 3), np.uint8))
    thr = cv2.bitwise_and(thr, cv2.bitwise_not(lines))
    contours, _ = cv2.findContours(thr, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    cell_area = cw * ch
    boxes = []
    for c in contours:
        a = cv2.contourArea(c)
        if not 0.08 * cell_area < a < 0.9 * cell_area:
            continue
        x, y, w, h = cv2.boundingRect(c)
        if 0.4 < w / max(h, 1) < 2.5 and a / max(w * h, 1) > 0.5:
            boxes.append((x, y, w, h))
    return boxes


def _grid_fit(warped_gray: np.ndarray, cfg: OMRConfig, cw: int, ch: int) -> int:
    """Number of cells that contain a bubble sitting near the cell centre (max questions x choices).
    Only the true answer grid scores high: the paper edge or a table edge puts bubbles off-centre."""
    occupied = set()
    for x, y, w, h in _bubble_blobs(warped_gray, cfg, cw, ch):
        cx, cy = x + w / 2, y + h / 2
        r, c = int(cy // ch), int(cx // cw)
        if 0 <= r < cfg.questions and 0 <= c < cfg.choices:
            if abs(cx - (c + 0.5) * cw) < 0.3 * cw and abs(cy - (r + 0.5) * ch) < 0.3 * ch:
                occupied.add((r, c))
    return len(occupied)


def _pick_grid(gray: np.ndarray, cands, cfg: OMRConfig):
    """Choose the candidate whose contents look most like Q x C bubbles (ties go to the smaller shape)."""
    expected = cfg.questions * cfg.choices
    best, best_score = None, -1.0
    for area, quad in cands[:8]:
        cw, ch = cell_size(quad, cfg)
        gw, gh = cfg.choices * cw, cfg.questions * ch
        wg = cv2.cvtColor(_warp(cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR), quad, gw, gh), cv2.COLOR_BGR2GRAY)
        score = _grid_fit(wg, cfg, cw, ch) / expected
        if score > best_score + 1e-9 or (abs(score - best_score) <= 0.05 and best is not None and area < best[0]):
            best, best_score = (area, quad), max(score, best_score)
    if best is None or best_score < 0.35:
        return None, best_score
    return best, best_score


def _detect_rows(gray: np.ndarray, clean_edges=False):
    """Find bubble outlines, including filled ones, without a supplied grid size."""
    mask = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
                                 cv2.THRESH_BINARY_INV, 41, 9)
    # Separate outlines touching the frame. Only remove long, straight strokes,
    # since cutting a fixed strip can erase the first option under perspective.
    for plane in (mask, mask.T):
        length = max(12, int(.32 * plane.shape[1]))
        lines = cv2.morphologyEx(plane, cv2.MORPH_OPEN, np.ones((1, length), np.uint8))
        limit = min(24, len(plane) // 10)
        for edge, strokes in ((plane, lines), (plane[::-1], lines[::-1])):
            region = edge[:limit]
            region[strokes[:limit] != 0] = 0
    # A short attached border fragment can distort an otherwise valid ellipse.
    # Opening just the edge strips avoids breaking fine outlines elsewhere.
    for plane in ((mask, mask.T) if clean_edges else ()):
        limit = min(10, len(plane) // 12)
        if limit >= 3:
            for strip in (plane[:limit], plane[-limit:]):
                strip[:] = cv2.morphologyEx(strip, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    contours, hierarchy = cv2.findContours(mask, cv2.RETR_TREE, cv2.CHAIN_APPROX_SIMPLE)
    bubbles = []
    accepted = set()
    for i, contour in enumerate(contours):
        x, y, w, h = cv2.boundingRect(contour)
        if min(w, h) < 9 or w > gray.shape[1] * .55 or not .45 < w / h < 2.6:
            continue
        if not .51 < cv2.contourArea(contour) / (w * h) < .90:
            continue
        # Skip inner edges and pen marks enclosed by an accepted outline.
        parent = hierarchy[0, i, 3]
        while parent >= 0 and parent not in accepted:
            parent = hierarchy[0, parent, 3]
        if parent < 0:
            accepted.add(i)
            bubbles.append((x + w // 2, y + h // 2, w, h))
    if not bubbles:
        return []
    bw, bh = np.median(np.array(bubbles)[:, 2:], axis=0)
    rows = []
    for b in sorted(bubbles, key=lambda b: b[1]):
        x, y, w, h = b
        if not (.58 * bw <= w <= 1.6 * bw and .58 * bh <= h <= 1.6 * bh):
            continue
        if not rows or y - rows[-1][0][1] > .55 * bh:
            rows.append([])
        rows[-1].append(b)
    for row in rows:
        row.sort()
        if len(row) < 2:
            return []
        gaps = np.diff([b[0] for b in row])
        if min(gaps) < .75 * bw or max(gaps) > 1.55 * min(gaps):
            return []
    if not rows:
        return []
    # A missing leading bubble shifts all option labels. Require a common
    # starting column or a centred row when the choice count varies.
    # Reject text fragments and roll-number boxes clustered in a corner
    # of a much wider form field. Use the widest row for mixed choices.
    span = max(row[-1][0] - row[0][0] + bw for row in rows)
    if span < .35 * gray.shape[1]:
        return []
    if len(rows) == 1:
        # Without repeated rows, require plausible spacing and balanced
        # margins. Booklet selectors often have a label above the bubbles.
        row = rows[0]
        centre_y = np.median([b[1] for b in row])
        if (abs(centre_y / gray.shape[0] - .5) > .12
                or span - bw > 5 * bw * (len(row) - 1)):
            return []
    if len(rows) > 1:
        left = np.median([row[0][0] for row in rows])
        centre = np.median([(row[0][0] + row[-1][0]) / 2 for row in rows])
        pitches = [np.median(np.diff([b[0] for b in row])) for row in rows]
        typical = np.median(pitches)
        # The alignment convention must hold across the whole panel. Allowing
        # individual rows to switch convention can hide a lost first option.
        left_aligned = centred = True
        for row, step in zip(rows, pitches):
            tolerance = .38 * min(step, typical)
            left_aligned = left_aligned and abs(row[0][0] - left) <= tolerance
            centred = centred and abs((row[0][0] + row[-1][0]) / 2 - centre) <= tolerance
            if not (left_aligned or centred):
                return []
            # In a two-option row either end can survive even when several
            # middle marks are obscured. Check the space between them.
            if step > 1.5 * typical:
                for first, second in zip(row, row[1:]):
                    x0, x1 = round(first[0] + .65*bw), round(second[0] - .65*bw)
                    y = round((first[1] + second[1]) / 2)
                    radius = round(bh * .45)
                    gap = mask[max(0, y-radius):y+radius+1, x0:x1]
                    if np.count_nonzero(gap) > .08 * bw * bh:
                        return []
        # Check both outside margins. Every row can be missing its first
        # option, so even a uniform set of row lengths is insufficient.
        rx, ry = max(2, int(bw * .43)), max(2, int(bh * .43))
        for row, dx in zip(rows, pitches):
            for (x0, y, _, _), direction in ((row[0], -1), (row[-1], 1)):
                x = x0 + direction * dx
                while rx < x < gray.shape[1] - rx:
                    centre_x = round(x)
                    region = mask[max(0, y-ry):y+ry+1, centre_x-rx:centre_x+rx+1]
                    if np.count_nonzero(region) > .10 * region.size:
                        return []
                    x += direction * dx
    # A missing row or an enclosing page border must not shift question numbers.
    pitch = gray.shape[0] / len(rows)
    if pitch - bh < 3 and len(set(map(len, rows))) > 1:
        # On tightly packed small grids a merged outline can mimic a shorter row.
        return []
    centres = [np.median([b[1] for b in row]) for row in rows]
    if max(centres[0], gray.shape[0] - centres[-1]) > .92 * pitch:
        return []
    if np.any(np.abs(np.diff(centres) - pitch) > .36 * pitch):
        return []
    return rows


@dataclass
class _Grid:
    area: float
    quad: np.ndarray
    width: int
    height: int
    rows: list
    # Position in the combined rectified preview.
    offset: int = 0


def _order_grids(grids):
    """Read across each horizontal band, top to bottom inside each grid."""
    if len(grids) < 2:
        return grids
    # Project top edges onto the sheet axes so camera roll does not reorder columns.
    angle = np.median([np.arctan2(*(g.quad[1] - g.quad[0])[::-1]) for g in grids])
    horizontal = np.array([np.cos(angle), np.sin(angle)])
    vertical = np.array([-np.sin(angle), np.cos(angle)])
    pending = sorted(grids, key=lambda g: g.quad[0] @ vertical)
    ordered = []
    while pending:
        first = pending[0]
        first_height = np.linalg.norm(first.quad[2] - first.quad[0])
        band = [g for g in pending if (g.quad[0] - first.quad[0]) @ vertical
                < .35 * min(first_height, np.linalg.norm(g.quad[2] - g.quad[0]))]
        ordered.extend(sorted(band, key=lambda g: g.quad[0] @ horizontal))
        pending = [g for g in pending if all(g is not member for member in band)]
    return ordered


def _auto_grids(gray, candidates, alternates=None):
    matches = []
    # Prefer inner grids over an enclosing page outline.
    for index in reversed(range(min(len(candidates), 24))):
        area, quad = candidates[index]
        polygon = quad[[0, 1, 3, 2]]
        if any(cv2.pointPolygonTest(polygon, tuple(map(float, g.quad.mean(axis=0))), False) >= 0
               for g in matches):
            continue
        # A label or smudge may be attached to the outer frame. Only if its
        # layout fails, try the other observed edges of this same panel.
        # Both threshold maps can produce several nested edges on thick
        # borders. Keep the inner edge available if wider candidates fail.
        alternatives = (alternates or {}).get(index, [])[:7]
        for area, quad in [candidates[index], *alternatives]:
            tl, tr, bl, br = quad
            width = int((np.linalg.norm(tr - tl) + np.linalg.norm(br - bl)) / 2)
            height = int((np.linalg.norm(bl - tl) + np.linalg.norm(br - tr)) / 2)
            if min(width, height) < 12:
                continue
            tile = _warp(gray, quad, width, height)
            rows = _detect_rows(tile) or _detect_rows(tile, clean_edges=True)
            if not rows and 60 <= width < 290 and height > width:
                # Rectify small panels directly at higher resolution. Sampling
                # from the camera image avoids a second interpolation step.
                enlarged = _warp(gray, quad, 2 * width, 2 * height)
                rows = _detect_rows(enlarged) or _detect_rows(enlarged, clean_edges=True)
                if rows:
                    width *= 2
                    height *= 2
            if rows:
                matches.append(_Grid(area, quad, width, height, rows))
                break
    return _order_grids(matches)


def _missing_panel(candidates, grids):
    """Look for an unreadable sibling panel before accepting a partial exam."""
    for area, quad in candidates:
        centre = tuple(map(float, quad.mean(axis=0)))
        if any(cv2.pointPolygonTest(g.quad[[0, 1, 3, 2]], centre, False) >= 0 for g in grids):
            continue
        for grid in grids:
            # Exclude a page frame that contains one or more complete grids.
            if not .5 < area / grid.area < 2.0:
                continue
            if cv2.pointPolygonTest(quad[[0, 1, 3, 2]], tuple(map(float, grid.quad.mean(axis=0))), False) >= 0:
                continue
            width, height = (np.linalg.norm(quad[i] - quad[0]) for i in (1, 2))
            gw, gh = (np.linalg.norm(grid.quad[i] - grid.quad[0]) for i in (1, 2))
            if .6*gw < width < 1.6*gw and .75*gh < height < 1.3*gh:
                return True
    return False


def _join_divided_columns(gray, grids):
    """Treat a shared horizontal rule as part of a continuous bubble column."""
    columns = []
    for lower in grids:
        for i, upper in enumerate(columns):
            # Both ends of the divider must coincide to within a fraction
            # of one question pitch, even in the original camera perspective.
            pitch = min(np.linalg.norm(g.quad[2] - g.quad[0]) / len(g.rows)
                        for g in (upper, lower))
            if np.max(np.linalg.norm(upper.quad[2:] - lower.quad[:2], axis=1)) > .15 * pitch:
                continue
            quad = np.vstack((upper.quad[:2], lower.quad[2:]))
            width = max(upper.width, lower.width)
            height = upper.height + lower.height
            tile = _warp(gray, quad, width, height)
            rows = _detect_rows(tile) or _detect_rows(tile, clean_edges=True)
            # Require regular spacing across the divider and an independent
            # match for every option count before changing reading order.
            if list(map(len, rows)) != list(map(len, upper.rows + lower.rows)):
                continue
            columns[i] = _Grid(upper.area + lower.area, quad, width, height, rows)
            break
        else:
            columns.append(lower)
    return columns


def _loose_bubbles(mask, min_ratio=.69):
    """Find round outer contours without treating inner rings or printed letters as options."""
    contours, hierarchy = cv2.findContours(mask, cv2.RETR_TREE, cv2.CHAIN_APPROX_SIMPLE)
    bubbles = []
    accepted = set()
    for i, contour in enumerate(contours):
        x, y, w, h = cv2.boundingRect(contour)
        if w > mask.shape[1] * .5 or h > mask.shape[0] * .5:
            continue
        if min(w, h) < 9 or not .55 < w / h < 1.9 or len(contour) < 6:
            continue
        area = cv2.contourArea(contour)
        if not .51 < area / (w * h) < .88 or area < .83 * cv2.contourArea(cv2.convexHull(contour)):
            continue
        parent = hierarchy[0, i, 3]
        while parent >= 0 and parent not in accepted:
            parent = hierarchy[0, parent, 3]
        if parent >= 0:
            continue
        accepted.add(i)
        bubbles.append((x + w // 2, y + h // 2, w, h))
    if len(bubbles) < 6:
        return []
    # Use a repeated size rather than a fixed pixel diameter. Occasional
    # logos and small rounded characters should not set the bubble scale.
    boxes = np.asarray(bubbles, dtype=float)
    sizes = np.log(boxes[:, 2:]).mean(axis=1)
    bins = np.rint(sizes * 6).astype(int)
    mode = np.bincount(bins).argmax()
    typical = np.median(boxes[abs(bins-mode) <= 1, 2:], axis=0)
    keep = np.all((boxes[:, 2:] > min_ratio*typical) & (boxes[:, 2:] < 1.4*typical), axis=1)
    return boxes[keep]


def _bubble_runs(boxes, tilt):
    """Link neighbours along the local row direction, leaving column gutters open."""
    # Search only the next few diameters, not all pairs on a large sheet.
    bw = np.median(boxes[:, 2])
    order = np.argsort(boxes[:, 0])
    xs = boxes[order, 0]
    pairs = []
    for k, i in enumerate(order):
        stop = np.searchsorted(xs, xs[k] + 6*bw)
        candidates = order[k+1:stop]
        if not len(candidates):
            continue
        dx, dy = (boxes[candidates, :2] - boxes[i, :2]).T
        # In tall grids, several other rows can lie within the same
        # horizontal search cone. Prefer the neighbour closest to the axis.
        residual = abs(dy - tilt*dx)
        valid = (dx > .85*bw) & (residual < .2*dx)
        if not valid.any():
            continue
        index = np.argmin(np.where(valid, dx + 3*residual, np.inf))
        pairs.append((i, candidates[index], dx[index], dy[index]/dx[index]))
    if not pairs:
        return [], None, None
    pitch = np.median([d for _, _, d, _ in pairs])
    slope = np.median([s for _, _, d, s in pairs if d < 1.45*pitch])
    # Rotate into sheet coordinates for grouping only. Later, take samples
    # from the original image so rotation does not blur the marks twice.
    axes = np.array([[1., -slope], [slope, 1.]]) / np.hypot(1, slope)
    xy = boxes[:, :2] @ axes
    links = {}
    targets = set()
    for i, j, dx, angle in pairs:
        if .70*pitch < dx < 1.40*pitch and abs(angle-slope) < .14:
            if j in targets:
                return [], None, None
            links[i] = j
            targets.add(j)
    runs = []
    for start in links.keys() - targets:
        row = [start]
        while row[-1] in links:
            row.append(links[row[-1]])
        runs.append(row)
    return runs, xy, axes


def _bubble_columns(runs, xy, boxes):
    """Group overlapping rows into vertical runs, including short and centred rows."""
    bh = np.median(boxes[:, 3])
    columns = []
    for row in sorted(runs, key=lambda r: xy[r, 1].mean()):
        left, right = xy[row[0], 0], xy[row[-1], 0]
        y = xy[row, 1].mean()
        for column in reversed(columns):
            prev = column[-1]
            overlap = min(right, xy[prev[-1], 0]) - max(left, xy[prev[0], 0])
            if overlap > 0 and .78*bh < y - xy[prev, 1].mean() < 6*bh:
                column.append(row)
                break
        else:
            columns.append([row])
    return [c for c in columns if len(c) >= 3]


def _borderless_grids(gray, candidates, cutoff=9, min_ratio=.69):
    """Infer regular panels from repeated bubble runs when no frame was readable."""
    mask = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
                                 cv2.THRESH_BINARY_INV, 41, cutoff)
    boxes = _loose_bubbles(mask, min_ratio)
    if not 6 <= len(boxes) <= 3000:
        return []
    tilt = 0.
    if candidates and candidates[0][0] > .35 * gray.size:
        # A paper edge may be visible even without any printed grid.
        tl, tr, bl, br = candidates[0][1]
        dx, dy = (tr - tl) + (br - bl)
        if dx > 0 and abs(dy) < .35*dx:
            tilt = dy / dx
    runs, xy, axes = _bubble_runs(boxes, tilt)
    if not runs:
        return []
    columns = _bubble_columns(runs, xy, boxes)
    grids = []
    for column in columns:
        y = np.array([xy[row, 1].mean() for row in column])
        dy = np.diff(y)
        if np.any(abs(dy / np.median(dy) - 1) > .32):
            return []
        pitch = np.median([gap for row in column for gap in np.diff(xy[row, 0])])
        # At least one alignment convention must hold for the entire column.
        # Fit a small amount of drift to allow perspective, but reject a
        # missing first bubble that would silently shift answer labels.
        left = np.array([xy[row[0], 0] for row in column])
        middle = np.array([xy[row, 0].mean() for row in column])
        for centred, x in ((False, left), (True, middle)):
            slope, intercept = np.polyfit(y, x, 1)
            if abs(slope) < .22 and max(abs(x - (slope*y + intercept))) < .28*pitch:
                break
        else:
            return []
        indices = [i for row in column for i in row]
        bw, bh = np.median(boxes[indices, 2:], axis=0)
        # A missed outer contour can turn a double mark into a single
        # mark. Check the space a longer row would occupy before accepting
        # a short row. Never manufacture an answer from this evidence.
        longest = max(map(len, column))
        for row in column:
            if len(row) == longest:
                continue
            step = (xy[row[-1]] - xy[row[0]]) / (len(row) - 1)
            for edge, direction in ((row[-1], 1), (row[0], -1)):
                if direction < 0 and not centred:
                    continue  # Question numbers can sit to the left.
                if centred and longest - len(row) < 2:
                    continue
                # A short, uneven row can underestimate its own spacing.
                # Check both the local prediction and the column pitch.
                for delta in (step, np.array([pitch, 0.])):
                    cx, cy = np.rint((xy[edge] + delta * direction) @ axes.T).astype(int)
                    rx, ry = int(.50*bw), int(.50*bh)
                    patch = mask[max(0, cy-ry):cy+ry+1, max(0, cx-rx):cx+rx+1]
                    if patch.size and np.count_nonzero(patch) > .15*patch.size:
                        return []
        # Do not mistake a broken row for two valid but shorter segments.
        for row in column:
            start, end = xy[row[0]], xy[row[-1]]
            for edge, direction in ((start, -1), (end, 1)):
                distance = (xy[:, 0] - edge[0]) * direction
                nearby = (distance > .5*pitch) & (distance < 2.25*pitch)
                nearby &= abs(xy[:, 1] - edge[1]) < .45*bh
                if np.any(nearby) and not any(column is not other and
                        any(nearby[r[0]] or nearby[r[-1]] for r in other) for other in columns):
                    return []
        margin = np.array([bw, bh]) * .68
        lo, hi = xy[indices].min(axis=0)-margin, xy[indices].max(axis=0)+margin
        width, height = np.ceil(hi-lo).astype(int)
        quad = np.float32((lo + [[0, 0], [width, 0], [0, height], [width, height]]) @ axes.T)
        if np.any(quad < 0) or np.any(quad >= gray.shape[::-1]):
            return []
        rows = [[tuple(map(int, (*np.rint(xy[i]-lo), *boxes[i, 2:]))) for i in row]
                for row in column]
        grids.append(_Grid(width*height, quad, int(width), int(height), rows))
    return _order_grids(grids)


def _paper_outline(gray):
    """Estimate a light page on a darker surface, even when a corner is clipped."""
    h, w = gray.shape
    blur = cv2.GaussianBlur(gray, (5, 5), 0)
    corners = [blur[y:y+6, x:x+6] for y in (0, h-6) for x in (0, w-6)]
    background = max(np.median(p) for p in corners)
    mask = cv2.threshold(blur, background + 12, 255, cv2.THRESH_BINARY)[1]
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not contours:
        return None
    contour = max(contours, key=cv2.contourArea)
    if cv2.contourArea(contour) < .35 * gray.size:
        return None
    # Text crossing the crop boundary can create small notches. Use the
    # convex envelope only if the ordinary contour cannot give four edges.
    quad = _paper_sides(contour, contour, w, h)
    if quad is None:
        quad = _paper_sides(contour, cv2.convexHull(contour), w, h)
    return quad


def _paper_sides(contour, boundary, w, h, *, edge=2, reach=.8):
    outline = cv2.approxPolyDP(boundary, .004 * cv2.arcLength(boundary, True), True)[:, 0]
    sides = []
    limit = np.array([w-1-edge, h-1-edge])
    for a, b in zip(outline, np.roll(outline, -1, axis=0)):
        # Ignore segments along the crop boundary, not the paper itself.
        if np.any(((a <= edge) & (b <= edge)) | ((a >= limit) & (b >= limit))):
            continue
        if np.linalg.norm(a-b) > .12 * min(h, w):
            sides.append(np.cross(np.r_[a, 1.], np.r_[b, 1.]))
    if len(sides) != 4:
        return None
    points = []
    for i, side in enumerate(sides):
        x, y, z = np.cross(sides[i-1], side)
        if abs(z) < 1:
            return None
        points.append([x/z, y/z])
    quad = _fit_frame(contour, np.float32(points))
    if not cv2.isContourConvex(quad) or np.any(abs(quad / [w, h] - .5) > reach):
        return None
    result = reorder(quad)
    return result if cv2.isContourConvex(result[[0, 1, 3, 2]]) else None


def _panel_transform(panel):
    w, h = panel.width, panel.height
    src = np.float32([[0, 0], [w, 0], [0, h], [w, h]])
    return cv2.getPerspectiveTransform(src, panel.quad)


def _recover_panels(page, initial):
    """Require matching bubble locations from two independent segmentations."""
    first = None
    matches = 0
    reference = None
    # Retain the standard detection when it worked on a newly fitted page.
    standard = ((1, 9), (1, 5), (1, 18), (1, 32), (1.5, 12), (2, 9))
    # Retry at intermediate contrasts only when the original passes
    # failed to corroborate a grid. A conflict always terminates recovery.
    extra = ((1, 3), (1, 7), (1, 30), (1, 36))
    # Small joined digits can resemble bubbles. Only filter these when
    # no normal segmentation succeeded, and require two matching reads.
    strict = ((1, 7), (1, 18))
    for index, (scale, cutoff) in enumerate(standard + extra + strict):
        if index == len(standard) and matches >= 2:
            break
        if index == len(standard) + len(extra) and matches:
            break
        # Bound memory on phones. Upsampling is only for small, jagged contours.
        if page.size * scale**2 > 6000000:
            continue
        image = page if scale == 1 else cv2.resize(
            page, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
        if index == 0:
            grids = initial
        elif index >= len(standard) + len(extra):
            grids = _borderless_grids(image, [], cutoff, min_ratio=.76)
        else:
            grids = _borderless_grids(image, [], cutoff)
        if not grids:
            continue
        signature = []
        centres = []
        for g in grids:
            g.quad *= np.float32([page.shape[1]/image.shape[1], page.shape[0]/image.shape[0]])
            signature.append([len(row) for row in g.rows])
            transform = _panel_transform(g)
            points = np.float32([b[:2] for row in g.rows for b in row])
            centres.extend(cv2.perspectiveTransform(points[None], transform)[0])
        if reference is None:
            first = grids
            reference = signature
            positions = np.array(centres)
            diameter = np.median([min(b[2:]) for g in grids for row in g.rows for b in row])/scale
        elif signature != reference or np.max(np.linalg.norm(positions-centres, axis=1)) > .25*diameter:
            return []
        matches += 1
    return first if matches >= 2 else []


def _borderless_page(gray, candidates):
    # A tilted page crossing the photo boundary can leave a convincing
    # fragment of a column. Rectify it before accepting a partial run.
    framed = bool(candidates) and candidates[0][0] > .35 * gray.size
    corners = candidates[0][1] if framed else _paper_outline(gray)
    clipped = corners is not None and (np.any(corners < 0) or np.any(corners >= gray.shape[::-1]))
    if not framed and not clipped:
        direct = _borderless_grids(gray, candidates)
        if direct:
            return direct
    if corners is None:
        return []
    tl, tr, bl, br = corners
    width = int((np.linalg.norm(tr-tl) + np.linalg.norm(br-bl))/2)
    height = int((np.linalg.norm(bl-tl) + np.linalg.norm(br-tr))/2)
    if min(width, height) < 12 or width*height > 2*gray.size:
        return []
    page = _warp(gray, corners, width, height)
    panels = _borderless_grids(page, [])
    if not panels and framed:
        direct = _borderless_grids(gray, candidates)
        if direct:
            return direct
    if not panels or not framed:
        panels = _recover_panels(page, panels)
    source = np.float32([[0, 0], [width, 0], [0, height], [width, height]])
    inverse = cv2.getPerspectiveTransform(source, corners)
    for panel in panels:
        panel.quad = cv2.perspectiveTransform(panel.quad[None], inverse)[0]
        panel.area = cv2.contourArea(panel.quad[[0, 1, 3, 2]])
        if np.any(panel.quad < 0) or np.any(panel.quad >= gray.shape[::-1]):
            # Padding may extend past the photo, but actual bubbles may not.
            transform = _panel_transform(panel)
            bounds = np.float32([[x+u*w/2, y+v*h/2] for row in panel.rows for x, y, w, h in row
                                 for u in (-1, 1) for v in (-1, 1)])
            points = cv2.perspectiveTransform(bounds[None], transform)[0]
            # A cropped contour can shrink to the last pixel and appear
            # complete. Require visible space beyond its projected bounds.
            if np.any(points <= 0) or np.any(points >= np.array(gray.shape[::-1])-1):
                return []
    return panels


def _irregular_grid(rows):
    """Look for inconsistent loop shapes and spacing after page correction."""
    if len(rows) < 3 or sum(map(len, rows)) < 9:
        return False
    wh = np.array([b[2:] for row in rows for b in row], dtype=float)
    size = np.median(wh)
    # Perspective can scale a printed column gradually. Neighbouring
    # choices should still have similar aspect ratios and line direction.
    ratios = np.log(wh[:, 0] / wh[:, 1])
    gaps = np.vstack([np.diff(np.array(row)[:, :2], axis=0) for row in rows])
    skew = gaps[:, 1] - gaps[:, 0] * np.median(gaps[:, 1] / np.maximum(gaps[:, 0], 1))
    return (np.std(ratios) > max(.075, 1.6/size)
            and np.std(skew) > max(1.0, .04*size))


def _noise_recovery(gray, candidates):
    """Corroborate large printed outlines obscured by fine screen/camera noise.

    Smoothing is used for geometry only; mark measurements still use the
    original photograph. Never replace an existing or irregular layout.
    """
    if not candidates or gray.size > 6000000:
        return []
    reference = None
    for sigma in (1.0, 3.0):
        image = cv2.GaussianBlur(gray, (0, 0), sigma)
        observed, grids = _locate_grids(image, recover_noise=False)
        if (not grids or _missing_panel(observed, grids)
                or _missing_panel(candidates, grids)
                or _shifted_start(grids) or _inset_sibling(grids)):
            return []
        signature = [list(map(len, grid.rows)) for grid in grids]
        if any(len(grid.rows) < 3 for grid in grids):
            return []
        points = []
        diameters = []
        for grid in grids:
            transform = _panel_transform(grid)
            local = np.float32([b[:2] for row in grid.rows for b in row])
            projected = cv2.perspectiveTransform(local[None], transform)[0]
            # Express the contour diameter in original-photo coordinates.
            edge = local + np.float32([min(b[2:]) / 2 for row in grid.rows for b in row])[:, None] * [1, 0]
            mapped = cv2.perspectiveTransform(edge.astype(np.float32)[None], transform)[0]
            diameters.extend(2 * np.linalg.norm(mapped - projected, axis=1))
            points.extend(projected)
        diameter = float(np.median(diameters))
        # Stronger smoothing must remain small relative to the outlines.
        if diameter < 24:
            return []
        if reference is None:
            reference = signature, np.asarray(points), diameter, grids
        elif (signature != reference[0]
              or np.max(np.linalg.norm(reference[1] - points, axis=1)) > .15 * min(diameter, reference[2])):
            return []
    return reference[3]


def _locate_grids(gray, *, recover_noise=True):
    alternatives = {}
    candidates = _quad_candidates(gray, .006, .97, refine=True, alternates=alternatives)
    grids = _auto_grids(gray, candidates, alternatives)
    # Check for damaged sibling panels at their original size before joining.
    if len(grids) > 1 and not _missing_panel(candidates, grids):
        grids = _join_divided_columns(gray, grids)
    if not grids:
        grids = _borderless_page(gray, candidates)
    if any(_irregular_grid(grid.rows) for grid in grids):
        # Reject the whole page, including the explicit-size fallback.
        return [], []
    if not grids and recover_noise:
        grids = _noise_recovery(gray, candidates)
    return candidates, grids


def _rescue_paper(gray):
    """Fit all four sides, allowing a paper corner outside the photo."""
    if min(gray.shape) < 96 or gray.size > 6000000:
        return None, None
    h, w = gray.shape
    # Estimate surroundings along the image edges and compensate gradual shadow.
    corners = _paper_outline(gray)
    if corners is None:
        surface = np.minimum(gray[:6].mean(axis=0), gray[-6:].mean(axis=0))
        if np.percentile(surface, 10) > 165:
            return gray, np.eye(3)
        line = np.interp(np.arange(w), [0, w - 1], [np.median(surface[:4]), np.median(surface[-4:])])
        mask = (cv2.GaussianBlur(gray, (5, 5), 0) > np.clip(1.65 * line, 45, 200).astype(np.uint8)).astype(
            np.uint8
        ) * 255
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
        contour = max(
            cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0],
            key=cv2.contourArea,
            default=None,
        )
        if contour is not None and cv2.contourArea(contour) > 0.23 * gray.size:
            corners = _paper_sides(contour, cv2.convexHull(contour), w, h, edge=8, reach=1.05)
    if corners is None:
        return None, None
    tl, tr, bl, br = corners
    W = round((np.linalg.norm(tl - tr) + np.linalg.norm(bl - br)) / 2)
    H = round((np.linalg.norm(tl - bl) + np.linalg.norm(tr - br)) / 2)
    if min(W, H) < 80 or W * H > gray.size * 2:
        return None, None
    inv = cv2.getPerspectiveTransform(np.float32([[0, 0], [W, 0], [0, H], [W, H]]), corners)
    return cv2.warpPerspective(gray, inv, (W, H), flags=cv2.WARP_INVERSE_MAP | cv2.INTER_CUBIC), inv


def _rescue_flat(page):
    """Correct brightness for shape matching only. Never score this image."""
    small = cv2.resize(page, None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA)
    bg = cv2.dilate(small, np.ones((13, 13), np.uint8))
    bg = cv2.resize(cv2.GaussianBlur(bg, (9, 9), 2), page.shape[::-1])
    return cv2.divide(page, bg, scale=255)


def _rescue_bubbles(mask):
    contours, tree = cv2.findContours(mask, cv2.RETR_TREE, cv2.CHAIN_APPROX_SIMPLE)
    out = []
    accepted = set()
    for i, c in enumerate(contours):
        x, y, w, h = cv2.boundingRect(c)
        if min(w, h) < 6 or max(w, h) > 100 or not 0.60 < w / h < 1.85:
            continue
        a = cv2.contourArea(c)
        if not 0.48 * w * h < a < 0.87 * w * h or a < 0.82 * cv2.contourArea(cv2.convexHull(c)):
            continue
        if tree[0, i, 3] in accepted:
            continue
        accepted.add(i)
        M = cv2.moments(c)
        out.append((M["m10"] / a, M["m01"] / a, w, h))
    if len(out) < 10:
        return []
    boxes = np.array(out)
    size = np.median(boxes[:, 2:], axis=0)
    return boxes[np.all((boxes[:, 2:] >= 0.70 * size) & (boxes[:, 2:] <= 1.36 * size), axis=1)]


def _rescue_centres(norm):
    """Cluster outlines visible at two or more contrast levels."""
    samples = []
    for t in (125, 160, 185, 200, 208, 214, 219, 224, 229, 234):
        b = _rescue_bubbles(cv2.threshold(norm, t, 255, cv2.THRESH_BINARY_INV)[1])
        if len(b) > 2500:
            return []
        if len(b):
            samples.append(b)
    if not samples:
        return []
    size = np.median(max(samples, key=len)[:, 2:], axis=0)
    # Group persistent outlines across contrast levels.
    ids = np.zeros(norm.shape, np.int32)
    groups = [[]]
    for b in samples:
        for box in b[np.all((b[:, 2:] >= 0.63 * size) & (b[:, 2:] <= 1.4 * size), axis=1)]:
            x, y = map(round, box[:2])
            i = ids[y, x]
            if not i:
                i = len(groups)
                groups.append([])
                cv2.circle(ids, (x, y), max(2, round(0.26 * min(size))), i, -1)
            groups[i].append(box)
    pts = np.array([np.mean(g, axis=0) for g in groups[1:] if len(g) >= 2])
    if not 10 <= len(pts) <= 3500:
        return []
    size = np.median(pts[:, 2:], axis=0)
    return pts[np.all((pts[:, 2:] >= 0.74 * size) & (pts[:, 2:] <= 1.31 * size), axis=1)]


def _rescue_runs(b):
    bw, bh = np.median(b[:, 2:], axis=0)
    rows = []
    for pt in b[b[:, 1].argsort()]:
        if not rows or pt[1] - rows[-1][0][1] > 0.74 * bh:
            rows.append([])
        rows[-1].append(pt)
    deltas = []
    for row in rows:
        row.sort(key=lambda x: x[0])
        deltas.extend(np.diff([pt[0] for pt in row]))
    if not deltas:
        return []
    pitch = np.median(deltas)
    if not 1.04 * bw < pitch < 3.4 * bw:
        return []
    result = []
    for row in rows:
        current = []
        for pt in row:
            if current and abs(pt[0] - current[-1][0] - pitch) > 0.25 * pitch:
                if len(current) >= 2:
                    result.append(np.array(current))
                current = []
            current.append(pt)
        if len(current) >= 2:
            result.append(np.array(current))
    return result


def _rescue_match(norm, b):
    """Learn hollow and filled templates from this page, independently of the key."""
    w, h = np.median(b[:, 2:], axis=0)
    rx, ry = round(w * 0.50), round(h * 0.50)
    white = []
    dark = []
    for x, y, bw, bh in b:
        x, y = round(x), round(y)
        tile = norm[y - ry : y + ry + 1, x - rx : x + rx + 1]
        if tile.shape != (2 * ry + 1, 2 * rx + 1):
            continue
        (white if tile[ry - 1 : ry + 2, rx - 1 : rx + 2].mean() > 175 else dark).append(tile)
    if len(white) < 5 or len(dark) < 3:
        return []
    result = []
    for group in (white, dark):
        template = np.median(group, axis=0).astype(np.uint8)
        corr = cv2.matchTemplate(norm, template, cv2.TM_CCOEFF_NORMED)
        local = cv2.dilate(corr, np.ones((2 * ry + 1, 2 * rx + 1), np.uint8))
        yy, xx = np.where((corr >= local) & (corr > 0.50))
        if len(xx) > 5000:
            return []
        for x, y in zip(xx, yy):
            result.append([x + rx, y + ry, w, h, corr[y, x], int(group is white)])
    return np.array(result)


def _rescue_fuse(norm, b):
    bw, bh = np.median(b[:, 2:], axis=0)
    kernel = (max(3, int(0.21 * bw) | 1), max(3, int(0.21 * bh) | 1))
    core = cv2.blur(norm, kernel)

    def good(x, y):
        v = core[round(y), round(x)]
        return v <= 124 or v >= 214

    keep = [p for p in b if good(*p[:2]) and (p[3] > 0.82 * bh or core[round(p[1]), round(p[0])] < 125)]
    if len(keep) < 10:
        return []
    loc = np.zeros(norm.shape, np.uint8)
    for x, y, w, h in keep:
        cv2.circle(loc, (round(x), round(y)), round(0.60 * bw), 1, -1)
    if len(keep) > 2500:
        return []
    for x, y, w, h, corr, empty in _rescue_match(norm, np.array(keep)):
        if corr < 0.68 or loc[int(y), int(x)] or not good(x, y):
            continue
        if (core[int(y), int(x)] >= 214) != bool(empty):
            continue
        keep.append([x, y, w, h])
    return np.array(keep), loc


def _rescue_recover(gray, count):
    """Rescue only complete, repeated rows with a known question count."""
    if not 5 <= count <= 200:
        return []
    page, inv = _rescue_paper(gray)
    if page is None:
        return []
    norm = _rescue_flat(page)
    b = _rescue_centres(norm)
    if len(b) < 10:
        return []
    fused = _rescue_fuse(norm, b)
    if not fused:
        return []
    b, loc = fused
    rows = [r for r in _rescue_runs(b) if any(loc[round(p[1]), round(p[0])] for p in r)]
    if len(rows) != count:
        return []
    sizes = np.vstack(rows)[:, 2:]
    bw, bh = np.median(sizes, axis=0)
    # A direct scan lacks the four independent page edges used for photos.
    # Require repeatable printed loop dimensions before trusting its spacing.
    if np.array_equal(inv, np.eye(3)) and np.any(np.std(sizes, axis=0) > .03 * np.array([bw, bh])):
        return []
    pitch = np.median(np.concatenate([np.diff(row[:, 0]) for row in rows]))
    if any(len(row) > 10 or np.ptp(row[:, 1]) > 0.48 * bh for row in rows):
        return []
    bands = []
    for row in rows:
        if not bands or row[:, 1].mean() - bands[-1][0][:, 1].mean() > 0.74 * bh:
            bands.append([])
        bands[-1].append(row)
    if len(bands) < 5 or any(len(band) != len(bands[0]) for band in bands):
        return []
    cols = list(zip(*[sorted(band, key=lambda r: r[0, 0]) for band in bands]))
    grids = []
    pixels = 0
    for column in cols:
        y = np.array([row[:, 1].mean() for row in column])
        dy = np.diff(y)
        if (np.min(dy) < 1.02 * bh or np.max(abs(dy / np.median(dy) - 1)) > .22
                or np.std(dy) > .075 * np.median(dy)):
            return []
        left = np.array([row[0, 0] for row in column])
        middle = np.array([row[:, 0].mean() for row in column])

        def residual(x):
            fit = np.polyval(np.polyfit(y, x, 1), y)
            return max(abs(fit - x))

        if min(residual(left), residual(middle)) > 0.16 * pitch:
            return []
        widest = max(map(len, column))
        centred = residual(left) > 0.16 * pitch
        for row in column:
            if len(row) == widest:
                continue
            # Require room for a full-width row. Inspect unused positions.
            gap = pitch * ((widest - len(row)) / 2 if centred else widest - len(row))
            for p, direction in [(row[-1], 1)] + ([(row[0], -1)] if centred else []):
                end = p[:2] + [direction * gap, 0]
                corner = cv2.perspectiveTransform(end.reshape(1, 1, 2), inv)[0, 0]
                if min(*corner, *(np.array(gray.shape[::-1]) - corner)) < 0.55 * min(bw, bh):
                    return []
                if gap < 0.9 * pitch:
                    continue
                cx, cy = np.rint(p[:2] + [direction * pitch, 0]).astype(int)
                rx, ry = round(0.43 * bw), round(0.43 * bh)
                region = norm[cy - ry : cy + ry + 1, cx - rx : cx + rx + 1]
                if not region.size or np.mean(region < 225) > 0.17:
                    return []
        pts = np.vstack(column)
        lo = np.floor(pts[:, :2].min(axis=0) - [bw * 0.68, bh * 0.68])
        hi = np.ceil(pts[:, :2].max(axis=0) + [bw * 0.68, bh * 0.68])
        w, h = map(int, hi - lo)
        pixels += 4 * w * h
        if pixels > 14000000:
            return []
        corners = np.float32(lo + [[0, 0], [w, 0], [0, h], [w, h]])
        quad = cv2.perspectiveTransform(corners[None], inv)[0]
        bounds = np.vstack([pts[:, :2] + [u * bw * 0.50, v * bh * 0.50] for u in (-1, 1) for v in (-1, 1)])
        projected = cv2.perspectiveTransform(bounds[None], inv)[0]
        if np.any(projected <= 0) or np.any(projected >= np.array(gray.shape[::-1]) - 1):
            return []
        # Take the same interior measurement on the original image.
        local = [
            [tuple(map(round, (*((p[:2] - lo) * 2), bw * 1.65, bh * 1.65))) for p in row] for row in column
        ]
        grids.append(_Grid(cv2.contourArea(quad[[0, 1, 3, 2]]), quad, 2 * w, 2 * h, local))
    if max(g.height for g in grids) * sum(g.width for g in grids) > 15000000:
        return []
    return grids


def _shifted_start(grids):
    """One shorter row aligned right can mean a missing first mark.

    Check the local pitch against neighbouring full rows. A legitimately
    centred row starts half a pitch later when it has one fewer choice.
    """
    for grid in grids:
        rows = grid.rows
        if len(rows) < 3:
            continue
        for i, row in enumerate(rows):
            peers = [r for r in rows[max(0, i-2):i+3] if len(r) == len(row)+1]
            if len(peers) < 2:
                continue
            pitch = (row[-1][0]-row[0][0]) / (len(row)-1)
            if all(row[0][0]-r[0][0] > .76*pitch and
                   abs(row[-1][0]-r[-1][0]) < .24*pitch for r in peers):
                return True
    return False


def _inset_sibling(grids):
    """Detect a false frame running through the two outer bubble centres.

    A narrower panel can be legitimate. Only request a second measurement
    when a wider sibling is present and both margins repeatedly measure one
    whole option pitch, placing the two missing options on the frame itself.
    """
    if len(grids) < 2:
        return False
    widest = max(len(row) for grid in grids for row in grid.rows)
    for grid in grids:
        rows = grid.rows
        if len(rows) < 5 or any(len(row) != widest - 2 for row in rows):
            continue
        margins = []
        for row in rows:
            pitch = (row[-1][0] - row[0][0]) / (len(row) - 1)
            margins.append((row[0][0]/pitch, (grid.width-row[-1][0])/pitch))
        if np.mean(np.all(np.abs(np.asarray(margins)-1) < .18, axis=1)) > .8:
            return True
    return False


def _suspect_panel(grids):
    """A damaged frame can cut through the first or last bubble."""
    return any(
        min(row[0][0] / row[0][2], (grid.width - row[-1][0]) / row[-1][2]) < 0.58
        for grid in grids
        if len(grid.rows) >= 5
        for row in grid.rows
    )


def _auto_fills(gray, rows, cfg):
    """Measure each real bubble at its own centre. Zero padding is never graded."""
    size = int(np.median([max(w, h) for row in rows for _, _, w, h in row]))
    norm = cv2.GaussianBlur(normalise_lighting(gray, size, size), (3, 3), 0)
    ink = norm < cfg.ink_level
    faint = set()
    fills = np.zeros((len(rows), max(map(len, rows))), np.float32)
    centres = {}
    for r, row in enumerate(rows):
        for c, (x, y, w, h) in enumerate(row):
            centres[r, c] = (x, y, int(.45 * min(w, h)))
            # Keep the entire sampling rectangle inside the clear interior,
            # allowing for thick outlines and blur on small camera images.
            fraction = cfg.interior * (.30 if min(w, h) < 22 else .38)
            dx, dy = max(1, int(w * fraction)), max(1, int(h * fraction))
            patch = np.s_[y-dy:y+dy+1, x-dx:x+dx+1]
            fills[r, c] = ink[patch].mean()
            # Light shading or an erasure should prompt inspection even when
            # a different, dark option was selected in the same row.
            intensity = float(norm[patch].mean())
            if (110 <= intensity < 202 or
                    (202 <= intensity < 223 and fills[r, c] < .08
                     and np.mean(norm[patch] < 215) > .35)):
                faint.add(r)
    return fills, centres, faint


def _pick_grade_box(cands, grid_quad: np.ndarray, grid_area: float, shape):
    """Optional box below the grid where the score is printed."""
    edges = grid_quad.reshape(-1, 4, 2)
    bottom = edges[:, 3] - edges[:, 2]
    slope = np.median(bottom[:, 1] / np.maximum(1, bottom[:, 0]))
    gy_bottom = np.max(grid_quad[:, 1] - slope * grid_quad[:, 0])
    best = None
    for area, quad in cands:
        if area >= grid_area * 0.98 or area < grid_area * 0.01:
            continue
        cy = np.mean(quad[:, 1] - slope * quad[:, 0])
        if cy <= gy_bottom:
            continue
        if best is None or area > best[0]:
            best = (area, quad)
    return best[1] if best else None


# ----------------------------------------------------------------------------
# bubble reading
# ----------------------------------------------------------------------------
def normalise_lighting(gray: np.ndarray, cw: int, ch: int) -> np.ndarray:
    """Divide out the paper brightness so shadows / gradients vanish: paper ~255, ink well below."""
    small = cv2.resize(gray, None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA)
    k = int(max(cw, ch) * 0.25 * 1.8) | 1
    background = cv2.morphologyEx(small, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    background = cv2.GaussianBlur(background, (0, 0), max(k / 4, 1))
    background = cv2.resize(background, (gray.shape[1], gray.shape[0]), interpolation=cv2.INTER_LINEAR)
    norm = gray.astype(np.float32) / np.maximum(background.astype(np.float32), 1.0) * 255.0
    return np.clip(norm, 0, 255).astype(np.uint8)


def read_fills(warped_gray: np.ndarray, cfg: OMRConfig, cw: int, ch: int, centres=None) -> np.ndarray:
    """Fraction of the bubble interior that is inked, shape (questions, choices).

    Only the inside of each bubble is measured, so the printed outline never counts as a mark,
    whatever the lighting. ``centres`` come from bubble_centres(); cell centres are the fallback.
    """
    g = cv2.GaussianBlur(normalise_lighting(warped_gray, cw, ch), (3, 3), 0)
    ink = (g < cfg.ink_level).astype(np.uint8)
    centres = centres or {}
    fills = np.zeros((cfg.questions, cfg.choices), dtype=np.float32)
    for r in range(cfg.questions):
        for c in range(cfg.choices):
            ccx, ccy = c * cw + cw / 2, r * ch + ch / 2
            half_w, half_h = cw * 0.2, ch * 0.2  # default: a window around the cell centre
            cx, cy = ccx, ccy
            if (r, c) in centres:
                bx, by, rad = centres[(r, c)]
                if abs(bx - ccx) < 0.3 * cw and abs(by - ccy) < 0.3 * ch:  # trust the blob only if sane
                    cx, cy = bx, by
                    half_w = float(np.clip(rad * cfg.interior, cw * 0.12, cw * 0.25))
                    half_h = float(np.clip(rad * cfg.interior * 0.8, ch * 0.12, ch * 0.25))
            x0, x1 = int(max(cx - half_w, 0)), int(min(cx + half_w, g.shape[1]))
            y0, y1 = int(max(cy - half_h, 0)), int(min(cy + half_h, g.shape[0]))
            region = ink[y0:y1, x0:x1]
            fills[r, c] = region.mean() if region.size else 0.0
    return fills


def bubble_centres(warped_gray: np.ndarray, cfg: OMRConfig, cw: int, ch: int) -> dict[tuple[int, int], tuple[int, int, int]]:
    """Real (cx, cy, radius) of each printed bubble, so feedback lands on uneven printed sheets too."""
    out: dict[tuple[int, int], tuple[int, int, int]] = {}
    for x, y, w, h in _bubble_blobs(warped_gray, cfg, cw, ch):
        cx, cy = x + w // 2, y + h // 2
        r, col = cy // ch, cx // cw
        if 0 <= r < cfg.questions and 0 <= col < cfg.choices and (r, col) not in out:
            out[(r, col)] = (cx, cy, int(0.45 * min(w, h)))
    return out


def mark_threshold(fills: np.ndarray, cfg: OMRConfig) -> float:
    """Adapt the mark threshold to typical ink coverage on this sheet."""
    row_max = fills.max(axis=1)
    strong = row_max[row_max >= cfg.min_fill]
    ref = float(np.percentile(strong, 75)) if strong.size else 0.0
    return max(cfg.min_fill, cfg.relative_fill * ref)


def decide_marks(fills: np.ndarray, cfg: OMRConfig) -> list[list[int]]:
    threshold = mark_threshold(fills, cfg)
    return [[int(i) for i in np.where(row >= threshold)[0]] for row in fills]


# ----------------------------------------------------------------------------
# drawing
# ----------------------------------------------------------------------------
def _draw_feedback(canvas: np.ndarray, questions: list[QuestionResult], cw: int, ch: int, centres=None) -> np.ndarray:
    """Draw marks on a flattened grid canvas (width = choices*cell, height = questions*cell)."""
    out = np.zeros_like(canvas)
    default_r = int(min(cw, ch) * 0.36)
    centres = centres or {}

    def centre(q: int, c: int):
        if (q, c) in centres:
            return centres[(q, c)][:2]
        return (c * cw + cw // 2, q * ch + ch // 2)

    def rad(q: int, c: int) -> int:
        return centres[(q, c)][2] if (q, c) in centres else default_r

    for q in questions:
        r = q.number - 1
        if q.status == STATUS_CORRECT:
            cv2.circle(out, centre(r, q.correct), rad(r, q.correct), GREEN, cv2.FILLED)
        elif q.status == STATUS_WRONG:
            cv2.circle(out, centre(r, q.correct), rad(r, q.correct), GREEN, cv2.FILLED)
            cv2.circle(out, centre(r, q.selected[0]), rad(r, q.selected[0]), RED, cv2.FILLED)
        elif q.status == STATUS_SKIPPED:
            cv2.circle(out, centre(r, q.correct), rad(r, q.correct), YELLOW, cv2.FILLED)
        else:  # multiple marks: flag each marked bubble in orange, show the right one in green
            cv2.circle(out, centre(r, q.correct), rad(r, q.correct), GREEN, cv2.FILLED)
            for s in q.selected:
                cv2.circle(out, centre(r, s), rad(r, s), ORANGE, cv2.FILLED)
    return out


def _blend(base: np.ndarray, overlay: np.ndarray, alpha: float = 0.55) -> np.ndarray:
    mask = overlay.any(axis=2)
    result = base.copy()
    result[mask] = cv2.addWeighted(base, 1 - alpha, overlay, alpha, 0)[mask]
    return result


def _score_card(text_lines: list[str], size=(325, 150)) -> np.ndarray:
    w, h = size
    card = np.full((h, w, 3), 255, np.uint8)
    y = int(h * 0.42) if len(text_lines) > 1 else h // 2 + 14
    for i, line in enumerate(text_lines):
        scale = 1.3 if i == 0 else 0.75
        thick = 3 if i == 0 else 2
        (tw, th), _ = cv2.getTextSize(line, cv2.FONT_HERSHEY_SIMPLEX, scale, thick)
        cv2.putText(card, line, ((w - tw) // 2, y), cv2.FONT_HERSHEY_SIMPLEX, scale, (200, 0, 0), thick, cv2.LINE_AA)
        y += int(h * 0.32)
    return card


# ----------------------------------------------------------------------------
# main entry point
# ----------------------------------------------------------------------------
def _fail(msg: str, stages: dict) -> GradeResult:
    return GradeResult(ok=False, error=msg, stages=stages)


@dataclass
class KeyReading:
    answers: list[Optional[int]]
    counts: list[int]
    grid_sizes: list[int]


def _resize_input(image, max_side):
    h, w = image.shape[:2]
    scale = min(1.0, max_side / max(h, w))
    if scale >= 1:
        return image
    return cv2.resize(image, (max(1, int(w * scale)), max(1, int(h * scale))), interpolation=cv2.INTER_AREA)


_UNCLEAR = ("Too many bubble interiors are unclear. Use a higher resolution "
            "photo in even lighting so empty bubbles are white.")


def _unclear_interiors(fills, counts, grid_sizes=None):
    # At low resolution thick outlines can bleed into the interior of
    # nearly every bubble. A high sheet-wide background plus many weak
    # secondary marks makes a numeric score unsafe, even with review flags.
    def unclear(values, options):
        if len(options) < 3:
            return False
        real = values[np.arange(values.shape[1]) < np.asarray(options)[:, None]]
        weak = real[(real > 0) & (real < .85)]
        return (weak.size >= .5 * real.size and np.median(weak) >= .15
                and np.count_nonzero((weak >= .30) & (weak <= .55)) >= .05 * real.size)

    if unclear(fills, counts):
        return True
    # A blurred panel can be hidden by clean panels in a sheet-wide average.
    offset = 0
    for size in grid_sizes or []:
        if unclear(fills[offset:offset+size], counts[offset:offset+size]):
            return True
        offset += size
    return False


def read_marked_key(image: np.ndarray) -> KeyReading:
    """Read a teacher's marked reference. Keep ambiguous or blank rows unresolved."""
    if image is None or not image.size:
        raise ValueError("Upload a readable photo of the answer sheet.")
    cfg = OMRConfig(auto_detect=True, answer_key=[])
    gray = cv2.cvtColor(_resize_input(image, cfg.max_side), cv2.COLOR_BGR2GRAY)
    candidates, grids = _locate_grids(gray)
    if _missing_panel(candidates, grids) or _shifted_start(grids) or _inset_sibling(grids):
        raise ValueError("Part of the teacher sheet could not be read. Retake the full page or use a scan.")
    if not grids:
        raise ValueError("Could not verify the reference sheet. Use a printed grid with clearly filled answers.")
    counts = [len(row) for grid in grids for row in grid.rows]
    fills = np.zeros((len(counts), max(counts)), np.float32)
    start = 0
    faint = set()
    for grid in grids:
        tile = _warp(gray, grid.quad, grid.width, grid.height)
        values, _, light = _auto_fills(tile, grid.rows, cfg)
        faint.update(start + i for i in light)
        fills[start:start+len(grid.rows), :values.shape[1]] = values
        start += len(grid.rows)
    if _unclear_interiors(fills, counts, [len(grid.rows) for grid in grids]):
        raise ValueError(_UNCLEAR)
    threshold = mark_threshold(fills, cfg)
    answers = []
    for row, picks in zip(fills, decide_marks(fills, cfg)):
        certain = len(answers) not in faint and len(picks) == 1 and not np.any(np.abs(row - threshold) <= .10)
        answers.append(picks[0] if certain else None)
    return KeyReading(answers, counts, [len(grid.rows) for grid in grids])


def grade_image(img_bgr: np.ndarray, cfg: OMRConfig, *,
                reviews: Optional[dict[int, list[int]]] = None, include_stages: bool = True,
                feedback: bool = True) -> GradeResult:
    """Grade a photo with optional teacher decisions keyed by 1-based question number.

    As with the answer key, options are zero-based. An empty list confirms a blank.
    The original detection is retained for exports. Disable stages for bulk jobs.
    """
    cfg.validate()
    if img_bgr is None or img_bgr.size == 0:
        return _fail("The image could not be read.", {})

    img = _resize_input(img_bgr, cfg.max_side)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    stages = {}
    if include_stages:
        stages["1 Original"] = img
        stages["2 Grayscale"] = cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR)
        blur = cv2.GaussianBlur(gray, (5, 5), 1)
        stages["3 Blurred"] = cv2.cvtColor(blur, cv2.COLOR_GRAY2BGR)
        stages["4 Canny edges"] = cv2.cvtColor(cv2.Canny(blur, 10, 50), cv2.COLOR_GRAY2BGR)

    cands, grids = _locate_grids(gray)
    recovered = False
    expected_rows = len(cfg.answer_key)
    shifted = _shifted_start(grids)
    inset = _inset_sibling(grids)
    detected_rows = sum(len(g.rows) for g in grids)
    if (cfg.auto_detect and detected_rows <= expected_rows and
            (detected_rows < expected_rows or shifted or inset or _missing_panel(cands, grids) or _suspect_panel(grids))):
        alternate = _rescue_recover(gray, expected_rows)
        if alternate and not _missing_panel(cands, alternate) and not _shifted_start(alternate):
            grids = alternate
            recovered = True
    if inset and not recovered:
        return _fail("Check the outer options and include all panel borders in the photo.", stages)
    if shifted and not recovered:
        return _fail("An option may be missing at the start of a row. Retake the full sheet.", stages)
    if not cands and not grids:
        return _fail("No printed answer grid was verified. Hand-drawn grids are unsupported. Show the full page with at least three regularly spaced rows per borderless column.", stages)
    if _missing_panel(cands, grids):
        return _fail("Some boxes resemble answer grids but could not be verified. "
                     "Check that every answer column is visible. If the form has extra fields, "
                     "try cropping to all answer columns together.", stages)
    detect = bool(grids)
    if detect:
        counts = [len(row) for g in grids for row in g.rows]
        sizes = [len(g.rows) for g in grids]
    else:
        if cfg.auto_detect or cfg.questions > MAX_RELIABLE_QUESTIONS or cfg.expected_counts is not None:
            return _fail("Could not verify the bubble grids. Retake the photo in even light or scan the sheet.", stages)
        # With explicit uniform dimensions only, retain the original lattice
        # reader for damaged outlines if most cells have a verified centre.
        picked, fit = _pick_grid(gray, cands, cfg)
        if picked is None or fit < .85:
            return _fail("No answer grid was found.", stages)
        grid_area, grid_quad = picked
        cw, ch = cell_size(grid_quad, cfg)
        grids = [_Grid(grid_area, grid_quad, cfg.choices * cw, cfg.questions * ch, [])]
        counts = [cfg.choices] * cfg.questions
        sizes = [cfg.questions]

    grade_quad = _pick_grade_box(cands, np.vstack([g.quad for g in grids]),
                                 sum(g.area for g in grids), gray.shape)
    if include_stages:
        contour_view = img.copy()
        for n, grid in enumerate(grids, 1):
            polygon = grid.quad.astype(np.int32)[[0, 1, 3, 2]]
            cv2.polylines(contour_view, [polygon], True, (0, 190, 0), 4)
            if len(grids) > 1:
                x, y = polygon[0]
                cv2.putText(contour_view, str(n), (x, max(30, y - 8)), cv2.FONT_HERSHEY_SIMPLEX,
                            1, (0, 125, 0), 3, cv2.LINE_AA)
        if grade_quad is not None:
            cv2.polylines(contour_view, [grade_quad.astype(np.int32)[[0, 1, 3, 2]]], True, (255, 0, 0), 3)
        stages["5 Detected grids (green) / grade box (blue)"] = contour_view

    error = None
    if cfg.expected_grids is not None and sizes != cfg.expected_grids:
        error = "Detected grid order or size differs from the answer sheet."
    elif cfg.expected_counts is not None and counts != cfg.expected_counts:
        error = "Detected layout differs from the specified options per question."
    elif cfg.expected_counts is None and not cfg.auto_detect and any(n != cfg.choices for n in counts):
        error = "Detected option counts differ from the custom sheet settings."
    elif len(cfg.answer_key) != len(counts):
        error = f"Detected {len(counts)} questions but the key has {len(cfg.answer_key)} entries."
    else:
        for n, (answer, count) in enumerate(zip(cfg.answer_key, counts), 1):
            if not 0 <= answer < count:
                error = f"Question {n} has {count} options. Check the answer key or photo."
                break
    if error:
        # Show exactly what the detector counted even before a key is available.
        detected_centres = []
        for grid in grids:
            src = np.float32([[0, 0], [grid.width, 0], [0, grid.height], [grid.width, grid.height]])
            transform = cv2.getPerspectiveTransform(src, grid.quad)
            for row in grid.rows:
                points = np.float32([[b[0], b[1]] for b in row]).reshape(1, -1, 2)
                projected = cv2.perspectiveTransform(points, transform)[0]
                detected_centres.append(projected.tolist())
                if include_stages:
                    for x, y in projected:
                        cv2.circle(contour_view, (round(x), round(y)), 3, (0, 150, 255), -1)
        return GradeResult(ok=False, error=error, stages=stages, option_counts=counts,
                           grid_sizes=sizes, detected_centres=detected_centres)

    # Place the rectified grids side by side for inspection. Keep each grid's own
    # inverse transform for mapping the feedback back to the camera image.
    gh, gw = max(g.height for g in grids), sum(g.width for g in grids)
    render = feedback or include_stages
    warped = np.full((gh, gw, 3), 255, np.uint8) if render else None
    fills = np.zeros((len(counts), max(counts)), np.float32)
    centres = {}
    offset = start = 0
    faint = set()
    for grid, length in zip(grids, sizes):
        grid.offset = offset
        tile = _warp(img, grid.quad, grid.width, grid.height)
        if render:
            warped[:grid.height, offset:offset+grid.width] = tile
        tile_gray = cv2.cvtColor(tile, cv2.COLOR_BGR2GRAY)
        if detect:
            values, locations, light = _auto_fills(tile_gray, grid.rows, cfg)
            faint.update(start + i for i in light)
        else:
            locations = bubble_centres(tile_gray, cfg, cw, ch)
            values = read_fills(tile_gray, cfg, cw, ch, locations)
        fills[start:start+length, :values.shape[1]] = values
        for (r, c), (x, y, radius) in locations.items():
            centres[start+r, c] = (offset+x, y, radius)
        offset += grid.width
        start += length
    if include_stages:
        stages["6 Flattened grids"] = warped
    if detect:
        # Every auto-detected bubble has an explicit centre.
        cw, ch = gw // max(counts), gh // max(sizes)
    if detect and _unclear_interiors(fills, counts, sizes):
        return _fail(_UNCLEAR, stages)
    if recovered:
        # Secondary detection is restricted to unequivocal interior measurements.
        # Never let an ambiguous recovered mark go straight to scoring.
        real = fills[np.arange(fills.shape[1]) < np.asarray(counts)[:, None]]
        if np.any((real > .14) & (real < .86)):
            return _fail(_UNCLEAR, stages)
    marked = decide_marks(fills, cfg)
    threshold = mark_threshold(fills, cfg)
    reviews = reviews or {}
    for number, picks in reviews.items():
        if not 1 <= number <= len(counts) or any(not 0 <= i < counts[number-1] for i in picks):
            raise ValueError("Review does not match this layout.")

    questions: list[QuestionResult] = []
    correct = wrong = skipped = multiple = 0
    marks = 0.0
    for r, count in enumerate(counts):
        reviewed = r + 1 in reviews
        sel = sorted(set(reviews[r+1])) if reviewed else marked[r]
        row_values = fills[r, :count]
        uncertain = r in faint or bool(np.any(np.abs(row_values - threshold) <= .10))
        key = cfg.answer_key[r]
        if not sel:
            status, m = STATUS_SKIPPED, 0.0
            skipped += 1
        elif len(sel) > 1:
            status, m = STATUS_MULTIPLE, -cfg.marks_wrong
            multiple += 1
        elif sel[0] == key:
            status, m = STATUS_CORRECT, cfg.marks_correct
            correct += 1
        else:
            status, m = STATUS_WRONG, -cfg.marks_wrong
            wrong += 1
        marks += m
        questions.append(QuestionResult(
            r + 1, status, sel, key, [round(float(f), 3) for f in row_values], m,
            detected=marked[r], reviewed=reviewed, uncertain=uncertain,
            margin=round(float(np.min(np.abs(row_values - threshold))), 4),
        ))

    total = len(counts) * cfg.marks_correct
    marks = max(marks, 0.0)
    pct = round(100.0 * marks / total, 1) if total else 0.0
    grade, remark = grade_for(pct)

    # feedback on the flattened grid
    overlay = _draw_feedback(warped, questions, cw, ch, centres) if render else None
    warped_marked = None
    if include_stages:
        warped_marked = _blend(warped, overlay)
        stages["7 Feedback on flattened grid"] = warped_marked
    del warped, tile

    # warp feedback (and the score card) back onto the original photo
    back = np.zeros_like(img) if render else None
    question_index = 0
    for grid in grids:
        w, h = grid.width, grid.height
        if render:
            tile = overlay[:h, grid.offset:grid.offset+w]
        x, y, rw, rh = cv2.boundingRect(grid.quad)
        rw, rh = min(img.shape[1], x+rw) - max(0, x), min(img.shape[0], y+rh) - max(0, y)
        x, y = max(0, x), max(0, y)
        inv = cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [0, h], [w, h]]),
                                          grid.quad - np.float32([x, y]))
        # Preserve the location of each detected row on the original photo.
        # Use the same inverse projection as the feedback overlay.
        for row in grid.rows:
            left = min(cx - bw * .65 for cx, _, bw, _ in row)
            right = max(cx + bw * .65 for cx, _, bw, _ in row)
            top = min(cy - bh * .65 for _, cy, _, bh in row)
            bottom = max(cy + bh * .65 for _, cy, _, bh in row)
            box = np.float32([[[left, top], [right, top], [right, bottom], [left, bottom]]])
            points = cv2.perspectiveTransform(box, inv)[0] + np.float32([x, y])
            points /= np.float32([img.shape[1], img.shape[0]])
            centres_xy = np.float32([[b[:2] for b in row]])
            projected = cv2.perspectiveTransform(centres_xy, inv)[0] + np.float32([x, y])
            questions[question_index].photo_centres = (projected / np.float32(img.shape[1::-1])).tolist()
            questions[question_index].photo_outline = np.clip(points, 0, 1).tolist()
            question_index += 1
        if not render:
            continue
        region = back[y:y+rh, x:x+rw]
        cv2.max(region, cv2.warpPerspective(tile, inv, (rw, rh)), dst=region)
    annotated = None
    if render:
        annotated = _blend(img, back)

        label = [f"{marks:g}/{total:g}", f"{pct:g}%  Grade {grade}"]
        card = _score_card(label)
        if grade_quad is not None:
            m2 = cv2.getPerspectiveTransform(np.float32([[0, 0], [325, 0], [0, 150], [325, 150]]), grade_quad)
            card_back = cv2.warpPerspective(card, m2, (img.shape[1], img.shape[0]))
            inner = np.zeros(card.shape[:2], np.uint8)
            inner[12:-12, 12:-12] = 255  # keep the printed box border visible
            card_mask = cv2.warpPerspective(inner, m2, (img.shape[1], img.shape[0])) > 0
            annotated[card_mask] = card_back[card_mask]
        elif min(g.quad[:, 1].min() for g in grids) > 90:  # Never cover answers on a tight crop.
            cv2.rectangle(annotated, (10, 10), (330, 90), (255, 255, 255), cv2.FILLED)
            cv2.putText(annotated, label[0] + "  " + label[1], (18, 58), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (200, 0, 0), 2, cv2.LINE_AA)
        if include_stages:
            stages["8 Final result"] = annotated

    return GradeResult(
        ok=True, option_counts=counts, grid_sizes=sizes, questions=questions, correct=correct, wrong=wrong, skipped=skipped, multiple=multiple,
        marks=round(marks, 2), total_marks=total, percentage=pct, grade=grade, remark=remark,
        annotated=annotated, warped=warped_marked, stages=stages, grade_box_found=grade_quad is not None,
    )


def parse_answer_key(text: str, choices: Optional[int]) -> list[int]:
    """'B, E, A, D, C' / 'BEADC' / '2 5 1 4 3' -> [1, 4, 0, 3, 2]."""
    tokens = [t for t in text.replace(",", " ").replace(";", " ").split() if t]
    if len(tokens) == 1 and tokens[0].isalpha() and len(tokens[0]) > 1:
        tokens = list(tokens[0])  # "BEADC"
    out = []
    for t in tokens:
        if t.isdigit():
            idx = int(t) - 1
        elif len(t) == 1 and t.isascii() and t.isalpha():
            idx = ord(t.upper()) - ord("A")
        else:
            raise ValueError(f"Could not read '{t}' in the answer key")
        if idx < 0:
            raise ValueError("Answer numbers start at 1")
        if choices is not None and idx >= choices:
            raise ValueError(f"'{t}' is outside the {choices} available choices")
        out.append(idx)
    return out


def encode_png(img: np.ndarray) -> bytes:
    ok, buf = cv2.imencode(".png", img)
    if not ok:
        raise RuntimeError("PNG encoding failed")
    return buf.tobytes()
