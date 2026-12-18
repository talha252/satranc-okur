package app.satrancvs.okur;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.net.URL;
import java.net.URLConnection;
import java.net.URLStreamHandler;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.cert.Certificate;
import java.util.Arrays;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import java.util.zip.ZipOutputStream;
import javax.net.ssl.HttpsURLConnection;

/** Tests use an in-memory HTTPS response. Optional arguments are local PGN Mentor player ZIPs. */
public final class GameArchiveTest {
    private static final String SCORE = "[Event \"Test\"]\n[White \"Sánchez\"]\n[Black \"Smyth\"]\n"
            + "[Result \"1-0\"]\n\n1.e4 e5 2.Nf3 Nc6 1-0\n";
    private static final byte[] DATA = SCORE.getBytes(StandardCharsets.UTF_8);
    private static byte[] response;
    private static long size = -1;
    private static int http = 200, calls, checks;
    private static String last;

    private static final class Fake extends HttpsURLConnection {
        Fake(URL url) {
            super(url);
            last = url.toString();
            calls++;
        }
        public int getResponseCode() {
            check(!getInstanceFollowRedirects() && getConnectTimeout() > 0 && getReadTimeout() > 0);
            return http;
        }
        public long getContentLengthLong() { return size; }
        public InputStream getInputStream() { return new ByteArrayInputStream(response); }
        public void connect() {}
        public void disconnect() {}
        public boolean usingProxy() { return false; }
        public String getCipherSuite() { return null; }
        public Certificate[] getLocalCertificates() { return null; }
        public Certificate[] getServerCertificates() { return null; }
    }

    private static void check(boolean ok) {
        if (!ok) throw new AssertionError("Check " + (checks + 1) + " failed");
        checks++;
    }

    private static byte[] zip(byte[] payload, String... names) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(out)) {
            for (String name : names) {
                zip.putNextEntry(new ZipEntry(name));
                zip.write(payload);
                zip.closeEntry();
            }
        }
        return out.toByteArray();
    }

    private static void reject(File root, byte[] input) throws IOException {
        response = input;
        try {
            GameArchive.fetch(root, "Timman");
            throw new AssertionError("Invalid archive accepted");
        } catch (IOException expected) {
            File stale = GameArchive.cached(root, "Timman");
            check(stale != null && Arrays.equals(DATA, Files.readAllBytes(stale.toPath())));
            check(root.list().length == 1 && !GameArchive.fresh(root, "Timman"));
        }
    }

    private static void fixture(File root) throws IOException {
        for (String key : new String[] {null, "", "..", "../Tom", "a/b", "a.zip", "X\\Y", "%2F", "A?x"}) {
            check(!GameArchive.validKey(key) && GameArchive.cached(root, key) == null);
            try { GameArchive.fetch(root, key); throw new AssertionError("Bad key accepted"); }
            catch (IOException expected) { check(calls == 0); }
        }
        check(GameArchive.cached(root, "Timman") == null);
        response = zip(SCORE.getBytes(Charset.forName("windows-1252")), "Timman.pgn");
        GameArchive.fetch(root, "Timman");
        check(last.equals("https://www.pgnmentor.com/players/Timman.zip"));
        File file = GameArchive.cached(root, "Timman");
        check(Arrays.equals(DATA, Files.readAllBytes(file.toPath())));
        check(GameArchive.fresh(root, "Timman"));
        GameArchive.fetch(root, "Timman");
        check(calls == 1 && file.setLastModified(10000));
        byte[] valid = zip(DATA, "Timman.pgn");
        http = 302;
        reject(root, valid);
        http = 404;
        reject(root, valid);
        http = 200;
        size = valid.length + 1;
        reject(root, valid);
        size = 5000000;
        reject(root, valid);
        size = -1;
        reject(root, new byte[4200000]);
        reject(root, Arrays.copyOf(valid, valid.length - 1));
        byte[] damaged = valid.clone();
        for (int i = 0; i < damaged.length - 17; i++) {
            if (damaged[i] == 'P' && damaged[i+1] == 'K' && damaged[i+2] == 1 && damaged[i+3] == 2) {
                damaged[i+16] ^= 1; // Corrupt the central directory CRC.
                break;
            }
        }
        reject(root, damaged);
        reject(root, zip(DATA, "../other.pgn"));
        reject(root, zip(DATA, "folder/other.pgn"));
        reject(root, zip(DATA, "other.txt"));
        reject(root, zip(DATA, "one.pgn", "two.pgn"));
        reject(root, zip(new byte[13 * 1024 * 1024], "large.pgn"));
        reject(root, zip((SCORE + "<script>").getBytes(StandardCharsets.UTF_8), "bad.pgn"));
        reject(root, zip("Missing data".getBytes(StandardCharsets.UTF_8), "bad.pgn"));
        Thread.currentThread().interrupt();
        try { reject(root, valid); } finally { Thread.interrupted(); }
        // Sparse files exercise the size budget without allocating another 48 MiB.
        for (String prefix : new String[] {"A", "B", "C", "D"}) {
            File other = new File(root, prefix + ".pgn");
            try (RandomAccessFile out = new RandomAccessFile(other, "rw")) {
                out.setLength(12 * 1024 * 1024);
            }
            check(other.setLastModified(100000L * prefix.charAt(0)));
        }
        response = zip(("\ufeff" + SCORE).getBytes(StandardCharsets.UTF_8), "Timman.pgn");
        GameArchive.fetch(root, "Timman");
        check(Arrays.equals(DATA, Files.readAllBytes(file.toPath())));
        check(!new File(root, "A.pgn").exists() && root.list().length == 4);
    }

    public static void main(String[] args) throws Exception {
        URL.setURLStreamHandlerFactory(protocol -> new URLStreamHandler() {
            public URLConnection openConnection(URL url) {
                if (!protocol.equals("https")) throw new AssertionError("Unexpected protocol");
                return new Fake(url);
            }
        });
        File root = Files.createTempDirectory("archive-tests-").toFile();
        try {
            fixture(root);
            for (File f : root.listFiles()) Files.delete(f.toPath());
            for (String path : args) {
                File zip = new File(path);
                String key = zip.getName().replaceFirst("\\.zip$", "");
                response = Files.readAllBytes(zip.toPath());
                size = response.length;
                GameArchive.fetch(root, key);
                File cached = GameArchive.cached(root, key);
                try (ZipFile packed = new ZipFile(zip)) {
                    check(packed.entries().nextElement().getSize() == cached.length());
                }
                check(new String(Files.readAllBytes(cached.toPath()), StandardCharsets.UTF_8).contains("[White \""));
            }
            System.out.println("Game archive checks passed: " + checks + ", real ZIPs: " + args.length);
        } finally {
            for (File f : root.listFiles()) Files.deleteIfExists(f.toPath());
            Files.deleteIfExists(root.toPath());
        }
    }
}
