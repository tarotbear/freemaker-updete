package kr.tagomi.tarot;

import android.annotation.SuppressLint;
import android.app.AlertDialog;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

public class MainActivity extends ComponentActivity {
    private static final String HOME = "https://appassets.androidplatform.net/assets/index.html";
    private WebView web;
    private Updater updater;
    private BroadcastReceiver updateReceiver;
    private boolean autoChecked;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        web.setBackgroundColor(0xFF070612);
        // 안드로이드 15부터는 화면이 상태 표시줄·키보드 뒤까지 이어진다. 가려지는 만큼 안쪽으로 밀어 넣는다.
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF070612);
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        final int covered = WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime();
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets in = insets.getInsets(covered);
            v.setPadding(in.left, in.top, in.right, in.bottom);
            // 웹 화면이 같은 여백을 또 더하지 않도록 0으로 바꿔 넘긴다
            return new WindowInsetsCompat.Builder(insets).setInsets(covered, Insets.NONE).build();
        });
        setContentView(root);

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return loader.shouldInterceptRequest(req.getUrl());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (!autoChecked) { autoChecked = true; updater.autoCheck(); }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if ("appassets.androidplatform.net".equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }
        });
        // 이것이 없으면 웹 화면의 confirm() 이 창을 띄우지 않고 늘 "취소"로 끝난다
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                if (isFinishing() || isDestroyed()) { result.cancel(); return true; }
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(message)
                        .setPositiveButton(android.R.string.ok, (d, w) -> result.confirm())
                        .setNegativeButton(android.R.string.cancel, (d, w) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }
        });
        updater = new Updater(this, (event, data) -> runOnUiThread(() -> {
            if (web == null) return; // 화면이 이미 닫혔다
            web.evaluateJavascript("window.onTagomiUpdate && window.onTagomiUpdate(" + JSONObject.quote(event) + "," + data.toString() + ")", null);
        }));
        updateReceiver = updater.receiver();
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(updateReceiver, updater.filter(), Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(updateReceiver, updater.filter());
        web.addJavascriptInterface(new Bridge(), "TagomiAndroid");

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                web.evaluateJavascript("(window.tagomiBack && window.tagomiBack()) ? 'y' : 'n'", v -> {
                    if (v == null || !v.contains("y")) finish();
                });
            }
        });

        if (saved != null) web.restoreState(saved);
        else web.loadUrl(HOME);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onDestroy() {
        unregisterReceiver(updateReceiver);
        WebView w = web;
        web = null;
        ((FrameLayout) w.getParent()).removeView(w);
        w.destroy();
        super.onDestroy();
    }

    class Bridge {
        @JavascriptInterface
        public void share(String text) {
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("text/plain");
            i.putExtra(Intent.EXTRA_TEXT, text);
            runOnUiThread(() -> startActivity(Intent.createChooser(i, "리딩 공유")));
        }

        @JavascriptInterface
        public String updateConfig() { return updater.config().toString(); }

        @JavascriptInterface
        public void setUpdateAuto(boolean auto) { updater.setAuto(auto); }

        @JavascriptInterface
        public void checkUpdate() { updater.check(false); }

        @JavascriptInterface
        public void installUpdate() { runOnUiThread(() -> updater.downloadAndInstall()); }
    }
}
