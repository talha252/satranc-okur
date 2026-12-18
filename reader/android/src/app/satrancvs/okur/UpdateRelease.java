package app.satrancvs.okur;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.io.OutputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;
import javax.net.ssl.HttpsURLConnection;

/** Data only. A matching feed or digest never replaces APK signature verification. */
final class UpdateRelease {
    static final String PRIVATE_FEED = "https://her-germany.tail64eae1.ts.net:9445/latest.json";
    static final int MAX_APK = 64 * 1024 * 1024;
    static final int MAX_JSON = 32 * 1024;
    final String version;
    final long code, size;
    final String digest;
    final URI apk;

    UpdateRelease(String appId, URI feed, Object packageName, Object versionCode, Object versionName,
                  Object url, Object sha256, Object bytes) {
        require(appId.equals(packageName));
        code = integer(versionCode);
        size = integer(bytes);
        require(code > 0 && size > 0 && size <= MAX_APK);
        version = string(versionName);
        require(version.matches("[a-zA-Z0-9][a-zA-Z0-9_.+-]{0,63}"));
        digest = string(sha256).toLowerCase(Locale.ROOT);
        require(digest.matches("[0-9a-f]{64}"));
        String location = string(url);
        require(!location.isEmpty());
        apk = secure(feed.resolve(location));
        if (PrivateFeed.handles(feed)) {
            String name = PrivateFeed.apkName(code);
            require(PrivateFeed.manifest.equals(feed) && (location.equals(name)
                    || location.equals("/" + name) || location.equals(feed.resolve(name).toString())));
        }
    }

    private static String string(Object value) {
        require(value instanceof String);
        return (String) value;
    }

    private static long integer(Object value) {
        require(value instanceof Integer || value instanceof Long);
        return ((Number) value).longValue();
    }

    private static void require(boolean valid) {
        if (!valid) throw new IllegalArgumentException("Invalid update metadata");
    }

    static URI secure(URI uri) {
        require("https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null
                && uri.getRawUserInfo() == null && uri.getRawFragment() == null
                && uri.getPort() != 0 && uri.getPort() <= 65535 && uri.toString().length() <= 4096);
        return uri;
    }

    static String manifest(URI feed) throws IOException {
        ByteArrayOutputStream data = new ByteArrayOutputStream();
        get(feed, data, null);
        return new String(data.toByteArray(), StandardCharsets.UTF_8);
    }

    void download(File dest) throws IOException {
        try (FileOutputStream file = new FileOutputStream(dest)) {
            get(apk, file, this);
            file.getFD().sync();
        }
    }

    private static void get(URI address, OutputStream out, UpdateRelease release) throws IOException {
        long start = System.nanoTime();
        for (int hop = 0; hop <= 4; hop++) {
            if (PrivateFeed.handles(address)) {
                PrivateFeed.get(secure(address), out, release, start);
                return;
            }
            HttpsURLConnection c = (HttpsURLConnection) secure(address).toURL().openConnection();
            try {
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(10000);
                c.setReadTimeout(15000);
                c.setUseCaches(false);
                c.setRequestProperty("Accept-Encoding", "identity");
                c.setRequestProperty("Cache-Control", "no-cache");
                int status = c.getResponseCode();
                if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
                    String next = c.getHeaderField("Location");
                    if (next == null) throw new IOException("Missing redirect");
                    address = secure(address.resolve(next));
                    continue;
                }
                if (status != 200) throw new IOException("Update request failed");
                long length = c.getContentLengthLong();
                if (length > (release == null ? MAX_JSON : release.size))
                    throw new IOException("Oversized update response");
                try (InputStream in = c.getInputStream()) {
                    transfer(in, out, release, start);
                }
                return;
            } finally {
                c.disconnect();
            }
        }
        throw new IOException("Too many redirects");
    }

    // Verify again while writing to the Android install session. Discard the
    // entire uncommitted session if any byte changed after staging.
    static void transfer(InputStream in, OutputStream out, UpdateRelease release, long start)
            throws IOException {
        MessageDigest sha;
        try {
            sha = MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException e) {
            throw new AssertionError(e);
        }
        long count = 0;
        byte[] block = new byte[32768];
        int n;
        while ((n = in.read(block)) != -1) {
            if (Thread.currentThread().isInterrupted() || System.nanoTime() - start > 120_000_000_000L)
                throw new InterruptedIOException("Update interrupted");
            count += n;
            if (count > (release == null ? MAX_JSON : release.size))
                throw new IOException("Oversized response");
            if (release != null) sha.update(block, 0, n);
            if (out != null) out.write(block, 0, n);
        }
        if (release != null) {
            StringBuilder hex = new StringBuilder(64);
            for (byte b : sha.digest()) hex.append(Integer.toHexString(256 + (b & 255)).substring(1));
            if (count != release.size || !release.digest.contentEquals(hex)) {
                throw new IOException("Wrong update size or digest");
            }
        }
    }
}
