package dk.maidev.brochstore;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.InstallSourceInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Settings, the server's catalog and what is installed on this phone. */
final class Store {
    private Store() {}

    static final String URL = BuildConfig.STORE_URL;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("broch", Context.MODE_PRIVATE); }
    static boolean autoUpdate(Context c) { return prefs(c).getBoolean("autoUpdate", true); }
    static void setAutoUpdate(Context c, boolean on) { prefs(c).edit().putBoolean("autoUpdate", on).apply(); }

    /** "de" or "en": the choice in the store's settings, else the phone's first language (German → de, else en). */
    static String lang(Context c) {
        String l = prefs(c).getString("lang", "");
        if (l.isEmpty()) l = android.os.LocaleList.getDefault().get(0).getLanguage();
        return "de".equals(l) ? "de" : "en";
    }
    static void setLang(Context c, String l) {
        prefs(c).edit().putString("lang", "de".equals(l) || "en".equals(l) ? l : "").apply();
    }
    /** The text in the user's language. */
    static String t(Context c, String de, String en) { return "de".equals(lang(c)) ? de : en; }

    /** Installed version code, or -1 when the app is not installed. */
    static long installedCode(Context c, String pkg) {
        try {
            PackageInfo pi = c.getPackageManager().getPackageInfo(pkg, 0);
            return Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
        } catch (PackageManager.NameNotFoundException e) { return -1; }
    }

    static String installedName(Context c, String pkg) {
        try { return c.getPackageManager().getPackageInfo(pkg, 0).versionName; }
        catch (PackageManager.NameNotFoundException e) { return null; }
    }

    /** True when this store installed the app, so Android lets it update the app without asking. */
    static boolean isMine(Context c, String pkg) {
        if (pkg.equals(c.getPackageName())) return true;   // an installer may update itself
        try {
            PackageManager pm = c.getPackageManager();
            if (Build.VERSION.SDK_INT >= 30) {
                InstallSourceInfo s = pm.getInstallSourceInfo(pkg);
                if (Build.VERSION.SDK_INT >= 34 && c.getPackageName().equals(s.getUpdateOwnerPackageName())) return true;
                return c.getPackageName().equals(s.getInstallingPackageName());
            }
            return c.getPackageName().equals(pm.getInstallerPackageName(pkg));
        } catch (Exception e) { return false; }
    }

    /** Quiet updates need Android 12 and an app this store installed. */
    static boolean canUpdateQuietly(Context c, String pkg) {
        return Build.VERSION.SDK_INT >= 31 && isMine(c, pkg);
    }

    static boolean canInstall(Context c) { return c.getPackageManager().canRequestPackageInstalls(); }

    static JSONObject fetchCatalog() throws Exception {
        HttpURLConnection con = (HttpURLConnection) new URL(URL + "/api/catalog").openConnection();
        con.setConnectTimeout(15000);
        con.setReadTimeout(30000);
        con.setRequestProperty("Cache-Control", "no-cache");
        try {
            if (con.getResponseCode() != 200) throw new Exception("server answered " + con.getResponseCode());
            try (InputStream in = con.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                return new JSONObject(out.toString("UTF-8"));
            }
        } finally { con.disconnect(); }
    }
}
