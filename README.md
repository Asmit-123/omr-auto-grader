# OMR Sheet Auto-Grader

## v1.1.0 · animated app guide

The shared web and Android workspace now offers an 18-step first-use tour across
Library, Exam, Design, Scan, Reports and Backup. Animated highlights explain the
controls; Back, Next, Skip tour and Finish let you set the pace. Use **App guide**
in the header to replay it. Dismissal is remembered separately from saved exams.
The guide follows light/dark themes, supports keyboard navigation and reduced motion,
and waits until unfinished scans and exam edits are resolved before starting.
Android build 99 retains the existing app identity, signing certificate and OCR pack.
See [the app guide](docs/v1.1.0-guide.md) for details.

<img src="omr_grader/camera/studio/brand.svg" alt="OMR Auto Grader logo" width="64" height="64">

Grade multiple-choice answer sheets from a scan, phone photo, or camera capture. The
Python app uses OpenCV for bubble detection and Streamlit for the interface.

## Versions and release history

The product history below uses the requested chronological numbering. Earlier web and Android development identifiers are retained in the [original changelog](CHANGELOG.md). Version labels here organize the history and do not create additional GitHub releases.

**v1.0.0 Stable** brings the completed workspace milestones and the screen-photo recovery fix to the personal project. Earlier beta and RC2 files remain available in release history. v0.90.0 is accepted with the documented validation limits.

