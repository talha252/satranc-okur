package app.satrancvs.okur;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/** The two schedules and their network constraints are intentionally independent. */
public final class ReaderJob extends JobService {
    private static final int MAGAZINE = 3001, APK = 3002;
    private static final long UPDATES = TimeUnit.HOURS.toMillis(4);
    private static final ExecutorService content = Executors.newSingleThreadExecutor();
    private static final ExecutorService packages = Executors.newSingleThreadExecutor();
    private static volatile boolean checking;
    private static final Handler main = new Handler(Looper.getMainLooper());
    private final Map<Integer, Future<?>> tasks = new HashMap<>();

    static File folder(Context c) { return new File(c.getFilesDir(), "magazine"); }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("magazine", Context.MODE_PRIVATE);
    }

    private static boolean due(long last, long period) {
        long elapsed = System.currentTimeMillis() - last;
        return last == 0 || elapsed < 0 || elapsed >= period;
    }

    private static void schedule(Context c, int id, int network, long period) {
        JobScheduler scheduler = c.getSystemService(JobScheduler.class);
        JobInfo existing = scheduler.getPendingJob(id);
        if (existing != null && existing.getIntervalMillis() == period
                && existing.getNetworkType() == network) return;
        scheduler.schedule(new JobInfo.Builder(id, new ComponentName(c, ReaderJob.class))
                .setRequiredNetworkType(network).setPeriodic(period).setPersisted(true).build());
    }

    // A disabled update channel creates no periodic APK job and makes no requests.
    static void activate(Context c, boolean manual) {
        Context app = c.getApplicationContext();
        if (!checking) content.execute(() -> {
            try {
                schedule(app, MAGAZINE, JobInfo.NETWORK_TYPE_ANY, TimeUnit.HOURS.toMillis(4));
            } catch (RuntimeException ignored) { /* Foreground sync is still available. */ }
            if (manual || due(prefs(app).getLong("checked", 0), TimeUnit.MINUTES.toMillis(15)))
                refresh(app);
        });
        packages.execute(() -> {
            JSONObject state = Updates.status(app);
            if (!state.optBoolean("configured")) {
                app.getSystemService(JobScheduler.class).cancel(APK);
                return;
            }
            boolean unmetered = state.optBoolean("unmetered", true);
            try {
                schedule(app, APK, unmetered ? JobInfo.NETWORK_TYPE_UNMETERED
                        : JobInfo.NETWORK_TYPE_ANY, UPDATES);
            } catch (RuntimeException ignored) { /* Check on subsequent resumes. */ }
            ConnectivityManager cm = app.getSystemService(ConnectivityManager.class);
            long delay = state.optBoolean("lastCheckFailed") ? TimeUnit.MINUTES.toMillis(15) : UPDATES;
            if (manual || (due(state.optLong("checkedAt"), delay)
                    && cm.getActiveNetwork() != null && (!unmetered || !cm.isActiveNetworkMetered()))) Updates.check(app);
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
            return new JSONObject().put("magazine", magazine).put("app", Updates.status(c));
        } catch (JSONException impossible) { throw new AssertionError(impossible); }
    }

    @Override public boolean onStartJob(JobParameters params) {
        int id = params.getJobId();
        ExecutorService worker = id == MAGAZINE ? content : packages;
        Context c = getApplicationContext();
        java.util.concurrent.FutureTask<Boolean> task = new java.util.concurrent.FutureTask<Boolean>(
                () -> id == MAGAZINE ? refresh(c) : Updates.check(c)) {
            @Override protected void done() {
                main.post(() -> {
                    if (tasks.get(id) != this || isCancelled()) return;
                    tasks.remove(id);
                    boolean ok;
                    try { ok = get(); } catch (Exception e) { ok = false; }
                    jobFinished(params, !ok);
                });
            }
        };
        tasks.put(id, task);
        worker.execute(task);
        return true;
    }

    @Override public boolean onStopJob(JobParameters params) {
        Future<?> task = tasks.remove(params.getJobId());
        if (task != null) task.cancel(true);
        return true;
    }
}
