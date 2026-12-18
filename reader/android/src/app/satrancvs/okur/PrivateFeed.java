package app.satrancvs.okur;

import java.io.BufferedInputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Proxy;
import java.net.Socket;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Locale;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import javax.net.ssl.SNIHostName;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/** The private feed shares a DNS name with a public gateway. Always use its
 * tailnet route, while authenticating the named HTTPS service normally. */
final class PrivateFeed {
    static final URI manifest = URI.create(UpdateRelease.PRIVATE_FEED);
    private static final String HOST = manifest.getHost();
    private static final InetSocketAddress TAIL = new InetSocketAddress("100.115.232.75", manifest.getPort());
    private static final ScheduledExecutorService watchdog = Executors.newSingleThreadScheduledExecutor(task -> {
        Thread t = new Thread(task, "okur-update-timeout");
        t.setDaemon(true);
        return t;
    });

    private PrivateFeed() {}

    static boolean handles(URI uri) {
        return HOST.equalsIgnoreCase(uri.getHost()) && manifest.getPort() == uri.getPort();
    }

    static String apkName(long code) { return "Satranc-Okur-" + code + ".apk"; }

    static String path(URI address, UpdateRelease release) throws IOException {
        URI expected = release == null ? manifest : manifest.resolve(apkName(release.code));
        if (!expected.equals(address)) throw new IOException("Unexpected private update URL");
        return expected.getRawPath();
    }

    static SSLParameters parameters(SSLParameters defaults) {
        defaults.setServerNames(Collections.singletonList(new SNIHostName(HOST)));
        defaults.setEndpointIdentificationAlgorithm("HTTPS");
        return defaults;
    }

    static void get(URI address, OutputStream out, UpdateRelease release, long start) throws IOException {
        String path = path(address, release);
        try (Socket tcp = new Socket(Proxy.NO_PROXY)) {
            ScheduledFuture<?> timeout = watchdog.schedule(() -> {
                try { tcp.close(); } catch (IOException ignored) {}
            }, release == null ? 20 : 120, TimeUnit.SECONDS);
            try {
                tcp.connect(TAIL, 6000);
                tcp.setSoTimeout(15000);
                SSLSocketFactory factory = (SSLSocketFactory)SSLSocketFactory.getDefault();
                try (SSLSocket tls = (SSLSocket)factory.createSocket(tcp, HOST, TAIL.getPort(), true)) {
                    tls.setSoTimeout(15000);
                    tls.setSSLParameters(parameters(tls.getSSLParameters()));
                    tls.startHandshake();
                    String request = "GET " + path + " HTTP/1.1\r\nHost: " + HOST + ":" + TAIL.getPort()
                        + "\r\nUser-Agent: Satranc-Okur\r\nCache-Control: no-cache"
                        + "\r\nAccept-Encoding: identity\r\nConnection: close\r\n\r\n";
                    tls.getOutputStream().write(request.getBytes(StandardCharsets.US_ASCII));
                    tls.getOutputStream().flush();
                    response(new BufferedInputStream(tls.getInputStream(), 32768), out, release, start);
                }
            } finally { timeout.cancel(false); }
        }
    }

    // No redirects, cookies, compression or partial responses. Stream into the
    // same size / digest checker used by the custom HTTPS update channels.
    static void response(InputStream in, OutputStream out, UpdateRelease release, long start) throws IOException {
        if (!line(in).matches("HTTP/1\\.[01] 200( .*)?")) throw new IOException("Unexpected update response");
        int total = 0, length = -1;
        boolean chunked = false;
        for (String header; !(header = line(in)).isEmpty();) {
            int colon = header.indexOf(':');
            if ((total += header.length() + 2) > 16384 || colon < 1 || header.charAt(colon - 1) <= 32)
                throw new IOException("Invalid response headers");
            String value = header.substring(colon + 1).trim().toLowerCase(Locale.ROOT);
            switch (header.substring(0, colon).toLowerCase(Locale.ROOT)) {
                case "content-encoding":
                    if (!value.equals("identity")) throw new IOException("Unexpected encoding");
                    break;
                case "content-length":
                    if (length >= 0 || !value.matches("[0-9]{1,8}")) throw new IOException("Invalid size");
                    length = Integer.parseInt(value);
                    break;
                case "transfer-encoding":
                    if (chunked || !value.equals("chunked")) throw new IOException("Unexpected framing");
                    chunked = true;
                    break;
                case "content-range":
                    throw new IOException("Partial response");
            }
        }
        if (chunked == (length >= 0)) throw new IOException("Invalid HTTP framing");
        long limit = release == null ? UpdateRelease.MAX_JSON : release.size;
        if (!chunked && (length > limit || (release != null && length != limit)))
            throw new IOException("Invalid update size");
        UpdateRelease.transfer(new Body(in, length, limit), out, release, start);
    }

    private static String line(InputStream in) throws IOException {
        StringBuilder text = new StringBuilder();
        while (text.length() < 4096) {
            int b = in.read();
            if (b == '\r' && in.read() == '\n') return text.toString();
            if (b < 32 && b != '\t') throw new IOException("Malformed response");
            text.append((char)b);
        }
        throw new IOException("HTTP line too long");
    }

    /** Length-limited or chunked HTTP/1.1 payload without buffering a full APK. */
    private static final class Body extends InputStream {
        private final InputStream in;
        private boolean chunked;
        private int remaining, chunks;
        private long limit;

        Body(InputStream in, int length, long limit) {
            this.in = in;
            this.chunked = length < 0;
            this.remaining = Math.max(0, length);
            this.limit = limit;
        }

        @Override public int read() throws IOException {
            byte[] b = new byte[1];
            return read(b, 0, 1) == -1 ? -1 : (b[0] & 255);
        }

        @Override public int read(byte[] b, int off, int len) throws IOException {
            if (len == 0) return 0;
            if (remaining == 0 && chunked) {
                if (chunks > 0 && !line(in).isEmpty()) throw new IOException("Missing chunk separator");
                String hex = line(in);
                if (++chunks > 65536 || !hex.matches("[a-fA-F0-9]{1,7}")) throw new IOException("Invalid chunk");
                remaining = Integer.parseInt(hex, 16);
                if (remaining > limit) throw new IOException("Oversized chunk");
                limit -= remaining;
                if (remaining == 0) {
                    if (!line(in).isEmpty()) throw new IOException("Unexpected trailer");
                    chunked = false;
                }
            }
            if (remaining == 0) return -1;
            int n = in.read(b, off, Math.min(remaining, len));
            if (n < 0) throw new EOFException("Incomplete update");
            remaining -= n;
            return n;
        }
    }
}
