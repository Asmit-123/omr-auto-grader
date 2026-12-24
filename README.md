# OMR Sheet Auto-Grader

Grade multiple-choice answer sheets from a scan, phone photo, or camera capture. The
Python app uses OpenCV for bubble detection and Streamlit for the interface.

## Exam Studio

Open **Exam Studio** in the [live web app](https://omr-auto-grader.streamlit.app/) or Android app for printable QR forms, paper sets, bubble rolls,
custom scoring, answer review, class reports and portable backups.
See the [Studio guide](docs/exam-studio.md) for setup, grading and
cross-device transfer. The [standalone browser package](https://github.com/Asmit-123/omr-auto-grader/releases/download/android-v0.34.0/studio-web.zip) supports offline use.

## Android app

[Download the Android 0.34.0 APK](https://github.com/Asmit-123/omr-auto-grader/releases/download/android-v0.34.0/OMR-Grader-0.34.0-debug.apk) · [Release notes and checksum](https://github.com/Asmit-123/omr-auto-grader/releases/tag/android-v0.34.0)

This debug pre-release runs offline on Android 8.0 or later with an up-to-date Android System WebView. Back up saved exams before updating. See the [setup guide and practice exam](android/README.md#first-offline-check) to try grading and recovery.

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
| Custom sheet | Print a new exam or check a known layout. Select 1–200 questions and 2–10 choices. For mixed rows, set the maximum and enable **Vary options by question**. |
| Sample sheet | Use the supplied 5 × 5 project samples and their preset answer key. |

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
