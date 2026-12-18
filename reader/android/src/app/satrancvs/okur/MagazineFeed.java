package app.satrancvs.okur;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.util.function.Predicate;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;

/** A snapshot of the last successful deployment that agrees with the live site. */
final class MagazineFeed {
    private static final String REPO = "satrancvs/satrancvs.github.io";
    private static final String DEPLOY = "https://api.github.com/repos/" + REPO
            + "/actions/workflows/deploy.yml/runs?branch=main&status=success&per_page=1";
    private static final String SITEMAP = "https://satrancvs.com/sitemap.xml";
    private static final Pattern IMAGE = Pattern.compile("images/[A-Za-z0-9_-]{1,160}\\.(?i:jpe?g|webp|png|gif)");
    private static final int MIB = 1024 * 1024, MAX_CACHE = 12 * MIB;

    interface Fetch {
        byte[] get(String url, int limit) throws IOException;
    }

    static boolean isImage(String path) {
        return path != null && IMAGE.matcher(path).matches();
    }

    static boolean allowImage(String path) {
        // The public reader uses a postcard in place of the original portrait.
        // Keep the publisher's catalog valid while skipping that download.
        return isImage(path) && !"images/selim-palavan.jpg".equalsIgnoreCase(path);
    }

    static String revision(File directory) {
        JSONObject catalog = cached(new File(directory, "catalog.json"));
        return catalog == null ? "" : catalog.optString("revision");
    }

    private static JSONObject cached(File file) {
        try {
            if (!Files.isRegularFile(file.toPath(), LinkOption.NOFOLLOW_LINKS)
                    || file.length() > MAX_CACHE) return null;
            JSONObject catalog = new JSONObject(text(Files.readAllBytes(file.toPath())));
            if (!catalog.getString("revision").matches("[a-f0-9]{40}-[a-f0-9]{64}")) return null;
            JSONArray articles = catalog.getJSONArray("articles"), images = catalog.getJSONArray("images");
            if (articles.length() == 0 || articles.length() > 256 || images.length() > 512) return null;
            for (int i = 0; i < articles.length(); i++) {
                JSONObject article = articles.getJSONObject(i);
                if (article.getString("id").isEmpty() || article.getString("markdown").isEmpty()) return null;
            }
            for (int i = 0; i < images.length(); i++) if (!isImage(images.getString(i))) return null;
            return catalog;
        } catch (Exception invalid) {
            return null;
        }
    }

    static String refresh(File directory, Predicate<String> bundled) throws Exception {
        long deadline = System.nanoTime() + 90_000_000_000L;
        return refresh(directory, bundled, (url, limit) -> download(url, limit, deadline));
    }

    static synchronized String refresh(File directory, Predicate<String> bundled, Fetch fetch) throws Exception {
        JSONObject run = new JSONObject(text(fetch.get(DEPLOY, MIB))).getJSONArray("workflow_runs").getJSONObject(0);
        String sha = run.getString("head_sha");
        if (!"Deploy".equals(run.getString("name")) || !"completed".equals(run.getString("status"))
                || !"success".equals(run.getString("conclusion")) || !"main".equals(run.getString("head_branch"))
                || !".github/workflows/deploy.yml".equals(run.getString("path"))
                || !REPO.equals(run.getJSONObject("repository").getString("full_name"))
                || !sha.matches("[a-f0-9]{40}")) throw new IOException("Invalid magazine deployment");

        byte[] map = fetch.get(SITEMAP, MIB);
        StringBuilder id = new StringBuilder(sha).append('-');
        for (byte b : MessageDigest.getInstance("SHA-256").digest(map))
            id.append(Integer.toHexString(256 + (b & 255)).substring(1));
        String revision = id.toString();
        String base = "https://raw.githubusercontent.com/" + REPO + "/" + sha + "/";
        File file = new File(directory, "catalog.json");
        JSONObject catalog = cached(file);
        if (catalog == null || !revision.equals(catalog.optString("revision"))) {
            catalog = Publication.collect(text(map), (path, limit) -> {
                if (!path.matches("src/(?:data/articles\\.(?:json|ts)|content/(?:[A-Za-z0-9_-]+/)?[A-Za-z0-9_-]+\\.md)"))
                    throw new IOException("Invalid publication path");
                return text(fetch.get(base + path, limit));
            });
            catalog.put("revision", revision);
            byte[] body = catalog.toString().getBytes(StandardCharsets.UTF_8);
            if (body.length > MAX_CACHE) throw new IOException("Catalog too large");
            Files.createDirectories(directory.toPath());
            replace(file, body);
        }
        // Images are optional. A failed download can be retried even on an unchanged revision.
        images(directory, catalog.getJSONArray("images"), bundled, base, fetch);
        return revision;
    }

