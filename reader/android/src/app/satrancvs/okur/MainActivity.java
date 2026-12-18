package app.satrancvs.okur;

import android.annotation.SuppressLint;
import android.annotation.TargetApi;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.res.AssetManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.DisplayCutout;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.view.WindowInsets;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Locale;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/";
    private static final int CREATE_PGN = 1;
    private static final int MAX_PGN_BYTES = 200 * 1024;
    private byte[] pendingPgn;
    private WebView reader;
    private PageFeedback feedback;
    private String sentInsets;
    private boolean awaitingBack;
    private boolean immersive;
    private int cutoutMode;
    private Runnable removeBackCallback;

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.night));
        // On API 26–29 the decor already fits the system bars and adjustResize handles the IME.
        if (Build.VERSION.SDK_INT >= 30) fitInsets(root);
        reader = new WebView(this);
        feedback = new PageFeedback(this, R.raw.page_turn);
        if (Build.VERSION.SDK_INT == 28 || Build.VERSION.SDK_INT == 29) {
            reader.setOnApplyWindowInsetsListener((v, wi) -> {
                publishInsets(wi);
                return v.onApplyWindowInsets(wi);
            });
        }
        reader.setBackgroundColor(getColor(R.color.night));
        root.addView(reader, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 28)
            cutoutMode = getWindow().getAttributes().layoutInDisplayCutoutMode;

        WebSettings settings = reader.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setGeolocationEnabled(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        reader.setWebViewClient(new ReaderClient());
        if (Build.VERSION.SDK_INT >= 33) registerBack();
        String saved = state == null ? null : state.getString("page");
        if (state != null) pendingPgn = state.getByteArray("pendingPgn");
        String initial = saved != null && isLocal(Uri.parse(saved)) ? saved : HOME;
        adjustScreen(initial);
        reader.loadUrl(initial);
    }

    @Override protected void onResume() {
        super.onResume();
        Updates.resumed(this);
        ReaderJob.activate(this, false);
        wakeReader();
    }

    private void wakeReader() {
        if (reader != null) reader.evaluateJavascript(
                "window.dispatchEvent(new Event('reader-status'))", null);
    }

    @SuppressWarnings("deprecation")
    private void adjustScreen(String address) {
        if (address == null) return;
        Uri url = Uri.parse(address);
        boolean full = isLocal(url) && "/".equals(url.getPath());
        if (immersive == full) return;
        immersive = full;
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams params = getWindow().getAttributes();
            params.layoutInDisplayCutoutMode = full
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES : cutoutMode;
            getWindow().setAttributes(params);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.setSystemBarsBehavior(full
                    ? WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                    : WindowInsetsController.BEHAVIOR_DEFAULT);
                if (full) controller.hide(WindowInsets.Type.systemBars());
                else controller.show(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(full
                    ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION : View.SYSTEM_UI_FLAG_VISIBLE);
        }
        getWindow().getDecorView().requestApplyInsets();
    }

    @TargetApi(30)
    private void fitInsets(FrameLayout root) {
        getWindow().setDecorFitsSystemWindows(false);
        root.setOnApplyWindowInsetsListener((v, wi) -> {
            Insets safe = wi.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            if (immersive) v.setPadding(0, 0, 0, wi.getInsets(WindowInsets.Type.ime()).bottom);
            else v.setPadding(safe.left, safe.top, safe.right, safe.bottom);
            publishInsets(wi);
            return WindowInsets.CONSUMED;
        });
    }

    // Preserve the full-bleed artwork. Only controls and text need to steer
    // clear of a camera cutout and the bottom gesture strip on immersive pages.
    @SuppressWarnings("deprecation")
    private void publishInsets(WindowInsets wi) {
        if (reader == null || wi == null || reader.getUrl() == null
                || !isLocal(Uri.parse(reader.getUrl()))) return;
        int top = 0, bottom = 0, left = 0, right = 0;
        if (immersive && Build.VERSION.SDK_INT >= 28) {
            DisplayCutout cutout = wi.getDisplayCutout();
            if (cutout != null) {
                top = cutout.getSafeInsetTop();
                bottom = cutout.getSafeInsetBottom();
                left = cutout.getSafeInsetLeft();
                right = cutout.getSafeInsetRight();
            }
            if (Build.VERSION.SDK_INT >= 29)
                bottom = Math.max(bottom, wi.getMandatorySystemGestureInsets().bottom);
        }
        float d = getResources().getDisplayMetrics().density;
        String values = (int) Math.ceil(top / d) + "," + (int) Math.ceil(right / d)
                + "," + (int) Math.ceil(bottom / d) + "," + (int) Math.ceil(left / d);
        if (values.equals(sentInsets)) return;
        sentInsets = values;
        reader.evaluateJavascript("(function(){var root=document.documentElement;if(!root)return;"
                + "var v=[" + values + "];['top','right','bottom','left'].forEach(function(side,i){"
                + "root.style.setProperty('--okur-inset-'+side,v[i]+'px')});"
                + "window.dispatchEvent(new Event('okur-insets'))})()", null);
    }

    @TargetApi(33)
    private void registerBack() {
        OnBackInvokedDispatcher dispatcher = getOnBackInvokedDispatcher();
        OnBackInvokedCallback callback = this::handleBack;
        dispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, callback);
        removeBackCallback = () -> dispatcher.unregisterOnBackInvokedCallback(callback);
    }

    @Override public void onBackPressed() { handleBack(); }

    private void handleBack() {
        if (awaitingBack || reader == null) return;
        awaitingBack = true;
        reader.evaluateJavascript("typeof window.svsBack === 'function' && window.svsBack() === true", value -> {
            awaitingBack = false;
            if (!isDestroyed() && !"true".equals(value)) finish();
        });
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putString("page", reader.getUrl());
        if (pendingPgn != null) state.putByteArray("pendingPgn", pendingPgn);
    }

    @Override protected void onDestroy() {
        if (removeBackCallback != null) removeBackCallback.run();
        if (feedback != null) feedback.release();
        if (reader != null) {
            ((ViewGroup) reader.getParent()).removeView(reader);
            reader.destroy();
            reader = null;
        }
        super.onDestroy();
    }

    private static boolean isLocal(Uri url) {
        return "https".equals(url.getScheme()) && HOST.equals(url.getEncodedAuthority());
    }

    private static String pgnName(String name) {
        String stem = name == null ? "" : name.trim().replaceFirst("(?i)\\.pgn$", "");
        stem = stem.replaceAll("[^A-Za-z0-9ÇĞİÖŞÜçğıöşü _-]+", "_");
        stem = stem.substring(0, Math.min(stem.length(), 80)).replaceAll("^[ _-]+|[ _-]+$", "");
        return (stem.isEmpty() ? "satranc" : stem) + ".pgn";
    }

    private void choosePgnDestination(Uri url) {
        if (pendingPgn != null) return;
        String text = url.getQueryParameter("text");
        byte[] bytes = text == null ? null : text.getBytes(StandardCharsets.UTF_8);
        if (bytes == null || bytes.length > MAX_PGN_BYTES || text.trim().isEmpty()) {
            Toast.makeText(this, R.string.pgn_invalid, Toast.LENGTH_SHORT).show();
            return;
        }
        Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/x-chess-pgn")
                .putExtra(Intent.EXTRA_TITLE, pgnName(url.getQueryParameter("name")));
        pendingPgn = bytes;
        try {
            startActivityForResult(save, CREATE_PGN);
        } catch (ActivityNotFoundException | SecurityException e) {
            pendingPgn = null;
            Toast.makeText(this, R.string.pgn_unavailable, Toast.LENGTH_SHORT).show();
        }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != CREATE_PGN) return;
        byte[] bytes = pendingPgn;
        pendingPgn = null;
        if (resultCode == RESULT_CANCELED) return;
        Uri destination = data == null ? null : data.getData();
        if (resultCode != RESULT_OK || bytes == null || destination == null
                || !"content".equals(destination.getScheme())) {
            Toast.makeText(this, R.string.pgn_failed, Toast.LENGTH_SHORT).show();
            return;
        }
        Context app = getApplicationContext();
        new Thread(() -> writePgn(app, destination, bytes), "save-pgn").start();
    }

    private static void writePgn(Context app, Uri destination, byte[] bytes) {
        int message;
        try (OutputStream output = app.getContentResolver().openOutputStream(destination, "w")) {
            if (output == null) throw new IOException("Document provider unavailable");
            output.write(bytes);
            message = R.string.pgn_saved;
        } catch (IOException | RuntimeException e) {
            message = R.string.pgn_failed;
        }
        int feedback = message;
        new Handler(Looper.getMainLooper()).post(() ->
                Toast.makeText(app, feedback, Toast.LENGTH_SHORT).show());
    }

    private final class ReaderClient extends WebViewClient {
        @Override public void doUpdateVisitedHistory(WebView view, String url, boolean reload) {
            adjustScreen(url);
        }
        @Override public void onPageFinished(WebView view, String url) {
            adjustScreen(url);
            sentInsets = null;
            publishInsets(view.getRootWindowInsets());
        }
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (isLocal(url)) return false;
            if (!request.isForMainFrame() || !request.hasGesture() || request.isRedirect()) return true;
            String page = view.getUrl();
            if (page == null || !isLocal(Uri.parse(page))) return true;
            String scheme = url.getScheme();
            if ("/guncellemeler/".equals(Uri.parse(page).getPath()) && "satrancokur".equals(scheme)) {
                switch (url.toString()) {
                    case "satrancokur://auto-on":
                    case "satrancokur://auto-off":
                        Updates.automatic(MainActivity.this, "auto-on".equals(url.getHost()));
                        ReaderJob.activate(MainActivity.this, false);
                        wakeReader();
                        return true;
                    case "satrancokur://unmetered-on":
                    case "satrancokur://unmetered-off":
                        Updates.unmetered(MainActivity.this, "unmetered-on".equals(url.getHost()));
                        ReaderJob.activate(MainActivity.this, false);
                        wakeReader();
                        return true;
                    case "satrancokur://sync":
                        ReaderJob.activate(MainActivity.this, true);
                        wakeReader();
                        return true;
                    case "satrancokur://configure":
                        Updates.configure(MainActivity.this, () -> {
                            ReaderJob.activate(MainActivity.this, false);
                            wakeReader();
                        });
                        return true;
                    case "satrancokur://install":
                        Updates.install(MainActivity.this);
                        return true;
                    default: return true;
                }
            }
            Intent action;
            if ("satrancokur".equals(scheme) && "pgn".equals(url.getEncodedAuthority())) {
                choosePgnDestination(url);
                return true;
            } else if ("satrancokur".equals(scheme) && "share".equals(url.getEncodedAuthority())) {
                String text = url.getQueryParameter("text");
                if (text == null || text.trim().isEmpty() || text.length() > 20000) return true;
                Intent share = new Intent(Intent.ACTION_SEND).setType("text/plain")
                        .putExtra(Intent.EXTRA_TEXT, text);
                action = Intent.createChooser(share, getString(R.string.share));
            } else if (("https".equals(scheme) || "http".equals(scheme)) && url.getHost() != null) {
                action = new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE);
            } else if ("mailto".equals(scheme)) {
                action = new Intent(Intent.ACTION_SENDTO, url);
            } else {
                return true;
            }
            try {
                startActivity(action);
            } catch (ActivityNotFoundException | SecurityException e) {
                Toast.makeText(MainActivity.this, R.string.no_handler, Toast.LENGTH_SHORT).show();
            }
            return true;
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (!isLocal(url) || !"GET".equals(request.getMethod())) return missing();
            String path = url.getPath();
            if (path == null || !path.startsWith("/") || path.indexOf('\\') >= 0 || path.indexOf(0) >= 0)
                return missing();
            for (String segment : path.split("/")) {
                if (segment.equals(".") || segment.equals("..")) return missing();
            }
            if (path.equals("/page-turn")) {
                int flags = PageFeedback.flags(request.isForMainFrame(),
                        request.getRequestHeaders(), url.getEncodedQuery());
                if (flags < 0) return missing();
                if (flags != 0) runOnUiThread(() -> {
                    if (reader == null || reader != view || reader.getUrl() == null
                            || !isLocal(Uri.parse(reader.getUrl()))) return;
                    feedback.play(reader, flags);
                });
                return new WebResourceResponse("text/plain", "UTF-8", 204, "No Content",
                        Collections.singletonMap("Cache-Control", "no-store"), new ByteArrayInputStream(new byte[0]));
            }
            if (path.startsWith("/archive-data/")) return ArchiveRequests.handle(MainActivity.this, request);
            String file = path.substring(1);
            // SPA routes use the root document. Missing scripts and images must still return 404.
            if (file.isEmpty() || request.isForMainFrame() &&
                    (file.endsWith("/") || file.lastIndexOf('.') <= file.lastIndexOf('/'))) {
                file = "index.html";
            }
            String type = mime(file);
            String charset = type.startsWith("text/") || type.equals("application/json")
                    || type.equals("image/svg+xml") ? "UTF-8" : null;
            try {
                File root = ReaderJob.folder(MainActivity.this);
                InputStream data;
                if ("reader-status.json".equals(file)) {
                    data = new ByteArrayInputStream(ReaderJob.status(MainActivity.this).toString()
                            .getBytes(StandardCharsets.UTF_8));
                } else if ("reader-catalog.json".equals(file) && new File(root, "catalog.json").isFile()) {
                    data = new FileInputStream(new File(root, "catalog.json"));
                } else if (file.startsWith("images/") && MagazineFeed.isImage(file)
                        && new File(root, file).isFile()) {
                    data = new FileInputStream(new File(root, file));
                } else {
                    data = getAssets().open(file, AssetManager.ACCESS_STREAMING);
                }
                return new WebResourceResponse(type, charset, 200, "OK",
                        Collections.singletonMap("X-Content-Type-Options", "nosniff"), data);
            } catch (IOException e) {
                return missing();
            }
        }
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private static String mime(String file) {
        String ext = file.substring(file.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        switch (ext) {
            case "html": return "text/html";
            case "css": return "text/css";
            case "js":
            case "mjs": return "text/javascript";
            case "json": return "application/json";
            case "webmanifest": return "application/manifest+json";
            case "svg": return "image/svg+xml";
            case "woff": return "font/woff";
            case "woff2": return "font/woff2";
            case "wasm": return "application/wasm";
            default:
                String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                return type == null ? "application/octet-stream" : type;
        }
    }
}
