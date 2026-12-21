# Validation report • 21 December 2026

## Local development build 1.1.0.dev0

The grading checks produced **30,825 exact results, 375 rejections and zero
accepted discrepancies in 31,200 cases**. The engine returned a result in
98.8% of this test mix. This is a measurement on synthetic and transformed
inputs. It is not an accuracy estimate for live exams.

| Final check | Cases | Exact | Rejected | Misread |
| --- | ---: | ---: | ---: | ---: |
| Automatic layout, normal synthetic photos | 3,600 | 3,600 | 0 | 0 |
| Automatic layout, difficult synthetic photos | 3,600 | 3,534 | 66 | 0 |
| Specified layout, clean scans | 3,600 | 3,600 | 0 | 0 |
| Four original examples under camera transformations | 800 | 800 | 0 | 0 |
| Additional randomly sized exam photos | 1,600 | 1,595 | 5 | 0 |
| Separately implemented form generator | 9,000 | 8,824 | 176 | 0 |
| Teacher key and student pairs, regression set | 3,000 | 2,963 | 37 | 0 |
| Teacher key and student pairs, fresh seeds | 6,000 | 5,909 | 91 | 0 |
| **Total** | **31,200** | **30,825** | **375** | **0** |

Each pair counts as one case. A reference rejected before student grading
counts as one rejection. Across the two paired runs, 57 rejections were at
the teacher-key stage and 71 were at student grading. Among the 9,000
independently drawn forms, 172 difficult photos and four normal photos were
rejected. All 3,000 clean scans in that group matched exactly.

An exact result requires all row option counts and selected answers to match.
Matching a final percentage by coincidence is insufficient. The paired tests
also check the numeric score with a penalty for wrong and multiple marks.
The recorded runs include regression cases used to tune the detector.
Earlier development passes exposed failures, including an incomplete teacher
key. They are excluded from the final totals. The 6,000 fresh paired cases
were generated after implementing the partial-key check.

## Other checks

- 111 tests passed after extracting the source archive into an empty directory.
  Streamlit returned HTTP 200 and `ok` at its loopback health endpoint.
  The clean extraction used the existing installed Python packages.
- All 3,600 A4 PDF checks passed. Each combination of 1–200 questions and
  2–10 maximum choices was rendered at both 150 and 300 dpi with Poppler.
  Each check verified page dimensions, an unmarked page and simulated answers
  on the rendered template. This does not include a physical print or rescan.
- A synthetic 100-sheet class with 100 questions per student completed in
  53.8 seconds with a 63.7 MiB compact ZIP. Peak Python-tracked allocations
  were 183.5 MiB. Timings depend on hardware and system load. This measurement
  excludes the browser, web server, retained uploads and some native allocations.
- With the same 25 photos, PNG feedback took 113.1 MiB in a ZIP and JPEG
  feedback took 15.9 MiB. Individual PNG downloads remain available.

## What to verify before classroom use

1. Pilot the intended printed form, devices, lighting and pens. Include erasures,
   light pencil, folded edges and incomplete marks. The only original project
   images are three filled examples and one blank sheet.
2. Check all rows and options on the teacher key against a known correct copy.
   If an entire panel is outside the photo, its missing border may be impossible
   to detect. Supply the expected layout when available.
3. Inspect flagged questions, unusual layouts and all rejected sheets. A review
   flag can appear even on an exact reading. Rejections have no score.
4. Keep the page upright. Automatic numbering follows the geometry of the
   panels. OCR, student ID recognition and multi-page joins are outside this build.

## Reproduction

Use the [commands and status definitions](README.md) and the [CSV records](results.zip).
The test environment used Windows, Python 3.14.0, OpenCV 5.0.0, NumPy 2.5.4,
Streamlit 1.66.1, pandas 3.1.1 and Pillow 13.0.0. The app requirements allow
other versions, which can produce different results.


## Targeted panel detection check for 1.9.0.dev0

Reran all 176 rejected cases from the archived external.csv with
`benchmarks.independent.evaluate_external` using each recorded seed and level.
Trying up to seven alternate frame contours after the initial contour fails
recovered four exact photos. The remaining 172 were rejected. No accepted
result in this subset had a wrong choice count or answer. The recovered
normal seeds were 14190 and 14532, and difficult seeds were 13756 and 14038.
These are now regression fixtures. The original table above describes the
earlier full run. This targeted check cannot establish a new overall rate.
