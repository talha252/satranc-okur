package app.satrancvs.okur;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/** Refresh public magazine content only, including after an upgrade from an older build. */
public final class ReaderJob extends JobService {
    private static final int MAGAZINE = 3001, LEGACY_APK = 3002;
    private static final long PERIOD = TimeUnit.HOURS.toMillis(4);
    private static final ExecutorService content = Executors.newSingleThreadExecutor();
    private static volatile boolean checking;
    private static final Handler main = new Handler(Looper.getMainLooper());
    private Future<?> active;

    static File folder(Context c) { return new File(c.getFilesDir(), "magazine"); }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("magazine", Context.MODE_PRIVATE);
    }

    private static boolean due(long last, long period) {
        long elapsed = System.currentTimeMillis() - last;
        return last == 0 || elapsed < 0 || elapsed >= period;
    }

    private static void schedule(Context c) {
        JobScheduler scheduler = c.getSystemService(JobScheduler.class);
        // Persisted package-update jobs can survive an in-place upgrade.
        if (scheduler.getPendingJob(LEGACY_APK) != null) scheduler.cancel(LEGACY_APK);
        JobInfo existing = scheduler.getPendingJob(MAGAZINE);
        if (existing != null && existing.getIntervalMillis() == PERIOD
                && existing.getNetworkType() == JobInfo.NETWORK_TYPE_ANY) return;
        scheduler.schedule(new JobInfo.Builder(MAGAZINE, new ComponentName(c, ReaderJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(PERIOD)
                .setPersisted(true).build());
    }

    static void activate(Context c, boolean manual) {
        Context app = c.getApplicationContext();
        if (!checking) content.execute(() -> {
            try {
                schedule(app);
            } catch (RuntimeException ignored) { /* Foreground sync is still available. */ }
            if (manual || due(prefs(app).getLong("checked", 0), TimeUnit.MINUTES.toMillis(15)))
                refresh(app);
        });
    }

    private static boolean refresh(Context c) {
        checking = true;
        SharedPreferences.Editor change = prefs(c).edit();
        try {
            MagazineFeed.refresh(folder(c), name -> {
                try (InputStream ignored = c.getAssets().open(name)) { return true; }
                catch (IOException missing) { return false; }
            });
            change.putLong("checked", System.currentTimeMillis()).putBoolean("failed", false).apply();
            return true;
        } catch (Exception unavailable) {
            change.putBoolean("failed", true).apply();
            return false;
        } finally {
            checking = false;
        }
    }

    static JSONObject status(Context c) {
        SharedPreferences p = prefs(c);
        try {
            JSONObject magazine = new JSONObject().put("checkedAt", p.getLong("checked", 0))
                    .put("revision", MagazineFeed.revision(folder(c)))
                    .put("state", checking ? "checking" : p.getBoolean("failed", false) ? "error"
                            : p.contains("checked") ? "current" : "bundled");
            JSONObject app = new JSONObject().put("configured", false).put("state", "disabled")
                    .put("checkedAt", 0).put("version", "");
            return new JSONObject().put("magazine", magazine).put("app", app);
        } catch (JSONException impossible) { throw new AssertionError(impossible); }
    }

    @Override public boolean onStartJob(JobParameters params) {
        // Do not retry a job from an older installation, even before the first launch.
        if (params.getJobId() != MAGAZINE) {
            if (params.getJobId() == LEGACY_APK)
                getSystemService(JobScheduler.class).cancel(LEGACY_APK);
            return false;
        }
        Context c = getApplicationContext();
        java.util.concurrent.FutureTask<Boolean> task = new java.util.concurrent.FutureTask<Boolean>(
                () -> refresh(c)) {
            @Override protected void done() {
                main.post(() -> {
                    if (active != this || isCancelled()) return;
                    active = null;
                    boolean ok;
                    try { ok = get(); } catch (Exception e) { ok = false; }
                    jobFinished(params, !ok);
                });
            }
        };
        active = task;
        content.execute(task);
        return true;
    }

    @Override public boolean onStopJob(JobParameters params) {
        if (params.getJobId() != MAGAZINE) return false;
        if (active != null) active.cancel(true);
        active = null;
        return true;
    }
}
