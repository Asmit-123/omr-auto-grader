# v0.43.0 frontend evidence

This milestone implements the shared Android and web workspace frontend. It is not a separately published product version. The published RC2 APK and downloadable web ZIP predate it. Official package metadata remains `1.0.0-rc.2` / build 91 until a release is prepared.

## Implemented behaviour

- Skip-to-content, named views, visible keyboard focus, focus restoration after answer edits and question-specific selected/confirmed controls.
- Save errors identify and focus the existing invalid field. Correcting it clears the error association.
- Name-area rectangles, grid corners and classic Android answer areas accept percentage coordinates as keyboard alternatives to pointing. These use the existing image selection and reading paths.
- Tables have headings, captions and keyboard-scrollable named regions. Photos/canvases have descriptions; exact question answers remain available as text.
- Device-controlled or explicitly chosen light/dark themes, 200% text reflow, wrapping mobile navigation, reduced-motion and forced-colour support. The hosted classic wrapper retains its light palette with improved contrast and focus.

The design goals follow W3C guidance for [keyboard access](https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html), [visible focus](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html) and [reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html). Automated checks do not establish full WCAG conformance.

## Validation

| Check | Result |
| --- | --- |
| Existing Python regression suite | 254 passed |
| JavaScript suite, including coordinate validation | 36 passed |
| Offline browser accessibility | 59 states, zero reported violations for the selected axe-core 4.10.3 WCAG A/AA rules |
| Hosted shared workspace | 18 screen/width states, wrapper and populated classic result checks passed |
| Android 17 / API 37 emulator, WebView Chrome 145.0.7632.218 | 12 light/dark screen states passed, no horizontal page overflow at 411 CSS px |
| Keyboard review | Space toggles intended answer, Enter confirms intended question, focus retained/restored |
| Keyboard photo coordinates | Exact normalized coordinates preserved; invalid/empty/non-finite/out-of-range entries rejected |
| Grading preservation | Mixed-option sample stayed 10/10; detected answers and working pixels unchanged after edit/restore and reread. Hosted classic sample stayed 3/5. |
| TalkBack-enabled emulator | Service bound; question options exposed as checkable toggle buttons with correct selected states; keyboard focus and theme-button action verified in native accessibility nodes |

Desktop checks cover six views in both themes at 320, 390, 768 and 1280 CSS px (48 states), six views at 200% text, invalid-key feedback, edited-answer feedback, populated review in both themes and forced-colour review. The original-image SHA-256 and detected answers are checked around keyboard interaction and rereading.

Reproduce with `node --test tests/*.test.cjs`, `node tests/frontend-browser.cjs` against the packaged browser app on port 8594, and `node tests/frontend-web-browser.cjs` against Streamlit on port 8501. Install Playwright 1.56.1 and axe-core 4.10.3 in the test environment. CI includes both browser audits. `android/frontend-emulator.cjs` attaches to an explicitly prepared local QA WebView; only that temporary QA build enables debugging. The user preview keeps debugging disabled.

## Local preview and limits

The signed local preview is `dist/OMR-Grader-v043-frontend-preview.apk`, 847,957,189 bytes, SHA-256 `897087b7435a6e774bd85710c96da5e011163a5a57115b3cf5250617562a6b35`. All 82 bundled assets match source; only camera permission is requested. The size comes from the existing offline name models, which are unchanged.

TalkBack smoke checks verify native focus, semantics and actions, not spoken audio or end-to-end human usability. No physical phone was connected. Physical camera, heat/memory, OS font-scale and human assistive-technology validation remain under v0.90. The emulator used a temporary debuggable QA build with the same frontend functions; the final normal package is separately verified and exercised by the offline APK regression suite.

No detection thresholds, scoring rules, name-recognition selection rules or model weights changed. The published synthetic RC2 result remains 9,952 exact accepted reads and 48 rejections out of 10,000, with zero accepted misreads. That benchmark is not a new physical-field accuracy claim.
