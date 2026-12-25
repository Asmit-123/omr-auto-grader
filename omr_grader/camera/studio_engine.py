"""Shared Studio capture pipeline. Never use key correctness to select a layout."""
import base64
import cv2
import numpy as np

if __package__:
    from ..engine import grade_image, OMRConfig
else:
    from engine import grade_image, OMRConfig


def _anchors(gray):
    # Solid corner squares, with a larger one marking the first corner.
    h, w = gray.shape
    mask = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV | cv2.THRESH_OTSU)[1]
    markers = []
    for contour in cv2.findContours(mask, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)[0]:
        x, y, a, b = cv2.boundingRect(contour)
        if not .009*min(h, w) < min(a, b) <= max(a, b) < .08*min(h, w):
            continue
        if not .65 < a/b < 1.55:
            continue
        hull = cv2.approxPolyDP(contour, .035*cv2.arcLength(contour, True), True)
        if len(hull) != 4 or not cv2.isContourConvex(hull):
            continue
        if cv2.contourArea(contour) < .84*cv2.minAreaRect(contour)[1][0]*cv2.minAreaRect(contour)[1][1]:
            continue
        if mask[y+b//4:y+3*b//4, x+a//4:x+3*a//4].mean() < 244:
            continue
        markers.append((x+a/2, y+b/2, cv2.contourArea(contour)))
    if len(markers) < 4:
        return None
    points = np.array(markers)
    indices = [np.argmin(((points[:, 0]/w-u)**2+(points[:, 1]/h-v)**2))
               for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))]
    selected = points[indices]
    first = np.argmax(selected[:, 2])
    selected = np.roll(selected, -first, axis=0)
    corners = np.float32(selected[:, :2])
    sizes = selected[:, 2]
    if (len(set(indices)) != 4 or not cv2.isContourConvex(corners)
            or cv2.contourArea(corners) < .31*h*w or sizes[0] < 1.65*max(sizes[1:])
            or max(sizes[1:]) > 2.5*min(sizes[1:])):
        return None
    return corners


def _lighting(gray):
    # Only flag local clipping against a darker background. A white scan
    # alone is not evidence of glare. Never change the pixels used to grade.
    thumb = cv2.resize(gray, (240, 240), interpolation=cv2.INTER_AREA)
    cells = thumb.reshape(12, 20, 12, 20)
    paper = np.percentile(cells, 85, axis=(1, 3))
    clipped = (cells >= 253).mean(axis=(1, 3))
    glare = (clipped > .45) & (np.median(paper) < 223)
    return glare, np.ptp(paper) > 70


def _read_roll(page, digits):
    if not digits:
        return ""
    gray = cv2.cvtColor(page[:480, 700:1160], cv2.COLOR_BGR2GRAY)
    # Estimate the paper independently around each digit.
    def level(x, y):
        x -= 700
        bg = np.percentile(gray[y-19:y+20, x-19:x+20], 90)
        if bg < 95:
            return None
        return float(gray[y-7:y+8, x-7:x+8].mean()) * 255 / bg
    result = ""
    for i in range(digits):
        y = 180+48*i
        levels = [level(x, y) for x in range(740, 1160, 42)]
        if None in levels:
            return ""
        dark = [j for j, level in enumerate(levels) if level < 125]
        if len(dark) != 1 or sorted(levels)[1] < 190:
            return ""
        result += str(dark[0])
    return result


def scan(image, job):
    count = int(job["count"])
    if not 1 <= count <= 200 or not 0 <= int(job.get("digits", 0)) <= 6:
        raise ValueError("Check the question and roll lengths.")
    h, w = image.shape[:2]
    if not 96 <= min(h, w) or max(h, w) > 2800:
        raise ValueError("Use a readable photo up to 2800 pixels per side.")
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    warnings = []
    if cv2.Laplacian(gray, cv2.CV_32F).var() < 24:
        warnings.append("Low sharpness")
    if np.percentile(gray, 85) < 150:
        warnings.append("Low lighting")
    manual = job.get("corners")
    anchors = None if manual else _anchors(gray)
    roll = ""
    left = top = 0
    if anchors is not None:
        height = 1812 if job.get("paper") == "Letter" else 1980
        target = np.float32([[50, 50], [1350, 50], [1350, height-50], [50, height-50]])
        image = cv2.warpPerspective(image, cv2.getPerspectiveTransform(anchors, target), (1400, height))
        roll = _read_roll(image, int(job.get("digits", 0)))
        left, top = 75, 505
        area = image[top:height-85, left:1325]
    elif manual:
        quad = np.float32(manual)
        if (quad.shape != (4, 2) or not np.isfinite(quad).all() or np.any(quad < 0)
                or np.any(quad > 1) or not cv2.isContourConvex(quad)
                or cv2.contourArea(quad, oriented=True) < .02):
            raise ValueError("Tap four corners clockwise from the top left, with space around all answers.")
        quad *= [w, h]
        width, height = [int(np.linalg.norm(quad[i+1]-quad[i])) for i in (0, 1)]
        if min(width, height) < 80 or max(width, height) > 2800:
            raise ValueError("Check the selected corners.")
        target = np.float32([[0, 0], [width-1, 0], [width-1, height-1], [0, height-1]])
        image = cv2.warpPerspective(image, cv2.getPerspectiveTransform(quad, target), (width, height))
        area = image
    else:
        area = image
    # A neutral key only supplies the required row count. Scoring happens
    # after the operator has verified orientation, set and ambiguous marks.
    cfg = OMRConfig(auto_detect=True, answer_key=[0]*count)
    result = grade_image(area, cfg, include_stages=False, feedback=False)
    rotated = False
    if not result.ok and not manual and anchors is None:
        # 90 and 270 degrees are ambiguous without an orientation marker.
        # Present a candidate, always requiring a human orientation check.
        turned = cv2.rotate(image, cv2.ROTATE_90_CLOCKWISE)
        retry = grade_image(turned, cfg, include_stages=False, feedback=False)
        if retry.ok:
            image = area = turned
            result = retry
            rotated = True
    if not result.ok:
        raise ValueError(result.error)
    height, width = image.shape[:2]
    glare, shadows = _lighting(cv2.cvtColor(area, cv2.COLOR_BGR2GRAY))
    if shadows:
        warnings.append("Uneven light. Check the shaded areas.")
    if glare.any():
        warnings.append("Possible glare. Retake if marks are washed out.")
    rows = []
    for q in result.questions:
        # Preserve the original detector and require review for sparse ink
        # inside another bubble as well as incomplete fills.
        reason = q.review_reason
        if not reason and any(.08 <= fill < .86 for fill in q.fills):
            reason = "Partial ink"
        if any(glare[int(np.clip(y*12, 0, 11)), int(np.clip(x*12, 0, 11))]
               for x, y in q.photo_centres):
            reason = "Possible glare"
        pts = [[(left+x*area.shape[1])/width, (top+y*area.shape[0])/height]
               for x, y in q.photo_centres]
        rows.append(dict(picks=q.detected, count=len(q.fills), confidence=q.confidence,
                         reason=reason, margin=q.margin, centres=pts))
    ok, jpeg = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, 94])
    if not ok:
        raise ValueError("Cannot show this image.")
    return dict(rows=rows, grids=result.grid_sizes, roll=roll, warnings=warnings,
                aligned=anchors is not None, rotated=rotated,
                image=base64.b64encode(jpeg).decode("ascii"))
