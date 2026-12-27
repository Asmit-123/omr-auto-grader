"""Exercise the real APK assets with a simulated camera, local exports and networking off."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import cv2

from android.verify_release import sources, verify_assets, edition
from benchmarks.independent import create_form, photograph
from omr_grader.sheet import fill_sheet, make_sheet


def run(package):
    with TemporaryDirectory() as folder:
        base = Path(folder)
        with ZipFile(package) as archive:
            verify_assets(archive, sources(edition=edition(archive)))
            assert archive.testzip() is None
            for name in archive.namelist():
                if name.startswith("assets/"):
                    archive.extract(name, base)
        assets = base / "assets"
        runtime = assets / "runtime"
        lock = json.loads((runtime / "pyodide-lock.json").read_bytes())["packages"]
        for name in ("numpy", "opencv-python"):
            wheel = (runtime / lock[name]["file_name"]).read_bytes()
            assert hashlib.sha256(wheel).hexdigest() == lock[name]["sha256"]
        demo = base / "demo"
        with ZipFile("examples/practice_exam.zip") as samples:
            samples.extractall(demo)
        for name, seed, level, bordered in [
            ("panels", 14532, "normal", True),
            ("borderless-angle", 14, "difficult", False),
            ("borderless-contours", 48, "normal", False),
            ("faint-panels", 131, "difficult", True),
            ("faint-borderless", 884, "difficult", False),
            ("missing-first-mark", 40774, "normal", False),
            ("inset-panel", 42341, "difficult", True),
        ]:
            image, counts, answers, key, *_ = create_form(seed, bordered=bordered)
            assert cv2.imwrite(str(demo / f"{name}.png"), photograph(image, seed + 101, level))
            (demo / f"{name}.json").write_text(json.dumps({
                "counts": counts, "answers": answers,
                "key": "".join(chr(65 + pick) for pick in key),
            }), encoding="utf8")
        counts = [2 + i % 4 for i in range(60)]
        blank = make_sheet(60, 5, option_counts=counts, bordered=False)
        answers = [[count - 1] for count in counts]
        assert cv2.imwrite(str(demo / "unframed-key.png"), fill_sheet(blank, 60, 5, answers))
        answers[11], answers[36] = [], [0, 1]
        assert cv2.imwrite(str(demo / "unframed-student.png"), fill_sheet(blank, 60, 5, answers))
        for n in [5, 30, 60, 150, 200]:
            counts = [i % 5 + 2 for i in range(n)]
            sheet = make_sheet(n, 6, option_counts=counts)
            filled = fill_sheet(sheet, n, 6, [[count - 1] for count in counts])
            assert cv2.imwrite(str(demo / f"exam{n}.png"), filled)
            if n == 30:
                picks = [[count - 1] for count in counts]
                picks[3], picks[26] = [], [0, 1]
                marked = fill_sheet(sheet, n, 6, picks)
                assert cv2.imwrite(str(demo / "flagged.png"), marked)
        subprocess.run(["node", "android/test-offline.cjs", folder], check=True, timeout=480)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("apk", type=Path)
    run(parser.parse_args().apk)
