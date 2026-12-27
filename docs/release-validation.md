# v0.90.0 release validation

**v0.90.0 is accepted with known limitations by the project owner for this personal project.** v1.0.0 Stable follows with the accepted limits documented. This acceptance closes the product milestone; the original automated readiness gates are still unmet and are recorded below. Scoring and mark thresholds remain unchanged. The subsequent [build 95 screen-photo fix](screen-photo-recovery.md) changes geometry recovery only.

## Synthetic grading

The current engine was rerun on 10,000 generated printed sheets using `python -m benchmarks.release --workers 5 --cases 10000 --output dist/v090-synthetic.csv`. The [per-sheet results](../benchmarks/v090-synthetic.csv) and [summary with source and CSV hashes](../benchmarks/v090-readiness.json) are available for review.

| Condition | Exact | Rejected | Accepted misreads |
| --- | ---: | ---: | ---: |
| Scan | 3,334 | 0 | 0 |
| Normal simulated photo | 3,332 | 1 | 0 |
| Difficult simulated photo | 3,286 | 47 | 0 |
| Total | 9,952 | 48 | 0 |

The total exact rate is 99.52%. The checker compares layout, option counts, every selected answer and score. Compared with the earlier report, seed 6049 now rejects and seed 8831 now reads exactly. Both outcomes repeated three times in a single process. The difficult-photo group alone reaches 98.59%. These are reused development seeds and cannot establish accuracy on new photos.

## App checks

- 254 Python tests and 36 JavaScript tests passed.
- The beta APK passed offline regression tests and signature and asset checks. On an Android 17 emulator, build 92 installed, opened the workspace with airplane mode enabled and read the 10-question sample with zero review flags. The displayed 5.13-second read is an emulator observation under concurrent benchmark load and does not establish physical-phone performance.
- The four supplied sample photos read exactly. They do not qualify as the independent 500-photo field set.
- The beta's [GitHub checks](https://github.com/Asmit-123/omr-auto-grader/actions/runs/52062440820) passed. The [beta release](https://github.com/Asmit-123/omr-auto-grader/releases/tag/v0.50.0-beta.1) contains the APK and offline web package.

## Deferred validation and accepted limits

Physical RC2 build 94 validation is now available in the [phone report](physical-device-validation.md): offline grading/storage, native backup/restore, restart recovery, camera permission, 200% text and operator-confirmed TalkBack state words. The 24 imported synthetic challenges yielded 18 exact first-pass reads, six safe rejections and zero accepted misreads, with all-attempt p95 4.48 seconds. Manual rotation recovered all six rejected sideways inputs exactly. This cohort does not pass the complete device timing gate. A camera photo of a laptop-displayed form was rejected without assigning a score. Local build 95 subsequently reads that saved screen photograph exactly in Android and the browser, using a corroborated geometry-only noise fallback; phone recovery took 17.17 seconds. See the [fix and regression evidence](screen-photo-recovery.md). Printed-paper capture and full spoken usability remain pending. No independent 500-photo field set is available.

For future field validation, collect 500 distinct, de-identified printed-sheet photos with independently verified answers, including bordered and borderless forms, different cameras, lighting and marks. Use the [example manifest](../examples/expected.csv) format and run `python -m benchmarks.readiness benchmarks/v090-synthetic.csv --field private/expected.csv private/photos --device private/phone.csv`.

On a physical phone, verify installation over the previous signed build, backup and restore, camera permission and cancellation, orientation, offline grading and identity review. Record at least 20 checked scans in a CSV with `device,seconds,status` columns. The timing target is p95 below three seconds with all scans exact. Record cold start, memory and heat separately. Complete human TalkBack and larger-text usability checks. Keep student data private.

The readiness command continues to exit unsuccessfully until its original thresholds are met. It has not been weakened or made to return success by the milestone acceptance. The owner has accepted proceeding to Stable preparation with these documented limits; the independent field set, device speed gate and complete spoken usability remain unverified. See the [Stable release](https://github.com/Asmit-123/omr-auto-grader/releases/tag/v1.0.0) for publication status.
