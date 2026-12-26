# Progress from v0.34.0 to v1.0.0

The numbers in this table identify planned milestones. Development since v0.34.0 is bundled into the 1.0 release candidates. There is no separate APK or release for each row. A local build does not update the hosted web app.

| Milestone | Status | What works and what remains |
| --- | --- | --- |
| 0.35 · Mark detection | Implemented | Extra review for faint or partially filled marks and erasures. Sheets with widespread ink contamination require a retake. Human confirmation determines intent. |
| 0.36 · Image quality | Implemented | Corner calibration, perspective correction, shadow compensation and glare warnings. RC2 adds a second grid search for difficult printed pages. Missing bubbles at the edge still require a retake. |
| 0.37 · Student identification | Implemented for English fields with operator verification | Printed and handwritten single-line OCR, vertical A–Z name bubbles, roll bubbles, QR/barcodes, roster and duplicate checks. All five prior George/Robert errors are corrected. The 130-case regression set gives 123 exact names, seven reviews and zero incorrect suggestions. A larger offline fallback increases the preview APK to about 848 MB. Physical Android validation remains outstanding. See [name results](name-recognition.md). |
| 0.38 · Performance | Implemented; physical-device validation pending | Background name OCR, cancellation, bounded worker lifetime, shared preprocessing and one fewer full scan-buffer copy. All 80 image views match v0.37; 24 repeated grading jobs return exact answers and scores with stable WebAssembly heap capacity after warmup. Physical Android speed, memory and heat remain unverified. See [performance evidence](performance.md). |
| 0.39 · Unified interface | Implemented; physical-device validation pending | Shared default workspace, searchable Studio/classic catalogue, active-exam context, original-score previews, original-record navigation and shared marked-key drafts. Hosted uploads and confirmed reviews survive navigation. Original stores and scoring engines are retained behind the catalogue. See [workflow and evidence](unified-interface.md). |
| 0.40 · Storage and transfer | Implemented for offline file transfer; physical-device validation pending | Transactional Studio library and recovery storage, safe migration, revision locks, resumable scan drafts/queues, transfer previews, explicit conflicts and receiving receipts. Optional photos require a fresh read. Android exports stream to the chosen file with cancellation handling. File delivery is operator-directed; cloud sync is not configured. See [storage and transfer evidence](storage-transfer.md). |
| 0.41 · Analytics | Implemented | Baseline comparisons, matched-student progress, sections, distributions, item analysis and spreadsheet reports. |
| 0.42 · Designer | Implemented | Reusable designs, school branding, instructions, mixed choices, paper sizes, columns and printable QR forms. |
| 0.43 · Frontend | Partial | Responsive Studio pages, keyboard focus, dark mode and width tests. Physical-device and screen-reader checks remain. |
| 0.50 · Public beta | Pending | No separate public beta was published for this roadmap. |
| 0.90 · Release validation | In progress | Regression, offline and simulated-camera testing. Physical phone tests and the independent, labelled field set are outstanding. |
| 1.0 · Stable | Pending | Requires the complete release checks and review of remaining defects. |

See the [Studio guide](exam-studio.md) and [release evidence](release-candidate.md).
