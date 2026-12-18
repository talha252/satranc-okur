package app.satrancvs.okur;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetSocketAddress;
import java.net.Proxy;
import java.net.Socket;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import javax.net.ssl.SNIHostName;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/** Private Tailscale API. The request never chooses an address, host, port or arbitrary URL. */
final class OkurDatabase {
    static final String PREFIX = "/archive-data/db/";
    static final String HOST = "her-germany.tail64eae1.ts.net";
    private static final InetSocketAddress TAIL = new InetSocketAddress("100.115.232.75", 9443);
    private static final ScheduledExecutorService watchdog = Executors.newSingleThreadScheduledExecutor();
    private static final int MAX_BYTES = 384 * 1024;
    private OkurDatabase() {}

    static final class Failure extends IOException {
        final int status;
        Failure(int code) { super("Archive request failed: " + code); status = code; }
    }

    static String target(String path, String raw) throws IOException {
        if (path == null || !path.startsWith(PREFIX)) throw new Failure(400);
        String resource = path.substring(PREFIX.length());
        if (resource.equals("stats") || resource.matches("games/[1-9][0-9]{0,9}")) {
            if (raw != null && !raw.isEmpty()) throw new Failure(400);
            return "/api/v1/" + resource;
        }
        if (!(resource.equals("search") || resource.equals("export.pgn"))
                || raw == null || raw.length() > 2048) throw new Failure(400);
        Set<String> keys = new HashSet<>();
        StringBuilder query = new StringBuilder();
        boolean filter = false;
        for (String pair : raw.split("&", -1)) {
            int eq = pair.indexOf('=');
            if (eq < 1) throw new Failure(400);
            String name = pair.substring(0, eq), value;
            if (!keys.add(name)) throw new Failure(400);
            try { value = URLDecoder.decode(pair.substring(eq + 1), "UTF-8"); }
            catch (IllegalArgumentException e) { throw new Failure(400); }
            if (value.matches("(?s).*\\p{Cc}.*") || value.indexOf('\ufffd') >= 0) throw new Failure(400);
            value = value.trim();
            switch (name) {
                case "player": case "opponent": case "white": case "black": case "event":
                    if (value.isEmpty()) continue;
                    if (value.length() > 100) throw new Failure(400);
                    filter = true;
                    break;
                case "eco": case "year":
                    if (value.isEmpty()) continue;
                    if (!value.matches(name.equals("eco") ? "[A-Ea-e][0-9]{2}" : "(1[5-9]|20)[0-9]{2}"))
                        throw new Failure(400);
                    filter = true;
                    break;
                case "limit": case "offset":
                    if (!value.matches("[0-9]{1,8}")) throw new Failure(400);
                    int number = Integer.parseInt(value);
                    if (name.equals("limit") ? number < 1 || number > 100 : number > 50000)
                        throw new Failure(400);
                    break;
                default: throw new Failure(400);
            }
            if (query.length() > 0) query.append('&');
            query.append(name).append('=').append(URLEncoder.encode(value, "UTF-8"));
        }
        if (!filter || query.length() > 2048) throw new Failure(400);
        return "/api/v1/" + resource + "?" + query;
    }

    static SSLParameters parameters(SSLParameters defaults) {
        defaults.setServerNames(Collections.singletonList(new SNIHostName(HOST)));
        defaults.setEndpointIdentificationAlgorithm("HTTPS");
        return defaults;
    }

