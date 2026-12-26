# English candidate names

Studio shares the same name reader between Android and the web edition. Open a photo, expand **Read an English candidate name**, choose printed, handwritten or A–Z bubbles, and select the relevant area on the original image. OCR needs a single horizontal text line without the field label. Bubble mode needs regular vertical A–Z columns, one column per character. Select bubble centres from the first A to the last Z and specify the column count. Space-separated names use empty columns.

OCR suggestions may have spelling errors or change letter case. Verify the name and roll against the original before saving. A roster conflict shows both names and preserves the existing entry. OCR does not infer a roll number from a name. It does not select an answer key or change answer grading. Changed photos invalidate pending suggestions. Saving waits for recognition to finish. Manual entry remains available on failure.

## Offline models

The app bundles Transformers.js 2.17.2 (Apache 2.0), ONNX Runtime Web 1.14.0 (MIT) and the quantized encoder and merged decoder for Xenova/trocr-small-printed and Xenova/trocr-small-handwritten (Microsoft TrOCR, MIT). The individual licenses ship in `studio/ocr`. Model revisions and SHA-256 checksums are recorded in `studio/ocr/models.json`. Remote model loading is disabled. Only one OCR model is retained at a time. Bundled OCR assets add approximately 156 MB before ZIP compression. Mobile memory use and latency need physical-device testing.

## Handwriting improvements and validation

The reader evaluates the original selected line and two normalized views. Normalization finds the ink bounds, adds white margins and compensates for small rotations up to six degrees. All three use the same bundled model. A name needs at least two matching readings, with a unique winning spelling. Disagreement requests manual review. Agreement is not a probability estimate and does not establish correctness. Initials, apostrophes and hyphens are supported. The original Brown demonstration now gives `brom`, `Brown`, `Brown`, with Brown as the suggestion.

The benchmark uses 20 human-written word images representing 12 name labels from the test split of [the public IAM-word mirror](https://huggingface.co/datasets/priyank-m/IAM_words_text_recognition). Each image is tested in six conditions, giving 120 cases. Conditions are original, four-degree rotation, 0.6-pixel blur, a light-to-dark shadow gradient, 60% scale and faded ink. Five synthetic two-word lines concatenate pairs from the second ten source images. Original and rotated versions add ten composite cases. These composites use human-written word images but are not independently handwritten full names.

The first ten source images were used for development. The second ten and their composites were held back from crop-parameter selection. This gives 60 development cases and 70 evaluation cases, not 130 independent writers. Writer identities are unavailable. The source corpus may overlap the pretrained model's training material, so these results cannot establish performance on unseen classroom names or Indian candidate names.

| Set | Cases | Raw OCR exact | Updated exact | Review | Incorrect suggestion |
| --- | ---: | ---: | ---: | ---: | ---: |
| Development words and variations | 60 | 47 | 46 | 9 | 5 |
| Evaluation words and variations | 60 | 58 | 57 | 3 | 0 |
| Evaluation composites | 10 | 8 | 9 | 1 | 0 |
| Total | 130 | 113 | 112 | 13 | 5 |

Exact comparison ignores case, normalizes spaces and removes trailing OCR punctuation. The baseline uses a single original-image inference with the same text cleanup. Incorrect suggestions fell from 17 to five. Four raw errors became exact, eight became review requests, and five previously exact readings were withheld for review. This trades some suggestion coverage for fewer incorrect suggestions. Three George cases still read gorge and two Robert cases read Roberts or Dobbs. An operator must check spelling, even when multiple views agree. No automatic spelling substitution from a name dictionary is performed.

[Per-case results](../benchmarks/name-recognition-results.csv) include source hashes, labels, transformations, raw outputs and all three readings. [Source metadata](../benchmarks/name-recognition-sources.json) includes the public row identifiers and hashes without redistributing images. The demonstration used for Brown is at https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/handwriting.jpg and is not redistributed.

Browser tests with external requests blocked check printed OCR, empty and dark crops, roster conflicts and invalidation of pending results after changing photos. Unit tests cover initials, punctuation, disagreements, empty name grids and multiple bubble marks. The answer-grading engine is unchanged. All 244 Python tests and 17 JavaScript tests passed.

## Reproduce

Install the existing Python development dependencies and Playwright 1.56.1 with Chrome available. From the repository root, download the public subset into the ignored private folder and build the offline package.

```text
python -m benchmarks.name_samples
python -m android.package_studio
python -m http.server 8594 --bind 127.0.0.1 --directory dist/studio-web
```

In another terminal, run the image benchmark and the browser regression checks.

```text
node tests/name-evaluation.cjs private/name-evaluation
node tests/name-browser.cjs
```

The benchmark verifies image hashes against the downloaded manifest. Compare these hashes with the committed source metadata before comparing runs. `results.json` stays in the private input directory. The composite construction is recorded in the source metadata.

## v0.37 status

The English identity workflow is implemented with editable OCR suggestions, configured vertical A–Z bubble names, roll bubbles, QR/barcodes, roster and duplicate checks, and mandatory identity verification. Full-page name location, alternative grid orientations and non-English scripts are outside this supported scope. The recorded handwriting errors mean this is not dependable unattended identification.

The local preview APK is `dist/OMR-Grader-name-preview.apk`. Its metadata remains RC2 for local testing and it has not replaced the published RC2 release. Physical Android operation, memory use and latency remain unverified. Those device checks remain visible in the release evidence and the performance milestone. No v0.38 implementation work is included here.
