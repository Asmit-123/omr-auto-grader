# v0.39.0 unified interface

Android, the hosted web app and the installable browser edition now start in the same **OMR workspace**. The workflow is **Library → Exam → Design → Scan → Reports → Backup**. The current exam name, question count and saved-result count remain visible while working on it. The library can search names and sources and open an exam directly at its key, scanning screen or reports.

## Existing work stays accessible

The catalogue shows Studio exams and Android's saved classic exams together. Classic cards include unfinished-photo and unconfirmed-review counts. Choosing Reports shows the original stored score, total, percentage and review flag. **Open** returns to the original sheet, photos and review controls. Continue grading, answer-key editing and backups route to that exam's original tools. **Exam library** returns to the shared catalogue.

The hosted web catalogue also includes the current classic session's last single-sheet result and available batch summaries. The original uploads, confirmed corrections and batch downloads remain mounted when switching to the library. A single-sheet record opens the single-sheet tab; batch records open the batch tab. Unreadable sheets retain their review status and show no invented score. This is session access, not newly persistent classic web storage. A closed or expired Streamlit session can still lose those uploads; save downloads before leaving. Studio exams and results retain their existing browser-local persistence.

Records are not silently migrated between storage formats or scoring engines. The catalogue reads summaries and does not recalculate, round or convert classic grades. Original Android photos, keys, duplicate fingerprints, queued photos and review drafts remain in the existing database. Studio keys, sets, sections, rosters, reports and backups continue using their existing format. Combining those databases or enabling cross-device synchronization is not part of this interface milestone.

The classic tools remain available for existing workflows and custom sensitivity settings. **Copy classic key to a new draft** explicitly copies only the key, available layout checks and scoring rules. Its notice explains that classic sensitivity settings, photos and result history stay with the original exam.

## Teacher keys in the shared workflow

In **Exam**, choose **Read a marked teacher key** and select a photo. Android and the installable browser edition read it locally; the hosted web app uses its existing server transport. All three call the existing `read_marked_key` reader. No new mark-selection algorithm is involved.

Reading creates a separate, unsaved draft with the detected option counts and column lengths. Empty or multiple teacher marks remain `?`. The operator must correct those entries and verify the entire key and scoring rules before saving. Invalid keys cannot replace a saved key or alter existing results. **Discard unsaved changes** returns to saved work. New exams also start as drafts rather than creating incomplete saved records.

Switching exams checks unsaved edits, active name reading, open scans and queued photos. The interface stops cameras when leaving scanning. A stopped offline engine exposes a restart action in the shared workspace, while keeping saved results intact. Android waits for local saves before entering the library. A changed page or exam still invalidates pending name suggestions using the existing cancellation rules.

## Validation

- The 254 Python tests include parity between the shared teacher-key transport and the original reader, including ambiguous questions 3 and 8; original-score catalogue checks; and existing end-to-end grading tests.
- The 27 JavaScript tests include same-named exams from different stores, search normalization and preservation of source data.
- Offline browser checks cover teacher-key drafts, blocked ambiguous keys, mixed-option exact grading, saved results after reload, original-score display and draft-navigation protection. Existing checks still cover paper sets, penalties, regrading, exports, backups, English OCR and cancellation.
- The hosted-browser check uploads a sheet, navigates through the library, confirms a correction, returns to the library and reopens the same corrected score. It also reads a teacher key through the actual Streamlit transport.
- The APK test exercises default workspace startup, native offline teacher-key routing, original classic-result reopening without changing saved storage, rotated Studio forms, queued photos, interrupted saves, review drafts and legacy record compatibility.

The answer-detection engine, scoring rules, model weights and name-selection rules are unchanged. This work does not establish new acceptance or grading-accuracy percentages. The previously published benchmark remains separate evidence. Desktop browser and simulated APK checks do not replace physical-phone validation.

## Local preview

`dist/OMR-Grader-v039-workspace-preview.apk` is the signed local Android preview, with 78 assets matching source and camera permission only. Size: 847,911,812 bytes. SHA-256:

```text
3498dc6eba3331d1db1b1d77a126dbd64e636710efef5491dfabfd1e406374d2
```

The offline web package is built at `dist/studio-web.zip`. As with the preceding milestones, Android metadata remains `1.0.0-rc.2`, build 91; this is not a new official release tag and does not replace the published RC2 download.
