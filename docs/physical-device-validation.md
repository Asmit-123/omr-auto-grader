# Physical-phone validation · RC2 build 94

These checks used a Motorola edge 70 fusion running Android 17/API 37 and WebView 159.0.8154.107. Airplane mode was enabled and Wi-Fi disabled for offline checks. Inspection used a temporary debuggable APK with the same application assets and signing certificate. Device identifiers, photographs and raw reports remain private.

## Completed observations

| Check | Observation |
| --- | --- |
| Installation and launch | Core APK installed. Cold Activity launch was 731 ms; this is not a complete engine-readiness measurement. |
| Offline grading and storage | Mixed option counts of 2–5 read exactly, score 10/10, result saved, repeated submission rejected as duplicate. |
| Restart recovery | Saved result and unfinished scan recovered with score 10/10; identity verification correctly reset. |
| Native file transfer | Backup exported through Android's file picker. Restore merged all six test exams and preserved saved result payloads exactly. This was a merge test, not a clean-install recovery test. |
| Camera permission | Denial handled, subsequent grant worked, rear-camera preview 2160 × 2160 with one video track and no audio track. Stopping released the camera. |
| Interface | Six views in light and dark themes: 12 states without horizontal overflow or automated accessibility violations. All six views also passed at system font scale 200%; original scale restored. |
| TalkBack | Operator heard the question label and selected state. Slower check confirmed “selected”, “checked”, “not selected” and “not checked” words. Rapid state changes were not distinguishable on the earlier attempt. Independent task completion remains unassessed. Original accessibility settings restored. |
| Optional OCR pack | Invalid checksum, unexpected path, oversized entry and truncated ZIP rejected. Matching pack verified and activated, survived WebView restart, and remained available after a failed reimport. An import interrupted during staging restarted with OCR disabled and then installed successfully. |
| Full edition | Installed over core with imported models set aside. Bundled OCR was ready, saved records were preserved, and mixed-option grading returned the exact answers and 10/10 score. |

Core plus the imported pack and full with bundled assets both ran all three name-recognition modes offline with identical outputs. On the printed-name fixture, printed mode returned “ASMIT KUMAR” exactly; handwritten mode returned “Asmitkumar”; enhanced mode returned “asmit Kumar 1982 1983”. The latter two are model-loading/inference observations, not evidence of exact name recognition. Operator identity verification remains required.

Switching back from full to core preserved the verified imported pack and records, with exact 10/10 mixed-option grading checked again. The normal core APK replaced the temporary QA build at the end; Android package flags confirmed debugging disabled. Airplane mode, Wi-Fi, font scale, rotation, accessibility and stay-awake settings were restored to their recorded original values. Test ZIP copies were removed; the verified OCR pack and local test records remain installed.

## Physical-device processing challenge

The input cohort contained **24 imported synthetic images**, not photographs of printed paper. It covered 10, 20, 50, 100, 150 and 200 questions, mixed option counts, bordered/borderless layouts, blanks, multiple marks and sideways pages.

- 18 exact first-pass reads; six safe rejections; zero accepted misreads.
- All six rejections were sideways borderless inputs. Each read exactly after the operator-facing rotation control corrected orientation. This recovery does not change first-pass results.
- All-attempt p95: **4.48 seconds**. Exact-only p95: **2.88 seconds**. The complete cohort fails the all-exact, p95-under-three-seconds device gate.
- Completed batch stayed at thermal status 0; maximum observed battery temperature was 32°C. The initial workflow read took 3.09 seconds while the phone was warmer. These are distinct observations.
- A post-batch snapshot measured main-process PSS 697,643 KiB and renderer PSS 568,742 KiB. This is not a peak-memory or leak bound; inspection can affect resource use.

## Camera-to-screen case

The operator supplied 20 independently listed responses, including blanks at questions 11 and 15. The camera photographed the form displayed on a laptop. An initial capture had washed-out outlines and an overlapping popup. A later positioned capture showed the grid clearly with screen-pattern lines, but the engine still rejected it with “Could not verify the bubble grids.” No score was assigned. Screen patterns are visible; the exact rejection cause has not been established. A dark intervening capture is invalid as a sheet test.

This build 94 attempt is a **failed screen-photo test**, not a printed-paper success. No paper printout was available. It cannot substitute for printed-sheet field validation.

A subsequent local build 95 corrects the saved screen photograph: all 20 responses and both blanks now match in the physical Android app and browser engine. Geometry recovery took 17.17 seconds on the phone, so the speed gate remains unmet. The normal build 95 core APK is installed with debugging disabled, retained data and OCR pack, and restored network settings. See the [follow-up analysis and regression results](screen-photo-recovery.md).

## Release decision

The project owner accepted v0.90.0 with known limitations for this personal project; v1.0.0 Stable follows with the accepted limits documented. Deferred validation includes printed-paper camera validation, the independent 500-photo labelled field set, a passing full device timing cohort, and complete spoken accessibility usability. No grading thresholds, scoring rules or detection algorithms were changed by this validation.

The repeatable import/interface harness is [physical-device.cjs](../android/physical-device.cjs). It requires an explicitly selected physical device and rejects emulator hardware. Private reports distinguish generated imports from camera captures.
