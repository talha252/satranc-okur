package app.satrancvs.okur;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.net.URLConnection;
import java.net.URLStreamHandler;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.security.cert.Certificate;
import java.util.Arrays;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;

/** Offline fixtures. Optionally pass the saved Aronian–Keymer explorer JSON and PGN responses. */
public final class MasterLookupTest {
    private static final String FEN = "rnbqkbnr/pp2pppp/8/3p4/3P4/3B4/PPP2PPP/RNBQK1NR b KQkq - 1 4";
    private static final String ID = "lHEtSh6Q";
    private static final String ROW = "{\"id\":\"lHEtSh6Q\",\"white\":{\"name\":\"Aronian, L.\"},"
            + "\"black\":{\"name\":\"Keymer, Vincent\"},\"year\":2022,\"winner\":\"white\"}";
    private static final String PGN = "[Event \"Berlin\"]\n[White \"Aronian, L.\"]\n"
            + "[Black \"Keymer, Vincent\"]\n[LichessId \"lHEtSh6Q\"]\n\n1. e4 c6 2. d4 d5 *\n";
    private static byte[] body;
    private static long size = -1;
    private static int calls, checks, status = 200;
    private static String last;

    private static class Fake extends HttpsURLConnection {
        Fake(URL url) {
            super(url);
            calls++;
            last = url.toString();
        }
        public int getResponseCode() {
            check(!getInstanceFollowRedirects() && getConnectTimeout() > 0 && getReadTimeout() > 0);
            return status;
        }
        public long getContentLengthLong() { return size; }
        public String getHeaderField(String key) { return "Retry-After".equals(key) ? "14" : null; }
        public InputStream getInputStream() { return new ByteArrayInputStream(body); }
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
    private interface Action { void run() throws IOException; }
    private static void reject(Action action) {
        try { action.run(); throw new AssertionError("Invalid request or response accepted"); }
        catch (IOException expected) { checks++; }
    }
    private static void send(String data) { body = data.getBytes(StandardCharsets.UTF_8); }
    private static String lookup() throws IOException { return MasterLookup.lookup(FEN, 2022); }

    private static void checkRecord() throws Exception {
        JSONArray rows = new JSONArray(lookup());
        check(rows.length() == 1);
        JSONObject row = rows.getJSONObject(0);
        check(row.length() == 4 && ID.equals(row.getString("id")) && row.getInt("year") == 2022);
        check(row.getString("white").equals("Aronian, L.") && row.getString("black").equals("Keymer, Vincent"));
        check(last.equals("https://explorer.lichess.org/masters?fen=rnbqkbnr%2Fpp2pppp%2F8%2F3p4%2F"
                + "3P4%2F3B4%2FPPP2PPP%2FRNBQK1NR+b+KQkq+-+1+4&since=2022&until=2022&topGames=15"));
    }

    public static void main(String[] args) throws Exception {
        URL.setURLStreamHandlerFactory(protocol -> new URLStreamHandler() {
            public URLConnection openConnection(URL url) {
                if (!"https".equals(protocol)) throw new AssertionError("Unexpected protocol");
                return new Fake(url);
            }
        });
        for (String fen : new String[]{null, "", FEN + "&x", FEN.replace("8/", "9/"),
                FEN.replace("8/", "44/"), FEN.replace('k', 'p'), FEN.replace("rnbq", "rrrrr"),
                "8/8/8/8/8/8/2K5/3k4 b - - 1 4", FEN.replace("- 1", "- -1"), FEN.replace(" b ", " c ")})
            reject(() -> MasterLookup.lookup(fen, 2022));
        for (int year : new int[]{-1, 0, 1499, 2100}) reject(() -> MasterLookup.lookup(FEN, year));
        for (String id : new String[]{null, "", "../", "aABCDEFG?", "abcd1234x", "abcd12//"})
            reject(() -> MasterLookup.score(id));
        check(calls == 0);
        send("{\"topGames\":[" + String.join(",", Arrays.asList("null", "{}", ROW, ROW,
                ROW.replace(ID,"abcdefgh").replace("2022","2021"), ROW.replace(ID,"../wrong"),
                ROW.replace(ID,"abcdefgh").replace("Keymer", "<x>"),
                ROW.replace(ID,"12345678").replace("Aronian, L.", ""))) + "]}");
        checkRecord();
        send("{\"topGames\":[]}");
        check(lookup().equals("[]"));
        StringBuilder rows = new StringBuilder("{\"topGames\":[");
        for (int i = 10000000; i < 10000018; i++) rows.append(ROW.replace(ID, Integer.toString(i))).append(',');
        send(rows + ROW + "]}");
        check(new JSONArray(lookup()).length() == 15);
        send(PGN.replace("\n", "\r\n"));
        check(MasterLookup.score(ID).equals(PGN));
        check(last.equals("https://explorer.lichess.org/masters/pgn/" + ID));
        for (String bad : new String[]{PGN.replace(ID, "abcd1234"), PGN + "<x>", "error", ""}) {
            send(bad);
            reject(() -> MasterLookup.score(ID));
        }
        for (String bad : new String[]{"{", "{}", "{\"topGames\":[]}junk"}) {
            send(bad);
            reject(MasterLookupTest::lookup);
        }
        body = new byte[]{(byte) 0xff};
        reject(MasterLookupTest::lookup);
        body = new byte[131073];
        reject(MasterLookupTest::lookup);
        reject(() -> MasterLookup.score(ID));
        send(PGN);
        size = 65537;
        reject(() -> MasterLookup.score(ID));
        size = body.length - 1;
        reject(() -> MasterLookup.score(ID));
        size = -1;
        status = 302;
        reject(() -> MasterLookup.score(ID));
        status = 200;
        if (args.length == 2) {
            body = Files.readAllBytes(Paths.get(args[0]));
            checkRecord();
            body = Files.readAllBytes(Paths.get(args[1]));
            check(MasterLookup.score(ID).contains("4. Bd3"));
        }
        status = 429;
        reject(MasterLookupTest::lookup);
        int before = calls;
        status = 200;
        send(PGN);
        reject(() -> MasterLookup.score(ID));
        reject(MasterLookupTest::lookup);
        check(calls == before);
        System.out.println("Master lookup checks passed: " + checks);
    }
}
