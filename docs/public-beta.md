# v0.50.0 public beta

The beta packages the shared Android and web workspace for personal testing. Download the APK and offline browser ZIP from the [beta release](https://github.com/Asmit-123/omr-auto-grader/releases/tag/v0.50.0-beta.1). The hosted web app is available at [OMR Auto Grader](https://omr-auto-grader.streamlit.app/).

The release includes `SHA256SUMS.txt` for the published assets. The web ZIP was built by GitHub Actions and may differ byte-for-byte from a locally built archive.

## Getting started

1. Export a backup from the existing app before updating. The beta uses Android build 92 and the existing local signing key. Android may require permission to install the downloaded APK.
2. Open the exam library, choose the practice exam and verify its answer key. Scan a printed sheet or import a photo. Review flagged answers and identity before saving.
3. Use Reports for results and comparisons. Use Backup to export and transfer exams. Transfers preview conflicts before import.
4. For offline browser use, extract the ZIP and serve the extracted directory from localhost or HTTPS. Open `index.html` through that server and allow the initial offline cache to finish. Browser storage is specific to the browser and address.

## Validation and limits

The Android package includes the offline runtime and name models and requests camera permission only. It is about 848 MB and uses the existing debug signing certificate. The browser ZIP includes the same grading runtime. Grading rules and detection thresholds are unchanged from the previous milestone.

The published RC2 synthetic benchmark recorded 9,952 exact reads, 48 rejections and zero accepted misreads in 10,000 cases. This is a development benchmark. Physical-phone camera and performance checks, human screen-reader usability checks and an independent labelled field set remain open for v0.90.0. Report beta problems with a redacted sample and the expected result.