    static String fetch(String path, String query) throws IOException {
        String target = target(path, query);
        boolean export = path.equals(PREFIX + "export.pgn");
        String accept = export ? "application/x-chess-pgn" : "application/json";
        // Resolve to the tailnet address even when public DNS routes this name to Funnel.
        // The default platform trust store still verifies the DNS name, including SNI.
        try (Socket tcp = new Socket(Proxy.NO_PROXY)) {
            ScheduledFuture<?> timer = watchdog.schedule(() -> {
                try { tcp.close(); } catch (IOException ignored) {}
            }, 10, TimeUnit.SECONDS);
            try {
                tcp.connect(TAIL, 3200);
                tcp.setSoTimeout(5000);
                SSLSocketFactory factory = (SSLSocketFactory)SSLSocketFactory.getDefault();
                try (SSLSocket tls = (SSLSocket)factory.createSocket(tcp, HOST, TAIL.getPort(), true)) {
                    tls.setSoTimeout(5000);
                    tls.setSSLParameters(parameters(tls.getSSLParameters()));
                    tls.startHandshake();
                    String request = "GET " + target + " HTTP/1.1\r\nHost: " + HOST + ":" + TAIL.getPort()
                            + "\r\nUser-Agent: Satranc-Okur\r\nAccept: " + accept
                            + "\r\nAccept-Encoding: identity\r\nConnection: close\r\n\r\n";
                    tls.getOutputStream().write(request.getBytes(StandardCharsets.US_ASCII));
                    tls.getOutputStream().flush();
                    return response(new BufferedInputStream(tls.getInputStream()), export);
                }
            } finally { timer.cancel(false); }
        }
    }

    // A single HTTP/1.1 response from the fixed reverse proxy, with no redirects or cookies.
    static String response(InputStream in, boolean export) throws IOException {
        String status = line(in);
        if (!status.matches("HTTP/1\\.[01] [1-5][0-9]{2}( .*)?")) throw new Failure(503);
        int code = Integer.parseInt(status.substring(9, 12));
        if (code != 200) throw new Failure(code == 400 || code == 404 || code == 429 ? code : 503);
        int length = -1, size = 0;
        boolean chunked = false;
        String type = null;
        for (String header; !(header = line(in)).isEmpty();) {
            if ((size += header.length() + 2) > 16384) throw new Failure(503);
            int i = header.indexOf(':');
            if (i < 1) throw new Failure(503);
            String value = header.substring(i + 1).trim().toLowerCase(Locale.ROOT);
            switch (header.substring(0, i).toLowerCase(Locale.ROOT)) {
                case "content-type":
                    if (type != null) throw new Failure(503);
                    type = value;
                    break;
                case "content-encoding":
                    if (!value.equals("identity")) throw new Failure(503);
                    break;
                case "content-length":
                    if (length >= 0 || !value.matches("[0-9]{1,8}")) throw new Failure(503);
                    length = Integer.parseInt(value);
                    break;
                case "transfer-encoding":
                    if (chunked || !value.equals("chunked")) throw new Failure(503);
                    chunked = true;
                    break;
            }
        }
        String mime = export ? "application/x-chess-pgn" : "application/json";
        if (type == null || !type.matches(mime + "(?:;\\s*charset=utf-8)?") || chunked == (length >= 0))
            throw new Failure(503);
        ByteArrayOutputStream data = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        if (!chunked) copy(in, data, length, buf);
        else {
            for (int i = 0; ; i++) {
                String hex = line(in);
                if (i > 4096 || !hex.matches("[0-9a-fA-F]{1,6}")) throw new Failure(503);
                int n = Integer.parseInt(hex, 16);
                copy(in, data, n, buf);
                if (!line(in).isEmpty()) throw new Failure(503);
                if (n == 0) break;
            }
        }
        String text = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(data.toByteArray())).toString();
        if (export ? !text.startsWith("[Event \"") : !(text.startsWith("{") && text.trim().endsWith("}")))
            throw new Failure(503);
        return text;
    }

    private static void copy(InputStream in, ByteArrayOutputStream out, int bytes, byte[] buf) throws IOException {
        if (bytes > MAX_BYTES - out.size()) throw new Failure(503);
        while (bytes > 0) {
            int n = in.read(buf, 0, Math.min(bytes, buf.length));
            if (n < 0) throw new EOFException();
            out.write(buf, 0, n);
            bytes -= n;
        }
    }

    private static String line(InputStream in) throws IOException {
        StringBuilder s = new StringBuilder();
        while (s.length() < 4096) {
            int b = in.read();
            if (b == '\r' && in.read() == '\n') return s.toString();
            if (b < 32 && b != '\t') throw new Failure(503);
            s.append((char)b);
        }
        throw new Failure(503);
    }
}
