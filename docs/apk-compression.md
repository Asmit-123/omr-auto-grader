# RC2 lossless compression update

Android build 93 uses version name `1.0.0-rc.2`, the existing signing certificate and all offline models. This is a local rebuilt APK. The historical GitHub release assets are unchanged. The v0.90 physical-phone and field-validation gaps remain open.

| Measurement | Result |
| --- | ---: |
| Beta build 92 | 847,957,194 bytes |
| Compressed RC2 build 93 | 556,133,170 bytes |
| Saved | 291,824,024 bytes / 34.41% |
| Model data before compression | 785,719,992 bytes |
| Compressed model entries | 526,807,259 bytes |
| Matching source assets | 82 |
| Models identical to beta | 6 of 6 |

The signed local artifact is `dist/OMR-Grader-1.0.0-rc.2-compressed.apk`. SHA-256 is `9956af1ccf572dd2172a6e0ebe528799f7b3764d5224a3eaf11aae526403a071`. Signature verification passed for APK signing schemes v2 and v3. Its certificate matches build 92, with SHA-256 `ce6ee025895b24eef122325e09de80f42407902cd4b0408ada532b5705dae964`. Camera remains the only requested permission. The delivered APK keeps WebView debugging disabled.

## Packaging

Gradle now uses normal AAPT compression for ONNX assets. The local manual build uses `python -m android.compress_apk unsigned.apk aligned.apk` **before signing**. The helper streams ZIP DEFLATE data and keeps `resources.arsc` stored and aligned to four bytes. It corrects the earlier local repacking path that stored nearly every file uncompressed. Sign the resulting APK with the existing key.

Android serves the assets with `AssetManager.open`, which returns decompressed bytes to WebView. No network fetch or model installation step is introduced. Compression affects package storage. Installed footprint, decompression overhead and peak inference memory still need physical-phone measurements.

`android.verify_release` compares every decompressed asset against this checkout and requires compressed ONNX entries. See the [machine-readable results](../benchmarks/apk-compression-results.json).

## Verification

- 256 Python tests and 36 JavaScript tests passed, including binary preservation and resource alignment tests for the local repacker.
- The final normal APK passed the offline regression suite, including mixed options, borderless layouts, exact scoring, up to 200 questions, restart, recovery, backups, imports and duplicate handling. No external requests occurred.
- All six decompressed model files were compared directly with beta build 92 and matched exactly. Detector code, scoring rules, model weights and name-selection rules are unchanged.
- An Android 17 emulator ran all three OCR pipelines in airplane mode through the native asset-serving path. A temporary QA build used the same compressed assets with debugging enabled for inspection. Printed `ASMIT KUMAR` matched its expected output. Handwriting and enhanced modes produced strings and completed model loading. Those mode checks use a printed fixture and establish loading, not handwriting accuracy. Enhanced mode produced extra digits on that fixture. Identity verification and the existing agreement rules remain required.

The historical 99.52% synthetic exact rate is retained as existing evidence. This packaging change does not constitute a new field-accuracy measurement.
