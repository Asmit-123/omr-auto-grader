# 1.0 release candidate 2

Local build for Android and web. The synthetic target is at least 99.5% exact sheets with no accepted misreads. Rejected photos count against the exact rate. A separate 500-photo field set and physical Android checks remain outstanding. See [milestone status](roadmap.md).

## What failed in RC1

The original run included 10,000 synthetic printed forms with 624,286 questions. RC1 read 9,802 exactly, rejected 198 and returned zero incorrect readings. Rejections occurred on 2 scans, 28 normal simulated photos and 168 difficult simulated photos.

| RC1 diagnostic | Rejected | Recovered exactly | Still rejected |
| --- | ---: | ---: | ---: |
| No verified grid or bubble layout | 148 | 104 | 44 |
| Possible unreadable sibling panel | 39 | 39 | 0 |
| Row or option count conflict | 10 | 7 | 3 |
| Widespread unclear interiors | 1 | 0 | 1 |
| Total | 198 | 150 | 48 |

The 150 recoveries comprise 85 bordered and 65 borderless sheets. The original error messages describe how the reader stopped. To distinguish missing source information from detection failures, the audit separately projected every known bubble centre and 128 points on each nominal ellipse through the generator's camera transform. Neither the geometry nor the expected answers are available to the reader.

| Bubble visibility | Photos | Recovered | Retake |
| --- | ---: | ---: | ---: |
| At least one centre outside the photo | 23 | 0 | 23 |
| All centres visible but an outline crosses the edge | 16 | 0 | 16 |
| All nominal outlines visible | 159 | 150 | 9 |

All 48 remaining rejections were difficult photos. The nine fully visible exceptions include unreliable frame fits, insufficient clearance for checking short rows, unresolved row geometry and one photo with extensive outline bleed. The visibility audit measures the nominal printed ellipse, excluding stroke thickness. A barely visible edge can still be unusable.

## What changed

1. After an incomplete or geometrically suspect read, the shared Android and web engine can fit a page with cropped corners, compensate for uneven lighting and compare contours across multiple contrast levels.
2. It estimates empty and filled templates from the same page. It requires direct outline evidence in every recovered row, regular spacing and matching panel lengths. A short row needs consistent left or centre alignment. An unexplained shift of the first option requires a second check.
3. It measures ink on the original camera pixels after projection. Scoring and penalty rules are unchanged. Widespread unclear interiors, clipped bubbles, ambiguous recovered marks and conflicting locked layouts still trigger rejection. The additional pass is limited to automatic detection with a known question count and at least five repeated rows per column. It does not infer missing teacher answers.

The new search is deliberately conservative. Early prototypes confused printed digits with circles and accepted some hand-drawn grids. The final checks enforce consistent loop sizes on direct scans and regular row spacing. A separate neutral-key run exposed a left-edge omission already present in RC1 on seed 40774. The first option was missed and a filled row was labelled blank. This case is now a regression test.

A second neutral-key case, seed 42341, had a false frame through both outside options of one seven-choice panel. The old engine read five options and shifted marks. The new frame check looks for both margins repeatedly measuring one option pitch alongside a wider panel. It requests a second measurement or rejects the image. It does not copy options from a neighbouring panel.

## Verification

| Synthetic set | Exact | Rejected | Accepted misreads | Exact rate |
| --- | ---: | ---: | ---: | ---: |
| Original scans | 3,334 | 0 | 0 | 100% |
| Original normal simulated photos | 3,333 | 0 | 0 | 100% |
| Original difficult simulated photos | 3,285 | 48 | 0 | 98.56% |
| Original total | 9,952 | 48 | 0 | 99.52% |
| Additional neutral-key forms | 2,991 | 9 | 0 | 99.70% |

Seeds 0 through 9999 cover 624,286 questions. A pass requires exact panel order and sizes, every option count, every selection and the score with a 0.25 wrong-answer penalty. All 9,802 original passes remained exact. The 10,000-case run started before the final inset-panel check. After that change, all 198 initial rejections were rerun with identical outcomes. A separate enumeration of the generator's expected layouts found no instance of the new trigger among the 10,000 correct layouts. The 3,000 additional cases (seeds 40000–42999) were rerun in full with every key entry A. Both sets now contain regression cases used during development. They do not establish the accuracy of unseen camera photos.

- 244 Python tests and 12 JavaScript tests passed. The four repository fixtures matched their labels.
- 800 simulated hand-drawn examples were rejected. This checks irregular pen grids. The app still accepts handwritten responses on printed forms.
- Both the local Streamlit app and the offline Chrome test of the unpacked APK matched every option count and response for seeds 131, 884, 40774 and 42341. The APK checks also covered 200 questions, restart, backups and duplicate detection with no external requests.
- The Android test build uses version code 91 and the local debug certificate. Its signature matches RC1, which matched v0.34.0. The manifest requests only camera permission. All 36 packaged assets matched the local source.

## Reproduce and extend

Run from the repository root with the project dependencies installed. The [original rejected cases](../benchmarks/rc1-rejections.csv) contain no student data. The audit writes a per-sheet CSV to `dist/rejection-audit.csv`.

```text
python -m benchmarks.release --workers 5 --output dist/verified.csv
python -m benchmarks.release --workers 4 --start 40000 --cases 3000 --neutral --output dist/neutral-final.csv
python -m benchmarks.rejections benchmarks/rc1-rejections.csv dist/verified.csv
python -m benchmarks.readiness dist/verified.csv
python -m benchmarks.field_check examples/expected.csv samples
python -m benchmarks.freehand --cases 20
python -m benchmarks.freehand --start 1000 --cases 80
```

The readiness command intentionally exits with a failing status when evidence is missing or below target. Use a private folder for the field set. Prepare a manifest like `examples/expected.csv` with one distinct human-verified image per row. Use a dash for a blank and a plus between multiple marks. Include both bordered and borderless printed forms. Keep names and roll numbers out of filenames. The field check tests recognition separately from scoring.

On the physical reference phone, install over the previous test build after exporting a backup. Verify that exams still open, enable airplane mode and scan several known forms. Confirm camera permission, cancellation, rotation, identity, duplicate prevention, recovery after restart, export and reimport. Record at least 20 representative scans in a CSV with headers `device,seconds,status` using the displayed read-and-align time. Enter `exact` only after checking every answer, identity and score. The candidate timing check uses the 95th percentile below three seconds, with all measurements successful. Record cold-start time separately.

```text
python -m benchmarks.readiness dist/verified.csv --field private/expected.csv private/photos --device private/phone.csv
```

A passing report still needs a manual check of field provenance, device behavior, unresolved defects and test results before a stable release.
