package app.satrancvs.okur;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.SoundPool;
import android.os.Build;
import android.os.SystemClock;
import android.view.HapticFeedbackConstants;
import android.view.View;

import java.util.Map;

/** Optional cues on a committed turn. No audio focus, vibration permission or JS bridge. */
final class PageFeedback {
    static final int HAPTIC = 1, SOUND = 2;
    private SoundPool pool;
    private int sample;
    private boolean ready;
    private long last;
    private int turn;

    // MainActivity first checks the local origin and GET method. Requiring a custom
    // header also prevents page links, images and prefetches from triggering a cue.
    static int flags(boolean mainFrame, Map<String, String> headers, String query) {
        if (mainFrame || headers == null || query == null) return -1;
        for (Map.Entry<String, String> entry : headers.entrySet()) {
            if (!"X-Okur-Page".equalsIgnoreCase(entry.getKey()) || !"1".equals(entry.getValue())) continue;
            switch (query) {
                case "haptic=0&sound=0": return 0;
                case "haptic=1&sound=0": return HAPTIC;
                case "haptic=0&sound=1": return SOUND;
                case "haptic=1&sound=1": return HAPTIC | SOUND;
                default: return -1;
            }
        }
        return -1;
    }

    PageFeedback(Context context, int rawSound) {
        try {
            AudioAttributes effects = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
            pool = new SoundPool.Builder().setMaxStreams(1).setAudioAttributes(effects).build();
            pool.setOnLoadCompleteListener((p, id, status) -> {
                if (pool == p && sample == id) ready = status == 0;
            });
            sample = pool.load(context, rawSound, 1);
        } catch (RuntimeException unavailable) {
            release();
        }
    }

    void play(View reader, int flags) {
        if (flags <= 0 || !reader.hasWindowFocus() || !reader.isShown()) return;
        long now = SystemClock.uptimeMillis();
        if (last != 0 && now - last < 100) return;
        last = now;
        if ((flags & HAPTIC) != 0) {
            // Do not override either the view or Android's haptic preferences.
            reader.performHapticFeedback(Build.VERSION.SDK_INT >= 34
                    ? HapticFeedbackConstants.SEGMENT_TICK : HapticFeedbackConstants.CLOCK_TICK);
        }
        if (ready && (flags & SOUND) != 0) {
            AudioManager manager = reader.getContext().getSystemService(AudioManager.class);
            if (manager == null || manager.getRingerMode() != AudioManager.RINGER_MODE_NORMAL) return;
            float rate = 0.97f + 0.015f * ((turn++ * 3) % 5);
            pool.play(sample, 0.72f, 0.72f, 1, 0, rate);
        }
    }

    void release() {
        ready = false;
        if (pool != null) {
            pool.setOnLoadCompleteListener(null);
            pool.release();
            pool = null;
        }
    }
}
