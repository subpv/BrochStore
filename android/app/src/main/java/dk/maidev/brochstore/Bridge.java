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

    @JavascriptInterface
    public String info() throws Exception {
        if (!trusted()) return "{}";
        return new JSONObject()
                .put("versionCode", BuildConfig.VERSION_CODE).put("versionName", BuildConfig.VERSION_NAME)
                .put("sdk", Build.VERSION.SDK_INT).put("canInstall", Store.canInstall(a))
                .put("autoUpdate", Store.autoUpdate(a)).toString();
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
