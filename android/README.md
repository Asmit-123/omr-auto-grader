# OMR Grader for Android 1.0.0 RC2

The current [RC2 release](https://github.com/Asmit-123/omr-auto-grader/releases/tag/android-v1.0.0-rc.2) offers build 94 as `OMR-Grader-RC2-core.apk` and `OMR-Grader-RC2-full.apk`. Core is 20.7 MB and supports offline grading immediately. Import `OMR-English-OCR-v1.zip` from the name-reading controls to enable text OCR offline. Full bundles OCR from installation. See the [edition and pack guide](../docs/android-editions.md). Both editions update the same app and share its saved records.

Install either current APK on Android 8 or later with a current Android System
WebView supporting WebAssembly. Both retain the existing test signing certificate
and request camera access only. No server or account is needed. Core grading works
immediately offline; text OCR becomes available after importing the matching pack.

## Exam Studio

Open **Exam Studio** on Home to design and grade printed forms. See the
[shared guide](../docs/exam-studio.md) for paper sets, calibration, roll
bubbles, section scoring, reports and JSON transfer. Studio and classic
grading have separate libraries. Export both before clearing app data.

## Printed answer grids

Use printed grids for student sheets and reference keys. Fill the bubbles by
hand as usual. Hand-drawn grids are unsupported. The detector rejects irregular
geometry, but an accurately drawn grid may resemble a printed one.

If a student sheet fails, tap opposite corners of the answer area and retry.
Include every question and leave space around the outer bubbles. The app keeps
the original photo. If the preview numbers the rows, compare them with the
answer key before changing the selected area.

## Borderless exams

The same scan and image buttons accept unframed bubbles. Use at least three
regular rows in each column and a clear gap between columns. Check the
detected row counts and the first and last choices in each column before
grading a class. If the layout is uncertain, rescan in even light.

## Navigating an exam

Tap the title to rename the current exam. The header shows the number of
graded sheets, the average percentage and how many sheets have flags or
unconfirmed edits. Filters leave these class totals unchanged.

Use Home, Answer key, Grade and Results to change screens without losing
your place. Tap a score bar in Results to filter the student list. Tap it
again to clear the filter. Class exports include every student.
Grade returns to the open report until you choose **Next student**.

## First offline check

1. Extract [the practice exam](../examples/practice_exam.zip) to local phone
   storage. Use the signed debug APK from the project dist folder. If you
   already have saved exams, back them up before upgrading. Do not uninstall
   the old app to resolve a signing conflict, as this removes local records.
2. Turn on airplane mode, launch OMR Grader and choose **+ New exam**.
   Name it Practice. Under Answer key, use **Open image** for `teacher.png`.
   Check that it detects 100 questions. Leave the marking settings at 1 and 0.
3. Under Student sheet, open `students/B.png`, enter roll B and grade. Expect
   **80/100**. Tap **Next student**, open `students/C.png` and enter roll C.
   Wait for the ungraded photo save message and restart the app.
4. Check that C resumes with the correct image. Grade it and expect **60/100**.
   Class results should show two students and a **70% average**.
5. Save the class CSV and check that both students appear. Back up Practice
   and restore a copy. Check the original and the copy independently. Test
   the camera with a printed sheet before using real student work.

## Grade a class

1. Name the exam in **Saved exams**. Type the correct letters in order, or choose **Scan teacher
   key** or **Open image** under Answer key. Use a fully marked teacher sheet
   with one correct answer per row. Verify the letters. A scanned key also
   checks the student layout, including the number of options in each row.
2. Set marks per correct answer and the wrong-answer penalty before grading.
3. Enter the optional student name and roll number. Choose **Scan sheet** or open a local student image. For a photo, place one
   upright sheet on a dark surface in even light. Hold the phone parallel to
   the page and keep all page edges in frame. Check the first and last rows.
4. Tap **Grade on device**. Compare the annotated sheet with the paper. Review
   flagged rows, correct any misreads and check the updated score.
5. Wait for **Saved on this device**. Choose **Next student** to continue.
   After closing and reopening,
   the last exam is selected. Under **Class results**, select any numbered
   sheet and tap **Open result** to review, correct or export it.
6. Choose **+ New exam** for another class. Use the exam list to switch back.
   **Delete this exam** permanently removes only the selected exam and photos.

## Reuse a key for another class

Select a saved exam and tap **Use this key for a new class**. Give the copy
a name, check the answers and begin grading. The copy starts with the same
key, scanned layout check, marking values and pencil sensitivity. Its key
is editable until the first grade. Student details, results, drafts, photo
fingerprints and queued photos stay with the original exam.

The button appears after a nonempty key without unresolved question marks
is saved. For a fresh exam with no key, use **+ New exam**. Repeated copies
and restored exams receive numbered names if the suggested name is in use.

## Question analysis

Under **Class results**, expand **Question analysis** and select **Analyze
class**. The report uses the latest saved answers from every graded sheet.
Search and review filters do not change the denominator. Sort by correct
rate, flag count or question number. Expand a question to see its key, how
many students selected each option, blank and multiple responses, and the
number of manually confirmed answers.

**Save analysis CSV** exports the aggregate in question order without names
or roll numbers. A zero means no single response chose that option. An empty
cell means the option does not exist for that question. A missing record or
a conflicting layout stops analysis to prevent a misleading report. Run it
again after editing grades.

## Review long exams

Tap **Compare photos** to see the whole sheet. Use the zoom buttons and
drag the enlarged image to inspect small marks. **Show graded** and **Show
original** switch layers without moving the image. **Fit** resets the zoom.

Expand a question and tap **Inspect photo** to focus on its bubbles. The blue
outline follows the detected row on the source photo, including tilted pages.
**Done** returns to the answer controls. Older results without row coordinates
open the full sheet for manual zoom. New results keep row coordinates with
the saved sheet and in its backup.


In **Class results**, select **Only sheets needing review** to narrow the
search to students with outstanding flags. The class statistics and CSV
still cover everyone. Open a result and choose **Next flag** to cycle through
questions needing attention. **Show flagged rows only** opens the first
flagged question and advances after each confirmation.

To open any question, enter its number under **Review answers** and tap
**Go**. Jumping to an unflagged question clears the row filter. With the full
list visible, correcting a mark keeps that question open. **Restore** returns
to the detected answer and brings its original flag back if applicable.

## Review several edits together

Changing a checkbox marks the question **Unconfirmed**. You can edit several
rows, switch filters and confirm one row without losing changes to others.
**Review edits** cycles through the pending questions, including hidden rows.
**Confirm all edits** applies the outstanding changes together and recalculates
the grade once. **Discard edits** returns to the last confirmed answers.

Drafts are saved locally per graded sheet. Wait for **Draft saved on this
device** before closing. If a draft save fails, free space and choose **Retry
draft save**. After restarting, open the exam and find the **Draft** label in
**Class results**. Use **Open result** and **Review edits** to resume. The
review filter includes sheets with saved drafts as well as flagged marks.

Only confirmed results appear in scores, exports and backups. Confirm any
edits you want to transfer to another device before creating a backup.
Deleting an exam also removes its local drafts. Restoring a row uses its
original detected marks.

## Student records

Each exam has its own roll numbers. The app ignores case and spacing when
checking for duplicates. Leading zeroes count, so 007 and 7 are distinct.
A repeated name displays a warning and can still be graded. Blank fields
are allowed.

The app checks each new student photo against images graded in the same
exam since version 0.12.0. If the processed pixels match, it identifies the
earlier sheet and asks before grading a second copy. Cancel to keep the
existing result. This works with blank names and roll numbers and survives
backup and restore. A different photo of the same page, a crop or a changed
image may pass this check. Use roll numbers as the primary identifier.

### Resume an ungraded photo

The **Saved exams** list shows the number of graded sheets in parentheses.
**Ungraded photo** means a student photo is waiting to be graded. The draft
count shows how many graded sheets have unconfirmed edits. These indicators
follow their own exam when switching classes or reopening the app.

Each exam keeps one pending student photo. After accepting a camera capture
or selecting an image, wait for the photo save message. The app saves the
working image, name and roll number on this device. Changes to these details
are saved while the photo is pending. Details entered without a photo are
temporary.

Reopen the exam to resume the pending student, or tap **Next student** after
reviewing a graded sheet. Check the identity before grading. Scanning a
teacher key keeps the student image. Choosing another student photo prompts
before replacing it. **Discard ungraded photo** removes the pending image and
identity without deleting any graded results.

The pending copy is removed in the same transaction that saves the grade.
It is excluded from exports and exam backups. If saving fails, keep the app
open, free device space and tap **Retry photo save**. An older preview may
still be on disk until the new save succeeds.

Find a result by name, roll number or sheet number under **Class results**.
Choose **Open result**, then **Edit student details** to change a label or
add one to a sheet saved in an older version. The average, highest percentage,
review count and class CSV cover the whole exam even when search is active.

**Save class CSV** writes a summary per student. **Save all answers CSV**
writes a row per question for every student, including original detection,
confirmed status, final selection, correct answer, marks and outstanding
review reason. Search and review filters do not limit these exports. For one
student, open the result and use **Question CSV**. The combined export streams
one sheet at a time. Keep the app open until it confirms the row count.
Discard any partial file after an interruption or missing sheet warning.

All CSV exports include student details. Import the roll column as text in
a spreadsheet to preserve leading zeroes. Keep exports private. Names and
rolls starting with spreadsheet formula characters receive a leading apostrophe.

## Back up and restore an exam

1. Wait for **Saved on this device**. Under **Local storage**, tap **Back up exam**
   and choose a local destination for the .omr file. Keep the app open until
   it confirms completion. Discard any partial file after an interrupted save.
2. Store the backup privately. It contains the selected exam's answer key,
   layout, scoring settings, student details, graded results, corrections,
   working photos and annotations in unencrypted form. Other exams and
   ungraded previews are excluded. Back up each exam separately.
3. Use **Restore copy** with a trusted .omr file. The app verifies checksums
   and checks that saved answers, corrections, row counts and class summaries
   agree. It decodes each working photo and graded image, checks their sizes
   and rebuilds duplicate-photo fingerprints from the working photos.
   A successful restore creates a separate exam with a new ID.
   Checksums detect accidental damage. They do not establish who made a file.
   Allow enough free space for a second copy. Reopen a sheet to verify the
   result before removing any older copy.

Older OMR-1 files without names, photo fingerprints or row outlines remain
supported. Unnamed records use their sheet number. Older photos regain
duplicate detection after restore. Compare photos opens the whole sheet
if the backup has no row coordinates.

The app processes one sheet at a time. Each encoded section has a 32 MiB
limit. An interrupted import stays hidden and the app removes its staged
sheets at the next launch. Missing photos can block a full backup. In that
case export the available scores as CSV.

## Local storage and recovery

Open **Local storage** in Saved exams to see estimated WebView usage across
exams when available. The app warns at 95% usage or 32 MiB remaining in the
reported quota. Actual device space can run out sooner.

Choose **Check saved sheets** to compare this exam's score list with its
saved records. This read-only check looks for basic answer and photo fields,
reports missing or incomplete records, and estimates image payload size
including encoded JPEG text. It reads one sheet at a time. You can cancel
it without changing results. The check does not decode images or repair data.
Export the class CSV if any detailed records are missing.


The app stores keys, reference layout, marking settings, score summaries,
answers, confirmed corrections and graded sheets in WebView IndexedDB. Each
grade updates its summary, working image and annotated JPEG in one transaction.
Unconfirmed camera frames are temporary. Saving a teacher key keeps its answers
and layout without keeping a teacher photo. If a save fails, keep the app open,
free space and tap **Retry local save**.

Use **Save class CSV**, **Question CSV** and **Save JPEG** for separate copies.
Choose a local folder to keep exports offline. Exported files remain after
deleting an exam. They cannot restore the database. Uninstalling, clearing
app data or storage eviction can remove records. Keep independent copies of
important sheets. Anyone with access to the unlocked app can see saved exams.

To practice, extract [the sample exam](../examples/practice_exam.zip) and open
the teacher and student images from local storage. Use the desktop app to
generate printable blank sheets.

## Implementation and build

The app loads assets from the APK in a WebView. A worker runs the shared
`omr_grader/engine.py` using bundled Pyodide, NumPy and OpenCV. Images are
scaled to at most 2200 pixels on the long edge for grading. See
[the runtime notice](offline/NOTICE.txt) for dependency information.

Open this folder in Android Studio with JDK 17, Android SDK 35, Android Gradle
Plugin 8.7.3 and Gradle 8.9. Keep the sibling `omr_grader` folder in place.
Run `gradle :app:assembleDebug` here with Gradle installed. The build copies
the shared engine and includes the shared camera assets and `offline` folder.

The supplied development APK was built separately using JDK 17, API 35
framework classes from Robolectric android-all, AAPT2, D8 and Google's apksig.
The Gradle build path is unverified. Signing keys are excluded.

## Verification

For an offline package check, run this from the source root with Android
SDK Build Tools on PATH or pass `--aapt2` followed by its executable path.

```text
python -m android.verify_release dist/OMR-Grader-0.26.0-debug.apk
```

The verifier checks all packaged assets byte for byte against the local
source, tests the ZIP contents, compares the package ID, versions and SDK
levels with Gradle, and checks for the camera-only permission list. It
prints a JSON report including the APK SHA-256 digest. Use the Android
signing tools separately to verify the signature. This comparison cannot
establish the origin of compiled Java code or verify runtime behaviour.

From the repository root with project Python dependencies, Node, Playwright
and Chrome installed, run
`python -m android.check_apk dist/OMR-Grader-0.26.0-debug.apk`.
This checks the packaged assets and wheel hashes and exercises the extracted
assets in offline desktop Chromium with a simulated camera and export bridge.
It closes and relaunches Chrome on the same test profile to verify recovery,
then checks exam switching, deletion and retry after a simulated save failure.

Physical device testing remains open. In airplane mode, check cold startup,
camera denial and retry, capture, image selection, saving and reopening local
files, and memory use over a full class. Compare scores with independently
marked real sheets before relying on them.


### English handwriting preview build

The current source includes a higher-precision English name reader and an enhanced offline fallback. See [name recognition evidence](../docs/name-recognition.md). The local preview APK is about 848 MB, and physical phone memory and latency checks remain outstanding. The published RC2 APK predates these changes.

Gradle runs `python -m android.fetch_name_models` before building. The first build downloads approximately 597 MB of pinned model assets and verifies their hashes. Set the `PYTHON` environment variable if the required interpreter is not available as `python`. Subsequent builds reuse verified local files. The installed APK contains the models and retains camera-only permission.
