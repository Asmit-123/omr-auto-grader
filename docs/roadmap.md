# Progress from v0.34.0 to v1.0.0

The numbers in this table identify planned milestones. Development since v0.34.0 is bundled into the 1.0 release candidates. There is no separate APK or release for each row. A local build does not update the hosted web app.

| Milestone | Status | What works and what remains |
| --- | --- | --- |
| 0.35 · Mark detection | Implemented | Extra review for faint or partially filled marks and erasures. Sheets with widespread ink contamination require a retake. Human confirmation determines intent. |
| 0.36 · Image quality | Implemented | Corner calibration, perspective correction, shadow compensation and glare warnings. RC2 adds a second grid search for difficult printed pages. Missing bubbles at the edge still require a retake. |
| 0.37 · Student identification | Implemented for English fields with operator verification | Printed and handwritten single-line OCR, configured vertical A–Z name bubbles, roll bubbles, QR/barcodes, roster matching and duplicate checks. Three fixed OCR views with disagreement review. The 130-case test returned 112 exact names, 13 reviews and five incorrect suggestions. Physical Android validation is outstanding. Full-page name location and other scripts are outside the supported scope. See [name results](name-recognition.md). |
| 0.38 · Performance | Partial | Studio skips unused overlays. The desktop comparison showed a speed improvement. Physical Android timings and sustained batch memory testing are outstanding. |
| 0.39 · Unified interface | Partial | A classic key and available rules can start a Studio draft. Record libraries and some grading screens remain separate. |
| 0.40 · Storage and transfer | Partial | Studio has local saves, three automatic recovery versions, validated backup merging, one-exam transfer and optional idle-tab refresh. Cross-device transfer is manual. |
| 0.41 · Analytics | Implemented | Baseline comparisons, matched-student progress, sections, distributions, item analysis and spreadsheet reports. |
| 0.42 · Designer | Implemented | Reusable designs, school branding, instructions, mixed choices, paper sizes, columns and printable QR forms. |
| 0.43 · Frontend | Partial | Responsive Studio pages, keyboard focus, dark mode and width tests. Physical-device and screen-reader checks remain. |
| 0.50 · Public beta | Pending | No separate public beta was published for this roadmap. |
| 0.90 · Release validation | In progress | Regression, offline and simulated-camera testing. Physical phone tests and the independent, labelled field set are outstanding. |
| 1.0 · Stable | Pending | Requires the complete release checks and review of remaining defects. |

See the [Studio guide](exam-studio.md) and [release evidence](release-candidate.md).
