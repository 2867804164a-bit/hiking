package com.ridgefold.hiking;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.*;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import org.json.JSONTokener;

public final class MainActivity extends Activity {
    private static final int OPEN = 10, SAVE = 11;
    private WebView web;
    private Uri origin;
    private ValueCallback<Uri[]> picker;
    private byte[] export;
    private AlertDialog retry;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        origin = Uri.parse(getString(R.string.service_origin));
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(Color.WHITE);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets pad = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(pad.left, pad.top, pad.right, pad.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        web = new WebView(this);
        frame.addView(web);
        setContentView(frame);
        frame.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        WebSettings config = web.getSettings();
        config.setJavaScriptEnabled(true);
        config.setDomStorageEnabled(true);
        config.setAllowFileAccess(false);
        config.setAllowContentAccess(false);
        config.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        config.setUserAgentString(config.getUserAgentString() + " RidgefoldAndroid/" + BuildConfig.VERSION_NAME);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (local(url)) return false;
                if (request.isForMainFrame() && "https".equals(url.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE)); }
                    catch (ActivityNotFoundException e) { toast("请先安装浏览器"); }
                }
                return true;
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) failed();
            }
            @Override public void onReceivedHttpError(WebView v, WebResourceRequest request, WebResourceResponse r) {
                if (request.isForMainFrame() && r.getStatusCode() >= 400) failed();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> reply,
                                                       FileChooserParams params) {
                if (picker != null || !local(Uri.parse(view.getUrl()))) return false;
                boolean photo = String.join(",", params.getAcceptTypes()).startsWith("image/");
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType(photo ? "image/*" : "*/*");
                picker = reply;
                try { startActivityForResult(pick, OPEN); }
                catch (ActivityNotFoundException e) {
                    picker = null;
                    reply.onReceiveValue(null);
                    toast("找不到系统文件选择器");
                }
                return true;
            }
        });
        web.setDownloadListener((url, agent, disposition, mime, size) -> download(url));
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        if (saved == null || web.restoreState(saved) == null) home();
    }

    private boolean local(Uri url) {
        return url != null && "https".equals(url.getScheme())
                && origin.getEncodedAuthority().equals(url.getEncodedAuthority());
    }
    private void home() {
        web.loadUrl(origin + "/?platform=android", Collections.singletonMap("ngrok-skip-browser-warning", "1"));
    }
    private void failed() {
        if (isFinishing() || isDestroyed() || (retry != null && retry.isShowing())) return;
        retry = new AlertDialog.Builder(this).setTitle("Ridgefold · 安卓端")
                .setMessage("暂时无法连接服务器，请检查网络后重试。")
                .setPositiveButton("重试", (d,i) -> home()).setNegativeButton("关闭", (d,i) -> finish()).show();
    }
    private void toast(String s) { Toast.makeText(this, s, Toast.LENGTH_LONG).show(); }
    private void back() {
        web.evaluateJavascript("(()=>{const d=document.querySelector('dialog[open]');if(!d)return false;d.close();return true})()",
                closed -> {
                    if ("true".equals(closed)) return;
                    if (web.canGoBack()) web.goBack(); else finish();
                });
    }
    @Override public void onBackPressed() { back(); }

    // Only save exports explicitly requested on our own origin. No native JS interface is exposed.
    private void download(String url) {
        if (export != null || web.getUrl() == null || !local(Uri.parse(web.getUrl()))) return;
        Uri file = Uri.parse(url);
        if (url.startsWith("blob:" + origin + "/")) {
            web.evaluateJavascript("typeof book==='object'?JSON.stringify(book):null", value -> {
                try {
                    Object json = new JSONTokener(value).nextValue();
                    if (json instanceof String) save((String)json, "Ridgefold-plans.json");
                    else toast("请重新打开行囊备份");
                } catch (Exception e) { toast("无法导出行囊"); }
            });
        } else if (local(file) && ("/routes.json".equals(file.getPath()) || "/api/track".equals(file.getPath()))) {
            boolean track = "/api/track".equals(file.getPath());
            String cookies = CookieManager.getInstance().getCookie(origin.toString());
            new Thread(() -> {
                try {
                    java.net.HttpURLConnection conn = (java.net.HttpURLConnection)new java.net.URL(url).openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setRequestProperty("ngrok-skip-browser-warning", "1");
                    if (cookies != null) conn.setRequestProperty("Cookie", cookies);
                    try (java.io.InputStream in = conn.getInputStream();
                         java.io.ByteArrayOutputStream data = new java.io.ByteArrayOutputStream()) {
                        if (conn.getResponseCode() != 200) throw new java.io.IOException();
                        byte[] buf = new byte[8192];
                        int n;
                        while ((n = in.read(buf)) != -1) {
                            if (data.size()+n > 5*1024*1024) throw new java.io.IOException();
                            data.write(buf,0,n);
                        }
                        String text = data.toString("UTF-8");
                        runOnUiThread(() -> save(text, track ? "Ridgefold-track.gpx" : "Ridgefold-routes.json"));
                    } finally { conn.disconnect(); }
                } catch (Exception e) { runOnUiThread(() -> toast("下载失败，请检查网络与登录状态")); }
            }).start();
        }
    }
    private void save(String text, String name) {
        if (isFinishing() || isDestroyed() || export != null) return;
        export = text.getBytes(StandardCharsets.UTF_8);
        try {
            startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(name.endsWith(".gpx") ? "application/gpx+xml" : "application/json")
                    .putExtra(Intent.EXTRA_TITLE,name), SAVE);
        } catch (ActivityNotFoundException e) { export=null; toast("找不到系统文件选择器"); }
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request,result,data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (uri != null && !"content".equals(uri.getScheme())) uri=null;
        if (request == OPEN && picker != null) {
            ValueCallback<Uri[]> reply = picker;
            picker=null;
            reply.onReceiveValue(uri == null ? null : new Uri[]{uri});
        }
        if (request == SAVE && export != null) {
            byte[] payload=export;
            export=null;
            if (uri == null) return;
            final Uri target=uri;
            new Thread(() -> {
                try (OutputStream out=getContentResolver().openOutputStream(target,"w")) {
                    out.write(payload);
                    runOnUiThread(() -> toast("文件已保存"));
                } catch (Exception e) { runOnUiThread(() -> toast("文件保存失败")); }
            }).start();
        }
    }
    @Override protected void onSaveInstanceState(Bundle state) { web.saveState(state); super.onSaveInstanceState(state); }
    @Override protected void onPause() { web.onPause(); CookieManager.getInstance().flush(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() {
        if (picker != null) picker.onReceiveValue(null);
        if (retry != null) retry.dismiss();
        ((ViewGroup)web.getParent()).removeView(web);
        web.destroy();
        super.onDestroy();
    }
}
