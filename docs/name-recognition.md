# English candidate names

Studio shares the same name reader between Android and the web edition. Open a photo, expand **Read an English candidate name**, choose printed, handwritten or A–Z bubbles, and select the relevant area on the original image. OCR needs a single horizontal text line without the field label. Bubble mode needs regular vertical A–Z columns, one column per character. Select bubble centres from the first A to the last Z and specify the column count. Space-separated names use empty columns.

OCR suggestions may have spelling errors or change letter case. Verify the name and roll against the original before saving. A roster conflict shows both names and preserves the existing entry. OCR does not infer a roll number from a name. It does not select an answer key or change answer grading. Changed photos invalidate pending suggestions. Saving waits for recognition to finish. Manual entry remains available on failure.

## Offline models and size

The app uses Transformers.js 2.17.2 (Apache 2.0) and ONNX Runtime Web 1.14.0 (MIT). The printed reader uses quantized TrOCR-small weights. Handwriting uses a TrOCR-small FP32 image encoder and INT8 decoder. Difficult cases can use TrOCR-base with an FP32 encoder and INT8 decoder. The model licenses are MIT, and license files ship under `studio/ocr`.

The original quantized image encoder confused the tilted/blurred Robert samples. Using its higher-precision counterpart corrected those readings. The small model continued to confuse George with gorge. A larger model read George correctly from the original crop. It is used only when the lightweight checks disagree, and its answer must exactly match a candidate found by those checks. A larger model prediction by itself is insufficient to fill the name.

Model revisions, byte counts and SHA-256 hashes are pinned in `studio/ocr/models.json` and `studio/ocr/enhanced-model.json`. The larger assets are downloaded and verified by `python -m android.fetch_name_models` during builds and kept in an ignored local cache. They are bundled into the resulting apps. Source builds require an initial model download of approximately 597 MB. Installed Android apps make no model-download requests. Hosted Streamlit prepares the model assets in the background while its existing grading interface remains available.

Bundled OCR assets total approximately 818 MB before ZIP compression. The signed local APK is **847,887,005 bytes**, about 848 MB. This is a substantial size increase. Physical Android memory use, latency and operation remain unverified. The reader disposes the current model before switching to another one.

The standalone browser package divides large models into 64 MiB cache entries and streams their original bytes to the loader. Core grading, basic OCR and enhanced OCR use separate caches. Reconstructed model bytes were verified against their source SHA-256 hashes. If a browser cannot cache the optional models, core offline grading remains available and names can be entered manually. Private browsing can have insufficient quota for the enhanced reader. Full offline OCR was tested in a normal persistent Chrome profile. The general grading workflow was also tested in a private browser context.

## Recognition checks

Five fixed handwriting views are evaluated. They comprise the original crop, two crops normalized with different white margins, and two shear-adjusted crops. Normalization corrects small rotations up to six degrees. The app requires corroboration across neutral and shear views. Unopposed valid readings can still corroborate a spelling after repeated decoder output has been rejected.

If these checks disagree, the larger model reads the original selected line. Its spelling must match an existing visual candidate. Initials, apostrophes and hyphens are supported. Repeated decoder sequences such as Robert. Robert are withheld instead of silently shortened. A genuinely repeated name such as Brown Brown can be entered manually. These checks use no dictionary of expected candidate names and no image-specific exceptions.

Every identity still requires operator verification. Agreement between models and image views is evidence, not a calibrated confidence score or proof of correctness.

## Regression results

