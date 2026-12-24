# Reproduce the layout checks

Run from the repository root in the project Python environment. Each command writes
a **new** CSV, refusing to overwrite existing results. The benchmarks run in one
process with one OpenCV thread. The sample jobs below can take an hour or more.

```sh
python -m benchmarks.evaluate normal.csv --level normal --start 70000 --cases 3600 --exhaustive
python -m benchmarks.evaluate difficult.csv --level difficult --start 80000 --cases 3600 --exhaustive
python -m benchmarks.evaluate scans.csv --level scan --start 90000 --cases 3600 --exhaustive --configured
python -m benchmarks.evaluate samples.csv --samples --start 100000 --cases 800
python -m benchmarks.evaluate random.csv --start 110000 --cases 1600
python -m benchmarks.independent external.csv --start 12000 --cases 9000
python -m benchmarks.reference pairs.csv --start 120000 --cases 3000
python -m benchmarks.reference freshpairs.csv --start 130000 --cases 6000
python -m benchmarks.print_roundtrip
python -m benchmarks.print_roundtrip --exhaustive
python -m benchmarks.print_roundtrip --exhaustive --dpi 300
python -m benchmarks.classroom --size 25
python -m benchmarks.classroom --size 100 --compact
```

For a quick check, reduce `--cases` to 20. For an exhaustive run, each 3,600-case
cycle covers every printable question/choice combination twice. The second pass
varies option counts on sheets with three or more choices. The generator also
includes blank sheets, last-option patterns, skips, multiple marks and incorrect
answers. Configured mode passes supplied counts to check against detections.

Normal and difficult images simulate camera roll, perspective, a table background,
lighting gradients, random noise, blur and JPEG compression. Difficult cases
use greater tilt and brightness variation, and a smaller apparent image.
The sample run repeatedly transforms four original 5 × 5 images.
The independent generator uses a separate drawing implementation with different
aspect ratios, spacing, line thickness, outlines, jitter and alignment.

Each reference case takes two separately simulated photos of the same exam.
The teacher key must match every expected choice and row size before the
student photo is graded. The check then compares the answers, score,
number correct and multiple marks to the source. It uses two points per
correct answer and a half-point penalty, with a minimum score of zero.

The PDF check requires Poppler's `pdftoppm` on PATH, or supply
`--renderer /path/to/pdftoppm`. It renders A4 sheets at 150 and 300 dpi,
checks the physical dimensions, reads the blank page, and simulates a student
filling that rendered template. The exhaustive variant checks all 1,800 size combinations at each requested resolution. It does not require a printer.

The classroom check runs the batch report and verifies its files and summary
counts in memory. Allocation figures are from Python tracemalloc and do not
measure total process memory, OpenCV native buffers or browser storage.

| Status | Meaning |
| --- | --- |
| exact | All selected bubble indexes and row option counts agree with the source. |
| rejected | No score was issued. See the reason column. |
| misread | A score was issued with at least one layout or selection discrepancy, even if the numeric score happened to match. |

Reproduce a single standard exhaustive case with
`benchmarks.evaluate.evaluate(seed, level, True, original_start)`. Preserve the
original start value because it controls the position within the sweep.
For independent layouts, use `benchmarks.independent.evaluate_external(seed, level)`.

These synthetic cases do not estimate accuracy on real classrooms, unrelated form
designs, different printers or all camera hardware. Test each new form on real
photos with manually checked answers. A review flag is separate from a rejection.

## Borderless forms

Use a fresh output path for each run. Each level uses the same 60 templates
with independent generation from the app printer.

```sh
python -m benchmarks.independent unframed-scan.csv --borderless --start 800 --cases 60 --level scan
python -m benchmarks.independent unframed-normal.csv --borderless --start 800 --cases 60 --level normal
python -m benchmarks.independent unframed-difficult.csv --borderless --start 800 --cases 60 --level difficult
```

In the 0.22.0 engine validation run, the counts of exact reads were 60, 54
and 48 respectively. The remaining 18 images were rejected. Exact requires
matching every row length and every selected option, including blanks and
multiple marks. These synthetic checks do not measure physical camera accuracy.

### Borderless recovery after Android 0.22.0

Each set contains 60 independent templates rendered as scans, normal photos
and difficult photos. Run the three commands above with starts 0, 800 and
1600 and distinct CSV filenames. Compare the same seed and level against
commit `1f63e77`. A recovery requires an exact match for all detected option
counts and all selected options. Rejections are included in the denominator.

| Seed range | Original exact | Updated exact | Still rejected | Updated misreads |
| --- | ---: | ---: | ---: | ---: |
| 0-59 | 163 | 180 | 0 | 0 |
| 800-859 | 162 | 172 | 8 | 0 |
| 1600-1659 | 158 | 175 | 5 | 0 |

