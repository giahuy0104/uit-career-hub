package vn.edu.uit.careerhub.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.stereotype.Service;

import vn.edu.uit.careerhub.config.AiProperties;
import vn.edu.uit.careerhub.dto.response.AiSuggestion;
import vn.edu.uit.careerhub.enums.AiFeature;
import vn.edu.uit.careerhub.repository.AiRepository;
import vn.edu.uit.careerhub.school.SchoolIndex;
import vn.edu.uit.careerhub.school.SchoolSiteClient;
import vn.edu.uit.careerhub.school.SchoolSiteException;
import vn.edu.uit.careerhub.security.AuthPrincipal;

/**
 * SCHOOL_ASSISTANT: companies and UIT staff ask about the school and get an answer from uit.edu.vn, with links.
 *
 * <p>Questions that are not about the school are stopped in two places: first the words of the question must match
 * pages of the site (otherwise it is refused here and no AI call is made), then the model itself is told to answer
 * only about the school and to flag anything else, which is refused the same way.
 */
@Service
public class SchoolAssistantService {
    static final int PAGES = 3;
    static final String REFUSED = "Mình chỉ hỗ trợ thông tin về Trường Đại học Công nghệ Thông tin (UIT), như tuyển sinh, đào tạo, "
            + "học phí, thông báo, quy chế hay hợp tác doanh nghiệp. Câu hỏi này nằm ngoài phạm vi đó nên mình không trả lời được.";
    static final String NOT_FOUND = "Mình chưa tìm thấy thông tin này trên uit.edu.vn. Bạn thử hỏi cụ thể hơn, hoặc xem trực tiếp tại "
            + SchoolSiteClient.HOME;

    private final SchoolSiteClient site;
    private final AiAssistantService ai;
    private final AiRepository settings;
    private final AiProperties properties;

    public SchoolAssistantService(SchoolSiteClient site, AiAssistantService ai, AiRepository settings, AiProperties properties) {
        this.site = site;
        this.ai = ai;
        this.settings = settings;
        this.properties = properties;
    }

    public Map<String, Object> ask(AuthPrincipal principal, String question) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("site", SchoolSiteClient.HOME);
        if (!properties.generationConfigured()) return unavailable(result, "Hệ thống chưa cấu hình AI nên chưa trả lời được.");
        if (!settings.enabled() || !settings.featureEnabled(AiFeature.SCHOOL_ASSISTANT)) {
            return unavailable(result, "Nhà trường đang tắt trợ lý thông tin nhà trường.");
        }
        SchoolIndex index;
        try {
            index = site.index();
        } catch (SchoolSiteException error) {
            return unavailable(result, "Chưa truy cập được uit.edu.vn lúc này. Vui lòng thử lại sau.");
        }
        List<SchoolIndex.Hit> hits = index.search(question, PAGES);
        if (hits.isEmpty()) return refused(result, REFUSED);

        List<SchoolSiteClient.Page> pages = new ArrayList<>();
        for (SchoolIndex.Hit hit : hits) {
            Optional<SchoolSiteClient.Page> page = site.page(hit.url());
            page.ifPresent(pages::add);
        }
        if (pages.isEmpty()) return unavailable(result, "Chưa đọc được nội dung từ uit.edu.vn lúc này. Vui lòng thử lại sau.");

        AiSuggestion answer = ai.answerSchool(principal, question,
                pages.stream().map(p -> new String[]{p.title().isEmpty() ? p.url() : p.title(), p.url(), p.text()}).toList());
        result.put("available", true);
        result.put("suggestion", answer);
        if (!answer.available()) {
            result.put("answered", false);
            result.put("message", answer.message());
            return result;
        }
        Map<String, Object> body = answer.result();
        if (Boolean.FALSE.equals(body.get("inScope"))) return refused(result, REFUSED);
        if (!Boolean.TRUE.equals(body.get("covered"))) {
            result.put("answered", false);
            result.put("message", NOT_FOUND);
            return result;
        }
        List<Map<String, String>> sources = new ArrayList<>();
        for (Object number : (List<?>) body.get("sources")) {
            SchoolSiteClient.Page page = pages.get(((Number) number).intValue() - 1);
            sources.add(Map.of("title", page.title().isEmpty() ? page.url() : page.title(), "url", page.url()));
        }
        result.put("answered", true);
        result.put("sources", sources);
        return result;
    }

    private static Map<String, Object> refused(Map<String, Object> result, String message) {
        result.put("available", true);
        result.put("answered", false);
        result.put("refused", true);
        result.put("message", message);
        return result;
    }

    private static Map<String, Object> unavailable(Map<String, Object> result, String message) {
        result.put("available", false);
        result.put("message", message);
        return result;
    }
}
