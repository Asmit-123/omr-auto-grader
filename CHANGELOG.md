# Changelog

## 1.1.0

- Add an animated 18-step first-use guide across all six tabs of the shared web and Android Exam Studio.
- Add spotlight highlights, progress, Back/Next, Skip, Finish and header replay; remember dismissal separately from exam data.
- Support keyboard focus, Escape, light/dark themes and reduced motion. Defer tours during unfinished edits, scans and saves.
- Prepare Android build 99 with the same app identity, signing certificate and optional OCR pack compatibility.

## 1.0.0 Stable

- Prepare unified product version 1.0.0 and Android build 96 with core/full offline editions, the existing optional OCR pack and the screen-photo recovery fix. Retain the original signing certificate, app identity and storage formats.
- Accept v0.90.0 with documented limitations for the personal project. The 10,000-sheet regression remains 9,952 exact, 48 rejected and zero accepted misreads. The original automated field, timing and spoken-usability gates remain open.
- Verify the physical upgrade preserves saved results, the OCR pack and the exact scan draft. Convert README download sizes to MB. See the [Stable preparation report](docs/stable-release.md).

## Android 1.0.0-rc.2 and web 1.0.0rc2 (local)

- Internal build 95 adds corroborated recovery of large printed bubble outlines obscured by fine display/camera noise. Only geometry uses smoothing; original pixels, mark thresholds and scoring remain unchanged. The captured 20-question screen photo reads exactly in Android and browser WebAssembly. The 10,000-sheet synthetic results remain unchanged, with zero accepted misreads. See [screen-photo validation and limits](docs/screen-photo-recovery.md).

- Recheck incomplete or visibly distorted printed grids using multiple contrast levels and repeated outlines. Reproject bubble positions to the original photo for grading.
- Detect an apparent missing first choice on short right-aligned rows. Recheck student sheets and require a new reference when the teacher layout is ambiguous.
- Keep clipped bubbles, unclear recovered marks and irregular loops out of automatic recovery. This extra pass requires a known question count and regular, aligned columns.
- Add a reproducible [analysis of the 198 rejections](docs/release-candidate.md) and a [milestone audit](docs/roadmap.md).

## Android 1.0.0-rc.1 and web 1.0.0rc1 (local)

- Flag glare and faint marks for review and reject scans with widespread unclear interiors. Skip unnecessary image rendering in Studio.
- Add shadow compensation for review, locally adjusted roll reading, printed numeric roll suggestions and roster checks.
- Start Studio exams from classic keys, reuse sheet designs, compare exams and export matched results.
- Keep three recovery copies, support selective backup and merge, and optionally refresh idle browser tabs.
- Add keyboard focus styling, narrow-screen checks, synthetic benchmarking and release evidence checks.

See [validation results](docs/release-candidate.md) for limits.

## Android 0.34.0 and web 1.34.0.dev0

This build combines the planned 0.27 through 0.34 work in Exam Studio.

- 0.27 adds confidence margins and lighting and sharpness warnings. Selection thresholds stay unchanged.
- 0.28 adds saved layout checks, manual corners and orientation markers.
- 0.29 adds bubble rolls, QR and barcode reading, roster matching and duplicate checks.
- 0.30 adds sets A to D, section rules, bonus and cancelled questions, and regrading.
- 0.31 adds ranking, percentile, item analysis, history, individual PDFs and class workbooks.
- 0.32 adds printable A4 and Letter layouts with QR codes and optional logos.
- 0.33 adds dark mode, a capture queue, continuous camera capture and tap-to-review.
- 0.34 adds portable backups, conflict checks, an installable offline web package and a CI workflow.


## Android 0.26.0

- Improve printed borderless sheet detection for clipped page corners, uneven contrast and blurred row numbers. Reject cropped bubbles and conflicting layouts.
- Add regression tests for all 13 prior rejections and check scores in the independent benchmark.

## Android 0.25.0

- Require printed answer grids for student and reference scans. Remove recovery for hand-drawn loops and reject irregular bubble shapes combined with inconsistent row alignment.
- Check column spacing as well as local spacing for damaged borderless rows.

## Android 0.24.0

- Add a shared detection pass for uneven hand-drawn loops when ordinary grid detection finds no candidates. Require matching positions at two contrast settings.
- Flag uncertain pen marks for review and leave ambiguous reference answers unresolved.
- Show detected rows on Android when a student layout disagrees with the key. Allow an answer area retry while retaining the original photo.

## Android 0.23.0

- Recover borderless layouts from visible page edges and repeated bubble detections. Reject conflicting layouts and clipped answer bubbles during recovery.
- Add regression coverage for all 17 original borderless rejections and document the expanded benchmark in benchmarks/README.md.

## 1.23.0.dev0 and Android 0.22.0

- Detect borderless answer columns in scans, photos and marked teacher keys.
- Add borderless A4 printing, a practice set and reproducible independent layout tests.

## Android 0.21.0