In the first set, 14 failures lacked a usable page outline. Rotation or
cropped page corners left the direct bubble search unable to establish
continuous aligned rows. The three other failures had usable page outlines
but missing bubble contours (normal 48) or extra contours interfering with
alignment (difficult 4 and 56). The fallback fits visible page sides,
ignores crop edges and checks projected bubble bounds. Repeated detections
must agree on panel sizes, choices per row and bubble positions. It neither
uses the answer key to infer positions nor adjusts mark thresholds.

Seeds 1600-1659 were additional evaluation cases. All 483 previously exact
reads remained exact. These results cover synthetic images only. Run
`python -m pytest tests/test_borderless.py` for the original rejection cases,
score checks, clipped bubbles and contradictory detections.

## Rejection tests for irregular pen grids

Run both commands from the repository root.

```shell
python -m benchmarks.freehand --cases 20
python -m benchmarks.freehand --start 1000 --cases 80
```

The generator draws uneven loops in one to three columns with three to six
choices. It varies numbering, tilt, lateral drift, gaps in outlines, shadows,
JPEG compression and wide spacing. Each seed produces eight related images.
Both student grading with a matching key length and reference-key scanning
must reject each image.

Android 0.25.0's shared engine rejected all 160 development images and 640
additional images. The 540 printed borderless cases above retained 527 exact
reads and 13 rejections. These results measure specific simulated layouts.
Geometry alone cannot reliably identify whether a regular grid was drawn
by hand or printed.

## Printed borderless recovery after Android 0.25.0

Reproduce the results with the three `benchmarks.independent` commands above,
using starts 0, 800, 1600 and 2400 and a unique CSV path per run. Compare with
commit `c89d745`. The updated benchmark checks the number and length of columns,
the option count and selected bubbles on every row, and the final score.
A correct answer earns one point. Wrong and multiple answers cost 0.25 each.
Blanks earn zero, and the minimum total is zero.

| Images | Exact | Rejected | Wrong layout, answer or score |
| --- | ---: | ---: | ---: |
| Original 540 with Android 0.25.0 | 527 | 13 | 0 |
| Original 540 with updated engine | 538 | 2 | 0 |
| Additional 180 with updated engine, seeds 2400-2459 | 177 | 3 | 0 |

### Findings from the 13 rejections

| Photo level and seed | What happened | Outcome |
| --- | --- | --- |
| Normal 801, difficult 1632 and 1658 | The original photo yielded only 26/36, 4/64 and 63/64 rows respectively. | Rectifying the clipped page before grouping recovered all rows. |
| Normal 818 and 853, difficult 830, 844 and 1610 | Only one contrast or scale produced a complete grid. Others lost outlines, included extra contours or broke row alignment. | Additional contrast settings confirmed matching positions and option counts. |
| Difficult 805 and 843 | A notch at the crop boundary or a page corner outside the old search margin prevented a four-sided fit. | Fit the outer page edges and verify that the bubbles remain in frame. |
| Difficult 1611 | Blurred question numbers were counted as small bubbles. | Two passes with a tighter minimum relative bubble size agreed on all 126 rows. |
| Difficult 801 and 1635 | The crop cuts through answer bubbles. In 1635 the direct read found only 10/34 rows, and even the rectified first row touches the image edge. | Reject both student and teacher scans. |

Run `python -m pytest tests/test_borderless.py` to check these cases. Recovery
does not use the key to infer missing rows. Conflicting successful passes
veto recovery even after two earlier passes agree. The results describe
synthetic images and do not establish a physical-camera error rate.

## Exam Studio 0.34.0 checks

The shared detector retained the earlier 715 exact reads and five rejections
across the same 720 generated printed images. All 800 simulated pen grids
were rejected. The four bundled fixtures matched the expected manifest with
`python -m benchmarks.field_check examples/expected.csv samples`. These are
existing project fixtures, not an independent field study.

For a local design check, 14 generated layouts (4–200 rows, 4–10 choices)
were filled on canvas in a repeating A-through-last-option pattern and passed
through the independent normal and difficult photo transforms. Three seeds
per level per layout gave 84 transformed images. All answers and option
counts matched. Four difficult photos needed the ordinary grid reader because
automatic page alignment did not identify all four markers. In that path
verify the orientation and enter the ID if necessary.

See [Studio verification](../docs/exam-studio.md#verification-and-packaging)
for the repeatable browser checks. These cover an offline two-column,
mixed-length Letter form, multiple keys, a roll and roster, negative marking,
cancellation, bonus marks, export, conflicting backups and regrading.
The Android browser simulation covers a rotated A4 form with a leading-zero
roll. Physical device, paper print quality and lighting variation still call
for separate evaluation.
