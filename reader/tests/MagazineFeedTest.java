package app.satrancvs.okur;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONObject;

/** CLI tests. Pass --live <reader/web/public> [new-output-folder] to check the published deployment. */
public final class MagazineFeedTest {
    private static final String SHA = "abcdef0123456789abcdef0123456789abcdef01";
    private static final String BASE = "https://raw.githubusercontent.com/satrancvs/satrancvs.github.io/" + SHA + "/";
    private static final String RUNS = "https://api.github.com/repos/satrancvs/satrancvs.github.io/"
            + "actions/workflows/deploy.yml/runs?branch=main&status=success&per_page=1";
    private static final String MAP = "https://satrancvs.com/sitemap.xml";
    private static final String IMAGE = "images/new.png";
    private static final String BODY = BASE + "src/content/new.md";
    private static final String XML = "<urlset><url><loc>https://satrancvs.com/new/</loc></url></urlset>";

    private static void check(boolean result) {
        if (!result) throw new AssertionError("Unexpected feed result");
    }

    private static final class Site implements MagazineFeed.Fetch {
        int count;
        final Map<String, String> pages = new HashMap<>();

        Site() {
            pages.put(RUNS, "{\"workflow_runs\":[{\"name\":\"Deploy\",\"head_branch\":\"main\","
                    + "\"path\":\".github/workflows/deploy.yml\",\"status\":\"completed\",\"conclusion\":\"success\","
                    + "\"repository\":{\"full_name\":\"satrancvs/satrancvs.github.io\"},\"head_sha\":\"" + SHA + "\"}]}");
            pages.put(MAP, XML);
            pages.put(BASE + "src/data/articles.json", "[{\"id\":\"new\",\"slug\":\"new\",\"title\":\"Yeni\","
                    + "\"author\":\"Editör\",\"issue\":2,\"thumb\":\"images/local.jpg\"}]");
            pages.put(BASE + "src/data/articles.ts", "import md from '@/content/new.md?raw';\n"
                    + "const CHUNKS = {new:splitArticle(md).chunks};");
            pages.put(BODY, "Yazı ![](/images/new.png) ![](/images/selim-palavan.jpg)");
        }

        @Override public byte[] get(String url, int limit) throws IOException {
            count++;
            check(!url.endsWith("images/selim-palavan.jpg"));
            check(!url.endsWith("images/local.jpg") && limit > 0 && limit <= 4 * 1024 * 1024);
            String data = pages.get(url);
            if (data == null) throw new IOException("Missing file");
            byte[] bytes = data.getBytes(url.endsWith(".png") ? StandardCharsets.ISO_8859_1 : StandardCharsets.UTF_8);
            check(bytes.length <= limit);
            return bytes;
        }

        String sync(File directory) throws Exception {
            count = 0;
            return MagazineFeed.refresh(directory, "images/local.jpg"::equals, this);
        }
    }

    private static void reject(Site site, File directory, String url, String value) throws Exception {
        String previous = site.pages.put(url, value);
        Path path = directory.toPath().resolve("catalog.json");
        byte[] old = Files.readAllBytes(path);
        try {
            site.sync(directory);
            throw new AssertionError("Accepted invalid deployment");
        } catch (IOException expected) {
            check(Arrays.equals(old, Files.readAllBytes(path)));
        } finally {
            site.pages.put(url, previous);
        }
    }

    private static void fixture(File root) throws Exception {
        for (String ext : Arrays.asList("jpg", "Jpeg", "WEBP", "gif", "png"))
            check(MagazineFeed.isImage("images/test_2-3." + ext));
        for (String bad : Arrays.asList(null, "/images/x.jpg", "images/../x.jpg", "images/x.png?z",
                "images/%2F.jpeg", "images/a/b.png", "images/evil.svg", "images/x.jpg.html", "images\\z.gif"))
            check(!MagazineFeed.isImage(bad));
        Site site = new Site();
        check(MagazineFeed.revision(root).isEmpty());
        String rev = site.sync(root);
        check(site.count == 6 && rev.startsWith(SHA + "-") && rev.equals(MagazineFeed.revision(root)));
        Path photo = root.toPath().resolve(IMAGE), catalog = root.toPath().resolve("catalog.json");
        check(!Files.exists(photo));
        site.pages.put(BASE + "public/" + IMAGE, "<html>error</html>");
        check(site.sync(root).equals(rev) && site.count == 3 && !Files.exists(photo));
        site.pages.put(BASE + "public/" + IMAGE, "\u0089PNG\r\n\u001a\n1234");
        check(site.sync(root).equals(rev) && site.count == 3 && Files.size(photo) == 12);
        check(site.sync(root).equals(rev) && site.count == 2);

        String run = site.pages.get(RUNS);
        for (String invalid : Arrays.asList("main", "Deploy", "deploy.yml", "completed", "success", SHA))
            reject(site, root, RUNS, run.replace(invalid, "../other"));
        reject(site, root, RUNS, null);
        reject(site, root, MAP, XML.replace("/new/", "/other/"));
        site.pages.put(MAP, XML + "\n");
        reject(site, root, BODY, null);
        check(rev.equals(MagazineFeed.revision(root)));
        site.pages.put(BODY, "İkinci baskı");
        check(!rev.equals(site.sync(root)) && site.count == 5);
        JSONObject result = new JSONObject(new String(Files.readAllBytes(catalog), StandardCharsets.UTF_8));
        check("İkinci baskı".equals(result.getJSONArray("articles").getJSONObject(0).getString("markdown")));
        Files.write(catalog, "{".getBytes(StandardCharsets.UTF_8));
        check(MagazineFeed.revision(root).isEmpty());
        check(!site.sync(root).isEmpty() && site.count == 5);
        System.out.println("Feed cache, pinning, deployment, failure recovery and image retry tests passed.");
    }

    private static void clean(File file) throws IOException {
        File[] children = file.listFiles();
        if (children != null) for (File child : children) clean(child);
        Files.deleteIfExists(file.toPath());
    }

    public static void main(String[] args) throws Exception {
        Path work = Files.createTempDirectory("okur-feed-");
        try {
            fixture(work.resolve("fixture").toFile());
            if ((args.length == 2 || args.length == 3) && "--live".equals(args[0])) {
                Path assets = Paths.get(args[1]);
                Path directory = args.length == 3 ? Files.createDirectory(Paths.get(args[2])) : work.resolve("live");
                String rev = MagazineFeed.refresh(directory.toFile(), path -> Files.isRegularFile(assets.resolve(path)));
                JSONObject data = new JSONObject(new String(Files.readAllBytes(directory.resolve("catalog.json")),
                        StandardCharsets.UTF_8));
                check(rev.equals(MagazineFeed.revision(directory.toFile())));
                System.out.println("Live deployment " + rev + " with " + data.getJSONArray("articles").length()
                        + " articles and " + data.getJSONArray("images").length() + " referenced images.");
            }
        } finally {
            clean(work.toFile());
        }
    }
}
