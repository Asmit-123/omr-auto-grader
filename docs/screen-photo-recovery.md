# Laptop-screen photo recovery · local RC2 build 95

The phone's saved 20-question screen photograph previously failed with “Could not verify the bubble grids.” It now returns **every response exactly**, including blanks at questions 11 and 15, through Python, the packaged browser engine and the physical Android app. This is one operator-labelled screen photograph, not a printed-paper field set.

## Cause and change

Fine screen-pattern lines and small printed glyphs interfered with contour segmentation. The original detector found incomplete rows and correctly refused to grade. Two differently smoothed views recover the complete layout at matching bubble positions.

The new fallback runs only after normal layout detection fails. It requires both views to agree on panel order, every row's option count and bubble centres within 15% of the bubble diameter. Outlines must be large enough for the smoothing, and existing missing-panel, shifted-option, inset-panel and irregular-grid checks remain active. A previously detected irregular layout cannot enter this fallback.

Smoothing determines geometry only. Mark fills are measured from the **original photograph**. Answer-key contents do not select the layout. Fill thresholds, scoring rules, expected-layout checks and review requirements remain unchanged.

## Verification and limits

- All 259 existing Python tests and eight new screen-pattern tests passed. The new cases include blank and double marks, independent all-A/all-D keys, teacher-key ambiguity, cropped rows, a lost option and a wrong saved layout.
- All 36 JavaScript tests passed.
- The 10,000 generated-sheet rerun used a neutral key: **9,952 exact, 48 rejected, zero accepted misreads**. Every per-seed status matches the previous benchmark. This preserves the 99.52% synthetic result; it does not establish field accuracy.
- All 160 generated hand-drawn cases remained rejected as student sheets and reference keys.
- The original screen photograph was exact on the physical Motorola phone with network access disabled, using the new core QA APK and retained OCR pack. An all-A key produced the independently expected 4/20 score. The two blanks remained review items.
- The regenerated browser package's actual WebAssembly engine also returned all 20 answers exactly, using local assets only.
- Twelve views of the same photograph were checked: the original plus JPEG, scale, brightness and rotation variations. Seven were exact and five rejected; none assigned an incorrect grade. These are derivatives of one photograph, not independent samples. Screen-photo compatibility remains limited.

The observed recovery took **17.17 seconds on the phone** and **18.86 seconds in the browser engine** during validation. These are single observations, not a performance benchmark. This recovery does not satisfy the under-three-seconds device gate. Normal successful detections bypass the new fallback.

## Local artifacts

Build **95** is an internal build under the existing `1.0.0-rc.2` product version. It does not create a new official release or publish Stable. The core and full APKs retain the existing signing certificate, app identity, storage and OCR-pack format. The normal core APK replaced the temporary debuggable APK on the connected phone; saved data and the pack were retained, and network settings restored.

Local files are `dist/OMR-Grader-RC2-build95-core.apk`, `dist/OMR-Grader-RC2-build95-full.apk` and the regenerated `dist/studio-web/`. Published build 94 downloads and the live website have not been changed by this work. See the [machine-readable evidence](../benchmarks/screen-noise-recovery.json).

The project owner has accepted v0.90.0 with known limitations for this personal project, and v1.0.0 Stable follows with the accepted limits documented. The [deferred validation](release-validation.md), including the independent printed-paper field set and device speed gate, remains recorded; the original automated readiness checks have not been weakened.
