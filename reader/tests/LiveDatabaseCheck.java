package app.satrancvs.okur;

/** Optional read-only smoke check. Run on a machine with access to the private archive. */
public final class LiveDatabaseCheck {
    private static String get(String endpoint, String query, String... required) throws Exception {
        String body = OkurDatabase.fetch(OkurDatabase.PREFIX + endpoint, query);
        for (String marker : required) {
            if (!body.contains(marker)) throw new AssertionError("Unexpected response from " + endpoint);
        }
        System.out.println(endpoint + " OK (" + body.length() + " chars)");
        return body;
    }
    public static void main(String[] args) {
        try {
            get("stats", null, "\"count\":", "\"sources\":");
            String list = get("search", "player=Karpov&opponent=Timman&event=FIDE-Wch&year=1993&limit=24&offset=0",
                    "\"items\":", "Timman", "Karpov", "FIDE-Wch");
            java.util.regex.Matcher ids = java.util.regex.Pattern.compile("\"id\":([0-9]+)").matcher(list);
            if (!ids.find()) throw new AssertionError("Missing game ID");
            get("games/" + ids.group(1), null, "\"pgn\":", "FIDE-Wch", "Karpov", "Timman", "1993");
            get("export.pgn", "player=Soraas&opponent=Kvisla&year=2006&limit=24",
                    "[SourceURL ", "Bxf6", "Qh7#", "2006.07.02");
            try {
                get("export.pgn", "player=NoSuchOkurPlayer&year=1799&limit=1");
                throw new AssertionError("Expected a missing score");
            } catch (OkurDatabase.Failure e) {
                if (e.status != 404) throw e;
                System.out.println("Empty result OK (404)");
            }
        } catch (Throwable t) {
            t.printStackTrace();
            System.exit(1);
        }
        System.exit(0); // End this standalone process, including its native request watchdog.
    }
}
