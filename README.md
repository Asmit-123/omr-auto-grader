# OMR Sheet Auto-Grader

Grade multiple-choice answer sheets from a scan, phone photo, or camera capture. The
Python app uses OpenCV for bubble detection and Streamlit for the interface.

## Versions and release history

**Current prerelease** is Android **1.0.0-rc.2** (version code 91) and web **1.0.0rc2**. On 10,000 simulated printed sheets, 9,952 were read exactly, 48 were rejected and none was accepted with an incorrect grade. This is **99.52% exact acceptance** for that test set. A separate 3,000-sheet test had 2,991 exact reads and nine rejections. Physical Android and a larger labelled real-photo test remain outstanding. See the [validation report](docs/release-candidate.md).

Web and Android use separate version sequences. The first documented tagged web version is **1.0.0**, followed by **1.0.1**. There is no documented **0.0.1** release. The Android GitHub prereleases are **0.20.0–0.26.0**, then **0.34.0**, followed by this 1.0 release candidate. The planned **0.27–0.33** features shipped together in 0.34.0. The other numbers in the [changelog](CHANGELOG.md) and [milestone audit](docs/roadmap.md) identify internal builds or plans, not separate published releases.

| Product release | Internal web build | Main change |
| --- | --- | --- |
| [Web 1.0.0](https://github.com/Asmit-123/omr-auto-grader/tree/v1.0.0) and [1.0.1](https://github.com/Asmit-123/omr-auto-grader/tree/v1.0.1) | None documented | Initial grader and Streamlit compatibility update |
| [Android 0.20.0](https://github.com/Asmit-123/omr-auto-grader/releases/tag/android-v0.20.0)–[0.22.0](https://github.com/Asmit-123/omr-auto-grader/releases/tag/android-v0.22.0) | 1.22.0.dev0–1.23.0.dev0 where documented | Offline grading, redesigned navigation and borderless sheets |
| [Android 0.23.0](https://github.com/Asmit-123/omr-auto-grader/releases/tag/android-v0.23.0)–[0.26.0](https://github.com/Asmit-123/omr-auto-grader/releases/tag/android-v0.26.0) | None documented | Borderless recovery, printed-grid requirement and safer rejection |
| [Android 0.34.0](https://github.com/Asmit-123/omr-auto-grader/releases/tag/android-v0.34.0) | 1.34.0.dev0 | Exam Studio, reports, forms and backups |
| [Android 1.0.0-rc.2](https://github.com/Asmit-123/omr-auto-grader/releases/tag/android-v1.0.0-rc.2) | Web 1.0.0rc2, Android build 91 | Printed-grid recovery and review improvements |

The [full changelog](CHANGELOG.md) records internal Android builds 0.2.0–0.19.0 and web development builds. RC2 is a testing release. A stable version of the newer Android and Exam Studio product has not been published.

## Exam Studio

Open **Exam Studio** in the [live web app](https://omr-auto-grader.streamlit.app/) or Android app for printable QR forms, paper sets, bubble rolls,
custom scoring, answer review, class reports and portable backups.
See the [Studio guide](docs/exam-studio.md) for setup, grading and
cross-device transfer. The [standalone browser package](https://github.com/Asmit-123/omr-auto-grader/releases/download/android-v1.0.0-rc.2/studio-web.zip) supports offline use.

## Android app

[Download the Android 1.0.0 RC2 APK](https://github.com/Asmit-123/omr-auto-grader/releases/download/android-v1.0.0-rc.2/OMR-Grader-1.0.0-rc.2-debug.apk) · [Release notes and checksum](https://github.com/Asmit-123/omr-auto-grader/releases/tag/android-v1.0.0-rc.2)

This debug pre-release runs offline on Android 8.0 or later with an up-to-date Android System WebView. Back up saved exams before updating. See the [setup guide and practice exam](android/README.md#first-offline-check) to try grading and recovery.

## Earlier version details

The following details come from the [changelog](CHANGELOG.md). Web development builds and planned milestones are identified separately from published Android releases in the summary above.

### Android 0.34.0 and web 1.34.0.dev0

This build combines the planned 0.27 through 0.34 work in Exam Studio.

- 0.27 adds confidence margins and lighting and sharpness warnings. Selection thresholds stay unchanged.
- 0.28 adds saved layout checks, manual corners and orientation markers.
- 0.29 adds bubble rolls, QR and barcode reading, roster matching and duplicate checks.
- 0.30 adds sets A to D, section rules, bonus and cancelled questions, and regrading.
- 0.31 adds ranking, percentile, item analysis, history, individual PDFs and class workbooks.
- 0.32 adds printable A4 and Letter layouts with QR codes and optional logos.
- 0.33 adds dark mode, a capture queue, continuous camera capture and tap-to-review.
- 0.34 adds portable backups, conflict checks, an installable offline web package and a CI workflow.


### Android 0.26.0

- Improve printed borderless sheet detection for clipped page corners, uneven contrast and blurred row numbers. Reject cropped bubbles and conflicting layouts.
- Add regression tests for all 13 prior rejections and check scores in the independent benchmark.

### Android 0.25.0

- Require printed answer grids for student and reference scans. Remove recovery for hand-drawn loops and reject irregular bubble shapes combined with inconsistent row alignment.
- Check column spacing as well as local spacing for damaged borderless rows.

### Android 0.24.0

- Add a shared detection pass for uneven hand-drawn loops when ordinary grid detection finds no candidates. Require matching positions at two contrast settings.
- Flag uncertain pen marks for review and leave ambiguous reference answers unresolved.
- Show detected rows on Android when a student layout disagrees with the key. Allow an answer area retry while retaining the original photo.

### Android 0.23.0

- Recover borderless layouts from visible page edges and repeated bubble detections. Reject conflicting layouts and clipped answer bubbles during recovery.
- Add regression coverage for all 17 original borderless rejections and document the expanded benchmark in benchmarks/README.md.

### 1.23.0.dev0 and Android 0.22.0

- Detect borderless answer columns in scans, photos and marked teacher keys.
- Add borderless A4 printing, a practice set and reproducible independent layout tests.

### Android 0.21.0

- Read continuous answer columns across horizontal rules after verifying the combined row spacing and option counts. Filter sparse label fragments and off-centre single-row form fields.
- Add regression tests for divided two- and three-column forms, including different option counts within one column.

### 1.22.0.dev0

- Android 0.20.0 separates Home, Answer key, Grade and Results and adds a score distribution with student filters.
- Refresh the web dashboard, show marking settings on mobile and allow filtering batch results by review or read errors.

### 1.21.0.dev0

- Android 0.19.0 adds an exam dashboard, bottom navigation and a score breakdown. Review totals include unconfirmed edits.
- Show active exam settings and key status above the web grading tabs and refresh the interface on both platforms.

### 1.20.0.dev0 (local development)

- Add a local APK verifier, complete asset checks and an offline practice walkthrough for Android 0.18.0. The installed app is unchanged.

### 1.19.0.dev0 (local development)

- Android 0.18.0 reuses an answer key and settings in a new class without student data. Repeated copies and restores get distinct suggested names.

### 1.18.0.dev0 (local development)

- Android 0.17.0 shows queued photos and draft counts in Saved exams. Add regression checks for interrupted grading and isolation across exams.

### 1.17.0.dev0 (local development)

- Android 0.16.0 saves one ungraded photo and student identity per exam and resumes them after restart. Saving the grade clears the pending record atomically.

### 1.16.0.dev0 (local development)

- Android 0.15.0 saves pending review edits locally by sheet and recovers them after restart. Drafts stay separate from grades and exports.

### 1.15.0.dev0 (local development)

- Android 0.14.0 validates sheet images and answer consistency before publishing restored exams. Rebuild duplicate detection for older backups.

### 1.14.0.dev0 (local development)

- Android 0.13.0 keeps pending corrections through filter changes and individual confirmations. Review, confirm or discard several edits together.

### 1.13.0.dev0 (local development)

- Android 0.12.0 warns about repeated photos, protects pending student work and preserves student mode when cancelling teacher image selection.

### 1.12.0.dev0 (local development)

- Map detected rows back onto the original photo and add zoomable, aligned review in Android 0.11.0.

### 1.11.0.dev0 (local development)

- Android 0.10.0 adds sortable per-question class statistics and an aggregate CSV export.

### 1.10.0.dev0 (local development)

- Android 0.9.0 streams a combined class answers CSV with per-question marks, detected and confirmed selections, and student details.

### 1.9.0.dev0 (local development)

- Retry additional observed edges when panel detection fails. Include the shared engine in Android 0.8.0 and add independent photo regressions.

### 1.8.0.dev0 (local development)

- Android 0.7.0 adds question jumps, next-flag navigation, automatic review advancement and a class filter for unresolved flags.

### 1.7.0.dev0 (local development)

- Android 0.6.0 streams local exam backups and restores them as separate copies with checksums and staged writes.

### 1.6.0.dev0 (local development)

- Android 0.5.0 adds storage estimates, quota warnings and a cancellable check for missing student records and photos.

### 1.5.0.dev0 (local development)

- Add optional student names, roll numbers, duplicate checks, search and student details in both CSV exports to Android 0.4.0.
- Show class averages, highest percentage and number of sheets needing review.

### 1.4.0.dev0 (local development)

- Save multiple named exams, keys, grading settings, photos and detailed results in Android 0.3.0.
- Resume grading and correct earlier sheets after restarting. Verify persistence in offline Chrome.

### 1.3.0.dev0 (local development)

- Bundle the Python grading engine and its runtime in Android 0.2.0 for offline grading.
- Add scanned and typed keys, mixed layouts, review, scoring and local JPEG and CSV exports on Android.
- Exercise packaged assets in offline Chromium with simulated camera input.

### 1.2.0.dev0 (local development)

- Add guided camera capture to Streamlit with on-device frame checks and manual confirmation.
- Share the capture screen with a camera-only Android companion.
- Add a local comparison tool for independently labelled photos.

### 1.1.0.dev0 (local development)

- Detect multiple answer grids in reading order and count options per row.
- Generate mixed-option A4 templates and split long exams into columns.
- Read marked teacher keys, check layouts and flag uncertain marks for review.
- Record teacher corrections in scores, annotated images and question exports.
- Process batch images incrementally and include class question analysis in the ZIP.
- Add a 100-question practice exam, regression tests and synthetic photo benchmarks.

### 1.0.1
- Replaced the deprecated `use_container_width` setting with `width="stretch"`; minimum Streamlit is now 1.66.
- App footer and package now show the version number.
- README: live app link and a note that phone users should use "Upload a file" for the back camera.
- Added this changelog.

### 1.0.0
- First release: configurable OMR grading engine (any rows x columns grid, tested 5 to 30 questions),
  answer key, marks and optional negative marking, skipped / multiple-mark detection, grade bands,
  colour feedback on the original photo, upload / camera input, batch grading with CSV and ZIP export,
  printable sheet generator, 30 automated tests, Docker / Render / Streamlit Cloud deployment files.

### Validation baseline

The [21 December validation report](benchmarks/RESULTS.md) records 30,825 exact results, 375 rejections and zero accepted discrepancies across 31,200 synthetic and transformed cases: 98.80% acceptance and 100% exact grading among accepted cases. These are historical benchmark results, not a live-exam accuracy guarantee or a full rerun of the latest build. Physical-device and classroom validation remain necessary.

## Screenshots

### Android

The Android previews use the packaged interface in Chromium at phone size. Physical device testing is pending. The student names and grades are sample data.

| Home | Answer key | Grade a sheet |
| --- | --- | --- |
| ![Active exam and quick actions](docs/screenshots/home.png) | ![Answer key and marking settings](docs/screenshots/key.png) | ![Student details and photo capture](docs/screenshots/grade.png) |

| Student report | Class results |
| --- | --- |
| ![Individual score and flagged answers](docs/screenshots/report.png) | ![Class average and interactive score distribution](docs/screenshots/results.png) |

### Web app on desktop

![Desktop grading dashboard with exam setup and file upload](docs/screenshots/web.png)

### Web app on mobile

![Mobile grading dashboard with scoring rules and photo input options](docs/screenshots/narrow.png)

## Run locally

The container uses Python 3.12. Local checks used Python 3.14. In a Windows PowerShell terminal in the project folder, run

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m streamlit run app.py
```

On macOS or Linux, use `.venv/bin/python` in place of `.\.venv\Scripts\python.exe`.
The app normally opens at [localhost:8501](http://localhost:8501).

The [hosted app](https://omr-auto-grader.streamlit.app/) may need a moment to wake after inactivity.
These instructions describe the local code.

## Try it with sample data

- For a five-question example, choose **Try a project sample** and select **sheet2**.
  The supplied key gives 3/5, 60%, grade B2.
- For a full class, unzip [the 100-question practice exam](examples/practice_exam.zip).
  Under **Auto-detect layout**, select **Read key from a marked sheet**, upload
  `teacher.png` and check the result against `key.txt`. In **Batch**, select
  the three images from `students`. At one point per question with no penalty,
  expect 100, 80 and 60. Sheet B has a blank at Q1 and two marks at Q100.
  Open **Guide** to download this example with or without answer grid borders.

## Set up an exam

| Mode | When to use it |
| --- | --- |
| Auto-detect layout | Count rows and choices from each image. Leave the key empty to see the detected layout and bubble centres before grading. |
| Custom sheet | Print a new exam or check a known layout. Select 1â€“200 questions and 2â€“10 choices. For mixed rows, set the maximum and enable **Vary options by question**. |
| Sample sheet | Use the supplied 5 Ã— 5 project samples and their preset answer key. |

Type a key as `BEADC`, `B, E, A, D, C` or `2 5 1 4 3`. Each row has one correct
answer. For a marked teacher sheet, fill exactly one bubble per question. Check
all extracted answers. Replace any `?` entries before grading. The reference also
checks the grid sizes and each row's option count against the student's sheet.

Custom sheets print without a key. Download an A4 PDF or PNG under **Print**.
Exams over 30 questions use two to four balanced columns. Print at actual size.
For dense layouts, check that the bubbles can be marked individually and use a scan.
The printable size limits are separate from automatic layout recognition.

### Borderless sheets

Use printed answer grids. Handwritten marks on printed bubbles are supported.
Hand-drawn grids are unsupported. The engine checks spacing and bubble shapes
but cannot determine how a highly regular grid was made.

Choose **Auto-detect layout** or **Custom sheet**. The shared engine looks for
repeated rows of bubbles when it cannot verify a printed frame. Each borderless
column needs at least three evenly spaced rows. Keep option spacing consistent
and leave a clear gap between columns (about twice the option spacing or more).
Rows can have different lengths if they share a left edge or centre line.
Use a marked reference to check the layout and verify the first and last
questions of every column. A missing end bubble can resemble a shorter row.

To print one, choose **Custom sheet**, open **Print** and select
**Print without answer grid borders**. For the practice set, open **Guide**,
select **Use borderless practice sheets** and download the ZIP.
Android support starts with version 0.22.0.

### Photographing an answer sheet

1. Keep the full page upright, flat and evenly lit with all four corners visible.
2. Use distinct answer columns with or without rectangular borders. Keep question numbers
   and labels outside. Each row needs at least two visible bubble outlines of
   similar size. Use regular spacing and consistent left or centre alignment.
3. Read each grid top to bottom, moving across a band from left to right.
   Stacked bands are read from top to bottom. Options are numbered from the left.
   Check the detected order before grading. The app does not read printed numbers.
4. Choose **Guided camera** to request the rear camera on HTTPS or localhost.
   **Upload a file** also works with a photo taken separately. Supported uploads include JPG,
   PNG, BMP and WebP, up to 25 MB per file. PDF is a print format only.

A rejection means the engine could not verify a layout or match it to the key.
Retake the photo, check the key, or use a clearer scan. A partially hidden bubble
can resemble a shorter row. Very faint marks, heavy shadows, torn borders, sideways
photos and very dense layouts still require care. Unsupported formats include
arbitrary numbering, handwritten names and student ID recognition.
The app does not join multiple pages into one student's exam. Confirm the detected
question count on the reference, particularly for photos with cropped margins.

## Guided capture and physical verification

**Guided camera** analyses the preview locally for page framing, contrast,
focus and movement. On a darker background, keep all four edges visible
until capture. A frozen frame is only a preview. Select **Use this photo**
to send that image to the current Streamlit server, or retake it. Manual
capture remains available. The requested rear lens depends on the device
and browser. If live capture is unavailable, use **Upload a file**.

The [Android app](android/README.md) bundles the same Python grading engine.
Scan or type a key, capture or open a student sheet, review answers and export
JPEG and CSV files offline. The app saves exams, results and photos on the device.
Reopen any graded sheet from Class results. Export important records separately.

To check independently labelled real photographs, use a private local directory.
Cover student identifiers and use anonymous filenames. Copy
[the example CSV](examples/expected.csv), then give each photo a filename, its
space-separated option counts and the student's actual marks in reading order.
Use `-` for a blank and `B+D` for two marks. For instance, `image.jpg,2 4 5,A - B+D`
has three questions. Run from the project root with your CSV and folder paths.

```sh
python -m benchmarks.field_check examples/expected.csv samples
node --test tests/camera.test.cjs
```

The first command checks the four bundled examples. It reports mismatched
questions and rejections separately. It never infers expected marks from the
grader. The second command runs optional JavaScript capture checks using Node.

## Review and export

The app reports marks, percentage, grade, and the numbers correct, wrong, skipped
and multiply marked. Incorrect and multiply marked answers incur the configured
penalty. Blank answers receive zero and total marks cannot fall below zero.

Check flagged questions, particularly light pencil and erasures. Use **Review or
correct an answer** to select the student's actual choices against the original
photo. Confirm no options to record a blank. **Restore detection** undoes that
decision. Confirmed choices update the score and feedback image. The question
CSV retains the original detection and the reviewed answer.

Review decisions and reports are session-local. Save downloads before changing
uploads, exam settings or file order, or closing the app. There is no database.
Batch names come from filenames. Identical stems receive distinct suffixes.

- A single sheet exports a graded PNG and question CSV.
- A batch exports a summary CSV and a ZIP with `results.csv`, graded images,
  question tables and, if any sheets were graded, `question_analysis.csv`.
  Class statistics include graded sheets awaiting review and exclude unreadable
  sheets. An unusual batch layout is flagged for comparison.
  For more than ten uploads the ZIP defaults to JPEG to save memory and download
  time. Clear **Smaller ZIP with JPEG images** if you need lossless PNGs.

## Engine API

```python
import cv2
from omr_grader.engine import OMRConfig, grade_image, read_marked_key

master = read_marked_key(cv2.imread("teacher.png"))
if any(answer is None for answer in master.answers):
    raise ValueError("Review the teacher key before grading")
config = OMRConfig(
    auto_detect=True,
    answer_key=master.answers,
    expected_counts=master.counts,
    expected_grids=master.grid_sizes,
)
result = grade_image(cv2.imread("students/B.png"), config)
if result.ok:
    print(result.grid_sizes, result.option_counts, result.marks)
else:
    print(result.error)
```

Python keys and options use zero-based indexes. For a preview, pass
`OMRConfig(auto_detect=True, answer_key=[])` and inspect `result.option_counts`
and `result.grid_sizes`. The result is ungraded until a valid key is supplied.
Optional `reviews={1: [0], 2: []}` confirms A for Q1 and a blank for Q2.
Review keys are one-based question numbers.

## Testing and deployment

Install `requirements-dev.txt` and run `python -m pytest -q`. For reproducible
photo sweeps see [benchmark instructions](benchmarks/README.md) and [recorded results](benchmarks/RESULTS.md). Simulated photos
measure performance under their specified transformations. Validate any new
printed form against independently checked real sheets before relying on scores.

Deploy Streamlit with `app.py` as the entry point. For Docker run

```sh
docker build -t omr-grader .
docker run -p 8501:8501 omr-grader
```

The container uses `PORT` (default 8501) with health endpoint `/_stcore/health`.
Render configuration is in `render.yaml`. Hosting student photos requires an
appropriate private deployment and access controls.
