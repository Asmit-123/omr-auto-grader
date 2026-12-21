"""Measure the size of a class download and Python-tracked peak allocations."""
import argparse
from io import BytesIO
from time import perf_counter
import tracemalloc
from zipfile import ZipFile

import cv2
import pandas as pd

from benchmarks.evaluate import photograph
from omr_grader.engine import OMRConfig
from omr_grader.service import batch_report, grade_bytes
from omr_grader.sheet import fill_sheet, make_sheet


def run(size, compact=False):
    cv2.setNumThreads(1)
    cfg = OMRConfig(auto_detect=True, answer_key=[i % 4 for i in range(100)])
    template = make_sheet(100, 4)

    def sheets():
        for i in range(size):
            count = 60 + i % 41
            responses = [[k if j < count else (k+1) % 4] for j, k in enumerate(cfg.answer_key)]
            sheet = fill_sheet(template, 100, 4, responses, seed=i)
            photo = photograph(sheet, i + 1345, "normal")
            ok, encoded = cv2.imencode(".jpg", photo)
            assert ok
            result = grade_bytes(encoded.tobytes(), cfg, include_stages=False)
            assert result.ok and result.marks == count, (i, result.error, result.marks)
            yield f"student_{i+1:04}.jpg", result
            del result

    start = perf_counter()
    tracemalloc.start()
    report = batch_report(sheets(), compact=compact)
    _, peak = tracemalloc.get_traced_memory()
    tracemalloc.stop()
    duration = perf_counter() - start
    with ZipFile(BytesIO(report.archive)) as z:
        assert z.testzip() is None and len(z.namelist()) == 2 * size + 2
        assert len(pd.read_csv(z.open("results.csv"))) == size
        assert pd.read_csv(z.open("question_analysis.csv"))["Responses"].tolist() == [size] * 100
    print(f"{size} sheets | {duration:.1f} s | {peak / 2**20:.1f} MiB peak tracked | "
          f"{len(report.archive) / 2**20:.1f} MiB ZIP | compact={compact}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--size", type=int, default=25)
    parser.add_argument("--compact", action="store_true")
    args = parser.parse_args()
    run(args.size, args.compact)
