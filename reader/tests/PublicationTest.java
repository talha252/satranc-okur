package app.satrancvs.okur;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/** CLI test. Optional workspace argument enables the original Git and sitemap fixture. */
public final class PublicationTest {
    private static final String DATA = "src/data/articles.json";
    private static final String LOADER = "src/data/articles.ts";
    private static final String PATH = "src/content/one.md";
    private static final String TS = "import one from '@/content/one.md?raw';\n"
            + "const CHUNKS: Record<string, string[]> = {\n  'a-1': splitArticle(one).chunks,\n};";
    private static final String MARKDOWN = "İlk yazı ![a](images/one.jpg \"test\")"
            + "\n![b](/images/one.jpg)\n<video data-poster=\"/images/Two.png\">"
            + "\n![x](images/../x.png) ![x](https://example.org/images/x.jpg)"
            + "\n![x](//example.org/images/y.jpg) ![x](images/z.svg) ![x](images/x.jpg/../a)";
    private static int failuresChecked;

    private static final class Fixture implements Publication.Source {
        final Set<String> requests = new HashSet<>();
        final Map<String, String> overrides = new HashMap<>();
        Path site;
        @Override public String get(String path, int limit) throws Exception {
            check(path.startsWith("src/") && !path.contains("..") && limit > 0 && limit <= 2 * 1024 * 1024);
            requests.add(path);
            if (overrides.containsKey(path)) return overrides.get(path);
            if (site == null) throw new IOException("Missing source " + path);
            // Read the publisher's snapshot without any pending local website edits.
            Process git = new ProcessBuilder("git", "-C", site.toString(), "show", "HEAD:" + path).start();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (InputStream in = git.getInputStream()) {
                byte[] buffer = new byte[8192];
                int n;
                while ((n = in.read(buffer)) >= 0) out.write(buffer, 0, n);
            }
            check(git.waitFor() == 0 && out.size() <= limit);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private static void check(boolean ok) {
        if (!ok) throw new AssertionError("Unexpected publication result");
    }

    private static String location(String slug) {
        return "<url><loc>https://satrancvs.com/" + slug + "/</loc></url>";
    }

    private static JSONObject row(String id) throws Exception {
        return new JSONObject().put("id", id).put("slug", id).put("title", "Yazı")
                .put("author", "Editör").put("body", new JSONArray().put("Bir").put("İki"));
    }

    private static void rejects(String xml, Fixture src) throws Exception {
        try {
            Publication.collect(xml, src);
        } catch (Exception expected) {
            failuresChecked++;
            return;
        }
        throw new AssertionError("Accepted inconsistent source");
    }

    private static void simulated() throws Exception {
        Fixture src = new Fixture();
        String xml = "<urlset>" + location("a-1") + location("second") + "</urlset>";
        JSONObject first = row("a-1").put("thumb", "images/thumb.webp");
        JSONObject second = row("second").put("issue", 2).put("date", "2027")
                .put("translator", "Çevirmen").put("cats", new JSONArray().put("Köşe"))
                .put("thumb", "../images/bad.jpg");
        JSONArray rows = new JSONArray().put(second).put(row("hidden").put("unlisted", true))
                .put(first).put(row("draft").put("draft", true));
        src.overrides.put(DATA, rows.toString());
        src.overrides.put(LOADER, TS);
        src.overrides.put(PATH, MARKDOWN);
        JSONObject result = Publication.collect(xml, src);
        JSONArray articles = result.getJSONArray("articles");
        check(articles.length() == 2);
        JSONObject a = articles.getJSONObject(0), b = articles.getJSONObject(1);
        check(a.getString("id").equals("second") && a.getInt("issue") == 2 && !a.has("thumb"));
        check(a.getString("markdown").equals("Bir\n\nİki") && a.getString("translator").equals("Çevirmen"));
        check(a.getJSONArray("cats").getString(0).equals("Köşe") && a.getString("date").equals("2027"));
        check(b.getString("markdown").equals(MARKDOWN) && b.getInt("issue") == 1 && !b.has("body"));
        check(src.requests.equals(new HashSet<>(Arrays.asList(DATA, LOADER, PATH))));
        JSONArray images = result.getJSONArray("images");
        check(images.length() == 3 && images.getString(0).equals("images/thumb.webp")
                && images.getString(1).equals("images/one.jpg") && images.getString(2).equals("images/Two.png"));

        // A stale or erroneous sitemap cannot override either privacy flag.
        String stale = xml.replace("</urlset>", location("draft") + location("hidden") + "</urlset>");
        check(Publication.collect(stale, src).getJSONArray("articles").length() == 2);
        src.overrides.put(PATH, "Yeni metin");
        check(Publication.collect(xml, src).getJSONArray("articles").getJSONObject(1)
                .getString("markdown").equals("Yeni metin"));
        rejects(xml.replace(location("second"), ""), src);
        rejects(xml.replace("</urlset>", location("missing") + "</urlset>"), src);
        rejects(xml.replace("</urlset>", ""), src);
        rejects(xml.replace("satrancvs.com", "satrancvs.com.other.example"), src);
        rejects("<!DOCTYPE urlset>" + xml, src);
        rejects("<urlset/>", src);
        src.overrides.remove(PATH);
        rejects(xml, src);
        src.overrides.put(PATH, "  ");
        rejects(xml, src);
        char[] tooLarge = new char[1024 * 1024 + 1];
        Arrays.fill(tooLarge, 'ş');
        src.overrides.put(PATH, new String(tooLarge));
        rejects(xml, src);
        src.overrides.put(PATH, MARKDOWN);
        for (String source : Arrays.asList(TS.replace("one.md", "../one.md"), TS.replace("one.md", "one.js"),
                TS.replace("splitArticle", "unknown"), TS.replace("};", ""), TS + "\n" + TS)) {
            src.overrides.put(LOADER, source);
            rejects(xml, src);
        }
        src.overrides.put(LOADER, TS);
        for (String source : Arrays.asList("[", "[]", rows + "trailing", rows.toString().replace("true", "\"false\""),
                rows.toString().replace("\"issue\":2", "\"issue\":0"), rows.put(first).toString())) {
            src.overrides.put(DATA, source);
            rejects(xml, src);
        }
        System.out.println("Synthetic issue, body, visibility, edits and image checks passed. "
                + failuresChecked + " invalid or incomplete inputs rejected.");
    }

    private static void publisher(Path root) throws Exception {
        Fixture src = new Fixture();
        src.site = root.resolve("site");
        String xml = new String(Files.readAllBytes(root.resolve("local-preview/previous-dist/sitemap.xml")),
                StandardCharsets.UTF_8);
        JSONObject result = Publication.collect(xml, src);
        JSONArray articles = result.getJSONArray("articles"), images = result.getJSONArray("images");
        String[] expected = {"kapak","karlsruhe","zebra","palavan","mugla","atfil","aronian","giris","ilk-adim"};
        check(articles.length() == expected.length && src.requests.size() == 2 + expected.length);
        check(images.length() == 27);
        for (int i = 0; i < expected.length; i++) {
            JSONObject article = articles.getJSONObject(i);
            check(expected[i].equals(article.getString("id")) && article.getInt("issue") == 1);
            check(article.getString("markdown").length() > 1000);
        }
        String path = "src/content/dunya-sampiyonasi.md";
        check(!src.requests.contains(path));
        JSONArray data = new JSONArray(src.get(DATA, 1024 * 1024));
        check(data.length() == 30);
        for (int i = 0; i < data.length(); i++) {
            JSONObject article = data.getJSONObject(i);
            if (article.getString("id").equals("dunya-sampiyonasi")) {
                article.remove("unlisted");
                xml = xml.replace("</urlset>", location(article.getString("slug")) + "</urlset>");
            }
        }
        src.overrides.put(DATA, data.toString());
        JSONArray updated = Publication.collect(xml, src).getJSONArray("articles");
        check(updated.length() == 10 && updated.getJSONObject(8).getInt("issue") == 2 && src.requests.contains(path));
        System.out.println("Publisher fixture passed. 9 public articles, 21 hidden rows, 27 images. "
                + "Simulated publication of issue 2 added one article.");
    }

    public static void main(String[] args) throws Exception {
        simulated();
        if (args.length > 0) publisher(Paths.get(args[0]));
    }
}

