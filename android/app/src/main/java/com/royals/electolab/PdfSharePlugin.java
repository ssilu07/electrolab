package com.royals.electolab;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import android.util.Log;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;

/**
 * Native Android PDF Export & Share Plugin for ElectroLab.
 * Writes generated PDF bytes into app cache (covered by FileProvider cache-path)
 * and opens Android's native Share Sheet so students can save, print, or share.
 */
@CapacitorPlugin(name = "PdfShare")
public class PdfSharePlugin extends Plugin {
    private static final String TAG = "PdfSharePlugin";

    @PluginMethod
    public void sharePdf(PluginCall call) {
        String base64 = call.getString("base64");
        String fileName = call.getString("fileName", "electrolab-lab-report.pdf");
        String title = call.getString("title", "ElectroLab Circuit Lab Report");

        if (base64 == null || base64.isEmpty()) {
            call.reject("Missing PDF base64 payload");
            return;
        }

        // Strip any safe-path characters from filename
        String safeName = fileName.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (!safeName.toLowerCase().endsWith(".pdf")) {
            safeName = safeName + ".pdf";
        }

        Context context = getContext();
        if (context == null) {
            call.reject("Android context unavailable");
            return;
        }

        try {
            byte[] pdfBytes = Base64.decode(base64, Base64.DEFAULT);
            File reportsDir = new File(context.getCacheDir(), "reports");
            if (!reportsDir.exists() && !reportsDir.mkdirs()) {
                call.reject("Could not create cache reports directory");
                return;
            }

            // Clean old cached PDF reports to keep cache lean on budget devices
            File[] existing = reportsDir.listFiles();
            if (existing != null && existing.length > 6) {
                for (File old : existing) {
                    if (old.isFile() && old.getName().endsWith(".pdf")) {
                        //noinspection ResultOfMethodCallIgnored
                        old.delete();
                    }
                }
            }

            File pdfFile = new File(reportsDir, safeName);
            try (FileOutputStream fos = new FileOutputStream(pdfFile)) {
                fos.write(pdfBytes);
                fos.flush();
            }

            String authority = context.getPackageName() + ".fileprovider";
            Uri contentUri = FileProvider.getUriForFile(context, authority, pdfFile);

            Intent shareIntent = new Intent(Intent.ACTION_SEND);
            shareIntent.setType("application/pdf");
            shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
            shareIntent.putExtra(Intent.EXTRA_SUBJECT, title);
            shareIntent.putExtra(Intent.EXTRA_TEXT, "Generated with ElectroLab — " + title);
            shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            Intent chooser = Intent.createChooser(shareIntent, "Save or Share PDF Lab Report");
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            context.startActivity(chooser);

            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("uri", contentUri.toString());
            ret.put("sizeBytes", pdfBytes.length);
            call.resolve(ret);
        } catch (Exception e) {
            Log.e(TAG, "Failed to share PDF via FileProvider", e);
            JSObject ret = new JSObject();
            ret.put("success", false);
            ret.put("message", e.getMessage());
            call.resolve(ret);
        }
    }
}
