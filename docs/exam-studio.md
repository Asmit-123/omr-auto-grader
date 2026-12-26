# Exam Studio

Both Android and the hosted web app start in the **OMR workspace** exam library. Choose an exam, then use **Exam**, **Design**, **Scan**, **Reports** and **Backup**. Search includes Studio exams, Android's saved classic exams and the current hosted classic session. Classic report previews show original scores and open their original review controls. See the [unified interface guide](unified-interface.md) for compatibility and session limits.

## Candidate features

- **Copy classic key to a new draft** copies the current answer key, available layout constraints and scoring values into a fresh Studio draft. Review the draft before saving. Classic sensitivity settings, photos and result histories stay separate.
- **Scan** suggests roster entries by roll. A conflicting name requires confirmation. Fixed-width numeric rolls printed by the Studio designer can produce an offline suggestion when QR and bubble readings are missing. This is limited to aligned Studio forms with a configured digit length. Enter the suggestion manually after checking the page. Handwritten text is unsupported.
- Treat warnings about glare, shadows or erasures as prompts to inspect the original. The lighting and contrast controls affect only the review image. A sheet with widespread unclear bubble interiors requires a retake. Keep the paper flat and avoid direct reflections.
- **Compare exams** uses a selected baseline and the current exam. It matches normalized rolls and excludes conflicting nonempty names. Changes use percentage points. Download Excel with a baseline selected to include the comparison. Confirm that both exams use the same roster.
- **Recovery copies** stores up to three recent Studio library versions in IndexedDB. Restoring a healthy library creates separate copies with new exam IDs. Print fresh QR forms for them. Deleting an exam also clears recovery history. If the primary library cannot be read, recovery or import replaces it after confirmation. Clearing site or app data can remove every copy.
- **Backup** can transfer just one exam. Import it on another device to merge compatible records. Export and merge in the other direction to bring changes back. Optional idle-tab updates work within the same browser profile and origin. Leave an active scan or an edited draft open and a conflicting save will be blocked.

## First exam

Use **New exam** in the library for an empty draft, or **Practice exam** for a sample. In Exam, **Read a marked teacher key** creates a separate draft using the original reader; correct every `?` and check the detected row counts before saving. **Discard unsaved changes** returns to saved work.

1. In **Exam**, try the practice key or choose **New exam**. Enter one answer per question in Set A. Add B, C or D when students have different versions. Active sets must have equal length, between 1 and 200. Use A through J. The optional row counts apply to all sets.
2. Leave Sections empty for one point per correct answer with no penalty. To split an exam, enter one line for each section with its name, last question, correct points and positive penalty amount.

   ```text
   Algebra, 5, 2, 0.5
   Geometry, 10, 1, 0.25
   ```

   Here questions 1–5 are worth two points each. A wrong or multiple mark costs half a point. Questions 6–10 are worth one point each with a quarter-point penalty. Blanks earn zero. A bonus awards full credit to everyone, including a blank response. Cancellation removes the question from both earned and possible points. The total cannot fall below zero. The net value of an individual section can be negative.
3. Enter a roster or import the first worksheet of an XLSX file or a simple CSV with **Roll,Name** headers. Store leading-zero rolls as text. Names are matched from the roster or entered by hand. Keep roll identifiers unique. Save the exam.
4. Choose **Design**, select the paper format and number of columns, and download the PDF. A4 and Letter are supported. The designer limits density so that bubbles remain readable. To mix row lengths, save a comma-separated count for every question first. Use Save design to keep instructions and a small logo with the exam. Reuse design and rules starts a separate draft with the existing keys and scoring rules. Check those keys before saving. The roster, results, QR identifier and locked calibration are separate. Section names and end questions appear in the footer. Do not change the format mid-exam.
5. Print one sheet per set or specify a student roll for a personalized print. The QR code carries an exam identifier, set and optional roll. It contains no answers. To scan a printed sheet on another device, transfer the Studio backup first. Recreating an exam manually creates a different identifier.
6. In **Scan**, open photos or start the camera. Grant permission if prompted. Keep the page flat and show every corner square. The largest square identifies the top left. Fill **one digit per horizontal line** in the roll area. An incomplete or ambiguous roll requires verification. If a printed ID and bubbled ID disagree, resolve the conflict on the source sheet before rescanning.
7. Inspect orientation, set, roll, name and highlights. Tap bubbles in the overlay or tap the answer letters. Confirm each flagged row, including intentionally blank and multiple responses. The review contrast toggle changes only what you see. Check the final verification box and save. A preview does not enter reports until saved.
8. Use **Reports** for class summaries, per-student PDF reports, Excel export and history by roll. Check absent students against the roster. Changing a saved key or section rule asks for confirmation and recalculates reports from the saved responses. The workbook shows detected and final responses separately.