- Read continuous answer columns across horizontal rules after verifying the combined row spacing and option counts. Filter sparse label fragments and off-centre single-row form fields.
- Add regression tests for divided two- and three-column forms, including different option counts within one column.

## 1.22.0.dev0

- Android 0.20.0 separates Home, Answer key, Grade and Results and adds a score distribution with student filters.
- Refresh the web dashboard, show marking settings on mobile and allow filtering batch results by review or read errors.

## 1.21.0.dev0

- Android 0.19.0 adds an exam dashboard, bottom navigation and a score breakdown. Review totals include unconfirmed edits.
- Show active exam settings and key status above the web grading tabs and refresh the interface on both platforms.

## 1.20.0.dev0 (local development)

- Add a local APK verifier, complete asset checks and an offline practice walkthrough for Android 0.18.0. The installed app is unchanged.

## 1.19.0.dev0 (local development)

- Android 0.18.0 reuses an answer key and settings in a new class without student data. Repeated copies and restores get distinct suggested names.

## 1.18.0.dev0 (local development)

- Android 0.17.0 shows queued photos and draft counts in Saved exams. Add regression checks for interrupted grading and isolation across exams.

## 1.17.0.dev0 (local development)

- Android 0.16.0 saves one ungraded photo and student identity per exam and resumes them after restart. Saving the grade clears the pending record atomically.

## 1.16.0.dev0 (local development)

- Android 0.15.0 saves pending review edits locally by sheet and recovers them after restart. Drafts stay separate from grades and exports.

## 1.15.0.dev0 (local development)

- Android 0.14.0 validates sheet images and answer consistency before publishing restored exams. Rebuild duplicate detection for older backups.

## 1.14.0.dev0 (local development)

- Android 0.13.0 keeps pending corrections through filter changes and individual confirmations. Review, confirm or discard several edits together.

## 1.13.0.dev0 (local development)

- Android 0.12.0 warns about repeated photos, protects pending student work and preserves student mode when cancelling teacher image selection.

## 1.12.0.dev0 (local development)

- Map detected rows back onto the original photo and add zoomable, aligned review in Android 0.11.0.

## 1.11.0.dev0 (local development)

- Android 0.10.0 adds sortable per-question class statistics and an aggregate CSV export.

## 1.10.0.dev0 (local development)

- Android 0.9.0 streams a combined class answers CSV with per-question marks, detected and confirmed selections, and student details.

## 1.9.0.dev0 (local development)

- Retry additional observed edges when panel detection fails. Include the shared engine in Android 0.8.0 and add independent photo regressions.

## 1.8.0.dev0 (local development)

- Android 0.7.0 adds question jumps, next-flag navigation, automatic review advancement and a class filter for unresolved flags.

## 1.7.0.dev0 (local development)

- Android 0.6.0 streams local exam backups and restores them as separate copies with checksums and staged writes.

## 1.6.0.dev0 (local development)

- Android 0.5.0 adds storage estimates, quota warnings and a cancellable check for missing student records and photos.

## 1.5.0.dev0 (local development)

- Add optional student names, roll numbers, duplicate checks, search and student details in both CSV exports to Android 0.4.0.
- Show class averages, highest percentage and number of sheets needing review.

## 1.4.0.dev0 (local development)

- Save multiple named exams, keys, grading settings, photos and detailed results in Android 0.3.0.
- Resume grading and correct earlier sheets after restarting. Verify persistence in offline Chrome.

## 1.3.0.dev0 (local development)

- Bundle the Python grading engine and its runtime in Android 0.2.0 for offline grading.
- Add scanned and typed keys, mixed layouts, review, scoring and local JPEG and CSV exports on Android.
- Exercise packaged assets in offline Chromium with simulated camera input.

## 1.2.0.dev0 (local development)

- Add guided camera capture to Streamlit with on-device frame checks and manual confirmation.
- Share the capture screen with a camera-only Android companion.
- Add a local comparison tool for independently labelled photos.

## 1.1.0.dev0 (local development)

- Detect multiple answer grids in reading order and count options per row.
- Generate mixed-option A4 templates and split long exams into columns.
- Read marked teacher keys, check layouts and flag uncertain marks for review.
- Record teacher corrections in scores, annotated images and question exports.
- Process batch images incrementally and include class question analysis in the ZIP.
- Add a 100-question practice exam, regression tests and synthetic photo benchmarks.

## 1.0.1
- Replaced the deprecated `use_container_width` setting with `width="stretch"`; minimum Streamlit is now 1.66.
- App footer and package now show the version number.
- README: live app link and a note that phone users should use "Upload a file" for the back camera.
- Added this changelog.

## 1.0.0
- First release: configurable OMR grading engine (any rows x columns grid, tested 5 to 30 questions),
  answer key, marks and optional negative marking, skipped / multiple-mark detection, grade bands,
  colour feedback on the original photo, upload / camera input, batch grading with CSV and ZIP export,
  printable sheet generator, 30 automated tests, Docker / Render / Streamlit Cloud deployment files.
