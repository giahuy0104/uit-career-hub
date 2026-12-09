package vn.edu.uit.careerhub.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;

import vn.edu.uit.careerhub.ai.AiClientException;
import vn.edu.uit.careerhub.ai.EmbeddingClient;
import vn.edu.uit.careerhub.config.AiProperties;
import vn.edu.uit.careerhub.entity.NamedRef;
import vn.edu.uit.careerhub.enums.AiCallStatus;
import vn.edu.uit.careerhub.enums.AiFeature;
import vn.edu.uit.careerhub.ml.DuplicateModel;
import vn.edu.uit.careerhub.ml.TextFeatures;
import vn.edu.uit.careerhub.ml.TextModels;
import vn.edu.uit.careerhub.repository.AiRepository;
import vn.edu.uit.careerhub.repository.JobPreferenceRepository;
import vn.edu.uit.careerhub.repository.JobRepository;
import vn.edu.uit.careerhub.repository.TextEmbeddingRepository;
import vn.edu.uit.careerhub.security.AuthPrincipal;

/**
 * Đợt B: embeddings of job text. Suggests skills/categories while a company writes a post, and ranks
 * open jobs by meaning for a student's search sentence. Both degrade to "not available" (the UI then
 * keeps keyword search and manual tagging) when Gemini is off, unconfigured, over quota or failing.
 */
@Service
public class TextIntelligenceService {
    static final int MAX_SUGGESTED_SKILLS = 8;
    static final int MAX_JOBS_EMBEDDED_PER_REQUEST = 60;
    static final int MAX_DUPLICATE_CANDIDATES = 300;
    static final int MAX_DUPLICATES_SHOWN = 5;
    private static final int QUERY_CACHE_SIZE = 500;

    private final EmbeddingClient embeddings;
    private final TextModels models;
    private final AiProperties properties;
    private final AiRepository ai;
    private final TextEmbeddingRepository store;
    private final JobPreferenceRepository taxonomy;
    private final JobRepository jobs;
    private final DuplicateModel duplicates;
    private final Map<String, float[]> queryCache = Collections.synchronizedMap(new LinkedHashMap<>(16, 0.75f, true) {
        @Override protected boolean removeEldestEntry(Map.Entry<String, float[]> eldest) { return size() > QUERY_CACHE_SIZE; }
    });

    public TextIntelligenceService(EmbeddingClient embeddings, TextModels models, AiProperties properties, AiRepository ai,
            TextEmbeddingRepository store, JobPreferenceRepository taxonomy, JobRepository jobs, DuplicateModel duplicates) {
        this.embeddings = embeddings;
        this.models = models;
        this.properties = properties;
        this.ai = ai;
        this.store = store;
        this.taxonomy = taxonomy;
        this.jobs = jobs;
        this.duplicates = duplicates;
    }

