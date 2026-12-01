package vn.edu.uit.careerhub.service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;

import vn.edu.uit.careerhub.ai.AiClientException;
import vn.edu.uit.careerhub.config.AiProperties;
import vn.edu.uit.careerhub.dto.response.AiSuggestion;
import vn.edu.uit.careerhub.enums.AiFeature;
import vn.edu.uit.careerhub.ml.HelpGuide;
import vn.edu.uit.careerhub.ml.TextFeatures;
import vn.edu.uit.careerhub.repository.AiRepository;
import vn.edu.uit.careerhub.security.AuthPrincipal;

/**
 * HELP_ASSISTANT: questions about using the system, answered only from the help guide. The question is compared
 * with every guide section by embedding; when even the best section is not close enough the answer is "not in the
 * guide" and Gemini is not called, so nothing outside the guide is invented.
 */
@Service
public class HelpAssistantService {
    private final HelpGuide guide;
    private final TextIntelligenceService text;
    private final AiAssistantService ai;
    private final AiRepository settings;
    private final AiProperties properties;

    public HelpAssistantService(HelpGuide guide, TextIntelligenceService text, AiAssistantService ai, AiRepository settings,
            AiProperties properties) {
        this.guide = guide;
        this.text = text;
        this.ai = ai;
        this.settings = settings;
        this.properties = properties;
    }

    public Map<String, Object> ask(AuthPrincipal principal, String question) {
        Map<String, Object> result = new LinkedHashMap<>();
        if (!properties.configured()) return unavailable(result, "Hệ thống chưa cấu hình AI nên chưa trả lời được.");
        if (!settings.enabled() || !settings.featureEnabled(AiFeature.HELP_ASSISTANT)) {
            return unavailable(result, "Nhà trường đang tắt trợ lý hỏi đáp.");
        }
        List<HelpGuide.Section> sections = guide.sections();
        List<Map.Entry<HelpGuide.Section, Double>> ranked = new ArrayList<>();
        try {
            Map<UUID, String> documents = new LinkedHashMap<>();
            sections.forEach(s -> documents.put(s.id(), TextFeatures.asDocument(s.title(), s.body())));
            Map<UUID, float[]> vectors = text.documentVectors("HELP_CHUNK", documents);
            float[] query = text.queryVector(question);
            for (HelpGuide.Section section : sections) {
                float[] vector = vectors.get(section.id());
                if (vector != null) ranked.add(Map.entry(section, TextFeatures.dot(query, vector)));
            }
        } catch (AiClientException error) {
            return unavailable(result, "AI đang lỗi hoặc quá tải nên chưa trả lời được. Vui lòng thử lại sau.");
        }
        ranked.sort(Comparator.comparingDouble((Map.Entry<HelpGuide.Section, Double> e) -> -e.getValue()));
        List<Map.Entry<HelpGuide.Section, Double>> top = ranked.subList(0, Math.min(guide.topK(), ranked.size()));
        result.put("available", true);
        result.put("retrieval", Map.of("version", guide.version(), "threshold", guide.threshold(),
                "bestScore", top.isEmpty() ? 0.0 : top.get(0).getValue()));
        if (top.isEmpty() || top.get(0).getValue() < guide.threshold()) {
            result.put("answered", false);
            result.put("message", "Hướng dẫn sử dụng chưa có thông tin cho câu hỏi này. Bạn có thể hỏi cách dùng một màn hình cụ thể, "
                    + "hoặc liên hệ bộ phận phụ trách của UIT.");
            result.put("sources", List.of());
            return result;
        }
        AiSuggestion answer = ai.answerHelp(principal, question,
                top.stream().map(e -> new String[]{e.getKey().title(), e.getKey().body()}).toList());
        result.put("answered", answer.available());
        result.put("suggestion", answer);
        List<String> titles = top.stream().map(e -> e.getKey().title()).toList();
        List<String> used = new ArrayList<>();
        if (answer.result() != null && answer.result().get("sources") instanceof List<?> sources) {
            for (Object index : sources) used.add(titles.get(((Number) index).intValue() - 1));
        }
        result.put("sources", used.isEmpty() ? titles : used);
        return result;
    }

    private static Map<String, Object> unavailable(Map<String, Object> result, String message) {
        result.put("available", false);
        result.put("message", message);
        return result;
    }
}
