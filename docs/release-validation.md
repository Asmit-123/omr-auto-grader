# v0.90.0 release validation

The beta's automated validation is complete. **Release readiness remains open** until independent photo and physical-phone evidence is available. No grading thresholds or scoring rules changed during this validation.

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

## Remaining evidence

The follow-up availability audit found no connected physical device and no independent field manifest, photo set or physical-phone timing CSV in the project evidence folders. The readiness command was rerun against the committed synthetic results and still reports missing field and Android evidence. Existing TalkBack results explicitly record that speech audio was not assessed. These checks remain blocked until the required device and evidence are available. The four sample images and prior emulator tests remain useful regression evidence.

Collect 500 distinct, de-identified printed-sheet photos with independently verified answers, including bordered and borderless forms, different cameras, lighting and marks. Use the [example manifest](../examples/expected.csv) format and run `python -m benchmarks.readiness benchmarks/v090-synthetic.csv --field private/expected.csv private/photos --device private/phone.csv`.

On a physical phone, verify installation over the previous signed build, backup and restore, camera permission and cancellation, orientation, offline grading and identity review. Record at least 20 checked scans in a CSV with `device,seconds,status` columns. The timing target is p95 below three seconds with all scans exact. Record cold start, memory and heat separately. Complete human TalkBack and larger-text usability checks. Keep student data private.

The readiness command exits unsuccessfully until all evidence meets its thresholds. Review the provenance and unresolved defects before publishing stable.
