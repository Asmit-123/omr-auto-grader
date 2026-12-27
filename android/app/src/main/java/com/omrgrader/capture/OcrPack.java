package com.omrgrader.capture;

import android.content.Context;
import java.io.*;
import java.security.MessageDigest;
import java.util.*;
import java.util.zip.*;
import org.json.*;

/** Exact-version, streamed, offline installation. No student stores are touched. */
final class OcrPack {
    private final Context context;
    private final JSONObject files;
    private final File installed;
    private final boolean bundled;
    private static volatile boolean importing;
    private static volatile String message = "";
    private static boolean initialized;

    OcrPack(Context context) throws Exception {
        this.context = context;
        synchronized (OcrPack.class) {
            if (!initialized) {
                File[] leftovers = context.getFilesDir().listFiles();
                if (leftovers != null) for (File leftover : leftovers)
                    if (leftover.getName().startsWith("ocr-stage-")) remove(leftover);
                initialized = true;
            }
        }
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (InputStream in = context.getAssets().open("ocr-pack.json")) { copy(in, bytes); }
        JSONObject manifest = new JSONObject(bytes.toString("UTF-8"));
        files = manifest.getJSONObject("files");
        String id = manifest.getString("id");
        if (!id.matches("[0-9a-f]{64}")) throw new IOException("Invalid pack manifest");
        installed = new File(context.getFilesDir(), "ocr-pack-" + id);
        boolean found;
        try (InputStream in = context.getAssets().open("studio/ocr/transformers.min.js")) { found = true; }
        catch (IOException error) { found = false; }
        bundled = found;
    }

    private static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] buffer = new byte[65536]; int count;
        while ((count = in.read(buffer)) != -1) out.write(buffer, 0, count);
    }

    boolean ready() { return bundled || new File(installed, ".complete").isFile(); }

    String status() {
        JSONObject result = new JSONObject();
        try { result.put("ready", ready()); result.put("bundled", bundled);
            result.put("importing", importing); result.put("message", message); }
        catch (JSONException ignored) { }
        return result.toString();
    }

    synchronized boolean begin() {
        if (importing || bundled) return false;
        importing = true; message = "Choose the OCR pack ZIP. Grading remains available."; return true;
    }

    void cancel() { message = "Import cancelled. Existing OCR pack is unchanged."; importing = false; }

    InputStream open(String path) throws IOException {
        if (!files.has(path) || !ready()) throw new FileNotFoundException();
        return new FileInputStream(new File(installed, path));
    }

    void install(InputStream input) {
        File staging = new File(context.getFilesDir(), "ocr-stage-" + UUID.randomUUID());
        try {
            if (!staging.mkdirs()) throw new IOException("Cannot create pack folder");
            Set<String> seen = new HashSet<>();
            try (ZipInputStream zip = new ZipInputStream(new BufferedInputStream(input))) {
                ZipEntry entry;
                while ((entry = zip.getNextEntry()) != null) {
                    String name = entry.getName();
                    if (entry.isDirectory() || !files.has(name) || !seen.add(name)
                            || name.contains("..") || name.contains("\\") || name.startsWith("/"))
                        throw new IOException("Unexpected or repeated pack entry");
                    JSONObject expected = files.getJSONObject(name);
                    long length = expected.getLong("bytes"), written = 0;
                    MessageDigest digest = MessageDigest.getInstance("SHA-256");
                    File target = new File(staging, name);
                    if (!target.getParentFile().isDirectory() && !target.getParentFile().mkdirs())
                        throw new IOException("Cannot create pack folder");
                    try (FileOutputStream out = new FileOutputStream(target)) {
                        byte[] buffer = new byte[65536]; int count;
                        while ((count = zip.read(buffer)) != -1) {
                            written += count;
                            if (written > length) throw new IOException("Pack entry exceeds expected size");
                            digest.update(buffer, 0, count); out.write(buffer, 0, count);
                        }
                        out.getFD().sync();
                    }
                    StringBuilder hash = new StringBuilder();
                    for (byte b : digest.digest()) hash.append(String.format(java.util.Locale.ROOT, "%02x", b & 255));
                    if (written != length || !hash.toString().equals(expected.getString("sha256")))
                        throw new IOException("Pack checksum or length differs");
                }
            }
            if (seen.size() != files.length()) throw new IOException("OCR pack is incomplete");
            try (FileOutputStream marker = new FileOutputStream(new File(staging, ".complete"))) {
                marker.write(1); marker.getFD().sync();
            }
            // A verified pack is immutable. Reimports validate but never replace it.
            if (!ready() && !staging.renameTo(installed)) throw new IOException("Cannot activate OCR pack");
            message = "OCR pack verified and installed. Name recognition works offline.";
        } catch (Exception error) {
            message = "OCR pack import failed. Use the matching ZIP and check free space. Existing pack is unchanged.";
        } finally { remove(staging); importing = false; }
    }

    private static void remove(File file) {
        File[] children = file.listFiles();
        if (children != null) for (File child : children) remove(child);
        file.delete();
    }
}
