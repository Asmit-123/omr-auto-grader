# English candidate names

Studio shares the same name reader between Android and the web edition. Open a photo, expand **Read an English candidate name**, choose printed, handwritten or A–Z bubbles, and select the relevant area on the original image. OCR needs a single horizontal text line without the field label. Bubble mode needs regular vertical A–Z columns, one column per character. Select bubble centres from the first A to the last Z and specify the column count. Space-separated names use empty columns.

OCR suggestions may have spelling errors or change letter case. Verify the name and roll against the original before saving. A roster conflict shows both names and preserves the existing entry. OCR does not infer a roll number from a name. It does not select an answer key or change answer grading. Changed photos invalidate pending suggestions. Saving waits for recognition to finish. Manual entry remains available on failure.

## Offline models

The app bundles Transformers.js 2.17.2 (Apache 2.0), ONNX Runtime Web 1.14.0 (MIT) and the quantized encoder and merged decoder for Xenova/trocr-small-printed and Xenova/trocr-small-handwritten (Microsoft TrOCR, MIT). The individual licenses ship in `studio/ocr`. Model revisions and SHA-256 checksums are recorded in `studio/ocr/models.json`. Remote model loading is disabled. Only one OCR model is retained at a time. Bundled OCR assets add approximately 156 MB before ZIP compression. Mobile memory use and latency need physical-device testing.

## Validation and limits

Local Chrome inference with external requests blocked read the generated printed samples ASMIT KUMAR, Jane Smith and ANNE MARIE exactly ignoring case. The handwritten surname Brown, cropped from the Transformers.js demonstration image, was read as brom. This is a recorded failure and establishes no handwriting accuracy claim. The demonstration was used locally and is not redistributed. It is available at https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/handwriting.jpg.

Unit tests cover English text validation, word spaces, filled and empty A–Z grids, and multiple marks. Browser checks cover model inference and roster conflicts. This is support for selected English name lines and configured grids. Full-page name detection, non-English scripts, arbitrary bubble geometry and dependable reading of all handwriting remain unverified or unsupported. v0.37 therefore remains partial pending broader real-name and Android validation.


The local preview APK is `dist/OMR-Grader-name-preview.apk` (186,455,605 bytes). All 63 packaged assets match source. Its version metadata remains RC2 for local testing and it has not replaced the published RC2 release. Physical Android operation is unverified. Grading code is unchanged. The existing 244 Python tests and 15 JavaScript tests pass, including the two added name-reader tests.