    public Map<String, Object> suggestTags(AuthPrincipal principal, String title, String description, String requirements) {
        String body = (blankToEmpty(description) + " " + blankToEmpty(requirements)).strip();
        if (body.length() < 30) return unavailable("TOO_SHORT", "Hãy viết mô tả và yêu cầu dài hơn để hệ thống gợi ý kỹ năng.");
        String blocked = gate(principal, AiFeature.SKILL_SUGGEST);
        if (blocked != null) return unavailable(blocked, message(blocked));
        long started = System.nanoTime();
        try {
            String text = TextFeatures.jobText(title.strip(), blankToEmpty(description), blankToEmpty(requirements));
            List<float[]> post = embeddings.embed(List.of(TextFeatures.asSimilarity(text), TextFeatures.asSimilarity(title.strip())));
            List<NamedRef> skills = taxonomy.activeSkills();
            List<NamedRef> categories = taxonomy.activeCategories();
            Map<UUID, float[]> skillVectors = labelVectors("SKILL", skills);
            Map<UUID, float[]> categoryVectors = labelVectors("CATEGORY", categories);
            List<Map<String, Object>> skillItems = new ArrayList<>();
            for (NamedRef skill : skills) {
                double[] features = features(text, skill.name(), post, skillVectors.get(skill.id()), models.skillReference(), models.postReference());
                double probability = models.skillProbability(features);
                if (probability >= models.skillThreshold()) skillItems.add(item(skill, probability, features[2] == 1));
            }
            skillItems.sort(Comparator.comparingDouble((Map<String, Object> item) -> -(double) item.get("probability")));
            List<Map<String, Object>> categoryItems = new ArrayList<>();
            boolean byCosine = "embedding_cosine".equals(models.categoryMethod());
            for (NamedRef category : categories) {
                double[] features = features(text, category.name(), post, categoryVectors.get(category.id()), models.categoryReference(), models.postReference());
                categoryItems.add(item(category, byCosine ? features[0] : models.categoryProbability(features), features[2] == 1));
            }
            categoryItems.sort(Comparator.comparingDouble((Map<String, Object> item) -> -(double) item.get("probability")));
            log(principal, AiFeature.SKILL_SUGGEST, AiCallStatus.SUCCESS, started, null);
            Map<String, Object> result = available();
            result.put("skills", skillItems.subList(0, Math.min(MAX_SUGGESTED_SKILLS, skillItems.size())));
            result.put("categories", categoryItems.subList(0, Math.min(2, categoryItems.size())));
            return result;
        } catch (AiClientException error) {
            return failed(principal, AiFeature.SKILL_SUGGEST, started, error);
        }
    }

    public Map<String, Object> search(AuthPrincipal principal, String query) {
        String blocked = gate(principal, AiFeature.SEMANTIC_SEARCH);
        if (blocked != null) return unavailable(blocked, message(blocked));
        long started = System.nanoTime();
        try {
            List<Map<String, Object>> open = jobs.recruiting(1, 200, null, null, null, null, null).items();
            Map<UUID, float[]> documents = jobDocuments(open);
            String cacheKey = embeddings.model() + "\n" + query.strip().toLowerCase(java.util.Locale.ROOT);
            float[] queryVector = queryCache.get(cacheKey);
            if (queryVector == null) {
                queryVector = embeddings.embed(List.of(TextFeatures.asQuery(query.strip()))).get(0);
                queryCache.put(cacheKey, queryVector);
            }
            double alpha = models.searchAlpha();
            List<Map<String, Object>> items = new ArrayList<>();
            for (Map<String, Object> job : open) {
                UUID id = UUID.fromString(job.get("id").toString());
                float[] vector = documents.get(id);
                if (vector == null) continue;
                double semantic = TextFeatures.dot(queryVector, vector);
                double keyword = TextFeatures.keywordScore(query, text(job));
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("jobId", id);
                item.put("score", alpha * semantic + (1 - alpha) * keyword);
                item.put("semantic", semantic);
                item.put("keyword", keyword);
                items.add(item);
            }
            items.sort(Comparator.comparingDouble((Map<String, Object> item) -> -(double) item.get("score")));
            log(principal, AiFeature.SEMANTIC_SEARCH, AiCallStatus.SUCCESS, started, null);
            Map<String, Object> result = available();
            result.put("items", items);
            return result;
        } catch (AiClientException error) {
            return failed(principal, AiFeature.SEMANTIC_SEARCH, started, error);
        }
    }