**v1.1.0 · Android build 99** adds the animated first-use app guide. Get the [20.9 MB core APK](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.1.0/OMR-Grader-1.1.0-core.apk), [547.4 MB full APK](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.1.0/OMR-Grader-1.1.0-full.apk), [offline browser ZIP](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.1.0/OMR-Studio-1.1.0-web.zip) and [checksums](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.1.0/SHA256SUMS-1.1.0.txt) from the [v1.1.0 release](https://github.com/Asmit-123/omr-auto-grader/releases/tag/v1.1.0). The [existing optional English OCR pack](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.0.0/OMR-English-OCR-v1.zip) remains compatible. The [live web app](https://omr-auto-grader.streamlit.app/) also runs v1.1.0. Install the APK over the existing app to preserve records. Physical Android guide testing remains pending. See [guide behaviour](docs/v1.1.0-guide.md) and [Stable installation, verification and limits](docs/stable-release.md).

### v0.1.0

- First release: configurable OMR grading engine (any rows x columns grid, tested 5 to 30 questions),
  answer key, marks and optional negative marking, skipped / multiple-mark detection, grade bands,
  colour feedback on the original photo, upload / camera input, batch grading with CSV and ZIP export,
  printable sheet generator, 30 automated tests, Docker / Render / Streamlit Cloud deployment files.

### v0.2.0

- Bundle the Python grading engine and its runtime in Android 0.2.0 for offline grading.
- Add scanned and typed keys, mixed layouts, review, scoring and local JPEG and CSV exports on Android.
- Exercise packaged assets in offline Chromium with simulated camera input.

### v0.3.0

- Save multiple named exams, keys, grading settings, photos and detailed results in Android 0.3.0.
- Resume grading and correct earlier sheets after restarting. Verify persistence in offline Chrome.

### v0.4.0

- Add optional student names, roll numbers, duplicate checks, search and student details in both CSV exports to Android 0.4.0.
- Show class averages, highest percentage and number of sheets needing review.

### v0.5.0

- Android 0.5.0 adds storage estimates, quota warnings and a cancellable check for missing student records and photos.

### v0.6.0

- Android 0.6.0 streams local exam backups and restores them as separate copies with checksums and staged writes.

### v0.7.0

- Android 0.7.0 adds question jumps, next-flag navigation, automatic review advancement and a class filter for unresolved flags.

### v0.8.0

- Retry additional observed edges when panel detection fails. Include the shared engine in Android 0.8.0 and add independent photo regressions.

### v0.9.0

- Android 0.9.0 streams a combined class answers CSV with per-question marks, detected and confirmed selections, and student details.

### v0.10.0

- Android 0.10.0 adds sortable per-question class statistics and an aggregate CSV export.

### v0.11.0

- Map detected rows back onto the original photo and add zoomable, aligned review in Android 0.11.0.

### v0.12.0

- Android 0.12.0 warns about repeated photos, protects pending student work and preserves student mode when cancelling teacher image selection.

### v0.13.0

- Android 0.13.0 keeps pending corrections through filter changes and individual confirmations. Review, confirm or discard several edits together.

### v0.14.0

- Android 0.14.0 validates sheet images and answer consistency before publishing restored exams. Rebuild duplicate detection for older backups.

### v0.15.0

- Android 0.15.0 saves pending review edits locally by sheet and recovers them after restart. Drafts stay separate from grades and exports.

### v0.16.0

- Android 0.16.0 saves one ungraded photo and student identity per exam and resumes them after restart. Saving the grade clears the pending record atomically.

### v0.17.0

- Android 0.17.0 shows queued photos and draft counts in Saved exams. Add regression checks for interrupted grading and isolation across exams.

### v0.18.0

- Reuse an answer key and settings in a new class without student data. Repeated copies and restores get distinct suggested names.
- Add a local APK verifier, asset checks and an offline practice walkthrough.

### v0.19.0

- Android 0.19.0 adds an exam dashboard, bottom navigation and a score breakdown. Review totals include unconfirmed edits.
- Show active exam settings and key status above the web grading tabs and refresh the interface on both platforms.

### v0.20.0

- Android 0.20.0 separates Home, Answer key, Grade and Results and adds a score distribution with student filters.
- Refresh the web dashboard, show marking settings on mobile and allow filtering batch results by review or read errors.

### v0.21.0

- Read continuous answer columns across horizontal rules after verifying the combined row spacing and option counts. Filter sparse label fragments and off-centre single-row form fields.
- Add regression tests for divided two- and three-column forms, including different option counts within one column.

### v0.22.0

- Detect borderless answer columns in scans, photos and marked teacher keys.
- Add borderless A4 printing, a practice set and reproducible independent layout tests.

### v0.23.0

- Recover borderless layouts from visible page edges and repeated bubble detections. Reject conflicting layouts and clipped answer bubbles during recovery.
- Add regression coverage for all 17 original borderless rejections and document the expanded benchmark in benchmarks/README.md.

### v0.24.0

- Add a shared detection pass for uneven hand-drawn loops when ordinary grid detection finds no candidates. Require matching positions at two contrast settings.
- Flag uncertain pen marks for review and leave ambiguous reference answers unresolved.
- Show detected rows on Android when a student layout disagrees with the key. Allow an answer area retry while retaining the original photo.

### v0.25.0

- Require printed answer grids for student and reference scans. Remove recovery for hand-drawn loops and reject irregular bubble shapes combined with inconsistent row alignment.
- Check column spacing as well as local spacing for damaged borderless rows.

### v0.26.0

- Improve printed borderless sheet detection for clipped page corners, uneven contrast and blurred row numbers. Reject cropped bubbles and conflicting layouts.
- Add regression tests for all 13 prior rejections and check scores in the independent benchmark.

### v0.27.0-v0.34.0

This build combines the planned 0.27 through 0.34 work in Exam Studio.

- 0.27 adds confidence margins and lighting and sharpness warnings. Selection thresholds stay unchanged.
- 0.28 adds saved layout checks, manual corners and orientation markers.
- 0.29 adds bubble rolls, QR and barcode reading, roster matching and duplicate checks.
- 0.30 adds sets A to D, section rules, bonus and cancelled questions, and regrading.
- 0.31 adds ranking, percentile, item analysis, history, individual PDFs and class workbooks.
- 0.32 adds printable A4 and Letter layouts with QR codes and optional logos.
- 0.33 adds dark mode, a capture queue, continuous camera capture and tap-to-review.
- 0.34 adds portable backups, conflict checks, an installable offline web package and a CI workflow.

### v0.35–v0.36 — mark detection and image quality

Implemented mark review, corner calibration, perspective correction, shadow compensation and glare warnings. RC2 includes recovery for difficult printed grids.

### v0.37 — English student identification

Implemented the English identity workflow in the shared Android and web Studio. It includes printed and handwritten single-line OCR, configured A–Z name bubbles, roll bubbles, QR/barcode IDs, roster matching, duplicate checks, Unicode normalization and quoted roster imports. Names remain editable, and student identity must be verified before saving. Choose the name style, select the line on the original photo and use **Read selected name**.

Handwriting uses a higher-precision image encoder, crop and shear checks, and a larger offline model for difficult cases. The larger model must agree with an existing visual candidate. Repeated decoder output is withheld. Initials, apostrophes and hyphenated English names remain supported. Roster conflicts preserve the existing name, and a changed photo invalidates pending OCR.

All five previously incorrect George/Robert cases now read correctly. The **130-case regression set gives 123 exact names, seven review requests and zero incorrect suggestions**, improving on 112 exact names, 13 review requests and five incorrect suggestions. All 12 affected cases, including newly found decoder-loop regressions, were rerun through the final pipeline. The seven reviews include difficult lighting/faint ink and genuinely repeated names. This is a small development regression set, and every identity still requires verification. A separate Linux-rendered printed-font example was misread, so printed-name field accuracy also remains unverified. See [results, methodology and limits](docs/name-recognition.md).

Implementation is complete for selected English name lines and configured vertical A–Z grids, with operator verification. Full-page name location and other name-grid arrangements remain outside this scope. Physical Android operation, memory use and latency remain unverified. The larger offline models bring the **local preview APK to about 848 MB**. Models are fetched and verified during builds, then bundled for offline use. The published RC2 download predates these changes. The answer-grading engine and its published benchmark are unchanged.

### v0.38.0 — performance

Implemented background name reading, cancellation, automatic model-worker release, shared image preparation and removal of an extra full scan-buffer copy in the shared Android and web Studio. Model weights, detection and scoring rules are unchanged.

Desktop offline checks found **2.87× faster name preprocessing** with all 80 generated test views pixel-identical to v0.37. A 24-scan mixed-option batch returned every answer and score exactly, with stable WebAssembly heap capacity after warmup. These are small desktop tests; physical Android speed, memory and heat remain unverified. See the [measurements and reproduction steps](docs/performance.md).

### v0.39.0 — unified interface

Completed the shared **OMR workspace** in Android, the hosted web app and the installable browser edition. All start in the exam library, with navigation through Exam, Design, Scan, Reports and Backup. Search and source labels distinguish same-named exams. The active exam and its question/result counts stay visible.

The library includes Studio exams, Android's saved classic exams and the hosted app's current classic session. Original classic scores and review flags are displayed directly; opening a record retains its original photos, grading settings and review controls. Android lists unfinished photos and saved review drafts. Hosted uploads and confirmed corrections survive switching between the library and classic tools. Storage formats and grading engines are preserved rather than silently converting old records.

Marked teacher keys can now be read from the shared Exam screen. They create a separate draft with the detected mixed-option layout. Uncertain answers remain `?` and block saving until corrected. Unsaved exam edits, active reading and unfinished scans have navigation checks and a discard option.

The **254 Python tests and 27 JavaScript tests passed**, alongside offline and hosted browser checks. Detection, scoring and name-selection rules remain unchanged. Physical-phone validation remains outstanding. See [workflow, compatibility and validation](docs/unified-interface.md).

### v0.40.0 — storage and transfer

Completed storage and offline file transfer for the shared Android/web Studio workflow. The library now uses transactional IndexedDB with automatic migration, recovery copies, revision checks between tabs, quota information and a persistent-storage request. Failed saves leave the previous records intact.

Unfinished photos, review drafts, identity fields and queued sheets can be resumed after restarting. Student-result saves retire their working scan atomically. Identity must be verified again after resuming.

Verified transfer files preview additions and conflicts before import. Conflicting keys or student responses require keeping the local version or importing a separate exam. Optional unfinished photos are transferred for a fresh read. Matching receiving receipts confirm accepted and skipped exams; repeat imports do not duplicate them. Android streams exports to the selected file and handles cancellation and write failures.

The **254 Python tests and 33 JavaScript tests passed**, with offline transfer/storage browser checks and existing grading regression coverage. Detection and scoring rules remain unchanged. Transfers use operator-directed files; automatic cloud synchronization is not configured. Classic backup formats and the hosted classic session remain compatible. See [workflow, validation and limits](docs/storage-transfer.md).

### v0.41.0 — analytics · implemented

Implemented ranking, percentile, score distributions, section and item analysis, student history, matched-student baseline comparisons, individual PDFs and spreadsheet reports. Baseline comparisons use percentage points and exclude conflicting identities. These features are available in the shared Android/web Studio; this milestone was not a separately published release.

### v0.42.0 — designer · implemented

Implemented reusable A4/Letter designs, one to five columns, mixed option counts, density safeguards, school branding, optional logos, instructions, paper sets and personalised printable QR forms. Designs retain their own exam settings. Available in the shared Android/web Studio; no separate release was published. See the [Studio guide](docs/exam-studio.md).

### v0.43.0 — frontend · implemented

Completed keyboard navigation and answer editing, visible focus, selected-answer announcements, clear validation feedback, labelled tables/images, keyboard alternatives for photo-area selection and grid corners, responsive layouts, larger text, reduced motion, forced colours and device-controlled light/dark mode in the shared workspace. The hosted classic tools also have improved focus, contrast and image descriptions.

Validation passed **254 Python tests and 36 JavaScript tests**, 59 offline browser accessibility states, 18 hosted screen/width states and 12 Android-emulator WebView states. Keyboard review and area selection preserved the scan pixels and detected answers. Basic TalkBack-enabled focus, control-state and button-action checks passed on the emulator; full spoken usability and physical-phone checks remain under v0.90. Grading/detection rules and the published RC2 benchmark are unchanged. See [frontend evidence and limits](docs/frontend-accessibility.md).

### v0.50.0 — public beta

The beta packages the shared Android and web workspace, offline grading, local storage and transfer, analytics, sheet design and accessible controls. Android uses build 92 and the existing signing key. The browser package runs locally after installation. Back up your exams before updating.

[Download the beta APK and offline web package](https://github.com/Asmit-123/omr-auto-grader/releases/tag/v0.50.0-beta.1). See the [beta guide and validation](docs/public-beta.md). Physical-phone and independent field validation remain under v0.90.0.

### v0.90.0 — release validation · accepted with known limitations

The fresh 10,000-sheet synthetic run produced 9,952 exact reads, 48 rejections and zero accepted misreads. Regression, offline Android-emulator and the physical-phone checks described below were completed. Printed-paper camera capture, the full speed and spoken-usability targets, and an independent labelled real-photo field set remain outstanding. See the [validation report](docs/release-validation.md) and [milestone audit](docs/roadmap.md). The project owner has accepted v0.90.0 for this personal project; v1.0.0 Stable follows with those limits documented.

Physical RC2 build 94 checks now cover offline grading, duplicate detection, restart recovery, native backup/restore, camera permission, 200% system text and operator-confirmed TalkBack state words. A 24-image synthetic import challenge gave 18 exact first reads, six safe sideways-page rejections and zero accepted misreads; all six recovered after manual rotation. Overall p95 was 4.48 seconds, so the complete device timing gate remains unmet. A camera photo of a laptop-displayed sheet was rejected without a grade. Printed-paper capture, the independent 500-photo field set and full spoken usability remain pending. See the [physical-phone evidence and limits](docs/physical-device-validation.md). The original phone audit changed no detector rules; the subsequent local build 95 fixes the captured screen photo as described below.

### v1.0.0 RC1 — internal candidate

Added review flags for glare and faint marks, recovery copies, roster checks and Studio improvements. See the [changelog](CHANGELOG.md) for details.

### v1.0.0 RC2 — published prerelease

**Lossless compression update, Android build 93.** The rebuilt local APK is **556.1 MB**, down from **848.0 MB** for beta build 92, saving **291.8 MB (34.41%)**. All 82 packaged assets match source after decompression, and all six OCR models are byte-identical to the beta. The existing signing certificate is retained. Version name is `1.0.0-rc.2`; the increased Android build number allows updating build 92.

The rebuild passed **256 Python tests, 36 JavaScript tests and the offline APK regression suite**. The compressed OCR models loaded and ran on an Android emulator in airplane mode. This is a packaging update with unchanged grading code and model weights. The local artifact is `dist/OMR-Grader-1.0.0-rc.2-compressed.apk`. The historical GitHub RC2 download below has not been replaced. See the [compression measurements and verification](docs/apk-compression.md). Physical-device and independent field validation remain outstanding.

Improved printed grid recovery and rejected unclear panels independently. The synthetic benchmark produced 9,952 exact reads and 48 rejections out of 10,000, with zero accepted misreads. Physical Android and labelled real-photo validation remain outstanding. [Download the APK and offline web package](https://github.com/Asmit-123/omr-auto-grader/releases/tag/android-v1.0.0-rc.2). See the [validation report](docs/release-candidate.md).

**Build 94 adds published core and full offline editions.** The core APK is **20.7 MB**, below the 50 MB target. It grades printed bubbles offline immediately and supports manual identity entry and name bubbles. Import the matching **535.4 MB OCR ZIP** once to enable printed and handwritten English text recognition offline. The **556.1 MB full APK** retains all OCR files from installation.

Download sizes below use decimal MB.

| Build 94 download | Size |
| --- | ---: |
| [Core APK](https://github.com/Asmit-123/omr-auto-grader/releases/download/android-v1.0.0-rc.2/OMR-Grader-RC2-core.apk) | 20.7 MB |
| [Optional OCR ZIP](https://github.com/Asmit-123/omr-auto-grader/releases/download/android-v1.0.0-rc.2/OMR-English-OCR-v1.zip) | 535.4 MB |
| [Full offline APK](https://github.com/Asmit-123/omr-auto-grader/releases/download/android-v1.0.0-rc.2/OMR-Grader-RC2-full.apk) | 556.1 MB |
| [Offline web ZIP](https://github.com/Asmit-123/omr-auto-grader/releases/download/android-v1.0.0-rc.2/studio-web-RC2-build94.zip) | 556.1 MB |

Both APKs retain the same grading engine, model weights and signing certificate. All 47 shared assets are identical, and all 36 OCR pack files match the full edition. Pack imports verify pinned checksums and lengths before activation. Damaged imports preserve an existing installation. **259 Python tests and 36 JavaScript tests passed**, and both APKs passed offline regression checks. See the [edition guide](docs/android-editions.md) and [published SHA-256 checksums](https://github.com/Asmit-123/omr-auto-grader/releases/download/android-v1.0.0-rc.2/SHA256SUMS-RC2-build94.txt). Historical release files remain available alongside the new assets.

**Local build 95 fixes the captured laptop-screen photo.** A corroborated geometry-only noise fallback now reads all 20 supplied answers exactly, including both blanks, in Android and the browser engine. The 10,000-sheet rerun remains 9,952 exact, 48 rejected and zero accepted misreads; 160 hand-drawn cases remain rejected. Recovery is slow (17.17 seconds on the phone), and reduced-quality screen-photo variants can still reject. Local core/full APKs and the browser package are rebuilt; published build 94 downloads and the live site are unchanged. See the [cause, fix and validation](docs/screen-photo-recovery.md).

### v1.0.0 Stable

v0.90.0 is accepted by the project owner with documented field, speed and accessibility limits. Stable uses the tested RC2 engine and screen-photo fix under product version `1.0.0`, Android internal build **96**. The original signing certificate, saved data and existing OCR pack remain compatible.

**Current visual refresh, internal build 98.** Android and web now share an answer-grid logo, teal and navy workspace, clearer controls and cards, and icons for the Android launcher, browser tab and installable offline web app. Product version remains `1.0.0`. The grading engine, scoring rules and OCR models are unchanged. The core and full APKs retain the original signing certificate. Earlier Stable downloads remain below.

| Current build 98 download | Size |
| --- | ---: |
| [Core APK](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.0.0/OMR-Grader-1.0.0-core-build98.apk) | 20.8 MB |
| [Full offline APK](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.0.0/OMR-Grader-1.0.0-full-build98.apk) | 556.2 MB |
| [Optional English OCR ZIP](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.0.0/OMR-English-OCR-v1.zip) | 535.4 MB |
| [Offline web ZIP](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.0.0/OMR-Studio-1.0.0-web-build98.zip) | 556.1 MB |
| [Build 98 SHA-256 checksums](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.0.0/SHA256SUMS-1.0.0-build98.txt) | — |

Build 97 remains available as the label-only correction:

**Earlier label correction, internal build 97.** The outdated “OMR / 1.0 RC 2” workspace label was removed from Android and web. Only the shared workspace HTML differs from the original build 96 assets; grading and OCR files are unchanged. Build 97 keeps product version `1.0.0`, the signing certificate and the OCR pack. Original build 96 downloads remain below for reference.

| Current build 97 download | Size |
| --- | ---: |
| [Core APK](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.0.0/OMR-Grader-1.0.0-core-build97.apk) | 20.7 MB |
| [Full offline APK](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.0.0/OMR-Grader-1.0.0-full-build97.apk) | 556.1 MB |
| [Optional English OCR ZIP](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.0.0/OMR-English-OCR-v1.zip) | 535.4 MB |
| [Offline web ZIP](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.0.0/OMR-Studio-1.0.0-web-build97.zip) | 556.1 MB |
| [Build 97 SHA-256 checksums](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.0.0/SHA256SUMS-1.0.0-build97.txt) | — |

Original build 96 assets:

| Stable download | Size |
| --- | ---: |
| [Core APK](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.0.0/OMR-Grader-1.0.0-core.apk) | 20.7 MB |
| [Full offline APK](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.0.0/OMR-Grader-1.0.0-full.apk) | 556.1 MB |
| [Optional English OCR ZIP](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.0.0/OMR-English-OCR-v1.zip) | 535.4 MB |
| [Offline web ZIP](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.0.0/OMR-Studio-1.0.0-web.zip) | 556.1 MB |

See the [Stable artifacts, upgrade verification and accepted limits](docs/stable-release.md), [release checksums](https://github.com/Asmit-123/omr-auto-grader/releases/download/v1.0.0/SHA256SUMS-1.0.0.txt) and [milestone audit](docs/roadmap.md).

## Exam Studio

Open the **Exam library** in the [live web app](https://omr-auto-grader.streamlit.app/) or Android app for printable QR forms, paper sets, bubble rolls,
custom scoring, answer review, class reports and portable backups.
See the [Studio guide](docs/exam-studio.md) for setup, grading and
cross-device transfer. The [current standalone browser package](https://github.com/Asmit-123/omr-auto-grader/releases/download/android-v1.0.0-rc.2/studio-web-RC2-build94.zip) supports offline use.

## Android app

Choose the [20.7 MB core edition](https://github.com/Asmit-123/omr-auto-grader/releases/download/android-v1.0.0-rc.2/OMR-Grader-RC2-core.apk) for offline grading with an [optional OCR pack](https://github.com/Asmit-123/omr-auto-grader/releases/download/android-v1.0.0-rc.2/OMR-English-OCR-v1.zip), or the [556.1 MB full edition](https://github.com/Asmit-123/omr-auto-grader/releases/download/android-v1.0.0-rc.2/OMR-Grader-RC2-full.apk) for OCR included from installation. Import the pack through **Scan → Read an English candidate name → Import OCR pack ZIP**. Both editions update the same app and preserve its saved records. See the [edition guide](docs/android-editions.md) and [size audit](docs/android-size.md). The historical downloads below predate these builds.

[Historical RC2 APK, before the core/full builds](https://github.com/Asmit-123/omr-auto-grader/releases/download/android-v1.0.0-rc.2/OMR-Grader-1.0.0-rc.2-debug.apk) Â· [Historical release notes and checksum](https://github.com/Asmit-123/omr-auto-grader/releases/tag/android-v1.0.0-rc.2)

This debug pre-release runs offline on Android 8.0 or later with an up-to-date Android System WebView. Back up saved exams before updating. See the [setup guide and practice exam](android/README.md#first-offline-check) to try grading and recovery.

## Screenshots

These previews show the current shared workspace. The Android view was captured from packaged assets at phone width; physical-phone grading checks are described in the [device report](docs/physical-device-validation.md).

| Android workspace | Web app on mobile |
| --- | --- |
| ![Redesigned Android workspace at phone width](docs/screenshots/android-studio.png) | ![Redesigned hosted web workspace on mobile](docs/screenshots/web-studio-mobile.png) |

### Web app on desktop

![Redesigned hosted web workspace on desktop](docs/screenshots/web-studio-desktop.png)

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
| Custom sheet | Print a new exam or check a known layout. Select 1Ã¢â‚¬â€œ200 questions and 2Ã¢â‚¬â€œ10 choices. For mixed rows, set the maximum and enable **Vary options by question**. |
| Sample sheet | Use the supplied 5 Ãƒâ€” 5 project samples and their preset answer key. |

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
photos and very dense layouts still require care. Arbitrary question numbering remains unsupported. Studio offers English name OCR suggestions and configured name bubbles, plus roll bubbles, QR and barcode identification. Verify identities before saving.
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
