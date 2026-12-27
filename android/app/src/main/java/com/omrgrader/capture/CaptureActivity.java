package com.omrgrader.capture;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebResourceResponse;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** All camera, Python and grading assets ship inside this network-free app. */
public final class CaptureActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net/";
    private static final int CAMERA = 1, SAVE = 2, OPEN = 3, STREAM_SAVE = 4, OCR_PACK = 5;
    private OcrPack ocrPack;
    private final SaveBridge bridge = new SaveBridge();
    private WebView screen;
    private PermissionRequest pending;
    private byte[] pendingExport;
    private String studioStreamToken;
    private ValueCallback<Uri[]> picker;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        try { ocrPack = new OcrPack(this); }
        catch (Exception error) { throw new IllegalStateException("Missing OCR pack manifest", error); }
        screen = new WebView(this);
        screen.setBackgroundColor(Color.WHITE);
        screen.setOnApplyWindowInsetsListener((v, insets) -> {
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets;
        });
        setContentView(screen);
        WebSettings settings = screen.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        screen.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                return packagedResource(request.getUrl());
            }

            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return r.isForMainFrame() || !(ORIGIN + "studio/index.html?android=1").equals(r.getUrl().toString());
            }
        });
        screen.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> callback,
                                                       FileChooserParams params) {
                if (picker != null) picker.onReceiveValue(null);
                picker = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType(java.util.Arrays.asList(params.getAcceptTypes()).contains("application/octet-stream") ? "*/*" : "image/*");
                intent.putExtra(Intent.EXTRA_LOCAL_ONLY, true);
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,
                        params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                startActivityForResult(intent, OPEN);
                return true;
            }

            @Override public void onPermissionRequest(PermissionRequest request) {
                String[] resources = request.getResources();
                Uri origin = request.getOrigin();
                if (!"https".equals(origin.getScheme()) || !"appassets.androidplatform.net".equals(origin.getHost())
                        || origin.getPort() != -1 || resources.length != 1
                        || !PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[0]) || pending != null) {
                    request.deny();
                } else if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(resources);
                } else {
                    pending = request;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA);
                }
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest r) {
                if (pending == r) pending = null;
            }
        });
        screen.addJavascriptInterface(bridge, "LocalExport");
        screen.loadUrl(ORIGIN + "index.html");
    }

    // Serve only packaged assets, including worker imports and binary wheel reads.
    private WebResourceResponse packagedResource(Uri uri) {
        String url = uri.toString();
        String path = url.startsWith(ORIGIN) ? uri.getPath().substring(1) : "";
        if (path.matches("(runtime/|studio/(ocr/(handwritten/|printed/|enhanced/)?(onnx/)?)?)?[A-Za-z0-9_.+-]+") && !path.contains("..")) {
            try {
                String type = "application/octet-stream";
                if (path.endsWith(".html")) type = "text/html";
                else if (path.endsWith(".svg")) type = "image/svg+xml";
                else if (path.endsWith(".js")) type = "text/javascript";
                else if (path.endsWith(".wasm")) type = "application/wasm";
                else if (path.endsWith(".css")) type = "text/css";
                else if (path.endsWith(".py")) type = "text/plain";
                else if (path.endsWith(".json")) type = "application/json";
                InputStream stream;
                try { stream = getAssets().open(path); }
                catch (IOException missing) { stream = ocrPack.open(path); }
                return new WebResourceResponse(type, type.startsWith("text/") ? "UTF-8" : null, stream);
            } catch (IOException ignored) {
                // The request must never fall through to a network handler.
            }
        }
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == CAMERA && pending != null) {
            if (results.length == 1 && results[0] == PackageManager.PERMISSION_GRANTED)
                pending.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else pending.deny();
            pending = null;
        }
    }

    private void notice(String message) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show();
    }

    private final class SaveBridge {
        @JavascriptInterface public String ocrStatus() { return ocrPack.status(); }
        @JavascriptInterface public void importOcrPack() {
            runOnUiThread(() -> {
                if (!ocrPack.begin()) return;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*"); intent.putExtra(Intent.EXTRA_LOCAL_ONLY, true);
                try { startActivityForResult(intent, OCR_PACK); }
                catch (android.content.ActivityNotFoundException error) { ocrPack.cancel(); }
            });
        }
        private OutputStream streamOutput;

        @JavascriptInterface public void chooseStream(boolean csv) {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.putExtra(Intent.EXTRA_LOCAL_ONLY, true);
                intent.setType(csv ? "text/csv" : "application/octet-stream");
                intent.putExtra(Intent.EXTRA_TITLE, (csv ? "OMR-class-answers-" : "OMR-")
                        + System.currentTimeMillis() + (csv ? ".csv" : ".omr"));
                try {
                    startActivityForResult(intent, STREAM_SAVE);
                } catch (android.content.ActivityNotFoundException e) {
                    screen.evaluateJavascript("streamDestination(false)", null);
                }
            });
        }

        synchronized boolean begin(Uri destination) {
            if (destination == null || streamOutput != null) return false;
            try {
                OutputStream output = getContentResolver().openOutputStream(destination, "wt");
                if (output == null) return false;
                streamOutput = new java.io.BufferedOutputStream(output);
                return true;
            } catch (IOException | SecurityException | IllegalArgumentException error) {
                return false;
            }
        }

        @JavascriptInterface public synchronized boolean appendStream(String chunk) {
            if (streamOutput == null || chunk == null || chunk.length() > 524288) return false;
            try {
                streamOutput.write(Base64.decode(chunk, Base64.DEFAULT));
                return true;
            } catch (IOException | IllegalArgumentException e) {
                return false;
            }
        }

        @JavascriptInterface public synchronized boolean closeStream() {
            if (streamOutput == null) return false;
            try {
                streamOutput.close();
                return true;
            } catch (IOException e) {
                return false;
            } finally {
                streamOutput = null;
            }
        }

        @JavascriptInterface public void saveImage(String data, boolean graded) {
            if (data == null || data.length() > 35000000) return;
            try {
                export(Base64.decode(data, Base64.DEFAULT), "image/jpeg", graded ? "graded" : "sheet", ".jpg");
            } catch (IllegalArgumentException error) {
                runOnUiThread(() -> notice("Invalid JPEG data."));
            }
        }

        @JavascriptInterface public void chooseStudioStream(String type, String token) {
            if (type == null || !java.util.Arrays.asList("pdf", "xlsx", "json").contains(type)
                    || token == null || !token.matches("[0-9a-f]{16}")) return;
            runOnUiThread(() -> {
                if (studioStreamToken != null || pendingExport != null || streamOutput != null) {
                    studioDestination(token, false); return;
                }
                studioStreamToken = token;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.putExtra(Intent.EXTRA_LOCAL_ONLY, true);
                intent.setType("json".equals(type) ? "application/json" : "application/octet-stream");
                intent.putExtra(Intent.EXTRA_TITLE, "OMR-Studio-" + System.currentTimeMillis() + "." + type);
                try { startActivityForResult(intent, STREAM_SAVE); }
                catch (android.content.ActivityNotFoundException error) {
                    studioStreamToken = null; studioDestination(token, false);
                }
            });
        }

        @JavascriptInterface public void saveStudio(String type, String base64) {
            if (base64 == null || base64.length() > 35000000) return;
            String mime;
            switch (type) {
                case "pdf": mime = "application/pdf"; break;
                case "xlsx": mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"; break;
                case "json": mime = "application/json"; break;
                default: return;
            }
            try {
                export(Base64.decode(base64, Base64.DEFAULT), mime, "OMR-Studio", "." + type);
            } catch (IllegalArgumentException error) {
                runOnUiThread(() -> notice("Invalid document."));
            }
        }

        @JavascriptInterface public void saveCsv(String name, String data) {
            if (name == null || !name.matches("[A-Za-z0-9-]{1,50}") || data == null) return;
            export(data.getBytes(StandardCharsets.UTF_8), "text/csv", name, ".csv");
        }
    }

    private void studioDestination(String token, boolean opened) {
        screen.evaluateJavascript("studioStreamDestination(" + org.json.JSONObject.quote(token) + "," + opened + ")", null);
    }

    private void export(byte[] data, String type, String name, String extension) {
        runOnUiThread(() -> {
            if (isFinishing() || isDestroyed() || pendingExport != null) return;
            pendingExport = data;
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.putExtra(Intent.EXTRA_LOCAL_ONLY, true);
            intent.setType(type);
            intent.putExtra(Intent.EXTRA_TITLE, "OMR-" + name + "-" + System.currentTimeMillis() + extension);
            startActivityForResult(intent, SAVE);
        });
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == OCR_PACK) {
            Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
            if (uri == null || !"content".equals(uri.getScheme())) { ocrPack.cancel(); return; }
            new Thread(() -> {
                try (InputStream input = getContentResolver().openInputStream(uri)) {
                    if (input == null) throw new IOException();
                    ocrPack.install(input);
                } catch (IOException | SecurityException error) { ocrPack.cancel(); }
            }, "ocr-pack-import").start();
            return;
        }
        if (request == OPEN && picker != null) {
            Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
            java.util.ArrayList<Uri> picked = new java.util.ArrayList<>();
            if (result == RESULT_OK && data != null && data.getClipData() != null) {
                android.content.ClipData clip = data.getClipData();
                for (int i = 0; i < clip.getItemCount(); i++) {
                    Uri item = clip.getItemAt(i).getUri();
                    if (item != null && "content".equals(item.getScheme())) picked.add(item);
                }
            } else if (uri != null && "content".equals(uri.getScheme())) {
                picked.add(uri);
            }
            picker.onReceiveValue(picked.isEmpty() ? null : picked.toArray(new Uri[0]));
            picker = null;
            return;
        }
        if (request == STREAM_SAVE) {
            boolean opened = result == RESULT_OK && data != null && bridge.begin(data.getData());
            if (studioStreamToken != null) {
                String token = studioStreamToken; studioStreamToken = null; studioDestination(token, opened);
            } else screen.evaluateJavascript("streamDestination(" + opened + ")", null);
            return;
        }
        if (request != SAVE) return;
        byte[] file = pendingExport;
        pendingExport = null;
        if (result != RESULT_OK || data == null || data.getData() == null) return;
        if (file == null) {
            notice("This export was interrupted. Please save again.");
            return;
        }
        Uri destination = data.getData();
        new Thread(() -> {
            try (OutputStream out = getContentResolver().openOutputStream(destination)) {
                if (out == null) throw new IOException();
                out.write(file);
            } catch (IOException | SecurityException error) {
                runOnUiThread(() -> notice("Save failed. Choose another location."));
                return;
            }
            runOnUiThread(() -> notice("Saved to your chosen folder."));
        }).start();
    }

    @Override protected void onPause() {
        screen.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        if (screen != null) screen.onResume();
    }

    @Override protected void onDestroy() {
        if (pending != null) pending.deny();
        if (picker != null) picker.onReceiveValue(null);
        screen.removeJavascriptInterface("LocalExport");
        bridge.closeStream();
        screen.destroy();
        super.onDestroy();
    }
}
