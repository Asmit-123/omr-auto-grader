# v1.0.0 Stable

Product version **1.0.0** began with Android internal build **96**; the current visual refresh is build **98**. v0.90.0 was accepted by the project owner with known limitations for this personal project. Stable artifacts are separate from historical RC2 downloads. Download them from the [v1.0.0 release](https://github.com/Asmit-123/omr-auto-grader/releases/tag/v1.0.0).

The current **internal build 98** adds the shared visual design and icons to Android, the hosted web app and the installable web edition. The grading engine, OCR models, scoring rules and signing certificate are unchanged. Build 97's label correction and original build 96 files remain on the release. The optional OCR ZIP is the same pinned pack.

## Included

- Shared Android/web grading of printed bordered and borderless sheets, mixed option counts, image correction and operator review.
- English identity recognition with verification, roll/name bubbles, roster matching and duplicate prevention.
- Local keys, results, scan drafts, recovery, file backup/restore and exam transfer.
- Unified exam library, printable form designer, analysis and PDF/spreadsheet reports.
- Core APK with offline bubble grading and optional English OCR ZIP import; full APK with all OCR assets included. Android requires camera permission only.
- The corroborated screen-photo geometry recovery tested in internal build 95. Scoring and mark thresholds remain unchanged.

## Downloads

Sizes use decimal MB and are rounded for display.

| Current build 98 file | Size | Purpose |
| --- | ---: | --- |
| `OMR-Grader-1.0.0-core-build98.apk` | 20.8 MB | Small offline grader with updated interface and launcher icon |
| `OMR-Grader-1.0.0-full-build98.apk` | 556.2 MB | Full offline edition with the same visual update |
| `OMR-English-OCR-v1.zip` | 535.4 MB | Unchanged optional OCR pack |
| `OMR-Studio-1.0.0-web-build98.zip` | 556.1 MB | Branded installable browser edition |
| `SHA256SUMS-1.0.0-build98.txt` | — | Checksums for build 98 files and the unchanged OCR pack |

Build 97 files remain available:

| Current build 97 file | Size | Purpose |
| --- | ---: | --- |
| `OMR-Grader-1.0.0-core-build97.apk` | 20.7 MB | Small offline grader with corrected workspace header |
| `OMR-Grader-1.0.0-full-build97.apk` | 556.1 MB | Full offline edition with corrected workspace header |
| `OMR-English-OCR-v1.zip` | 535.4 MB | Unchanged optional OCR pack |
| `OMR-Studio-1.0.0-web-build97.zip` | 556.1 MB | Corrected installable browser edition |
| `SHA256SUMS-1.0.0-build97.txt` | — | Checksums for the build 97 files and unchanged OCR pack |

Original build 96 files remain available:

| File | Size | Purpose |
| --- | ---: | --- |
| `OMR-Grader-1.0.0-core.apk` | 20.7 MB | Small offline grader; import the optional OCR pack for text recognition |
| `OMR-Grader-1.0.0-full.apk` | 556.1 MB | Full offline edition with OCR bundled |
| `OMR-English-OCR-v1.zip` | 535.4 MB | Same pinned OCR pack as RC2; import it locally once |
| `OMR-Studio-1.0.0-web.zip` | 556.1 MB | Installable offline browser edition |
| `SHA256SUMS-1.0.0.txt` | — | Checksums of the actual release assets |

The core and full APKs use the original signing certificate and app ID. They replace one another while retaining app data. Export important records before updating; avoid uninstalling. The imported OCR pack remains valid. The normal Stable core APK was installed over the existing candidate on the physical phone, with saved results, OCR pack and exact scan draft retained. Debugging was disabled afterward and original phone settings restored.

## Verification

The grading engine is identical to the tested build 95 source. All 259 existing Python tests, eight new screen-pattern tests and 36 JavaScript tests passed; both build 95 APK editions passed the complete offline regression suite. The Stable version change additionally passed 17 packaging/release tests, exact asset checks for all 47 core and 83 full assets, metadata checks and the physical upgrade test. Both Stable APKs are signed with the original certificate. The shipped text assets use the exact bytes committed in Git, including across Windows and Linux. See the [artifact report](../benchmarks/stable-artifacts.json).

Both signed Stable APKs can be reconstructed byte-for-byte using the published RC2 core APK, unchanged OCR archive and transport metadata for the [core](../benchmarks/stable-core-assembly.json) and [full](../benchmarks/stable-full-assembly.json) editions. Local reconstructions matched both signed APK SHA-256 values exactly. GitHub receives no signing key. Its preparation workflow independently checks signatures, source assets and reconstructed hash before attaching assets to the draft.

The build 97 APKs likewise reconstruct byte-for-byte from the published build 96 core and unchanged OCR pack using the [core correction recipe](../benchmarks/build97-core-assembly.json) and [full correction recipe](../benchmarks/build97-full-assembly.json). Local signature and source checks pass. The only changed packaged asset is `studio/index.html`; the core APK passed the complete offline grading regression, and the offline browser package passed its workspace and accessibility checks.

Build 98 reconstructs byte-for-byte from the published build 97 core, unchanged OCR pack and the reviewed [core visual recipe](../benchmarks/build98-core-assembly.json) and [full visual recipe](../benchmarks/build98-full-assembly.json). The locally signed APKs contain the new launcher image at five densities. Exact source and signature checks passed for both editions. The core APK passed the offline grading regression; 268 Python and 36 JavaScript checks passed, as did 59 offline and 18 hosted accessibility states. The [current screenshots](../README.md#screenshots) show the redesigned workspace.

GitHub checks and draft asset assembly are required before publication. Current results are recorded in [GitHub Actions](https://github.com/Asmit-123/omr-auto-grader/actions/workflows/verify.yml). CI APKs use a fresh signing key for testing and are not the downloadable upgrade APKs.

## Accepted limits

- The generated 10,000-sheet suite remains **99.52% exact reads**, with **zero accepted misreads**. This is synthetic regression evidence, not a guarantee for arbitrary real sheets.
- The independent 500-photo printed-paper set is deferred. Physical printed-paper camera validation remains incomplete.
- The 24-image phone challenge's all-attempt p95 was 4.48 seconds, with six safe sideways-page rejections recovered by manual rotation. It does not pass the original device timing gate.
- The saved laptop-screen photo now reads all 20 answers exactly in Android and browser WebAssembly, but recovery took 17.17 seconds on the phone. Some degraded derivatives still reject safely.
- TalkBack labels and state words were heard, but rapid changes and independent spoken task completion are not fully validated.
- Irregular hand-drawn grids remain unsupported. English text OCR requires identity verification; other scripts are not supported.

These limits were accepted for the milestone. Automated readiness thresholds remain unchanged and still report the deferred evidence. No grading threshold was weakened to close v0.90.0.

## Publication sequence

1. Complete the GitHub checks and assemble verified downloads into the Stable draft.
2. Merge the release preparation after checks pass, updating the main README and live web source.
3. Publish the prepared `v1.0.0` release with its notes, checksums and verified APKs; retain historical release files.
4. Confirm public download links and the live app version.

No Play Store publication is planned. The APKs are distributed through GitHub Releases.
