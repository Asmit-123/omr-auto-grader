# RC2 core and full Android editions

Build 94 provides two APK choices under version `1.0.0-rc.2`. Both use the same bubble-grading engine, scoring rules, storage formats and signing certificate. They share the application ID, so installing one edition over the other preserves app data and replaces the installed edition. Export a backup before updating. They do not install side by side.

| Artifact | Purpose |
| --- | --- |
| `OMR-Grader-RC2-core.apk` | 20.7 MB offline grader with optional name OCR |
| `OMR-English-OCR-v1.zip` | 535.4 MB matching English OCR code, runtime and original model files |
| `OMR-Grader-RC2-full.apk` | 556.1 MB complete offline edition with OCR bundled |

## Core edition

Bubble grading, camera capture, answer keys, manual name and roll entry, configured A–Z name bubbles, storage, reports and sheet design work without the OCR pack. Printed and handwritten text recognition requires importing the pack. The name-reading controls explain when it is missing. The core APK is required to remain below 50,000,000 bytes by the artifact verifier.

Copy the OCR ZIP to the phone using a browser download, USB or another file transfer. Open **Scan → Read an English candidate name → Import OCR pack ZIP** and select that ZIP with the Android file picker. No internet permission or account is required. Keep the app open while installation is verified. The original models occupy about 818 MB after extraction, so allow at least 1 GB free in app storage in addition to the ZIP. Revalidating an existing installation also requires temporary space for another extracted copy.

Each permitted filename, uncompressed length and SHA-256 is pinned in the APK. The importer streams files into private staging storage, rejects wrong hashes, repeated paths, unexpected paths, oversized entries and incomplete archives, then activates the complete pack. Failed imports preserve the installed pack. Process restart removes abandoned staging files. A changed model release requires a matching manifest and pack rather than silently changing existing recognition behaviour.

After installation, name recognition works offline and the installed pack survives app restarts and signed updates. Clearing app data or uninstalling removes both the pack and local grading records. Exam backups exclude the model pack, so retain the ZIP separately if needed. Names still require operator verification.

## Full edition

All name-recognition files are inside the APK and work offline immediately. No pack import is required. Switching from core to full leaves any imported pack in private storage, but bundled assets are used. Switching back to core can reuse a matching imported pack.

## Build and verify

Gradle defaults to full. Use `gradle -p android :app:assembleDebug -PomrEdition=core` for core and `-PomrEdition=full` for full. APKs appear under `android/app/build/core/outputs/apk/debug/` and `android/app/build/full/outputs/apk/debug/`. Separate build directories prevent incremental ZIP state from retaining empty space after model removal. Both use the same generated asset task. The pinned `android/offline/ocr-pack.json` must match all source OCR files. OCR assets preserve exact bytes across Windows and Linux checkouts. `python -m android.ocr_pack full EMPTY_ASSET_DIRECTORY --pack dist/OMR-English-OCR-v1.zip` builds the matching pack. The task accepts only an empty destination to prevent leftover files leaking between editions.

Run `python -m android.verify_release APK --aapt2 PATH_TO_AAPT2` and `python -m android.check_apk APK` for each APK. CI builds and checks both. Temporary debuggable QA builds support the emulator scripts, while user APKs keep debugging disabled. The full and core builds request only camera permission.

Physical-phone performance, camera and human assistive-technology checks remain part of the open release-validation work. The smaller initial APK does not reduce the installed size of the optional OCR models.

## Validation results

The [artifact report](../benchmarks/android-editions-results.json) records exact byte sizes and SHA-256 values. Current builds are published on the [RC2 release](https://github.com/Asmit-123/omr-auto-grader/releases/tag/android-v1.0.0-rc.2), alongside the original files. Use [SHA256SUMS-RC2-build94.txt](https://github.com/Asmit-123/omr-auto-grader/releases/download/android-v1.0.0-rc.2/SHA256SUMS-RC2-build94.txt) for downloaded assets. Local `dist/SHA256SUMS-editions.txt` refers to local files. The published OCR and web ZIPs were built on GitHub, so ZIP timestamps can differ even though model bytes match. Both published APKs match the locally signed and tested APK checksums exactly.

- 259 Python tests and 36 JavaScript tests passed, including two release-transport tests. Both APKs passed the offline grading/storage regression suite, including mixed options, borderless layouts, 200 questions, recovery, backups and duplicate checks.
- The core edition graded the native mixed-option sample 10/10 in airplane mode before pack import and after installation. The full edition also graded it 10/10 with the active imported pack moved aside. Existing core exam data survived switching to full.
- Native tests rejected wrong-checksum, unexpected-path, oversized-entry and truncated ZIPs. An interrupted import was stopped during staging, then restarted with no pack active or abandoned staging directory. Correct import, restart persistence, picker cancellation and failed reimport preservation passed.
- All 47 shared assets match between APKs. All 36 pack files match the full edition and pinned hashes. All three OCR pipelines completed in airplane mode with identical outputs through imported and bundled assets. Printed `ASMIT KUMAR` matched its expected text. The other two modes were loading checks on that printed fixture, and enhanced mode produced extra digits in both editions. This does not establish new handwriting accuracy. The existing name-consensus and operator-verification rules remain in place.
- Native inspection used temporary debuggable QA builds with the same assets. User APKs retain debugging disabled, the original signing certificate and camera-only permission.
- The full APK was published from exact shared compressed payloads, with its original container metadata and signature retained. Final SHA-256 and Android signature verification matched the locally tested APK. No private signing key was sent to GitHub. The live web app also returned the expected 3/5 result for the original project sample.
