package app.satrancvs.okur;

import java.io.IOException;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.xml.parsers.SAXParserFactory;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;
import org.xml.sax.Attributes;
import org.xml.sax.InputSource;
import org.xml.sax.SAXException;
import org.xml.sax.helpers.DefaultHandler;

/** Reads the magazine's data from one deployment. Never executes downloaded TypeScript. */
final class Publication {
    interface Source {
        String get(String relativePath, int maxBytes) throws Exception;
    }

    private static final int MIB = 1024 * 1024;
    private static final int MAX_ROWS = 512, MAX_LIVE = 256, MAX_IMAGES = 512;
    private static final String SLUG = "[a-z0-9][a-z0-9_-]{0,179}(?:/[a-z0-9][a-z0-9_-]{0,179})?";
    private static final String IDENT = "[A-Za-z_$][A-Za-z0-9_$]*";
    private static final Pattern IMPORT = Pattern.compile(
        "(?m)^\\s*import\\s+(" + IDENT + ")\\s+from\\s+(['\"])@/content/(" +
        "[A-Za-z0-9_-]+(?:/[A-Za-z0-9_-]+)?\\.md)\\?raw\\2\\s*;?");
    private static final Pattern CHUNKS = Pattern.compile(
        "\\bconst\\s+CHUNKS\\s*(?::\\s*Record\\s*<\\s*string\\s*,\\s*string\\s*\\[\\s*\\]\\s*>)?\\s*=\\s*\\{([^{}]*)\\}");
    private static final Pattern ENTRY = Pattern.compile(
        "\\s*(['\"]?)([A-Za-z0-9_-]+)\\1\\s*:\\s*splitArticle\\s*\\(\\s*(" +
        IDENT + ")\\s*\\)\\s*\\.chunks\\s*(?:,|$)");
    private static final String IMAGE = "/?(images/[A-Za-z0-9_-]{1,160}\\.(?i:jpe?g|webp|png|gif))";
    private static final Pattern IMAGE_LINK = Pattern.compile(
        "(?:\\]\\(\\s*|\\b(?:src|data-poster|poster)\\s*=\\s*['\"])" + IMAGE + "(?=[\\s)'\"])");
    private static final Pattern THUMB = Pattern.compile(IMAGE);

    static JSONObject collect(String sitemapXml, Source src) throws Exception {
        Set<String> listed = sitemap(sitemapXml);
        String catalog = src.get("src/data/articles.json", MIB);
        bytes(catalog, MIB);
        JSONTokener tokens = new JSONTokener(catalog);
        JSONArray rows = new JSONArray(tokens);
        require(tokens.nextClean() == 0 && rows.length() <= MAX_ROWS, "Invalid catalog");
        String code = src.get("src/data/articles.ts", MIB / 4);
        bytes(code, MIB / 4);
        Map<String, String> files = markdownFiles(code);

        // Check the complete public set before requesting any article. Mixing an older
        // sitemap and a newer deployment could otherwise remove or expose a story.
        Set<String> ids = new HashSet<>(), slugs = new HashSet<>();
        JSONArray articles = new JSONArray();
        for (int i = 0; i < rows.length(); i++) {
            JSONObject row = rows.getJSONObject(i);
            String id = required(row, "id"), slug = required(row, "slug");
            require(id.matches("[A-Za-z0-9_-]{1,96}") && slug.matches(SLUG)
                    && ids.add(id) && slugs.add(slug), "Invalid or duplicate article");
            if (flag(row, "draft") || flag(row, "unlisted")) {
                listed.remove(slug);
                continue;
            }
            require(listed.remove(slug), "Article missing from live sitemap");
            required(row, "title");
            required(row, "author");
            if (!row.has("date")) row.put("date", "");
            require(row.get("date") instanceof String, "Invalid date");
            if (!row.has("issue")) row.put("issue", 1);
            Object issue = row.get("issue");
            require(issue instanceof Integer && (Integer) issue > 0, "Invalid issue");
            articles.put(row);
        }
        require(listed.isEmpty() && articles.length() > 0 && articles.length() <= MAX_LIVE,
                "Incomplete or oversized publication");

        Set<String> images = new LinkedHashSet<>();
        int remaining = 8 * MIB;
        for (int i = 0; i < articles.length(); i++) {
            JSONObject row = articles.getJSONObject(i);
            String path = files.get(row.getString("id"));
            String slug = row.getString("slug");
            // The only dynamic import in the magazine's article loader is the book.
            if (path == null && slug.startsWith("satranca-ilk-adim/")) {
                path = "src/content/" + slug + ".md";
            }
            int limit = Math.min(remaining, 2 * MIB);
            require(limit > 0, "Publication too large");
            String markdown = path == null ? paragraphs(row.getJSONArray("body")) : src.get(path, limit);
            remaining -= bytes(markdown, limit);
            require(!markdown.trim().isEmpty(), "Empty article");
            row.remove("body");
            row.remove("chunks");
            row.remove("draft");
            row.remove("unlisted");
            row.put("markdown", markdown);

            if (flag(row, "photo")) images.add("images/jan-timman-1973.jpg"); // PhotoCredit.tsx
            if (row.has("thumb")) {
                Matcher thumb = THUMB.matcher(row.getString("thumb"));
                if (thumb.matches()) images.add(thumb.group(1));
                else row.remove("thumb");
            }
            Matcher links = IMAGE_LINK.matcher(markdown);
            while (links.find()) {
                images.add(links.group(1));
                require(images.size() <= MAX_IMAGES, "Too many images");
            }
        }
        require(images.size() <= MAX_IMAGES, "Too many images");
        return new JSONObject().put("articles", articles).put("images", new JSONArray(images));
    }

