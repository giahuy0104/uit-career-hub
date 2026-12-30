package vn.edu.uit.careerhub.school;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

/**
 * Reads the public site of the school (https://www.uit.edu.vn). Only that one host is ever contacted: the pages come
 * from its own sitemap and every address is checked again before it is fetched, so a question can never make the
 * server call anywhere else. The sitemap and the pages are cached in memory.
 */
@Component
public class SchoolSiteClient {
    public static final String HOST = "www.uit.edu.vn";
    public static final String HOME = "https://" + HOST + "/";

    /** One page of the site, reduced to its title and readable text. */
    public record Page(String url, String title, String text) {}

    /** The one network call; replaced in tests. */
    @FunctionalInterface
    interface Fetcher {
        String get(URI uri) throws IOException;
    }

    private static final Duration SITEMAP_TTL = Duration.ofHours(12);
    private static final Duration RETRY_AFTER_FAILURE = Duration.ofMinutes(5);
    private static final Duration PAGE_TTL = Duration.ofHours(1);
    private static final int MAX_PAGES_CACHED = 64;
    private static final int MAX_URLS = 100_000;
    static final int MAX_TEXT = 6000;
    private static final Pattern LOC = Pattern.compile("<loc>\\s*([^<]+?)\\s*</loc>");
    private static final Pattern TITLE = Pattern.compile("<title[^>]*>(.*?)</title>", Pattern.DOTALL);
    private static final Pattern MAIN = Pattern.compile("<main[^>]*>(.*?)</main>", Pattern.DOTALL);
    private static final Pattern NOISE = Pattern.compile("<(script|style|svg|noscript|nav|form)\\b.*?</\\1>", Pattern.DOTALL);
    private static final Pattern BREAKS = Pattern.compile("</(p|div|li|h[1-6]|tr|section|article)>|<br\\s*/?>", Pattern.CASE_INSENSITIVE);
    private static final Pattern TAGS = Pattern.compile("<[^>]+>");

    private final Fetcher fetcher;
    private final Duration sitemapTtl;
    private final Object lock = new Object();
    private SchoolIndex index;
    private Instant indexedAt = Instant.MIN;
    private final Map<String, Cached> pages = new LinkedHashMap<>(16, 0.75f, true) {
        @Override protected boolean removeEldestEntry(Map.Entry<String, Cached> eldest) { return size() > MAX_PAGES_CACHED; }
    };

    private record Cached(Page page, Instant at) {}

    @Autowired
    public SchoolSiteClient() {
        this(httpFetcher());
    }

    SchoolSiteClient(Fetcher fetcher) {
        this(fetcher, SITEMAP_TTL);
    }

    SchoolSiteClient(Fetcher fetcher, Duration sitemapTtl) {
        this.fetcher = fetcher;
        this.sitemapTtl = sitemapTtl;
    }

    /** The index of the site's pages; rebuilt from the sitemap at most every 12 hours, and kept if a rebuild fails. */
    public SchoolIndex index() {
        synchronized (lock) {
            if (index != null && Instant.now().isBefore(indexedAt.plus(sitemapTtl))) return index;
            try {
                List<String> urls = parseSitemap(fetcher.get(URI.create(HOME + "sitemap.xml")));
                if (urls.isEmpty()) throw new SchoolSiteException("Sơ đồ trang của uit.edu.vn trống.");
                index = new SchoolIndex(urls);
                indexedAt = Instant.now();
            } catch (IOException | RuntimeException error) {
                if (index == null) throw new SchoolSiteException("Không đọc được sơ đồ trang của uit.edu.vn.", error);
                // Keep serving the old index and wait a few minutes before trying again, so an outage of the school's site
                // does not make every question wait for a failing download.
                indexedAt = Instant.now().plus(RETRY_AFTER_FAILURE).minus(sitemapTtl);
            }
            return index;
        }
    }

    /** The page at a site address, or empty when it cannot be read. */
    public Optional<Page> page(String url) {
        URI uri = allowed(url);
        if (uri == null) return Optional.empty();
        String key = uri.toString();
        synchronized (pages) {
            Cached cached = pages.get(key);
            if (cached != null && Instant.now().isBefore(cached.at().plus(PAGE_TTL))) return Optional.of(cached.page());
        }
        try {
            Page page = parsePage(key, fetcher.get(uri));
            if (page.text().isBlank()) return Optional.empty();
            synchronized (pages) { pages.put(key, new Cached(page, Instant.now())); }
            return Optional.of(page);
        } catch (IOException | RuntimeException error) {
            return Optional.empty();
        }
    }

    /** Only https addresses on the school's own host, without credentials, port or query. */
    static URI allowed(String url) {
        try {
            URI uri = URI.create(url);
            boolean ok = "https".equals(uri.getScheme()) && HOST.equalsIgnoreCase(uri.getHost()) && uri.getUserInfo() == null
                    && uri.getPort() == -1 && uri.getQuery() == null && uri.getFragment() == null;
            return ok ? uri : null;
        } catch (IllegalArgumentException error) {
            return null;
        }
    }

    static List<String> parseSitemap(String xml) {
        List<String> urls = new ArrayList<>();
        Matcher match = LOC.matcher(xml);
        while (match.find() && urls.size() < MAX_URLS) {
            String url = HtmlUtils.htmlUnescape(match.group(1));
            if (allowed(url) != null) urls.add(url);
        }
        return urls;
    }

    static Page parsePage(String url, String html) {
        Matcher title = TITLE.matcher(html);
        String name = title.find() ? clean(title.group(1)) : "";
        Matcher main = MAIN.matcher(html);
        String body = main.find() ? main.group(1) : html;
        body = NOISE.matcher(body).replaceAll(" ");
        body = BREAKS.matcher(body).replaceAll(" ");
        String text = clean(TAGS.matcher(body).replaceAll(" "));
        if (text.length() > MAX_TEXT) text = text.substring(0, MAX_TEXT);
        return new Page(url, name, text);
    }

    private static String clean(String value) {
        return HtmlUtils.htmlUnescape(value).replace('\u00a0', ' ').replaceAll("\\s+", " ").strip();
    }

    private static Fetcher httpFetcher() {
        // Redirects are not followed: a redirect to another host would otherwise leave the allowed host.
        HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).followRedirects(HttpClient.Redirect.NEVER).build();
        return uri -> {
            HttpRequest request = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(15))
                    .header("User-Agent", "UIT-Career-Hub-Assistant/1.0").header("Accept", "text/html,application/xml").GET().build();
            try {
                HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
                if (response.statusCode() != 200) throw new IOException("HTTP " + response.statusCode());
                return response.body();
            } catch (InterruptedException error) {
                Thread.currentThread().interrupt();
                throw new IOException("Bị ngắt khi đọc uit.edu.vn", error);
            }
        };
    }
}