    /**
     * DUPLICATE_JOBS: submitted posts of any company that read as the same job, by cosine of their document vectors.
     * Vectors are stored per post and recomputed only when the text changes, so a repeat check costs no embedding.
     */
    public Map<String, Object> similarJobs(AuthPrincipal principal, Map<String, Object> job) {
        String blocked = gate(principal, AiFeature.DUPLICATE_JOBS);
        if (blocked != null) return unavailable(blocked, message(blocked));
        long started = System.nanoTime();
        try {
            UUID jobId = UUID.fromString(job.get("id").toString());
            List<Map<String, Object>> others = jobs.duplicateCandidates(jobId, MAX_DUPLICATE_CANDIDATES);
            List<Map<String, Object>> all = new ArrayList<>(others);
            all.add(0, job);
            Map<UUID, float[]> vectors = jobDocuments(all);
            float[] self = vectors.get(jobId);
            double threshold = duplicates.threshold();
            List<Map<String, Object>> items = new ArrayList<>();
            int compared = 0;
            for (Map<String, Object> other : others) {
                float[] vector = vectors.get((UUID) other.get("id"));
                if (self == null || vector == null) continue;
                compared++;
                double cosine = TextFeatures.dot(self, vector);
                if (cosine < threshold) continue;
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("jobId", other.get("id"));
                item.put("title", other.get("title"));
                item.put("company", other.get("company"));
                item.put("sameCompany", other.get("companyId").toString().equals(((Map<?, ?>) job.get("company")).get("id").toString()));
                item.put("status", other.get("status"));
                item.put("similarity", cosine);
                items.add(item);
            }
            items.sort(Comparator.comparingDouble((Map<String, Object> item) -> -(double) item.get("similarity")));
            log(principal, AiFeature.DUPLICATE_JOBS, AiCallStatus.SUCCESS, started, null);
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("available", true);
            result.put("model", Map.of("version", duplicates.version(), "embedding", embeddings.model(), "threshold", threshold));
            result.put("compared", compared);
            result.put("candidates", others.size());
            result.put("items", items.subList(0, Math.min(MAX_DUPLICATES_SHOWN, items.size())));
            return result;
        } catch (AiClientException error) {
            return failed(principal, AiFeature.DUPLICATE_JOBS, started, error);
        }
    }

    /** Stored or fresh document vectors of any kind (help sections use this). Throws AiClientException. */
    Map<UUID, float[]> documentVectors(String kind, Map<UUID, String> texts) { return cached(kind, texts); }

    /** A query vector, from the in-memory cache when the same text was asked before. Throws AiClientException. */
    float[] queryVector(String query) {
        String cacheKey = embeddings.model() + "\n" + query.strip().toLowerCase(java.util.Locale.ROOT);
        float[] vector = queryCache.get(cacheKey);
        if (vector == null) {
            vector = embeddings.embed(List.of(TextFeatures.asQuery(query.strip()))).get(0);
            queryCache.put(cacheKey, vector);
        }
        return vector;
    }

