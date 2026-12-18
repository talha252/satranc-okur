package app.satrancvs.okur;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.json.JSONTokener;

/** Public Lichess opening explorer. Send only a board and year or a selected game ID. */
final class MasterLookup {
    private static final String ROOT = "https://explorer.lichess.org/masters";
    private static final Pattern ID = Pattern.compile("[A-Za-z0-9]{8}");
    private static final Pattern FEN = Pattern.compile("[prnbqkPRNBQK1-8/]+ [wb] "
            + "(?:-|(?=[KQkq])K?Q?k?q?) (?:-|[a-h][36]) [0-9]{1,5} [1-9][0-9]{0,4}");
    private static final Pattern NAME = Pattern.compile("[^\\p{Cc}<>\"\\\\\\ufffd]{1,120}");
    private static final Pattern BAD_PGN = Pattern.compile("[<>\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f\\x7f\\ufffd]");
    private static long cooldown;

    private MasterLookup() {}

    private static boolean validFen(String fen) {
        if (fen == null || fen.length() > 128 || !FEN.matcher(fen).matches()) return false;
        String[] ranks = fen.substring(0, fen.indexOf(' ')).split("/", -1);
        if (ranks.length != 8) return false;
        int whiteKing = -1, blackKing = -1;
        for (int i = 0; i < 8; i++) {
            String rank = ranks[i];
            int file = 0;
            for (int j = 0; j < rank.length(); j++) {
                char c = rank.charAt(j);
                if (c >= '1' && c <= '8') {
                    if (j > 0 && Character.isDigit(rank.charAt(j - 1))) return false;
                    file += c - '0';
                    continue;
                }
                if (c == 'K') {
                    if (whiteKing >= 0) return false;
                    whiteKing = i * 8 + file;
                } else if (c == 'k') {
                    if (blackKing >= 0) return false;
                    blackKing = i * 8 + file;
                } else if ((i == 0 || i == 7) && (c == 'P' || c == 'p')) return false;
                file++;
            }
            if (file != 8) return false;
        }
        return whiteKing >= 0 && blackKing >= 0 && (Math.abs(whiteKing / 8 - blackKing / 8) > 1
                || Math.abs(whiteKing % 8 - blackKing % 8) > 1);
    }

    private static String player(JSONObject side) {
        if (side == null || !(side.opt("name") instanceof String)) return "";
        String name = side.optString("name").trim();
        return NAME.matcher(name).matches() && !name.equals("?") ? name : "";
    }

    static String lookup(String fen, int year) throws IOException {
        if (year < 1500 || year > 2099 || !validFen(fen)) throw new IOException("Invalid position or year");
        String raw = get("?fen=" + URLEncoder.encode(fen, "UTF-8") + "&since=" + year + "&until="
                + year + "&topGames=15", "application/json", 128 * 1024);
        try {
            JSONTokener tokens = new JSONTokener(raw);
            JSONArray top = new JSONObject(tokens).getJSONArray("topGames");
            if (tokens.nextClean() != 0) throw new IOException("Invalid lookup data");
            JSONArray result = new JSONArray();
            Set<String> seen = new HashSet<>();
            for (int i = 0; i < top.length() && result.length() < 15; i++) {
                JSONObject hit = top.optJSONObject(i);
                if (hit == null || !(hit.opt("id") instanceof String)
                        || !Integer.valueOf(year).equals(hit.opt("year"))) continue;
                String id = hit.getString("id");
                String white = player(hit.optJSONObject("white"));
                String black = player(hit.optJSONObject("black"));
                if (!ID.matcher(id).matches() || white.isEmpty() || black.isEmpty() || !seen.add(id)) continue;
                result.put(new JSONObject().put("id", id).put("white", white)
                        .put("black", black).put("year", year));
            }
            return result.toString();
        } catch (JSONException badResponse) {
            throw new IOException("Invalid lookup data", badResponse);
        }
    }

    static String score(String id) throws IOException {
        if (id == null || !ID.matcher(id).matches()) throw new IOException("Invalid game ID");
        String pgn = get("/pgn/" + id, "application/x-chess-pgn", 64 * 1024).replace("\r\n", "\n");
        if (!pgn.startsWith("[Event \"") || !pgn.contains("\n[White \"") || !pgn.contains("\n[Black \"")
                || !pgn.contains("\n[LichessId \"" + id + "\"]") || !pgn.contains("\n\n1.")
                || BAD_PGN.matcher(pgn).find()) throw new IOException("Invalid game score");
        return pgn;
    }

    // Share a single request slot and rate-limit window across both endpoints.
    private static synchronized String get(String suffix, String accept, int limit) throws IOException {
        long start = System.nanoTime();
        if (cooldown != 0 && cooldown - start > 0) throw new IOException("Lichess rate limit");
        if (Thread.currentThread().isInterrupted()) throw new InterruptedIOException();
        HttpsURLConnection connection = (HttpsURLConnection) new URL(ROOT + suffix).openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setConnectTimeout(6000);
            connection.setReadTimeout(8000);
            connection.setRequestProperty("User-Agent", "Satranc-Okur");
            connection.setRequestProperty("Accept-Encoding", "identity");
            connection.setRequestProperty("Accept", accept);
            int code = connection.getResponseCode();
            if (code == 429) {
                int wait = Math.max(60, connection.getHeaderFieldInt("Retry-After", 60));
                cooldown = System.nanoTime() + TimeUnit.SECONDS.toNanos(wait);
                throw new IOException("Lichess rate limit");
            }
            long length = connection.getContentLengthLong();
            if (code != 200 || length > limit) throw new IOException("Lichess data unavailable");
            try (InputStream input = connection.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] block = new byte[8192];
                int count;
                while ((count = input.read(block)) != -1) {
                    if (Thread.currentThread().isInterrupted() || System.nanoTime() - start > TimeUnit.SECONDS.toNanos(18))
                        throw new InterruptedIOException("Lookup stopped");
                    if (out.size() + count > limit) throw new IOException("Lichess response too large");
                    out.write(block, 0, count);
                }
                if (length >= 0 && out.size() != length) throw new IOException("Truncated response");
                return StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(out.toByteArray())).toString();
            }
        } finally {
            connection.disconnect();
        }
    }
}