    private static void images(File root, JSONArray paths, Predicate<String> bundled, String base, Fetch fetch) {
        File folder = new File(root, "images");
        long deadline = System.nanoTime() + 15_000_000_000L;
        int remaining = 16 * MIB;
        for (int i = 0; i < paths.length() && remaining > 0; i++) {
            if (Thread.currentThread().isInterrupted() || System.nanoTime() >= deadline) break;
            String path = paths.optString(i);
            if (!allowImage(path) || bundled.test(path)) continue;
            File destination = new File(root, path);
            try {
                Files.createDirectories(folder.toPath());
                if (!Files.isDirectory(folder.toPath(), LinkOption.NOFOLLOW_LINKS)) break;
                if (Files.isRegularFile(destination.toPath(), LinkOption.NOFOLLOW_LINKS)
                        && destination.length() > 0) continue;
                byte[] bytes = fetch.get(base + "public/" + path, Math.min(remaining, 4 * MIB));
                remaining -= bytes.length;
                if (raster(bytes)) replace(destination, bytes);
            } catch (IOException ignored) {
                // Leave no partial file for the WebView.
            }
        }
    }

    private static boolean raster(byte[] data) {
        if (data.length < 12) return false;
        String header = new String(data, 0, 12, StandardCharsets.ISO_8859_1);
        return header.startsWith("\u00ff\u00d8\u00ff") || header.startsWith("\u0089PNG\r\n\u001a\n")
                || header.startsWith("GIF87a") || header.startsWith("GIF89a")
                || (header.startsWith("RIFF") && header.endsWith("WEBP"));
    }

    private static void replace(File target, byte[] data) throws IOException {
        File tmp = File.createTempFile("sync-", ".tmp", target.getParentFile());
        try {
            try (FileOutputStream out = new FileOutputStream(tmp)) {
                out.write(data);
                out.getFD().sync();
            }
            Files.move(tmp.toPath(), target.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            tmp.delete();
        }
    }

    private static String text(byte[] bytes) {
        return new String(bytes, StandardCharsets.UTF_8);
    }

    private static byte[] download(String address, int limit, long deadline) throws IOException {
        checkTime(deadline);
        HttpsURLConnection c = (HttpsURLConnection) new URL(address).openConnection();
        try {
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(7000);
            c.setReadTimeout(10000);
            c.setRequestProperty("User-Agent", "Satranc-Okur");
            c.setRequestProperty("Accept-Encoding", "identity");
            if (c.getResponseCode() != 200) throw new IOException("Magazine unavailable");
            long length = c.getContentLengthLong();
            if (length > limit) throw new IOException("Magazine file too large");
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream data = new ByteArrayOutputStream();
                byte[] block = new byte[16384];
                int count;
                while ((count = in.read(block)) != -1) {
                    checkTime(deadline);
                    if (data.size() + count > limit) throw new IOException("Magazine file too large");
                    data.write(block, 0, count);
                }
                if (length >= 0 && length != data.size()) throw new IOException("Truncated magazine file");
                return data.toByteArray();
            }
        } finally {
            c.disconnect();
        }
    }

    private static void checkTime(long deadline) throws InterruptedIOException {
        if (Thread.currentThread().isInterrupted() || System.nanoTime() >= deadline)
            throw new InterruptedIOException("Magazine sync interrupted");
    }
}