    /** null when the call may go ahead, else the status explaining why not (a slot is taken here). */
    /**
     * SKILL_DUPLICATES: pairs of active skills that are probably one skill, by spelling ("ReactJS" / "React.js") and,
     * when embeddings are available, by meaning ("Machine Learning" / "Học máy"). Uses stored skill vectors and
     * embeds at most a bounded batch of missing ones; without Gemini it still returns the spelling matches.
     */
    public Map<String, Object> skillDuplicates(AuthPrincipal principal) {
        if (!ai.featureEnabled(AiFeature.SKILL_DUPLICATES)) return unavailable("DISABLED", message("DISABLED"));
        List<NamedRef> skills = taxonomy.activeSkills();
        Map<UUID, float[]> vectors = Map.of();
        String blocked = gate(principal, AiFeature.SKILL_DUPLICATES);
        if (blocked == null) {
            long started = System.nanoTime();
            try {
                vectors = labelVectors("SKILL", skills);
                log(principal, AiFeature.SKILL_DUPLICATES, AiCallStatus.SUCCESS, started, null);
            } catch (AiClientException error) {
                failed(principal, AiFeature.SKILL_DUPLICATES, started, error);
            }
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("available", true);
        result.put("byMeaning", !vectors.isEmpty());
        result.put("checked", skills.size());
        result.put("pairs", duplicateSkills(skills, vectors, taxonomy.skillUsage()));
        return result;
    }

    static final double SAME_MEANING = 0.93;
    static final int MAX_DUPLICATE_SKILLS = 30;

    /** Pure part, unit tested. Spelling matches first, then by meaning, most similar first; the more used skill is listed first. */
    static List<Map<String, Object>> duplicateSkills(List<NamedRef> skills, Map<UUID, float[]> vectors, Map<UUID, Long> usage) {
        List<Map<String, Object>> pairs = new ArrayList<>();
        for (int i = 0; i < skills.size(); i++) {
            for (int j = i + 1; j < skills.size(); j++) {
                NamedRef a = skills.get(i), b = skills.get(j);
                boolean spelling = skillKey(a.name()).equals(skillKey(b.name()));
                float[] va = vectors.get(a.id()), vb = vectors.get(b.id());
                double meaning = va == null || vb == null ? 0 : TextFeatures.dot(va, vb);
                if (!spelling && meaning < SAME_MEANING) continue;
                boolean aFirst = usage.getOrDefault(a.id(), 0L) >= usage.getOrDefault(b.id(), 0L);
                Map<String, Object> pair = new LinkedHashMap<>();
                pair.put("reason", spelling ? "SPELLING" : "MEANING");
                pair.put("similarity", spelling ? 1.0 : Math.round(meaning * 100) / 100.0);
                pair.put("keep", skillSide(aFirst ? a : b, usage));
                pair.put("other", skillSide(aFirst ? b : a, usage));
                pairs.add(pair);
            }
        }
        pairs.sort(Comparator.comparing((Map<String, Object> p) -> !"SPELLING".equals(p.get("reason")))
                .thenComparingDouble(p -> -(double) p.get("similarity")));
        return pairs.size() > MAX_DUPLICATE_SKILLS ? pairs.subList(0, MAX_DUPLICATE_SKILLS) : pairs;
    }

    /** Case, accents, spaces, punctuation and a trailing "js" do not make a different skill: "React.JS" = "react". */
    static String skillKey(String name) {
        String plain = java.text.Normalizer.normalize(name, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}+", "")
                .replace('đ', 'd').replace('Đ', 'D').toLowerCase(java.util.Locale.ROOT).replaceAll("[^a-z0-9+#]+", "");
        return plain.length() > 3 && plain.endsWith("js") ? plain.substring(0, plain.length() - 2) : plain;
    }

    private static Map<String, Object> skillSide(NamedRef skill, Map<UUID, Long> usage) {
        Map<String, Object> side = new LinkedHashMap<>();
        side.put("id", skill.id());
        side.put("name", skill.name());
        side.put("used", usage.getOrDefault(skill.id(), 0L));
        return side;
    }

    private String gate(AuthPrincipal principal, AiFeature feature) {
        if (!properties.configured() || !models.available()) return "NOT_CONFIGURED";
        if (!ai.featureEnabled(feature)) return "DISABLED";
        Integer limit = ai.featureLimit(feature).orElse(null);
        if (limit != null && !ai.reserveFeatureCall(principal.userId(), feature, limit)) {
            log(principal, feature, AiCallStatus.RATE_LIMITED, System.nanoTime(), null);
            return "RATE_LIMITED";
        }
        return null;
    }

    private Map<UUID, float[]> labelVectors(String kind, List<NamedRef> labels) {
        Map<UUID, String> texts = new LinkedHashMap<>();
        labels.forEach(label -> texts.put(label.id(), TextFeatures.asSimilarity(label.name())));
        return cached(kind, texts);
    }

    private Map<UUID, float[]> jobDocuments(List<Map<String, Object>> open) {
        Map<UUID, String> texts = new LinkedHashMap<>();
        for (Map<String, Object> job : open) {
            texts.put(UUID.fromString(job.get("id").toString()), TextFeatures.asDocument(job.get("title").toString(),
                    job.get("description") + " " + job.get("requirements")));
        }
        return cached("JOB_DOCUMENT", texts);
    }

    /** Stored vectors whose text has not changed; the rest are embedded now (bounded per request) and stored. */
    private Map<UUID, float[]> cached(String kind, Map<UUID, String> texts) {
        Map<UUID, TextEmbeddingRepository.Stored> stored = store.find(kind, texts.keySet());
        Map<UUID, float[]> result = new LinkedHashMap<>();
        List<UUID> missing = new ArrayList<>();
        for (Map.Entry<UUID, String> entry : texts.entrySet()) {
            TextEmbeddingRepository.Stored hit = stored.get(entry.getKey());
            if (hit != null && hit.contentHash().equals(hash(entry.getValue()))) result.put(entry.getKey(), hit.vector());
            else if (missing.size() < MAX_JOBS_EMBEDDED_PER_REQUEST) missing.add(entry.getKey());
        }
        if (!missing.isEmpty()) {
            List<float[]> vectors = embeddings.embed(missing.stream().map(texts::get).toList());
            for (int i = 0; i < missing.size(); i++) {
                UUID id = missing.get(i);
                store.save(kind, id, embeddings.model(), hash(texts.get(id)), vectors.get(i));
                result.put(id, vectors.get(i));
            }
        }
        return result;
    }

    static double[] features(String text, String label, List<float[]> post, float[] labelVector, float[][] reference, float[][] posts) {
        double[] mention = TextFeatures.mention(text, label);
        double full = labelVector == null ? 0 : TextFeatures.dot(post.get(0), labelVector);
        double title = labelVector == null ? 0 : TextFeatures.dot(post.get(1), labelVector);
        double[] relative = TextFeatures.relative(full, post.get(0), reference);
        double z = labelVector == null ? 0 : TextFeatures.labelZ(full, labelVector, posts);
        return new double[] {full, title, mention[0], mention[1], relative[0], relative[1], z};
    }

    private static Map<String, Object> item(NamedRef ref, double probability, boolean mentioned) {
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("id", ref.id());
        item.put("name", ref.name());
        item.put("probability", probability);
        item.put("mentioned", mentioned);
        return item;
    }

    private Map<String, Object> available() {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("available", true);
        result.put("model", Map.of("version", models.version(), "embedding", embeddings.model(),
                "trainedOn", models.meta().path("trainedOn").asText()));
        return result;
    }

    private Map<String, Object> failed(AuthPrincipal principal, AiFeature feature, long started, AiClientException error) {
        log(principal, feature, AiCallStatus.FAILED, started, error.code());
        Integer limit = ai.featureLimit(feature).orElse(null);
        if (limit != null && error.providerOverloaded()) ai.releaseFeatureCall(principal.userId(), feature);
        return unavailable("FAILED", "AI đang lỗi hoặc quá tải nên tạm dùng cách tìm thường. Vui lòng thử lại sau.");
    }

    private static Map<String, Object> unavailable(String status, String message) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("available", false);
        result.put("status", status);
        result.put("message", message);
        return result;
    }

    private static String message(String status) {
        return switch (status) {
            case "DISABLED" -> "Nhà trường đang tắt chức năng này.";
            case "RATE_LIMITED" -> "Bạn đã dùng hết lượt của chức năng này hôm nay.";
            default -> "Hệ thống chưa cấu hình AI.";
        };
    }

    private void log(AuthPrincipal principal, AiFeature feature, AiCallStatus status, long started, String errorCode) {
        int latency = (int) Math.min(Integer.MAX_VALUE, (System.nanoTime() - started) / 1_000_000);
        ai.logCall(principal.userId(), principal.role(), feature, null, status, embeddings.model(),
                status == AiCallStatus.RATE_LIMITED ? null : latency, null, null, errorCode);
    }

    private String hash(String text) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest((embeddings.model() + "\n" + text).getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException error) {
            throw new IllegalStateException(error);
        }
    }

    private static String text(Map<String, Object> job) {
        return TextFeatures.jobText(job.get("title").toString(), String.valueOf(job.get("description")), String.valueOf(job.get("requirements")));
    }

    private static String blankToEmpty(String value) { return value == null ? "" : value.strip(); }
}
