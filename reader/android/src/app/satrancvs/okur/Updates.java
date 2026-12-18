package app.satrancvs.okur;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.InputType;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Private APK channel. The installed package's signer remains the trust anchor.
 * The settings screen requires a touch for source changes and installation.
 */
public final class Updates {
    private Updates() {}
    private static final Object STATE = new Object();
    private static final Object CHECKS = new Object();
    private static final String INSTALL_ID = "app.satrancvs.okur.INSTALL_ID";
    private static final AtomicBoolean stagingSession = new AtomicBoolean();
    private static long generation;
    private static volatile long checking = -1;
    private static WeakReference<Activity> permissionRequest = new WeakReference<>(null);
    private static WeakReference<Activity> installerScreen = new WeakReference<>(null);

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("apk_updates", Context.MODE_PRIVATE);
    }

    // An explicitly disabled or custom source from a previous version wins.
    private static String source(SharedPreferences p) {
        return p.getString("feed", UpdateRelease.PRIVATE_FEED);
    }

    private static boolean automatic(SharedPreferences p) {
        return !source(p).isEmpty() && !p.getBoolean("paused", false);
    }

    static void automatic(Context c, boolean enabled) {
        synchronized (STATE) {
            SharedPreferences p = prefs(c);
            if (automatic(p) == enabled) return;
            ++generation;
            SharedPreferences.Editor edit = p.edit().putBoolean("paused", !enabled)
                    .remove("checked").remove("failed");
            if (enabled && source(p).isEmpty()) edit.putString("feed", UpdateRelease.PRIVATE_FEED);
            edit.apply();
            permissionRequest.clear();
        }
    }

    static void unmetered(Context c, boolean required) {
        synchronized (STATE) {
            SharedPreferences p = prefs(c);
            if (p.getBoolean("unmetered", true) == required) return;
            ++generation;
            p.edit().putBoolean("unmetered", required).remove("checked").apply();
        }
    }

    private static File directory(Context c) {
        return c.getDir("apk_updates", Context.MODE_PRIVATE);
    }

    private static File file(Context c, UpdateRelease r) {
        return new File(directory(c), r.digest + ".apk");
    }

    private static UpdateRelease parse(Context c, URI base, String raw) throws JSONException {
        JSONObject obj = new JSONObject(raw);
        return new UpdateRelease(c.getPackageName(), base, obj.opt("packageName"), obj.opt("versionCode"),
                obj.opt("versionName"), obj.opt("url"), obj.opt("sha256"), obj.opt("size"));
    }

    @SuppressWarnings("deprecation")
    private static long code(PackageInfo p) {
        return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
    }

    @SuppressWarnings("deprecation")
    private static int signingFlags() {
        return Build.VERSION.SDK_INT >= 28
                ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
    }

    @SuppressWarnings("deprecation")
    private static Signature signer(PackageInfo p) throws IOException {
        // This application has exactly one signer. An unrelated certificate
        // (including a replaced key without the current identity) is rejected.
        Signature[] signatures = Build.VERSION.SDK_INT >= 28
                ? (p.signingInfo == null ? null : p.signingInfo.getApkContentsSigners()) : p.signatures;
        if (signatures == null || signatures.length != 1 || signatures[0] == null)
            throw new IOException("Missing or unexpected signers");
        return signatures[0];
    }

    private static void verify(Context c, File apk, UpdateRelease release)
            throws IOException, PackageManager.NameNotFoundException {
        PackageManager pm = c.getPackageManager();
        PackageInfo self = pm.getPackageInfo(c.getPackageName(), signingFlags());
        PackageInfo candidate = pm.getPackageArchiveInfo(apk.getAbsolutePath(), signingFlags());
        if (candidate == null || !c.getPackageName().equals(candidate.packageName)
                || code(candidate) <= code(self) || code(candidate) != release.code
                || !release.version.equals(candidate.versionName) || apk.length() != release.size
                || !signer(self).equals(signer(candidate)))
            throw new IOException("Rejected update package");
    }

    private static long installed(Context c) throws PackageManager.NameNotFoundException {
        return code(c.getPackageManager().getPackageInfo(c.getPackageName(), 0));
    }

    private static UpdateRelease available(Context c) {
        SharedPreferences p = prefs(c);
        String raw = p.getString("staged", "");
        if (raw.isEmpty()) return null;
        try {
            UpdateRelease release = parse(c, UpdateRelease.secure(URI.create(source(p))), raw);
            if (release.code > installed(c) && file(c, release).length() == release.size) return release;
        } catch (Exception ignored) {
            // Invalid, removed or no longer newer. A fresh check can replace it.
        }
        return null;
    }

    /** Snapshot for the local reader. Never expose feed or temporary download URLs. */
    public static JSONObject status(Context c) {
        synchronized (STATE) {
            SharedPreferences p = prefs(c);
            boolean enabled = automatic(p);
            long time = p.getLong("checked", 0);
            boolean failed = p.getBoolean("failed", false);
            UpdateRelease ready = enabled ? available(c) : null;
            String state = !enabled ? "disabled" : ready != null ? "ready"
                    : checking == generation ? "checking" : failed ? "error" : "current";
            JSONObject result = new JSONObject();
            try {
                result.put("configured", enabled);
                result.put("unmetered", p.getBoolean("unmetered", true));
                result.put("privateFeed", source(p).isEmpty() || UpdateRelease.PRIVATE_FEED.equals(source(p)));
                result.put("state", state);
                result.put("version", ready == null ? "" : ready.version);
                result.put("checkedAt", time);
                result.put("lastCheckFailed", failed);
                result.put("message", "error".equals(state)
                        ? "Güncelleme kaynağına ulaşılamadı veya paket doğrulanamadı." : "");
            } catch (JSONException impossible) {
                throw new AssertionError(impossible);
            }
            return result;
        }
    }

    // Only on the worker. Cleanup never touches another app directory.
    private static void clean(Context c, File keep) {
        File[] entries = directory(c).listFiles();
        if (entries != null) for (File f : entries)
            if (!f.equals(keep) && f.isFile()) f.delete();
    }

    /** Must run on a worker. An empty channel is deliberately a successful no-op. */
    public static boolean check(Context c) {
        synchronized (CHECKS) {
            SharedPreferences p = prefs(c);
            String url;
            long token;
            synchronized (STATE) {
                if (!automatic(p)) return true;
                url = source(p);
                token = generation;
                checking = token;
            }
            File temp = null;
            try {
                URI base = UpdateRelease.secure(URI.create(url));
                String raw = UpdateRelease.manifest(base);
                synchronized (STATE) {
                    if (token != generation) return true;
                }
                UpdateRelease r = parse(c, base, raw);
                boolean newer = r.code > installed(c);
                File target = file(c, r);
                if (newer) {
                    // Check existing bytes first. Preserve a previously verified
                    // package if a newer download is interrupted or rejected.
                    boolean reuse = false;
                    if (target.length() == r.size) {
                        try (FileInputStream in = new FileInputStream(target)) {
                            UpdateRelease.transfer(in, null, r, System.nanoTime());
                            reuse = true;
                        } catch (IOException invalid) {
                            if (Thread.currentThread().isInterrupted()) throw invalid;
                            // A damaged cache entry must not appear ready while
                            // offline if downloading a clean copy fails.
                            target.delete();
                        }
                    }
                    if (!reuse) {
                        temp = File.createTempFile("pending-", ".apk", directory(c));
                        r.download(temp);
                    }
                    verify(c, reuse ? target : temp, r);
                }
                synchronized (STATE) {
                    if (token != generation) return true;
                    if (temp != null) {
                        Files.move(temp.toPath(), target.toPath(), StandardCopyOption.ATOMIC_MOVE,
                                StandardCopyOption.REPLACE_EXISTING);
                    }
                    SharedPreferences.Editor save = p.edit().putLong("checked", System.currentTimeMillis())
                            .putBoolean("failed", false);
                    if (newer) save.putString("staged", raw);
                    else save.remove("staged");
                    save.apply();
                    clean(c, newer ? target : null);
                }
                return true;
            } catch (Exception e) {
                synchronized (STATE) {
                    if (token != generation) return true;
                    UpdateRelease keep = available(c);
                    clean(c, keep == null ? null : file(c, keep));
                    p.edit().putLong("checked", System.currentTimeMillis()).putBoolean("failed", true).apply();
                }
                return false;
            } finally {
                if (temp != null) temp.delete();
                checking = -1;
            }
        }
    }

    private static void configureFeed(Activity a, String url, Runnable onSaved) {
        synchronized (STATE) {
            SharedPreferences p = prefs(a);
            if (!source(p).equals(url) || p.getBoolean("paused", false)) {
                ++generation;
                p.edit().remove("staged").remove("checked").remove("failed").remove("paused").putString("feed", url).apply();
                permissionRequest.clear();
                long token = generation;
                Context c = a.getApplicationContext();
                new Thread(() -> {
                    synchronized (CHECKS) {
                        synchronized (STATE) {
                            if (token == generation && available(c) == null) clean(c, null);
                        }
                    }
                }, "clear-disabled-update").start();
            }
        }
        if (onSaved != null) onSaved.run();
    }

    public static void configure(Activity a, Runnable onSaved) {
        EditText input = new EditText(a);
        input.setSingleLine();
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI
                | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        input.setHint("https://…/latest.json");
        input.setContentDescription("HTTPS güncelleme adresi");
        input.setText(source(prefs(a)));
        FrameLayout holder = new FrameLayout(a);
        int pad = Math.round(a.getResources().getDisplayMetrics().density * 22);
        holder.setPadding(pad, 0, pad, 0);
        holder.addView(input, -1, -2);
        AlertDialog dialog = new AlertDialog.Builder(a)
                .setTitle("Uygulama güncellemeleri")
                .setMessage("Özel arşiv Tailscale üzerinden çalışır. Başka bir kaynak kullanmak için güvendiğin HTTPS adresini gir. Kaydetmek otomatik güncellemeyi açar.")
                .setView(holder)
                .setPositiveButton("Kaydet", null)
                .setNegativeButton("İptal", null)
                .setNeutralButton("Özel arşiv", (d, which) -> configureFeed(a, UpdateRelease.PRIVATE_FEED, onSaved))
                .create();
        dialog.setOnShowListener(d -> dialog.getButton(DialogInterface.BUTTON_POSITIVE).setOnClickListener(v -> {
            String url = input.getText().toString().trim();
            try {
                if (!url.isEmpty()) UpdateRelease.secure(URI.create(url));
            } catch (IllegalArgumentException e) {
                input.setError("Geçerli bir HTTPS adresi gir.");
                return;
            }
            dialog.dismiss();
            configureFeed(a, url, onSaved);
        }));
        dialog.show();
    }

    /** Resume only an explicit, user-requested installation after Settings. */
    public static void resumed(Activity a) {
        if (permissionRequest.get() != a) return;
        permissionRequest.clear();
        if (a.getPackageManager().canRequestPackageInstalls()) install(a);
    }

    public static void install(Activity a) {
        UpdateRelease ready;
        long token;
        synchronized (STATE) {
            ready = automatic(prefs(a)) ? available(a) : null;
            token = generation;
        }
        if (ready == null) {
            message(a, "Kuruluma hazır güncelleme yok.");
            return;
        }
        if (!a.getPackageManager().canRequestPackageInstalls()) {
            permissionRequest = new WeakReference<>(a);
            try {
                a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + a.getPackageName())));
            } catch (RuntimeException e) {
                permissionRequest.clear();
                message(a, "Android yükleme izni ayarları açılamadı.");
            }
            return;
        }
        if (!stagingSession.compareAndSet(false, true)) return;
        Context c = a.getApplicationContext();
        installerScreen = new WeakReference<>(a);
        new Thread(() -> {
            try {
                submit(c, ready, token);
            } catch (Exception e) {
                message(c, "Güncelleme başlatılamadı. Yeniden dene.");
            } finally {
                stagingSession.set(false);
            }
        }, "install-approved-update").start();
    }

    private static String callbackAction(Context c, int id) {
        return c.getPackageName() + ".INSTALL_RESULT." + id;
    }

    private static void submit(Context c, UpdateRelease release, long token) throws Exception {
        File apk = file(c, release);
        verify(c, apk, release);
        PackageInstaller installer = c.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params =
                new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(c.getPackageName());
        params.setSize(release.size);
        if (Build.VERSION.SDK_INT >= 31) {
            params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_REQUIRED);
        }
        int id = installer.createSession(params);
        boolean committed = false;
        try (PackageInstaller.Session session = installer.openSession(id)) {
            try (FileInputStream input = new FileInputStream(apk);
                 OutputStream output = session.openWrite("base.apk", 0, release.size)) {
                UpdateRelease.transfer(input, output, release, System.nanoTime());
                session.fsync(output);
            }
            // The OS fills in the status and confirmation Intent. API 35+
            // requires a mutable callback. It is explicit and non-exported.
            Intent callback = new Intent(c, InstallResult.class).setAction(callbackAction(c, id))
                    .putExtra(INSTALL_ID, id);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= 31) flags |= PendingIntent.FLAG_MUTABLE;
            PendingIntent result = PendingIntent.getBroadcast(c, id, callback, flags);
            synchronized (STATE) {
                UpdateRelease latest = available(c);
                if (token != generation || latest == null || !release.digest.equals(latest.digest))
                    throw new IOException("Update changed");
                session.commit(result.getIntentSender());
                committed = true;
            }
        } finally {
            if (!committed) abandon(c, id);
        }
    }

    private static void abandon(Context c, int id) {
        try {
            c.getPackageManager().getPackageInstaller().abandonSession(id);
        } catch (RuntimeException ignored) {
            // A failed or completed session may already be gone.
        }
    }

    private static void message(Context c, String text) {
        new Handler(Looper.getMainLooper()).post(() ->
                Toast.makeText(c.getApplicationContext(), text, Toast.LENGTH_LONG).show());
    }

    public static final class InstallResult extends BroadcastReceiver {
        @SuppressWarnings("deprecation")
        private static Intent confirmation(Intent result) {
            if (Build.VERSION.SDK_INT >= 33)
                return result.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class);
            return result.getParcelableExtra(Intent.EXTRA_INTENT);
        }

        @Override public void onReceive(Context c, Intent result) {
            int id = result.getIntExtra(INSTALL_ID, -1);
            if (id < 0 || result.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, id) != id
                    || !callbackAction(c, id).equals(result.getAction())) return;
            int status = result.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent confirm = confirmation(result);
                Activity a = installerScreen.get();
                if (confirm != null && a != null && !a.isFinishing() && !a.isDestroyed() && a.hasWindowFocus()) {
                    try {
                        a.startActivity(confirm);
                        return;
                    } catch (RuntimeException ignored) {
                        // Let the user retry explicitly from the app.
                    }
                }
                abandon(c, id);
                message(c, "Kurulum için uygulamaya dönüp tekrar dene.");
            } else if (status == PackageInstaller.STATUS_SUCCESS) {
                installerScreen.clear();
                message(c, "Satranç Okur güncellendi.");
            } else {
                installerScreen.clear();
                if (status != PackageInstaller.STATUS_FAILURE_ABORTED)
                    message(c, "Android güncellemeyi yükleyemedi.");
            }
        }
    }
}