## Existing printed sheets

For a plain printed grid, use the correct set and inspect the first and last questions. If needed, rotate the image and select **Set corners**. Tap the answer area clockwise from its top left. Leave room around all bubbles. Choose **Remember verified layout** only after checking the preview. This saves the number of rows per column, options per row and any normalized crop corners. It does not train a model or infer missing answers. Use the same camera position when reusing manual corners. Reset the layout when necessary.

Unmarked pages can be rotationally ambiguous. A failed upright read may be retried at 90 degrees. An upside-down grid with no directional markers can look identical. Check it manually. An unreadable QR code never chooses among several keys automatically. Supported plain barcode or QR values are treated as candidate roll identifiers. Confirm the identity independently before saving.

## Confidence and reporting

- The margin measures how close the nearest bubble fill is to the sheet's adaptive decision threshold, in percentage points. A margin of 12 means a 12-point separation, not 12% accuracy.
- **Review** includes blanks, multiple selections, uncertain ink or margins up to 10 points. **Check** covers intermediate margins. **Clear** starts at 22 points for a single selection with no original uncertainty. Studio also flags partial ink. No confidence category overrides a selection or changes scoring.
- Rank is one plus the number of higher scores. Ties share a rank. Percentile is the percentage scoring at or below the student's score. History assumes a roll identifies the same person across exams.
- Item analysis is grouped by set. Difficulty is the percentage without a correct answer. Discrimination is the difference between the fraction correct in the highest and lowest thirds. It is omitted for fewer than six students. Small groups and ties can make this estimate unstable.
- Continuous capture waits for a steady page and then for a page change. It does not automatically save a grade. Use manual capture when glare, motion, lighting or the camera's field of view prevents capture.

## Storage and privacy

Studio stores keys, detected and confirmed selections, confidence information, identity and duplicate-photo fingerprints in transactional device storage. Unfinished working photos, review drafts and queued sheets can be resumed from the library. Verified transfers can optionally include those photos for a fresh read; compatible version-1 backups contain saved responses without photos. See the [storage and transfer guide](storage-transfer.md). Streamlit receives a JPEG for processing and holds the last response in the current session. Android and the standalone offline edition grade on the device. Use a trusted deployment for student data.

Use **Backup → Export verified transfer** to transfer between devices or browser profiles with a preview, explicit conflict choices and a receiving receipt. Compatible version-1 JSON backups remain available through the original backup controls. Treat this unencrypted file as private. Imports merge by exam ID and roll. Conflicting records or rules stop the import. No background cloud synchronization is enabled. The reminder tracks backup requests, not completion of a native save dialog. Verify that the file exists before clearing device or browser data. Keep another copy before changing a key.

## Installable browser edition

Run `python -m android.package_studio` from the repository root. Serve the contents of `dist/studio-web.zip` at one HTTPS origin or run `python -m http.server 8594 --bind 127.0.0.1 --directory dist/studio-web` for local testing. Open the site while connected and allow the offline runtime to finish downloading. Install or add to the home screen where supported. Directly opening the HTML from a filesystem will not register a service worker. Each browser origin has separate records.

## Verification and packaging

- Run `python -m pytest` and `node --test tests/camera.test.cjs tests/studio.test.cjs`.
- With Playwright and Chrome available, serve the browser edition on local port 8594 and run `node tests/studio-browser.cjs`. The test disconnects the browser after installation, grades a mixed-option form, checks the student and paper set, exports files, tests restore conflicts and regrades a saved result.
- The Android APK test loads packaged assets in an offline browser. It also exercises a rotated design with a leading-zero roll. Physical-device testing is still needed.
- The GitHub workflow builds test artifacts on pushes to main, pull requests and manual runs. An Android version tag can create a draft pre-release with the browser ZIP. Runner-generated debug keys cannot update an existing installation. Attach a separately verified APK signed with the existing key before publishing. Signing keys stay outside the repository.

The client bundles ZXing 0.21.3 (Apache 2.0), ExcelJS 4.4.0 (MIT) and qrcode-generator 1.4.4 (MIT, copyright 2009 Kazuhiko Arase). The first two licenses are included beside the scripts. The QR generator retains its upstream notice.
