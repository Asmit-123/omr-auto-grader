# v0.38.0 performance milestone

The shared Android and web Studio now runs printed and handwritten name OCR in a dedicated worker. The screen stays available while inference runs. **Cancel name reading** stops the worker immediately; changing the photo also cancels it. Late results cannot overwrite a new photo or manually entered identity.

Consecutive basic-model reads reuse the loaded model. After 15 seconds without another request, its worker is terminated. The large enhanced-handwriting worker is terminated immediately after its result. A two-minute timeout releases a stalled worker and leaves manual entry available. Returning a review request still requires the same visual agreement as v0.37.

Handwriting preprocessing decodes and deskews the selected line once, then creates the same four crop/shear variants. Previously it repeated decoding and deskewing four times. Offline grading also takes ownership of the transferred RGBA input instead of making another complete file-system copy. Temporary scan files are removed after each job. Detection, model weights, decoding parameters and scoring rules are unchanged.

## Desktop measurements

One offline Chrome 160.0.8195.45 run on Windows x64, AMD Ryzen 5 6600H. These are development measurements, not phone performance guarantees. [Raw measurements](../benchmarks/performance-results.json) include every timing and runtime statistic.

| Check | Result |
| --- | --- |
| Name preprocessing, 20 source crops | Median 76.05 ms before, 26.50 ms after; 2.87× faster |
| Generated model inputs | All 80 views pixel-identical to v0.37, on both the main thread and the worker |
| Three printed-name reads | 1,624.8 ms cold; 842.9 and 857.3 ms warm; one model load |
| Difficult George handwriting read | Correct result in 13,081.3 ms; enhanced worker released afterwards |
| UI heartbeat during OCR | 876 callbacks; maximum observed interval 31.9 ms with a 20 ms timer |
| Runtime startup for grading | 1,959.8 ms, separate from scan timings |
| 10 questions, eight scans | Median 1,268.2 ms; observed p95 1,407.0 ms |
| 60 questions, eight scans | Median 941.2 ms; observed p95 984.7 ms |
| 200 questions, eight scans | Median 997.1 ms; observed p95 1,052.7 ms |
| Repeated grading | 24/24 exact answer arrays, option counts and independently calculated scores |
| Transferred scan buffer | 8,699,840 bytes per fixture, owned directly without the extra full input copy |
| Python WebAssembly heap capacity | Initially 126,156,800 bytes; then 151,388,160 bytes, stable for all remaining scans |

The heap figure is allocated WebAssembly capacity, **not** physical memory consumption. Terminating a worker removes its model references and runtime; browser/OS memory reclamation is not measured here. Eight timings per sheet size are a small sample. The synthetic grading fixtures mix two to five options across 10, 60 and 200 questions; they are not new evidence of real-photo detection coverage.

## Reproduce

Use the existing Python development dependencies and Playwright 1.56.1 with Chrome. From the repository root:

```text
python -m benchmarks.name_samples
python -m benchmarks.performance_fixtures
python -m android.package_studio
python -m http.server 8594 --bind 127.0.0.1 --directory dist/studio-web
```

In another terminal:

```text
node --test tests/*.test.cjs
node tests/performance-browser.cjs
node tests/name-browser.cjs
node tests/studio-browser.cjs
```

The performance test requires the same 20 downloaded source crops and their manifest under `private/name-evaluation`; compare hashes with [the recorded name sources](../benchmarks/name-recognition-sources.json). It writes a fresh report to `private/performance/results.json`. The browser identity checks also compare the preprocessing pixels on the three committed printed PNG fixtures, so the normal CI run can check both worker rendering and cancellation without downloading private test images. The reference preprocessing implementation is frozen at `tests/fixtures/name-image-v037.mjs`.

## Regression and packages

The full 130-case handwriting regression was rerun through the actual worker client with external requests blocked: **123 exact names, seven reviews and zero incorrect suggestions**. Every selected name and review decision matches the v0.37 result. [Per-case worker results](../benchmarks/name-performance-results.csv) record names, statuses and timings. All 250 Python tests and 25 JavaScript tests passed. Offline browser checks passed for preprocessing parity, model loading, cancellation, stale-photo protection, roster conflicts, grading, reports and backups.

The signed local Android preview is `dist/OMR-Grader-v038-performance-preview.apk` (847,895,340 bytes). Its SHA-256 is `6b13a14505672a23f48658e88f61b0f5c5f7f2d5422ca899fd9f3a94bd2a334f`. All 77 packaged assets match source; signature verification passed, and only camera permission is requested. Metadata remains `1.0.0-rc.2`, build 91, because v0.38 is a development milestone rather than a separately published product release. A fresh offline web package is available locally at `dist/studio-web.zip`.

## Remaining validation

The software changes and desktop batch checks are implemented. Physical Android cold-start timing, sustained scanning, memory use and heat remain unmeasured. No connected phone is available in this environment. In particular, this milestone does not certify a sub-three-second phone target, and the enhanced name model can take substantially longer. The large offline model files and roughly 848 MB preview APK remain unchanged in size class. The published RC2 package predates these changes; this work does not publish v1.0 stable or start v0.39.
