package dk.maidev.brochstore;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Shows the store page from the server; the native parts (installing, updating) sit behind window.BrochNative. */
public class MainActivity extends Activity {
    static volatile boolean visible;
    private WebView web;
    private volatile String currentUrl = "";

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0D1016);
        // A WebView ignores its own padding, so the frame around it keeps the page clear of the bars.
        android.widget.FrameLayout frame = new android.widget.FrameLayout(this);
        frame.setBackgroundColor(0xFF0D1016);
        frame.addView(web, new android.widget.FrameLayout.LayoutParams(-1, -1));
        setContentView(frame);

        // Android 15 draws apps under the status and navigation bar: keep the page out from under them.
        frame.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets b = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                v.setPadding(b.left, b.top, b.right, b.bottom);
            }
            return insets;
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setSupportZoom(false);
        s.setUserAgentString(s.getUserAgentString() + " BrochStoreApp/" + BuildConfig.VERSION_NAME);
        web.addJavascriptInterface(new Bridge(this), "BrochNative");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("brochstore".equals(u.getScheme())) { v.loadUrl(Store.URL + "/"); return true; }
                if (isStore(u.toString())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }

            @Override
            public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) { currentUrl = url; }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) v.loadUrl("file:///android_asset/offline.html?lang=" + Store.lang(MainActivity.this));
            }
        });
        Installer.listener = e -> web.evaluateJavascript("window.brochEvent&&window.brochEvent(" + e + ")", null);

        web.loadUrl(Store.URL + pathFrom(getIntent()));

        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                && !Store.prefs(this).getBoolean("askedNotify", false)) {
            Store.prefs(this).edit().putBoolean("askedNotify", true).apply();
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
        }
    }

    private static boolean isStore(String url) { return url.equals(Store.URL) || url.startsWith(Store.URL + "/"); }

    /** The bridge only talks to the store's own page. */
    boolean onStorePage() { return isStore(currentUrl); }

    private static String pathFrom(Intent i) {
        String p = i == null ? null : i.getStringExtra("path");
        return p != null && p.startsWith("/") ? p : "/";
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (i.getStringExtra("path") != null) web.loadUrl(Store.URL + pathFrom(i));
    }

    @Override
    protected void onResume() {
        super.onResume();
        visible = true;
        // back from Android's settings or an install dialog: let the page look again
        web.evaluateJavascript("window.brochEvent&&window.brochEvent({type:'resume'})", null);
    }

    @Override
    protected void onPause() { visible = false; super.onPause(); }

    @Override
    protected void onDestroy() {
        Installer.listener = null;
        web.destroy();
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}
