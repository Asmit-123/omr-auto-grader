"""Generate a reproducible classroom example without storing student photos."""
import io
import random
from zipfile import ZipFile

from .engine import encode_png
from .sheet import LETTERS, fill_sheet, make_sheet


def classroom_example(*, bordered=True) -> bytes:
    counts = [2] * 20 + [4] * 30 + [5] * 40 + [6] * 10
    sheet = make_sheet(100, 6, "PRACTICE EXAM    /    100 QUESTIONS", option_counts=counts, bordered=bordered)
    rng = random.Random(310)
    key = [rng.randrange(n) for n in counts]
    instructions = """Mixed-option practice exam

1. Choose Auto-detect layout. Enable Read key from a marked sheet.
2. Upload teacher.png as the reference. Check the 100 answers against key.txt.
3. In Batch, select the three PNG files inside students.
4. With one mark per correct answer and no penalty, expect these results.

A     100 correct                                                  100 / 100
B      80 correct, 18 wrong, blank Q1 and multiple marks Q100       80 / 100
C      60 correct, 40 wrong                                         60 / 100

Inspect B. Confirm Q1 as A, then restore detection to undo the change.
The summary, marked photo and question downloads update with each decision.

The blank template has three columns of 33, 33 and 34 questions.
Read down each column before moving right. Rows have 2, 4, 5 or 6 choices.
All responses in this example are synthetic.
"""
    buf = io.BytesIO()
    with ZipFile(buf, "w") as z:
        z.writestr("instructions.txt", instructions)
        z.writestr("key.txt", ", ".join(LETTERS[n] for n in key))
        z.writestr("blank.png", encode_png(sheet))
        z.writestr("teacher.png", encode_png(fill_sheet(sheet, 100, 6, [[a] for a in key])))
        for seed, name, errors in [(1, "A", 0), (2, "B", 18), (3, "C", 40)]:
            picks = [[a] for a in key]
            for i in rng.sample(range(1, 99), errors):
                picks[i] = [(key[i] + 1) % counts[i]]
            if name == "B":
                picks[0], picks[-1] = [], [0, 1]
            image = fill_sheet(sheet, 100, 6, picks, seed=seed)
            z.writestr(f"students/{name}.png", encode_png(image))
    return buf.getvalue()