The benchmark uses 20 human-written word images representing 12 name labels from the test split of [a public IAM-word mirror](https://huggingface.co/datasets/priyank-m/IAM_words_text_recognition). Each image is tested in six conditions, giving 120 cases. Conditions are original, four-degree rotation, 0.6-pixel blur, a light-to-dark shadow gradient, 60% scale and faded ink. Five synthetic two-word lines concatenate pairs of source images. Original and rotated versions add ten composite cases. These are 130 cases derived from 20 source images, and writer identities are unavailable.

| Reader | Exact | Review | Incorrect suggestion |
| --- | ---: | ---: | ---: |
| Initial single raw OCR pass | 113 | 0 | 17 |
| Previous v0.37 reader | 112 | 13 | 5 |
| Current reader | 123 | 7 | 0 |

All five prior mistakes now produce the correct spelling. They were George in the original, blurred and reduced-scale images, and Robert in the tilted and blurred images. Nine previously reviewed cases also became exact. Three formerly exact cases are now withheld, including the two repeated-name composites. The seven remaining reviews comprise difficult lighting/faded ink and the repeated-name composites.

Exact comparison ignores case, normalizes spaces and removes trailing OCR punctuation. It preserves repeated names in the ground truth. The image/model readings were generated for all 130 cases. After a decoder-repetition filter was added, the final decision function was replayed over all recorded readings. No additional enhanced inference was missing. All 12 affected cases, including the five original errors and seven newly found repetition regressions, were then rerun end-to-end through the final reader with external requests blocked. All 12 were exact.

These cases have been used during development and are a regression set. They are not independent classroom validation. The corpus may overlap pretrained-model training material. Zero incorrect suggestions in this small set establishes no guarantee for arbitrary handwriting or unseen Indian candidate names. The seven reviews require human input.

[Per-case results](../benchmarks/name-recognition-results.csv), [the 12 end-to-end regressions](../benchmarks/name-regressions.csv), and [source metadata and hashes](../benchmarks/name-recognition-sources.json) are committed. Source images remain private and are not redistributed. The original Brown demonstration was downloaded from https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/handwriting.jpg for an earlier smoke test.

All 250 Python tests and 20 JavaScript tests passed. Offline browser checks covered both handwriting runtimes, fixed printed OCR fixtures, empty/dark crops, roster conflicts, stale-photo results, grading, reports and backups. Printed fixtures use identical PNG pixels across operating systems. A separately rendered Linux Arial example read Jane Smith as JANE SIMITH. That font-dependent miss remains a known printed-name limitation, and identity verification remains mandatory. A crop-normalization trial worsened the Windows result and was reverted. The answer-detection and scoring code is unchanged.

## Reproduce

Install the existing Python development dependencies and Playwright 1.56.1 with Chrome available. From the repository root, prepare the public subset and offline package.

```text
python -m benchmarks.name_samples
python -m android.package_studio
python -m http.server 8594 --bind 127.0.0.1 --directory dist/studio-web
```

In another terminal, run the image benchmark and browser checks.

```text
node tests/name-evaluation.cjs private/name-evaluation 2
node tests/name-browser.cjs
node tests/studio-browser.cjs
```

Compare downloaded source hashes with the committed metadata before comparing runs. Dataset downloads stop after repeated rate limits and should be retried later. The composite construction is recorded in the source metadata. Final model readings are written to `results-fixed.json` in the private input directory. `tests/name-replay.cjs` replays a combined 130-case trace with the final selection rules and asserts all five old errors are exact and that no incorrect suggestion remains.

## v0.37 status and preview

The supported English identity workflow is implemented with editable name suggestions, configured vertical A–Z bubble names, roll bubbles, QR/barcodes, roster and duplicate checks, and mandatory identity verification. Full-page name location, alternative grid orientations and non-English scripts are outside this scope. Unattended identification remains unverified.

The local preview APK is `dist/OMR-Grader-name-preview.apk`. All 75 packaged assets match source. Its SHA-256 is `4debe7b4d3ca139c6e9f3e6f74e6612fb4ded1c33e383f8aa513ba2eaeaf736c`. Its version metadata remains RC2 for local testing, and it has not replaced the published RC2 download. Physical phone validation remains outstanding. That preview is the v0.37 snapshot. The subsequent [v0.38 performance work](performance.md) moves OCR into cancellable workers and reuses image preparation without changing model weights or name-selection rules.
