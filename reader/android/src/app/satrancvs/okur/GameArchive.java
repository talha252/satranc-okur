package app.satrancvs.okur;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.InterruptedIOException;
import java.io.OutputStreamWriter;
import java.net.URL;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.StandardCopyOption;
import java.util.Arrays;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import java.util.zip.CRC32;
import java.util.zip.CheckedInputStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import javax.net.ssl.HttpsURLConnection;

/** One explicitly requested PGN Mentor player archive. Only complete UTF-8 PGNs are visible. */
final class GameArchive {
    private static final int MIB = 1024 * 1024;
    private static final int MAX_ZIP = 4 * MIB, MAX_PGN = 12 * MIB, MAX_CACHE = 48 * MIB;
    private static final long TTL = TimeUnit.DAYS.toMillis(7);
    private static final Pattern KEY = Pattern.compile("[A-Za-z]{1,48}");
    private static final Pattern WHITE = Pattern.compile("(?m)^\\[White \"[^\\r\\n\"]+\"\\]");
    private static final Pattern BLACK = Pattern.compile("(?m)^\\[Black \"[^\\r\\n\"]+\"\\]");
    private static final Pattern MOVES = Pattern.compile("(?m)^1\\.\\s*[KQRBNOa-h]");

    private GameArchive() {}

    static boolean validKey(String key) {
        return key != null && KEY.matcher(key).matches();
    }

    // The last good copy is still readable while offline or during a refresh.
    static File cached(File directory, String key) {
        if (!validKey(key) || !Files.isDirectory(directory.toPath(), LinkOption.NOFOLLOW_LINKS))
            return null;
        File file = new File(directory, key + ".pgn");
        if (!Files.isRegularFile(file.toPath(), LinkOption.NOFOLLOW_LINKS)) return null;
        long length = file.length();
        return length > 0 && length <= MAX_PGN ? file : null;
    }

    static boolean fresh(File directory, String key) {
        File current = cached(directory, key);
        if (current == null) return false;
        long age = System.currentTimeMillis() - current.lastModified();
        return age >= 0 && age < TTL;
    }

    // The caller separately checks the bundled player allowlist before starting this worker.
    static synchronized void fetch(File directory, String key) throws IOException {
        if (!validKey(key)) throw new IOException("Invalid archive key");
        if (fresh(directory, key)) return;
        Files.createDirectories(directory.toPath());
        if (!Files.isDirectory(directory.toPath(), LinkOption.NOFOLLOW_LINKS))
            throw new IOException("Invalid cache folder");
        // Only this serialized writer creates these files. Recover from an interrupted process.
        File[] old = directory.listFiles((dir, name) -> name.startsWith("lookup-") && name.endsWith(".tmp"));
        if (old != null) for (File orphan : old) orphan.delete();
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(35);
        File archive = File.createTempFile("lookup-", ".tmp", directory);
        File text = null;
        try {
            download(key, archive, deadline);
            text = File.createTempFile("lookup-", ".tmp", directory);
            unpack(archive, text, deadline);
            checkTime(deadline);
            File target = new File(directory, key + ".pgn");
            makeRoom(directory, target, text.length());
            Files.move(text.toPath(), target.toPath(), StandardCopyOption.ATOMIC_MOVE,
                    StandardCopyOption.REPLACE_EXISTING);
        } finally {
            archive.delete();
            if (text != null) text.delete();
        }
    }

    private static void download(String key, File dest, long deadline) throws IOException {
        checkTime(deadline);
        URL url = new URL("https://www.pgnmentor.com/players/" + key + ".zip");
        HttpsURLConnection connection = (HttpsURLConnection) url.openConnection();
        try {
            connection.setUseCaches(false);
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(7000);
            connection.setReadTimeout(9000);
            connection.setRequestProperty("User-Agent", "Satranc-Okur");
            connection.setRequestProperty("Accept-Encoding", "identity");
            if (connection.getResponseCode() != 200) throw new IOException("Archive unavailable");
            long size = connection.getContentLengthLong();
            if (size == 0 || size > MAX_ZIP) throw new IOException("Invalid ZIP size");
            try (InputStream input = connection.getInputStream();
                 FileOutputStream out = new FileOutputStream(dest)) {
                byte[] block = new byte[16384];
                int count, total = 0;
                while ((count = input.read(block)) != -1) {
                    checkTime(deadline);
                    total += count;
                    if (total > MAX_ZIP) throw new IOException("ZIP too large");
                    out.write(block, 0, count);
                }
                if (size >= 0 && total != size) throw new IOException("Incomplete ZIP");
            }
        } finally {
            connection.disconnect();
        }
    }

