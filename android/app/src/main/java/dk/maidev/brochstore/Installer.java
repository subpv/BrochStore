package dk.maidev.brochstore;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * Downloads an APK, checks it is exactly the file the server announced (SHA-256), and hands it to
 * Android's PackageInstaller. For apps this store installed, Android 12+ installs updates without a question.
 */
final class Installer {
    private Installer() {}

    interface Listener { void onEvent(JSONObject e); }
    static volatile Listener listener;                 // the open store page, if any

    private static final ExecutorService pool = Executors.newFixedThreadPool(2);
    private static final Set<String> running = ConcurrentHashMap.newKeySet();
    private static final Handler main = new Handler(Looper.getMainLooper());

    static boolean isRunning(String pkg) { return running.contains(pkg); }
    static void finished(String pkg) { running.remove(pkg); }

    static void emit(String type, String pkg, Object... kv) {
        try {
            JSONObject e = new JSONObject().put("type", type).put("pkg", pkg);
            for (int i = 0; i + 1 < kv.length; i += 2) e.put((String) kv[i], kv[i + 1]);
            Listener l = listener;
            if (l != null) main.post(() -> l.onEvent(e));
        } catch (Exception ignored) { }
    }

    /** The user tapped Install / Update in the store: runs in the background, reports to the page. */
    static void installNow(Context ctx, String pkg, String url, String sha256, String name) {
        if (!running.add(pkg)) return;
        Context app = ctx.getApplicationContext();
        pool.execute(() -> {
            try { run(app, pkg, url, sha256, name, false); }
            catch (Exception e) { running.remove(pkg); emit("failed", pkg, "message", friendly(app, e)); }
        });
    }

    /** From the background update job: blocks until the APK is downloaded and handed to Android. */
    static void installInBackground(Context ctx, String pkg, String url, String sha256, String name) throws Exception {
        if (!running.add(pkg)) return;
        try { run(ctx.getApplicationContext(), pkg, url, sha256, name, true); }
        catch (Exception e) { running.remove(pkg); throw e; }
    }

    private static void run(Context ctx, String pkg, String url, String sha256, String name, boolean background) throws Exception {
        if (!url.startsWith(Store.URL + "/")) throw new SecurityException("APK not from the store");
        File dir = new File(ctx.getCacheDir(), "apk");
        dir.mkdirs();
        File apk = new File(dir, pkg + ".apk");
        download(url, apk, pkg);
        if (!sha256.equalsIgnoreCase(sha256(apk))) { apk.delete(); throw new Exception(Store.t(ctx, "Die Datei kam kaputt an. Bitte nochmal versuchen.", "The file arrived damaged. Please try again.")); }
        emit("installing", pkg);
        commit(ctx, pkg, apk, name, background);
    }

    private static void download(String url, File to, String pkg) throws Exception {
        HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
        con.setConnectTimeout(15000);
        con.setReadTimeout(30000);
        try {
            if (con.getResponseCode() != 200) throw new java.io.IOException("HTTP " + con.getResponseCode());
            long total = con.getContentLengthLong(), got = 0;
            int last = -1;
            try (InputStream in = con.getInputStream(); OutputStream out = new FileOutputStream(to)) {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    got += n;
                    int pct = total > 0 ? (int) (got * 100 / total) : -1;
                    if (pct != last) { last = pct; emit("progress", pkg, "percent", pct); }
                }
            }
        } finally { con.disconnect(); }
    }

    private static String sha256(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(f)) {
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
        }
        StringBuilder sb = new StringBuilder();
        for (byte b : md.digest()) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private static void commit(Context ctx, String pkg, File apk, String name, boolean background) throws Exception {
        PackageInstaller pi = ctx.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(pkg);
        p.setSize(apk.length());
        p.setInstallReason(PackageManager.INSTALL_REASON_USER);
        if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        if (Build.VERSION.SDK_INT >= 33) p.setPackageSource(PackageInstaller.PACKAGE_SOURCE_STORE);
        if (Build.VERSION.SDK_INT >= 34) p.setRequestUpdateOwnership(true);

        int id = pi.createSession(p);
        try (PackageInstaller.Session s = pi.openSession(id)) {
            try (InputStream in = new FileInputStream(apk); OutputStream out = s.openWrite("base.apk", 0, apk.length())) {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                s.fsync(out);
            }
            Intent i = new Intent(ctx, InstallReceiver.class)
                    .putExtra("pkg", pkg).putExtra("name", name).putExtra("background", background)
                    .putExtra("apk", apk.getAbsolutePath());
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            PendingIntent done = PendingIntent.getBroadcast(ctx, id, i, flags);
            if (background && Build.VERSION.SDK_INT >= 34) {
                // Wait until the app is not on screen, so nobody's app is closed in the middle of using it.
                s.close();
                pi.commitSessionAfterInstallConstraintsAreMet(id, done.getIntentSender(),
                        android.content.pm.PackageInstaller.InstallConstraints.GENTLE_UPDATE, TimeUnit.HOURS.toMillis(6));
            } else {
                s.commit(done.getIntentSender());
            }
        } catch (Exception e) {
            try { pi.abandonSession(id); } catch (Exception ignored) { }
            throw e;
        }
    }

    static String friendly(Context c, Exception e) {
        String m = e.getMessage();
        if (e instanceof java.net.UnknownHostException || e instanceof java.net.SocketTimeoutException || e instanceof java.net.ConnectException)
            return Store.t(c, "Keine Verbindung zum Store. Bitte nochmal versuchen.", "No connection to the store. Please try again.");
        if (m != null && m.startsWith("HTTP ")) return Store.t(c, "Der Store antwortet gerade nicht (", "The store is not answering right now (") + m + ").";
        return m == null || m.isEmpty() ? Store.t(c, "Hat nicht geklappt. Bitte nochmal versuchen.", "That didn't work. Please try again.") : m;
    }
}
