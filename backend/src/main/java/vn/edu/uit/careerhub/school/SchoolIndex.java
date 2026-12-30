package vn.edu.uit.careerhub.school;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Finds the pages of uit.edu.vn a question is about, from the words in their addresses (the site's slugs are
 * descriptive: {@code thong-bao-dieu-chinh-thoi-gian-dong-hoc-phi-...}). Words are weighted by how rare they are on
 * the site, so "học phí" counts for more than "trường". A question that matches no page well enough is, for our
 * purpose, not about the school, and is refused before any AI call is made.
 */
public final class SchoolIndex {
    /** A page and how well its address matches the question. */
    public record Hit(String url, double score) {}

    /** Smallest total weight that counts as "about the school". */
    static final double MIN_SCORE = 5.0;
    /** At least one matched word must be this rare (weight), so a few very common words cannot pass alone. */
    static final double DISTINCTIVE = 3.5;
    private static final double PHRASE_BONUS = 1.5;

    private static final Pattern MARKS = Pattern.compile("\\p{M}+");
    private static final Pattern NOT_WORD = Pattern.compile("[^a-z0-9]+");
    // Question filler (without diacritics), not subject matter.
    private static final Set<String> FILLER = Set.of("la", "gi", "the", "nao", "nhu", "bao", "nhieu", "o", "dau", "khi", "cho", "toi",
            "minh", "em", "anh", "chi", "cua", "va", "co", "khong", "can", "hay", "duoc", "de", "ve", "cac", "mot", "nhung", "trong",
            "tren", "voi", "tu", "den", "se", "da", "dang", "xin", "vui", "long", "lam", "sao", "thi", "ma", "hoac", "nay", "do", "bi",
            "phai", "muon", "biet", "hoi", "giup", "nhe", "a", "ah", "vay", "ra", "lai", "ai", "tai");

    private final List<String> urls;
    private final List<List<String>> slugWords;
    private final Map<String, Double> weight = new HashMap<>();
    private final double unseen;

    public SchoolIndex(List<String> urls) {
        this.urls = List.copyOf(urls);
        this.slugWords = new ArrayList<>();
        Map<String, Integer> pagesWith = new HashMap<>();
        for (String url : this.urls) {
            List<String> words = words(path(url));
            slugWords.add(words);
            for (String word : new HashSet<>(words)) pagesWith.merge(word, 1, Integer::sum);
        }
        int total = Math.max(1, this.urls.size());
        pagesWith.forEach((word, count) -> weight.put(word, Math.log(1.0 + (double) total / (1 + count))));
        this.unseen = Math.log(1.0 + total);
    }

    public int size() { return urls.size(); }

    /** The best {@code limit} pages for the question, best first; empty when none matches well enough. */
    public List<Hit> search(String question, int limit) {
        List<String> terms = terms(question);
        if (terms.isEmpty()) return List.of();
        List<Hit> hits = new ArrayList<>();
        for (int i = 0; i < urls.size(); i++) {
            List<String> slug = slugWords.get(i);
            double score = 0;
            boolean distinctive = false;
            Set<String> counted = new HashSet<>();
            for (String term : terms) {
                if (!slug.contains(term) || !counted.add(term)) continue;
                double w = weight.getOrDefault(term, unseen);
                score += w;
                distinctive |= w >= DISTINCTIVE && !term.chars().allMatch(Character::isDigit);
            }
            // One stray word (e.g. "thức" in a recipe question) must not be enough when the question has several.
            if (!distinctive || counted.size() < Math.min(2, terms.size())) continue;
            for (int t = 0; t + 1 < terms.size(); t++) {
                if (adjacent(slug, terms.get(t), terms.get(t + 1))) score += PHRASE_BONUS;
            }
            if (score >= MIN_SCORE) hits.add(new Hit(urls.get(i), score));
        }
        // Stable sort: equal scores keep the order of the sitemap.
        hits.sort(Comparator.comparingDouble(Hit::score).reversed());
        return hits.size() <= limit ? hits : List.copyOf(hits.subList(0, limit));
    }

    /** The meaningful words of a question, without diacritics, in order and without repeats. */
    public static List<String> terms(String question) {
        Set<String> result = new LinkedHashSet<>();
        for (String word : words(question)) {
            if (word.length() >= 2 || Character.isDigit(word.charAt(0))) {
                if (!FILLER.contains(word)) result.add(word);
            }
        }
        return List.copyOf(result);
    }

    private static boolean adjacent(List<String> slug, String first, String second) {
        for (int i = 0; i + 1 < slug.size(); i++) {
            if (slug.get(i).equals(first) && slug.get(i + 1).equals(second)) return true;
        }
        return false;
    }

    private static String path(String url) {
        int start = url.indexOf("//");
        int slash = start < 0 ? -1 : url.indexOf('/', start + 2);
        return slash < 0 ? "" : url.substring(slash);
    }

    static List<String> words(String text) {
        String plain = MARKS.matcher(Normalizer.normalize(text.toLowerCase(Locale.ROOT), Normalizer.Form.NFD)).replaceAll("")
                .replace('đ', 'd');
        List<String> words = new ArrayList<>();
        for (String word : NOT_WORD.split(plain)) if (!word.isEmpty()) words.add(word);
        return words;
    }
}
