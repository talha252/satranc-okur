package app.satrancvs.okur;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import javax.net.ssl.SNIHostName;
import javax.net.ssl.SSLParameters;

/** Exercises the actual query and HTTP codecs offline. No DNS or Tailscale needed. */
public final class OkurDatabaseTest {
    private static final String PREFIX = "/archive-data/db/";
    private static final String OK = "HTTP/1.1 200 OK\r\n";
    private static final String JSON = "Content-Type: application/json; charset=utf-8\r\n";
    private static final String PGN = "content-type: application/x-chess-pgn; charset=UTF-8\r\n";
    private static final String MATCH = "{\"items\":[{\"white\":\"Doğan, Nazmi\"}],\"offset\":0}";
    private static final String SCORE = "[Event \"FIDE-Wch\"]\n[White \"Timman, Jan H\"]\n"
            + "[Black \"Karpov, Anatoly\"]\n[Source \"© Lichess\"]\n\n1. e4 c6 0-1\n";
    private static int checks;
    private static void check(boolean good) {
        if (!good) throw new AssertionError("Check " + (checks + 1));
        checks++;
    }
    private interface Action { void run() throws IOException; }
    private static void reject(Action action, int status) {
        try { action.run(); throw new AssertionError("Accepted invalid input on check " + (checks+1)); }
        catch (OkurDatabase.Failure e) { check(e.status == status); }
        catch (IOException e) { check(status == 503); }
    }
    private static String target(String endpoint, String raw) throws IOException {
        return OkurDatabase.target(PREFIX + endpoint, raw);
    }
    private static String read(String data, boolean export) throws IOException {
        byte[] bytes = data.getBytes(StandardCharsets.UTF_8);
        return OkurDatabase.response(new ByteArrayInputStream(bytes), export);
    }
    private static String framed(String body) {
        return "Content-Length: " + body.getBytes(StandardCharsets.UTF_8).length + "\r\n\r\n" + body;
    }
    private static String chunk(String body) {
        return Integer.toHexString(body.getBytes(StandardCharsets.UTF_8).length) + "\r\n" + body + "\r\n";
    }

    public static void main(String[] args) throws Exception {
        SSLParameters params = OkurDatabase.parameters(new SSLParameters());
        check("HTTPS".equals(params.getEndpointIdentificationAlgorithm()));
        check(params.getServerNames().size() == 1 && params.getServerNames().get(0)
                .equals(new SNIHostName("her-germany.tail64eae1.ts.net")));
        check(target("stats",null).equals("/api/v1/stats"));
        check(target("games/44898",null).equals("/api/v1/games/44898"));
        String match = "player=Timman&opponent=Karpov&event=FIDE-Wch&year=1993&limit=24&offset=0";
        String both = "white=Do%C4%9Fan&black=Alaz&event=Mersin+A%C3%A7%C4%B1k&year=2019&eco=B03";
        for (String endpoint : Arrays.asList("search","export.pgn")) {
            String path = "/api/v1/" + endpoint + "?";
            check(target(endpoint,match).equals(path + match));
            check(target(endpoint,both).equals(path + both));
            check(target(endpoint,"player=&year=2025&offset=50000&limit=100").equals(
                    path + "year=2025&offset=50000&limit=100"));
            check(target(endpoint,"player=Jan%20Timman&event=A%26B%3F").equals(
                    path + "player=Jan+Timman&event=A%26B%3F"));
            for (String query : new String[] {null,"","year=202","year=1499","year=2100","eco=F12",
                    "offset=0&limit=24","year=2020&year=2019","player=A&player=B","player=%00",
                    "player=%ff","opponent=%xyz","player=%0D%0AHost%3Aevil","other=1",
                    "url=https%3A%2F%2Fexample.org","player=+","year=2001&offset=-1",
                    "year=2001&offset=50001","eco=A00&limit=0","eco=A00&limit=101",
                    "eco=A00&limit=199999999","event="+"x".repeat(101),"player="+"a".repeat(2050)})
                reject(() -> target(endpoint,query),400);
        }
        for (String endpoint : new String[]{"../","https://example.org","games/%2e%2e","games/-1",
                "games/0","games/01","games/101.pgn","games/1?bad","games/10000000000","stats/","export"})
            reject(() -> target(endpoint,null),400);
        reject(() -> target("games/99","limit=1"),400);
        reject(() -> target("stats","player=Fischer"),400);
        reject(() -> OkurDatabase.target("/archive-data/masters",null),400);
        check(read(OK+JSON+framed(MATCH),false).equals(MATCH));
        check(read(OK+PGN+framed(SCORE+"\n"+SCORE),true).equals(SCORE+"\n"+SCORE));
        String chunks = "Transfer-Encoding: chunked\r\n\r\n";
        check(read(OK+PGN+chunks+chunk(SCORE)+chunk("\n"+SCORE)+chunk(""),true).equals(SCORE+"\n"+SCORE));
        check(read(OK+JSON+chunks+chunk(MATCH)+chunk(""),false).equals(MATCH));
        for (int status : new int[]{400,404,429,302,303,307,308,502,504,202,401,500}) {
            reject(() -> read("HTTP/1.1 " + status + " Error\r\nLocation: https://example.org\r\n\r\n",true),
                    status == 400 || status == 404 || status == 429 ? status : 503);
        }
        reject(() -> read(OK+JSON+framed(MATCH),true),503);
        reject(() -> read(OK+PGN+framed(SCORE),false),503);
        reject(() -> read(OK+JSON+framed("<html>"),false),503);
        reject(() -> read(OK+PGN+framed("<html>"),true),503);
        for (String data : new String[]{"Content-Length: 10\r\n\r\n{}",
                "Content-Length: 393217\r\n\r\n{}","Content-Length: 900000001\r\n\r\n{}",
                "Content-Encoding: gzip\r\n"+framed("{}"),"Content-Length: 0\r\n"+framed("{}"),
                "Content-Length: 2\r\n"+chunks+chunk("{}")+chunk(""),"Content-Type: application/json\r\n"+framed("{}"),
                chunks+"z\r\n{}\r\n",chunks+"70000\r\n",chunks+chunk("{}"),"\r\n{}",
                "X-Test: "+"b".repeat(4096)+"\r\n"+framed("{}")})
            reject(() -> read(OK+JSON+data,false),503);
        byte[] broken = (OK+JSON+framed("{\"s\":\"x\"}")).getBytes(StandardCharsets.UTF_8);
        broken[broken.length-3] = (byte)0xff;
        reject(() -> OkurDatabase.response(new ByteArrayInputStream(broken), false),503);
        System.out.println("Okur database URL, TLS settings, HTTP framing, PGN and status checks passed: "+checks);
    }
}
