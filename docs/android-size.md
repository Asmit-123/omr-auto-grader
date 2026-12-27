# Android package size audit

The published beta APK is 847,957,194 bytes, approximately 848 MB in decimal units. The [measured asset report](../benchmarks/android-size-audit.json) records source sizes and raw DEFLATE estimates from the local APK that matches the published SHA-256.

| Component | Approximate size |
| --- | ---: |
| All offline name-recognition assets | 817.8 MB |
| Enhanced name-recognition pack, included above | 597.0 MB |
| Remaining APK content | 30.2 MB |

The audited beta stores the large ONNX files uncompressed. Its local manual signing pipeline also stores nearly every asset uncompressed. The subsequent [RC2 compression update](apk-compression.md) implements lossless compression and produces a signed local APK of 556.1 MB, 34.41% smaller. The historical published assets remain unchanged. These are package bytes, not installed storage or peak memory.

## Recommended order

1. Lossless asset compression is implemented in the RC2 local rebuild. Model hashes and source bytes are preserved, and offline APK regression and native emulator model-loading checks passed. Physical-phone memory and latency measurements remain pending.
2. Build 94 implements an optional pack for all text OCR, including the enhanced model. The core APK is 20.7 MB and imports the 535.4 MB pack from a local file with pinned checksums. The 556.1 MB full edition remains available. No network permission was added. See the [edition guide](android-editions.md).
3. Share identical tokenizer assets. The printed and handwriting tokenizers duplicate approximately 4.5 MB. Their model decoders have equal sizes but different hashes and must remain distinct. Loader changes need name-recognition regression checks.
4. Treat smaller or more aggressively quantized OCR models as separate accuracy work. These alter inference and need the full name-recognition evaluation. They are unnecessary for lossless compression.

The bubble-grading engine is separate from name OCR, but changing OCR availability can affect the identity workflow. Preserve operator verification and identity review. Code/resource shrinking has limited scope here because the bulk is model data in assets. Android's [APK size guidance](https://developer.android.com/topic/performance/reduce-apk-size) and [APK Analyzer](https://developer.android.com/studio/debug/apk-analyzer) explain package inspection and asset considerations.
