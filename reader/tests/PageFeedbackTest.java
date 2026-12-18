package app.satrancvs.okur;

import java.util.Collections;
import java.util.Map;

/** Host tests exercise the request contract without playing sound on the build host. */
public final class PageFeedbackTest {
    private static int count;

    private static void verify(int actual, int expected) {
        count++;
        if (actual != expected) throw new AssertionError("Cue " + count + " returned " + actual);
    }

    public static void main(String[] args) {
        Map<String, String> auth = Collections.singletonMap("X-Okur-Page", "1");
        Map<String, String> lower = Collections.singletonMap("x-okur-page", "1");
        String both = "haptic=1&sound=1";
        verify(PageFeedback.flags(false, auth, "haptic=0&sound=0"), 0);
        verify(PageFeedback.flags(false, auth, "haptic=1&sound=0"), PageFeedback.HAPTIC);
        verify(PageFeedback.flags(false, auth, "haptic=0&sound=1"), PageFeedback.SOUND);
        verify(PageFeedback.flags(false, lower, both), PageFeedback.HAPTIC | PageFeedback.SOUND);
        verify(PageFeedback.flags(true, auth, both), -1);
        verify(PageFeedback.flags(false, null, both), -1);
        verify(PageFeedback.flags(false, Collections.emptyMap(), both), -1);
        verify(PageFeedback.flags(false, Collections.singletonMap("X-Okur-Page", "0"), both), -1);
        verify(PageFeedback.flags(false, Collections.singletonMap("X-Okur-Archive", "1"), both), -1);
        for (String query : new String[]{null, "", "haptic=1", "haptic=1&sound=-1", both + "&sound=1",
                "haptic=1&sound=1&url=https://example.org", "haptic=1&sound=%31"}) {
            verify(PageFeedback.flags(false, auth, query), -1);
        }
        System.out.println(count + " page feedback request checks passed");
    }
}
