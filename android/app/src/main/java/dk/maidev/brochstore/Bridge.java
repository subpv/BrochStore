package dk.maidev.brochstore;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

/** What the store page (window.BrochNative) may ask the phone. Only answers the store's own page. */
final class Bridge {
    private final MainActivity a;
    Bridge(MainActivity a) { this.a = a; }

    private boolean trusted() { return a.onStorePage(); }

    /** device: Android's ID for this app on this phone; stays the same after a reinstall (one rating per phone). */
    @android.annotation.SuppressLint("HardwareIds")
    @JavascriptInterface
    public String info() throws Exception {
        if (!trusted()) return "{}";
        String device = Settings.Secure.getString(a.getContentResolver(), Settings.Secure.ANDROID_ID);
        return new JSONObject()
                .put("versionCode", BuildConfig.VERSION_CODE).put("versionName", BuildConfig.VERSION_NAME)
                .put("sdk", Build.VERSION.SDK_INT).put("canInstall", Store.canInstall(a))
                .put("autoUpdate", Store.autoUpdate(a))
                .put("device", device == null ? "" : "a-" + device).toString();
    }

    /** pkgs: JSON list of package names → { pkg: { code, name, mine } } for the installed ones. */
    @JavascriptInterface
    public String installed(String pkgs) throws Exception {
        JSONObject out = new JSONObject();
        if (!trusted()) return out.toString();
        JSONArray list = new JSONArray(pkgs);
        for (int i = 0; i < list.length(); i++) {
            String p = list.optString(i);
            long code = Store.installedCode(a, p);
            if (code >= 0) out.put(p, new JSONObject().put("code", code).put("name", Store.installedName(a, p)).put("mine", Store.isMine(a, p)));
        }
        return out.toString();
    }

    @JavascriptInterface
    public void install(String pkg, String url, String sha256, double versionCode, String name) {
        if (!trusted()) return;
        Installer.installNow(a, pkg, url, sha256, name);
    }

    @JavascriptInterface
    public void open(String pkg) {
        if (!trusted()) return;
        Intent i = a.getPackageManager().getLaunchIntentForPackage(pkg);
        if (i != null) a.runOnUiThread(() -> a.startActivity(i));
    }

    @JavascriptInterface
    public void uninstall(String pkg) {
        if (!trusted()) return;
        Intent i = new Intent(Intent.ACTION_DELETE, Uri.parse("package:" + pkg));
        a.runOnUiThread(() -> a.startActivity(i));
    }

    @JavascriptInterface
    public void allowInstalls() {
        if (!trusted()) return;
        Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.getPackageName()));
        a.runOnUiThread(() -> a.startActivity(i));
    }

    /**
     * Opens Play Protect's settings, where "Improve harmful app detection" makes Google ask to upload
     * every new version. Google documents no intent for this page, so fall back to the Play Store.
     * Returns "settings", "store" or "none" so the page can say what to do next.
     */
    @JavascriptInterface
    public String openPlayProtect() {
        if (!trusted()) return "none";
        android.content.pm.PackageManager pm = a.getPackageManager();
        Intent[] tries = {
            new Intent("com.google.android.gms.settings.VERIFY_APPS_SETTINGS"),
            new Intent().setClassName("com.google.android.gms", "com.google.android.gms.security.settings.VerifyAppsSettingsActivity"),
        };
        for (Intent i : tries) {
            if (i.resolveActivity(pm) != null) { a.runOnUiThread(() -> start(i)); return "settings"; }
        }
        Intent play = pm.getLaunchIntentForPackage("com.android.vending");
        if (play != null) { a.runOnUiThread(() -> start(play)); return "store"; }
        return "none";
    }

    private void start(Intent i) {
        try { a.startActivity(i); } catch (Exception ignored) { }
    }

    /** "de", "en" or "" (follow the phone). Native texts (notifications) follow the same choice. */
    @JavascriptInterface
    public void setLanguage(String lang) {
        if (!trusted()) return;
        Store.setLang(a, lang);
        App.channel(a);
    }

    @JavascriptInterface
    public void setAutoUpdate(boolean on) {
        if (!trusted()) return;
        Store.setAutoUpdate(a, on);
        if (on) UpdateWorker.runNow(a);
    }

    @JavascriptInterface
    public void checkUpdates() {
        if (!trusted()) return;
        UpdateWorker.runNow(a);
    }
}
