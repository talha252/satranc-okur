package app.satrancvs.okur;

import android.content.Context;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.*;

/** Fixed, same-origin data endpoints for the reader. Never a general URL proxy. */
final class ArchiveRequests {
    private static final ExecutorService worker = Executors.newFixedThreadPool(2);
    private static final ExecutorService database = Executors.newFixedThreadPool(2);
    private static final Map<String,Job> jobs = new HashMap<>();
    private static final class Job extends FutureTask<Reply> {
        volatile long finished;
        Job(Context app, Uri uri) { super(() -> read(app, uri)); }
        @Override protected void done() { finished = System.nanoTime(); }
        boolean abandoned() {
            return finished != 0 && System.nanoTime() - finished > TimeUnit.SECONDS.toNanos(5);
        }
    }
    private static final class Reply {
        final String type;
        final File file;
        final String text;
        Reply(String type, File file, String text) { this.type = type; this.file = file; this.text = text; }
    }
    private static WebResourceResponse response(int code, String type, InputStream data) {
        String why = code == 200 ? "OK" : code == 202 ? "Accepted" : code == 400 ? "Bad Request" :
                code == 404 ? "Not Found" : code == 429 ? "Too Many Requests" : "Unavailable";
        Map<String,String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        headers.put("X-Content-Type-Options", "nosniff");
        return new WebResourceResponse(type, "UTF-8", code, why, headers, data);
    }
    private static WebResourceResponse empty(int code) {
        return response(code, "text/plain", new ByteArrayInputStream(new byte[0]));
    }
    private static Reply read(Context app, Uri uri) throws Exception {
        String path = uri.getPath();
        if (path.startsWith(OkurDatabase.PREFIX)) {
            return new Reply(path.endsWith("/export.pgn") ? "text/plain" : "application/json", null,
                    OkurDatabase.fetch(uri.getEncodedPath(), uri.getEncodedQuery()));
        }
        if (path.startsWith("/archive-data/players/")) {
            String key = path.substring("/archive-data/players/".length());
            if (!GameArchive.validKey(key)) throw new IOException();
            try (BufferedReader in = new BufferedReader(new InputStreamReader(
                    app.getAssets().open("archive-players.json"), StandardCharsets.UTF_8))) {
                if (!new JSONObject(in.readLine()).has(key)) throw new IOException();
            }
            File dir = new File(app.getCacheDir(), "pgn-mentor");
            try { GameArchive.fetch(dir, key); }
            catch (IOException e) { if (GameArchive.cached(dir, key) == null) throw e; }
            File file = GameArchive.cached(dir, key);
            if (file == null) throw new IOException();
            return new Reply("text/plain", file, null);
        }
        if (path.equals("/archive-data/masters")) {
            String fen = uri.getQueryParameter("fen");
            int year = Integer.parseInt(uri.getQueryParameter("year"));
            return new Reply("application/json", null, MasterLookup.lookup(fen, year));
        }
        if (path.startsWith("/archive-data/score/")) {
            String id = path.substring("/archive-data/score/".length());
            return new Reply("text/plain", null, MasterLookup.score(id));
        }
        throw new IOException();
    }

    static WebResourceResponse handle(Context context, WebResourceRequest request) {
        // Only the packaged JS can send this custom header. Images, links and navigation cannot.
        if (request.isForMainFrame() || !"GET".equals(request.getMethod())) return empty(403);
        boolean permitted = false;
        for (Map.Entry<String,String> entry : request.getRequestHeaders().entrySet())
            if ("X-Okur-Archive".equalsIgnoreCase(entry.getKey()) && "1".equals(entry.getValue()))
                permitted = true;
        Uri uri = request.getUrl();
        String key = uri.toString();
        if (!permitted) return empty(403);
        boolean db = uri.getPath().startsWith(OkurDatabase.PREFIX);
        if (key.length() > (db ? 2200 : 512)) return empty(db ? 400 : 403);
        Context app = context.getApplicationContext();
        Job task;
        synchronized (jobs) {
            // A navigated-away WebView can stop polling without consuming a reply.
            jobs.entrySet().removeIf(e -> e.getValue().abandoned());
            task = jobs.get(key);
            if (task == null) {
                if (jobs.size() >= 10) jobs.entrySet().removeIf(e -> e.getValue().isDone());
                if (jobs.size() >= 10) return empty(503);
                task = new Job(app, uri);
                jobs.put(key, task);
                (db ? database : worker).execute(task);
            }
            if (!task.isDone()) return empty(202);
            jobs.remove(key);
        }
        try {
            Reply result = task.get();
            InputStream stream = result.file == null ?
                    new ByteArrayInputStream(result.text.getBytes(StandardCharsets.UTF_8)) :
                    new FileInputStream(result.file);
            return response(200, result.type, stream);
        } catch (ExecutionException e) {
            Throwable problem = e.getCause();
            return empty(problem instanceof OkurDatabase.Failure
                    ? ((OkurDatabase.Failure)problem).status : 503);
        } catch (Exception e) { return empty(503); }
    }
}