    private static void unpack(File archive, File dest, long deadline) throws IOException {
        // ZipFile requires a central directory. Never use an entry name as a filesystem path.
        try (ZipFile zip = new ZipFile(archive)) {
            if (zip.size() != 1) throw new IOException("Expected one PGN");
            ZipEntry entry = zip.entries().nextElement();
            if (!entry.getName().matches("[A-Za-z0-9_-]{1,80}\\.(?i:pgn)")
                    || entry.getSize() <= 0 || entry.getSize() > MAX_PGN
                    || entry.getCompressedSize() > MAX_ZIP)
                throw new IOException("Invalid PGN entry");
            try {
                decode(zip, entry, dest, StandardCharsets.UTF_8, deadline);
            } catch (CharacterCodingException legacy) {
                if (!Charset.isSupported("windows-1252")) throw legacy;
                decode(zip, entry, dest, Charset.forName("windows-1252"), deadline);
            }
        } catch (IllegalArgumentException malformed) {
            throw new IOException("Malformed archive", malformed);
        }
    }

    private static void decode(ZipFile zip, ZipEntry entry, File dest, Charset charset,
                               long deadline) throws IOException {
        CRC32 crc = new CRC32();
        try (InputStream raw = new CheckedInputStream(zip.getInputStream(entry), crc);
             InputStreamReader in = new InputStreamReader(raw, charset.newDecoder());
             FileOutputStream bytes = new FileOutputStream(dest);
             OutputStreamWriter out = new OutputStreamWriter(bytes, StandardCharsets.UTF_8)) {
            StringBuilder prefix = new StringBuilder(4096);
            char[] block = new char[16384];
            int count;
            while ((count = in.read(block)) != -1) {
                checkTime(deadline);
                int start = prefix.length() == 0 && count > 0 && block[0] == '\ufeff' ? 1 : 0;
                for (int i = start; i < count; i++) {
                    char c = block[i];
                    if (c == '<' || c == '>' || c == '\ufffd'
                            || (c < 32 && c != '\n' && c != '\r' && c != '\t'))
                        throw new IOException("Invalid PGN text");
                }
                prefix.append(block, start, Math.min(4096 - prefix.length(), count - start));
                out.write(block, start, count - start);
                out.flush();
                if (bytes.getChannel().position() > MAX_PGN) throw new IOException("PGN too large");
            }
            if (crc.getValue() != entry.getCrc() || !prefix.toString().trim().startsWith("[Event \"")
                    || !WHITE.matcher(prefix).find() || !BLACK.matcher(prefix).find()
                    || !MOVES.matcher(prefix).find()) throw new IOException("Invalid PGN");
            bytes.getFD().sync();
        }
    }

    private static void makeRoom(File directory, File target, long incoming) throws IOException {
        File[] files = directory.listFiles(f -> !f.equals(target)
                && f.getName().matches("[A-Za-z]{1,48}\\.pgn")
                && Files.isRegularFile(f.toPath(), LinkOption.NOFOLLOW_LINKS));
        if (files == null) throw new IOException("Cannot read archive cache");
        for (File f : files) incoming += f.length();
        if (incoming <= MAX_CACHE) return;
        Arrays.sort(files, (a, b) -> Long.compare(a.lastModified(), b.lastModified()));
        for (File f : files) {
            long length = f.length();
            if (f.delete()) incoming -= length;
            if (incoming <= MAX_CACHE) return;
        }
        throw new IOException("Archive cache full");
    }

    private static void checkTime(long deadline) throws InterruptedIOException {
        if (Thread.currentThread().isInterrupted() || System.nanoTime() - deadline >= 0)
            throw new InterruptedIOException("Archive fetch stopped");
    }
}
