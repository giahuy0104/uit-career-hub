package vn.edu.uit.careerhub.service;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Service;

import vn.edu.uit.careerhub.enums.AiFeature;
import vn.edu.uit.careerhub.repository.AiRepository;
import vn.edu.uit.careerhub.repository.LogSimilarityRepository;
import vn.edu.uit.careerhub.repository.LogSimilarityRepository.SubmittedLog;

/**
 * LOG_SIMILARITY for UIT: weekly logs whose wording is nearly the same as another student's log, or as the same
 * student's earlier week. Text is cut into overlapping 3-word pieces (shingles) and two logs are compared by the
 * share of pieces they have in common (Jaccard). Rules only, no model and no Gemini call; a match is a reason to
 * read both logs, not proof of copying.
 */
@Service
public class LogSimilarityService {
    static final int SHINGLE = 3;
    /** Logs shorter than this (in words) are too short to tell copying from a common phrase. */
    static final int MIN_WORDS = 12;
    static final double THRESHOLD = 0.6;
    /** A piece found in this many logs is boilerplate ("đọc tài liệu dự án") and is not used to find candidates. */
    static final int COMMON_PIECE = 40;
    static final int SHOWN = 50;

    private final LogSimilarityRepository repository;
    private final AiRepository aiSettings;

    public LogSimilarityService(LogSimilarityRepository repository, AiRepository aiSettings) {
        this.repository = repository;
        this.aiSettings = aiSettings;
    }

    public Map<String, Object> find() {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("threshold", THRESHOLD);
        if (!aiSettings.featureEnabled(AiFeature.LOG_SIMILARITY)) {
            result.put("available", false);
            result.put("message", "Nhà trường đang tắt chức năng phát hiện nhật ký giống nhau.");
            result.put("pairs", List.of());
            return result;
        }
        List<SubmittedLog> logs = repository.submittedLogs();
        result.put("available", true);
        result.put("checked", logs.size());
        result.put("pairs", pairs(logs));
        return result;
    }

    /** Pure part, unit tested: every pair at or above the threshold, most similar first. */
    static List<Map<String, Object>> pairs(List<SubmittedLog> logs) {
        List<Set<String>> pieces = logs.stream().map(log -> shingles(log.text())).toList();
        Map<String, List<Integer>> index = new HashMap<>();
        for (int i = 0; i < logs.size(); i++) {
            for (String piece : pieces.get(i)) index.computeIfAbsent(piece, k -> new ArrayList<>()).add(i);
        }
        Set<Long> seen = new HashSet<>();
        List<Map<String, Object>> found = new ArrayList<>();
        for (int i = 0; i < logs.size(); i++) {
            for (String piece : pieces.get(i)) {
                List<Integer> holders = index.get(piece);
                if (holders.size() > COMMON_PIECE) continue;
                for (int j : holders) {
                    if (j <= i || !seen.add((long) i * logs.size() + j)) continue;
                    SubmittedLog a = logs.get(i), b = logs.get(j);
                    if (a.placementId().equals(b.placementId()) && a.week() == b.week()) continue;
                    double similarity = jaccard(pieces.get(i), pieces.get(j));
                    if (similarity >= THRESHOLD) found.add(pair(a, b, similarity));
                }
            }
        }
        found.sort(Comparator.comparingDouble((Map<String, Object> p) -> -(double) p.get("similarity")));
        return found.size() > SHOWN ? found.subList(0, SHOWN) : found;
    }

    private static Map<String, Object> pair(SubmittedLog a, SubmittedLog b, double similarity) {
        Map<String, Object> pair = new LinkedHashMap<>();
        pair.put("similarity", Math.round(similarity * 100) / 100.0);
        pair.put("kind", a.placementId().equals(b.placementId()) ? "SAME_STUDENT" : "OTHER_STUDENT");
        pair.put("first", side(a));
        pair.put("second", side(b));
        return pair;
    }

    private static Map<String, Object> side(SubmittedLog log) {
        Map<String, Object> side = new LinkedHashMap<>();
        side.put("logId", log.logId());
        side.put("placementId", log.placementId());
        side.put("week", log.week());
        side.put("studentName", log.studentName());
        side.put("studentCode", log.studentCode());
        side.put("company", log.company());
        return side;
    }

    /** Lower case, accents kept (they tell Vietnamese words apart), punctuation dropped, then 3-word pieces. */
    static Set<String> shingles(String text) {
        if (text == null) return Set.of();
        String clean = Normalizer.normalize(text, Normalizer.Form.NFC).toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]+", " ").trim();
        if (clean.isEmpty()) return Set.of();
        String[] words = clean.split(" ");
        if (words.length < MIN_WORDS) return Set.of();
        Set<String> pieces = new HashSet<>();
        for (int i = 0; i + SHINGLE <= words.length; i++) pieces.add(String.join(" ", java.util.Arrays.copyOfRange(words, i, i + SHINGLE)));
        return pieces;
    }

    static double jaccard(Set<String> a, Set<String> b) {
        if (a.isEmpty() || b.isEmpty()) return 0;
        int common = 0;
        for (String piece : a.size() <= b.size() ? a : b) if ((a.size() <= b.size() ? b : a).contains(piece)) common++;
        return (double) common / (a.size() + b.size() - common);
    }
}
