package io.github.defendeggu.spidiski;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Spidi Ski as an Android app (concept M16): a WebView that carries the built game in its assets. For network
 * mode and leaderboard it opens the page of the player's own server instead. The page has no access to the
 * app; it can only ask for one of two addresses: spidi-ski://server?url=… and spidi-ski://offline.
 */
public class MainActivity extends Activity {
    /** reserved by Google for content of an app, never a real server; client/src/android.ts knows it too */
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/";
    private static final String CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            + "img-src 'self' data: blob:; connect-src 'self' https://api.github.com; media-src 'self'; object-src 'none'; base-uri 'self'";
    /** oldest WebView for which Vite builds the game (its default target) */
    private static final int MIN_CHROME = 111;
    private static final long SERVER_MS = 10_000;
    private static final long BACK_MS = 2_500;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable serverTimeout = () -> serverFailed("keine Antwort");
    private WebView web;
    /** origin of the server whose page is shown, null while the app's own game runs */
    private String server;
    private long lastBack = -BACK_MS;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);

        web = new WebView(this);
        web.setBackgroundColor(getColorCompat());
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        // the page fits itself to the screen, a large system font would break the menus
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " SpidiSkiApp/" + versionName());
        web.setWebViewClient(new Client());
        setContentView(web);
        web.requestFocus();
        web.loadUrl(HOME);
        Matcher chrome = Pattern.compile("Chrome/(\\d+)").matcher(s.getUserAgentString());
        if (chrome.find() && Integer.parseInt(chrome.group(1)) < MIN_CHROME) Toast.makeText(this, R.string.old_webview, Toast.LENGTH_LONG).show();
    }

    @SuppressWarnings("deprecation")
    private int getColorCompat() {
        return getResources().getColor(R.color.background);
    }

    private String versionName() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (PackageManager.NameNotFoundException e) {
            return "0.0.0";
        }
    }

    // ---------------------------------------------------------------- pages

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            return HOST.equals(url.getHost()) ? asset(url.getPath()) : null;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if ("spidi-ski".equals(url.getScheme())) {
                if ("server".equals(url.getHost())) openServer(url.getQueryParameter("url"));
                else if ("offline".equals(url.getHost())) openHome("");
                return true;
            }
            String origin = origin(url);
            if (origin == null) return true;
            if (HOST.equals(url.getHost()) || isServer(url)) return false;
            // credits, GitHub, download of the APK: the normal browser
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, url));
            } catch (ActivityNotFoundException e) {
                Toast.makeText(MainActivity.this, url.toString(), Toast.LENGTH_LONG).show();
            }
            return true;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap icon) {
            // the server has answered; building the page may take its time on a slow device
            if (isServer(Uri.parse(url))) handler.removeCallbacks(serverTimeout);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            // Back must not lead from the server's game into the app's own one or the other way round
            view.clearHistory();
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame() && isServer(request.getUrl())) serverFailed(error.getErrorCode() + " " + error.getDescription());
        }

        @Override
        public void onReceivedSslError(WebView view, SslErrorHandler ssl, SslError error) {
            ssl.cancel();
            if (isServer(Uri.parse(error.getUrl()))) serverFailed("Zertifikat " + error.getPrimaryError());
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // out of memory: start again instead of being closed by the system
            recreate();
            return true;
        }
    }

    private void openHome(String query) {
        handler.removeCallbacks(serverTimeout);
        server = null;
        load(HOME + query);
    }

    /** Not from within a callback of the WebView, which is still busy with the old address. */
    private void load(String url) {
        handler.post(() -> web.loadUrl(url));
    }

    private boolean isServer(Uri url) {
        return server != null && server.equals(origin(url));
    }

    private void openServer(String address) {
        Uri url = address == null ? null : Uri.parse(address);
        String origin = url == null ? null : origin(url);
        if (origin == null || HOST.equals(url.getHost())) return;
        server = origin;
        handler.removeCallbacks(serverTimeout);
        // the system would wait for minutes if nobody has this address
        handler.postDelayed(serverTimeout, SERVER_MS);
        load(origin + "/");
    }

    private void serverFailed(String why) {
        if (server == null) return;
        Log.w("SpidiSki", server + ": " + why);
        web.stopLoading();
        openHome("?server=weg");
    }

    /** "http://host:port", null for anything that is no plain web address */
    private static String origin(Uri url) {
        String scheme = url.getScheme(), host = url.getHost();
        if (host == null || host.isEmpty() || url.getUserInfo() != null) return null;
        if (!"http".equals(scheme) && !"https".equals(scheme)) return null;
        int port = url.getPort();
        boolean usual = port == -1 || port == ("http".equals(scheme) ? 80 : 443);
        return scheme + "://" + host.toLowerCase(Locale.ROOT) + (usual ? "" : ":" + port);
    }

    /** A file of the built game (client/dist, packed as assets/game). */
    private WebResourceResponse asset(String path) {
        String file = path == null || path.equals("/") ? "/index.html" : path;
        Map<String, String> headers = new HashMap<>();
        headers.put("Content-Security-Policy", CSP);
        headers.put("X-Content-Type-Options", "nosniff");
        headers.put("Cache-Control", "no-cache");
        if (!file.contains("..")) {
            try {
                String type = type(file);
                boolean text = type.startsWith("text/") || type.endsWith("json");
                return new WebResourceResponse(type, text ? "utf-8" : null, 200, "OK", headers, getAssets().open("game" + file));
            } catch (IOException e) {
                // not there: 404 below
            }
        }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers, new ByteArrayInputStream(new byte[0]));
    }

    private static String type(String file) {
        switch (file.substring(file.lastIndexOf('.') + 1)) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "jpg": return "image/jpeg";
            case "woff2": return "font/woff2";
            case "ogg": return "audio/ogg";
            case "mp3": return "audio/mpeg";
            case "glb": return "model/gltf-binary";
            default: return "application/octet-stream";
        }
    }

    // ---------------------------------------------------------------- keys and screen

    /** ○ / B of a gamepad: the page reads it itself. Android would turn it into "Back" as well. */
    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        boolean pad = (e.getSource() & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD
                || (e.getFlags() & KeyEvent.FLAG_FALLBACK) != 0;
        if (e.getKeyCode() == KeyEvent.KEYCODE_BACK && pad) return true;
        return super.dispatchKeyEvent(e);
    }

    /** Back works like Escape (pause, one menu back); in the main menu twice closes the app. */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("(() => {"
                + "const inside = !!document.getElementById('ui') && !document.querySelector('.menu.main');"
                + "if (inside) for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { key: 'Escape', code: 'Escape' }));"
                + "return inside; })()", inside -> {
            if ("true".equals(inside)) return;
            long now = android.os.SystemClock.elapsedRealtime();
            if (now - lastBack < BACK_MS) finish();
            else Toast.makeText(this, R.string.back_again, Toast.LENGTH_SHORT).show();
            lastBack = now;
        });
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) fullScreen();
    }

    @SuppressWarnings("deprecation")
    private void fullScreen() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            c.hide(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    protected void onPause() {
        // the page sees that it is hidden and pauses the race
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        web.destroy();
        super.onDestroy();
    }
}
