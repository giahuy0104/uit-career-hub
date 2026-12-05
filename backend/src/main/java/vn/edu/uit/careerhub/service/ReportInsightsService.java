package vn.edu.uit.careerhub.service;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;

import vn.edu.uit.careerhub.dto.ReportFilters;
import vn.edu.uit.careerhub.dto.response.AiSuggestion;
import vn.edu.uit.careerhub.repository.ReportingRepository;
import vn.edu.uit.careerhub.security.AuthPrincipal;

/** AI readings of the UIT application report. */
@Service
public class ReportInsightsService {
    private final ReportingRepository reports;
    private final AiAssistantService ai;

    public ReportInsightsService(ReportingRepository reports, AiAssistantService ai) {
        this.reports = reports;
        this.ai = ai;
    }

    /** REPORT_NARRATIVE for the report as currently filtered. */
    public AiSuggestion narrative(AuthPrincipal principal, ReportFilters filters) {
        Map<String, Object> groups = reports.breakdowns(filters);
        UUID viewId = UUID.nameUUIDFromBytes(("report:" + filters).getBytes(StandardCharsets.UTF_8));
        return ai.narrateReport(principal, viewId, scope(filters, groups), reports.summary(filters), groups);
    }

    /** The filters in words. The free-text query is not repeated: it may hold a student's name or code. */
    static String scope(ReportFilters f, Map<String, Object> groups) {
        List<String> parts = new ArrayList<>();
        if (f.fromDate() != null || f.toDate() != null) {
            parts.add("hồ sơ nộp " + (f.fromDate() == null ? "" : "từ " + f.fromDate() + " ") + (f.toDate() == null ? "" : "đến " + f.toDate()));
        }
        if (isSet(f.faculty())) parts.add("khoa " + f.faculty());
        if (isSet(f.major())) parts.add("ngành " + f.major());
        if (isSet(f.cohort())) parts.add("khoá " + f.cohort());
        if (f.companyId() != null && groups.get("companies") instanceof List<?> companies && !companies.isEmpty()) {
            parts.add("doanh nghiệp " + ((Map<?, ?>) companies.get(0)).get("label"));
        }
        if (isSet(f.status())) parts.add("trạng thái " + f.status());
        if (isSet(f.opportunityType())) parts.add("loại cơ hội " + f.opportunityType());
        if (isSet(f.query())) parts.add("có lọc thêm theo từ khoá");
        return parts.isEmpty() ? "toàn bộ hồ sơ" : String.join(", ", parts).replaceAll("\s+", " ").strip();
    }

    private static boolean isSet(String value) { return value != null && !value.isBlank(); }
}