    private static Map<String, String> markdownFiles(String code) throws IOException {
        Map<String, String> imports = new HashMap<>(), files = new HashMap<>();
        Matcher declarations = IMPORT.matcher(code);
        while (declarations.find()) {
            require(imports.put(declarations.group(1), "src/content/" + declarations.group(3)) == null,
                    "Duplicate import");
        }
        Matcher chunks = CHUNKS.matcher(code);
        require(chunks.find(), "Missing CHUNKS map");
        String block = chunks.group(1).replaceAll("(?m)//[^\\r\\n]*", "").trim();
        require(!chunks.find(), "Ambiguous CHUNKS map");
        Matcher entry = ENTRY.matcher(block);
        int start = 0;
        while (start < block.length()) {
            require(entry.region(start, block.length()).lookingAt(), "Unknown CHUNKS entry");
            String file = imports.get(entry.group(3));
            require(file != null && files.put(entry.group(2), file) == null, "Invalid markdown binding");
            start = entry.end();
        }
        return files;
    }

    private static String paragraphs(JSONArray body) throws Exception {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < body.length(); i++) {
            require(body.get(i) instanceof String, "Invalid paragraph");
            if (i > 0) out.append("\n\n");
            out.append(body.getString(i));
        }
        return out.toString();
    }

    private static String required(JSONObject row, String field) throws Exception {
        Object value = row.get(field);
        require(value instanceof String && !((String) value).trim().isEmpty(), "Invalid " + field);
        return (String) value;
    }

    private static boolean flag(JSONObject row, String field) throws Exception {
        if (!row.has(field)) return false;
        require(row.get(field) instanceof Boolean, "Invalid " + field);
        return row.getBoolean(field);
    }

    private static int bytes(String text, int limit) throws IOException {
        require(text != null && text.length() <= limit && text.indexOf('\0') < 0
                && text.indexOf('\ufffd') < 0, "Invalid source");
        int size = text.getBytes(StandardCharsets.UTF_8).length;
        require(size <= limit, "Source exceeds limit");
        return size;
    }

    private static void require(boolean ok, String reason) throws IOException {
        if (!ok) throw new IOException(reason);
    }

    private static Set<String> sitemap(String xml) throws Exception {
        bytes(xml, MIB);
        // No DTD or entity declarations, including on Android SAX implementations
        // that don't support the Java desktop XML security feature switches.
        require(!xml.contains("<!"), "Unsupported XML declaration");
        final Set<String> slugs = new HashSet<>();
        SAXParserFactory.newInstance().newSAXParser().parse(
                new InputSource(new StringReader(xml)), new DefaultHandler() {
            int depth, count;
            boolean hasLoc;
            StringBuilder loc;

            @Override public void startElement(String uri, String local, String name, Attributes attrs)
                    throws SAXException {
                depth++;
                if ((depth == 1 && !name.equals("urlset")) || (depth == 2 && !name.equals("url"))
                        || depth > 3) throw new SAXException("Invalid sitemap");
                if (depth == 2) hasLoc = false;
                if (depth == 3 && name.equals("loc")) {
                    if (hasLoc || ++count > 4096) throw new SAXException("Invalid location");
                    loc = new StringBuilder();
                }
            }

            @Override public void characters(char[] text, int start, int length) {
                if (loc != null) loc.append(text, start, length);
            }

            @Override public void endElement(String uri, String local, String name) throws SAXException {
                if (depth == 2 && !hasLoc) throw new SAXException("Missing location");
                if (loc != null) {
                    String url = loc.toString().trim();
                    String base = "https://satrancvs.com/";
                    if (!url.startsWith(base) || !url.endsWith("/")) throw new SAXException("Invalid URL");
                    if (!url.equals(base) && !url.startsWith(base + "oyun/")) {
                        String slug = url.substring(base.length(), url.length() - 1);
                        if (!slug.matches(SLUG) || !slugs.add(slug)) throw new SAXException("Invalid slug");
                    }
                    hasLoc = true;
                    loc = null;
                }
                depth--;
            }
        });
        require(!slugs.isEmpty(), "No live articles");
        return slugs;
    }
}

