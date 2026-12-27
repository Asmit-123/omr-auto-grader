# Android package size audit

The published beta APK is 847,957,194 bytes, approximately 848 MB in decimal units. The [measured asset report](../benchmarks/android-size-audit.json) records source sizes and raw DEFLATE estimates from the local APK that matches the published SHA-256.

| Component | Approximate size |
| --- | ---: |
| All offline name-recognition assets | 817.8 MB |
| Enhanced name-recognition pack, included above | 597.0 MB |
| Remaining APK content | 30.2 MB |

The package stores the large ONNX files uncompressed. The local manual signing pipeline also stores nearly every asset uncompressed. Compressing the payload at DEFLATE level 6 gives an estimated 556.1 MB before ZIP metadata, alignment and signing. This is approximately 34% smaller. It measures package bytes, not installed storage or peak memory. No smaller APK was built or published in this audit.

## Recommended order

1. Use lossless asset compression in packaging. Preserve model hashes and verify the signed APK's asset contents. Test model fetches, startup, memory, latency and offline operation on Android before adoption. The current Gradle configuration explicitly disables ONNX compression, so this needs a deliberate packaging change.
2. Consider an optional enhanced OCR pack. Removing its bytes from the initial APK would leave approximately 251 MB before compression. Download or import the exact verified model pack once, then retain offline use. This changes first-install availability and requires a download/import workflow, integrity checks and clear status in the app. The present APK has camera permission only, so an in-app download would also require network permission. Keep the full offline APK available if first-run offline name recognition is required.
3. Share identical tokenizer assets. The printed and handwriting tokenizers duplicate approximately 4.5 MB. Their model decoders have equal sizes but different hashes and must remain distinct. Loader changes need name-recognition regression checks.
4. Treat smaller or more aggressively quantized OCR models as separate accuracy work. These alter inference and need the full name-recognition evaluation. They are unnecessary for lossless compression.

The bubble-grading engine is separate from name OCR, but changing OCR availability can affect the identity workflow. Preserve operator verification and identity review. Code/resource shrinking has limited scope here because the bulk is model data in assets. Android's [APK size guidance](https://developer.android.com/topic/performance/reduce-apk-size) and [APK Analyzer](https://developer.android.com/studio/debug/apk-analyzer) explain package inspection and asset considerations.
