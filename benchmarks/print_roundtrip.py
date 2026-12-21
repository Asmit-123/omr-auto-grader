"""Render generated A4 PDFs with Poppler, then check blank and filled rows."""
import argparse
from pathlib import Path
import random
import subprocess
from tempfile import TemporaryDirectory

import cv2

from omr_grader.engine import OMRConfig, grade_image
from omr_grader.sheet import fill_sheet, make_sheet, sheet_to_pdf_bytes


def check(q, c, dpi, poppler, preview=None):
    rnd = random.Random(1000*q+c)
    counts = [c if i % 3 else rnd.randint(2, c) for i in range(q)]
    key = [rnd.randrange(n) for n in counts]
    cfg = OMRConfig(auto_detect=True, answer_key=key)
    sheet = make_sheet(q, c, option_counts=counts)
    with TemporaryDirectory() as folder:
        base = Path(folder) / "exam"
        base.with_suffix(".pdf").write_bytes(sheet_to_pdf_bytes(sheet))
        subprocess.run([poppler, "-singlefile", "-r", str(dpi), str(base.with_suffix(".pdf")), str(base)],
                       check=True)
        scan = cv2.imread(str(base.with_suffix(".ppm")))
    if preview:
        cv2.imwrite(str(preview), scan)
    height, width = scan.shape[:2]
    assert abs(width / dpi * 25.4 - 210) < 1 and abs(height / dpi * 25.4 - 297) < 1
    blank = grade_image(scan, cfg, include_stages=False)
    if not blank.ok or blank.skipped != q or blank.option_counts != counts:
        return "blank rejected" if not blank.ok else "blank misread"
    # Simulate marking the physical page after printing at the reference geometry.
    printed = cv2.resize(scan, (1240, 1754), interpolation=cv2.INTER_AREA)
    filled = fill_sheet(printed, q, c, [[a] for a in key])
    result = grade_image(cv2.resize(filled, (width, height)), cfg, include_stages=False)
    if not result.ok:
        return "filled rejected"
    return "exact" if result.correct == q and result.option_counts == counts else "filled misread"


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--renderer", default="pdftoppm")
    parser.add_argument("--exhaustive", action="store_true", help="Check all template sizes at the requested resolution.")
    parser.add_argument("--dpi", type=int, choices=[150, 300], default=150)
    parser.add_argument("--first", type=int, default=1)
    parser.add_argument("--last", type=int, default=200)
    args = parser.parse_args()
    if not 1 <= args.first <= args.last <= 200:
        parser.error("Select a question range within 1 through 200.")
    cv2.setNumThreads(1)
    resolutions = [args.dpi] if args.exhaustive else [150, 300]
    lengths = range(args.first, args.last + 1) if args.exhaustive else (5, 20, 30, 31, 60, 100, 150, 200)
    options = range(2, 11) if args.exhaustive else (2, 4, 5, 10)
    for dpi in resolutions:
        for q in lengths:
            for c in options:
                print(dpi, q, c, check(q, c, dpi, args.renderer), flush=True)
