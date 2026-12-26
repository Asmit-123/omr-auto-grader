# v0.40.0 storage and transfer

The shared Studio workflow on Android, the hosted web app and the installable browser edition now uses transactional IndexedDB storage. The complete library and its three most recent recovery versions commit together. Keys, original detected responses, confirmed responses, layouts, rosters, confidence fields and scoring rules keep their existing format.

The app reports **Saved on this device** after the transaction completes. A failed write leaves the previous saved library and recovery versions intact. Competing tabs compare library and unfinished-scan revisions inside write transactions; a stale tab cannot overwrite newer keys or scan progress, or clear a newer draft while recording a result. Result saves use isolated snapshots and block editing/navigation until the save finishes. Optional idle-tab refresh remains available. The small localStorage value is now a change notification, not the library itself. Existing localStorage libraries migrate only after a successful database commit; existing recovery copies remain available during the upgrade. Close older tabs if they block the storage upgrade.

The Backup screen shows estimated storage use and offers **Request persistent storage** where the browser supports it. Permission is a browser decision, and separate exported backups remain necessary. Clearing site/app data or uninstalling still removes local records.

## Resume unfinished grading

Studio saves the current working photo losslessly, the local review draft, identity fields, selected set, calibration points and queued photos. The library shows **Resume saved scan**. Resuming a local draft keeps its detected and edited responses separate and always clears identity verification. If its rules have changed or its saved preview is invalid, the photo must be read again.

Saving a student result and retiring that working scan happen in the same transaction. Any remaining queued photos are retained as resumable work. Deleting an exam removes its saved scan and clears recovery history in the deletion transaction. An unfinished or failed scan save blocks leaving the photo until it is saved successfully; **Retry scan save** is available. Watch the scan-save message before closing the app. Work changed immediately before a forced process termination may not have finished saving.

The offline reader now waits for engine readiness before submitting an automatically queued photo. A photo selected during startup no longer loses its scan request before the worker is ready. Detection thresholds and grading calculations are unchanged.

## Transfer to another device

1. In **Backup**, select **Sync only this exam by file** to send one exam, or leave it unchecked for the Studio library.
2. Optionally select **Include unfinished scan photos and queued sheets**. Otherwise the file contains keys, saved results and exam settings without working photos. Completed Studio result photos are not archived by this feature.
3. Choose **Export verified transfer**. On Android, the file is written in chunks to the chosen document location; cancellation or a write/close failure does not mark the backup complete. In a browser, the app requests a download. **Share prepared transfer** is offered when the browser supports file sharing.
4. Move the JSON file to the other device by your preferred file-sharing method. In **Backup**, use **Preview incoming transfer**. Nothing changes during preview.
5. Review each exam. Compatible new responses and roster entries can merge. Different keys, scoring/layout settings, conflicting student responses, duplicate photos or an existing unfinished local scan require resolution. Choose **Keep this device; skip incoming exam**, or **Import as a separate exam**. There is no automatic overwrite of conflicting grades.
6. Confirm **Import preview**. The library, included unfinished scans and receiving receipt commit together. Imported photos must be read again and their identity verified; transferred grading previews are not trusted. A separate copy has a new exam ID and needs fresh QR forms; an old QR must not be used with a different exam identity.
7. Choose **Export last receiving receipt** and return it to the sender. On the sender, use **Confirm an outgoing transfer** to import it. History records accepted and skipped exams. A repeated transfer ID with the same contents reuses its receipt and does not duplicate records. A different payload using an already received ID is rejected.

Transfers are bounded to 64 MB. Export one exam at a time or omit working photos for larger libraries. Working photos are PNGs bounded to the reader's 2,200-pixel dimension limit; image decoding is checked before import. Queued source images are normalized to the same working-image size during export and must be read again on receipt.

The checksum detects accidental damage; it does not authenticate the sender. Files and receipts are unencrypted. Keep them private and verify student identity in the grading workflow. A receipt confirms the import recorded by the receiving app, not a cloud backup or a guarantee against later device-data deletion. File transport remains operator-directed; no cloud account, relay server or background cross-device synchronization is configured.

## Compatibility

Existing version-1 Studio JSON backups still export and import through **Export backup** and **Restore or merge**. They contain keys and saved responses, without unfinished photos or receiving receipts. The reminders distinguish backup requests from actual file delivery in browsers. On Android, the request only completes after the selected output stream closes successfully.

Android's existing classic `.omr` backup/restore, original result photos and database remain unchanged. Use that exam's original Backup action to transfer classic photos and records. Hosted classic uploads still belong to their Streamlit session; use their existing downloads before the session ends. The durable library and guided transfers described here apply to the shared Studio workflow introduced as the default in v0.39.

## Validation

- All 254 Python tests and 33 JavaScript tests pass. Transfer tests compare the full detected/confirmed response arrays and exact scores, including mixed option counts, blank and multiple answers, sections and penalties.
- The storage browser test uses independent device profiles with networking disabled. It checks a library larger than the old browser-storage limit, migration, atomic rollback on a simulated quota error, recovery retention, stale-tab rejection, scan resumption, two-way transfer receipts, idempotence, damaged files and explicit conflict copies.
- Working-photo transfer checks require a fresh read on the receiver and preserve queued sheets. Exam deletion removes its unfinished photos and recovery copies.
- Existing browser checks cover keys, paper sets, grading, regrading, reports, backups, recovery and English-name OCR. The APK check includes streamed Studio exports, cancelled native saves, original classic records, interrupted saves and 1,000-row compatibility.

The grading engine, scoring rules and OCR model weights are unchanged. These checks do not establish a new acceptance percentage or replace physical Android/document-provider testing. The source milestone does not publish a new official product release or replace the published RC2 download.

## Local preview

The signed local Android preview is `dist/OMR-Grader-v040-storage-preview.apk` (847,944,821 bytes), with 81 packaged assets matching source and camera permission only. SHA-256:

```text
4c8cb1f68bc2de1169d7ffbbce4c2318655a087f08a352f8aa671ea9da399aaf
```

The offline browser package is `dist/studio-web.zip`. Android metadata remains `1.0.0-rc.2`, build 91, because v0.40 is a development milestone rather than a separately published official release. Physical Android document-provider checks remain pending.
