package vn.edu.uit.careerhub.service;

import static vn.edu.uit.careerhub.service.AiPrompts.DATA_RULE;
import static vn.edu.uit.careerhub.service.AiPrompts.array;
import static vn.edu.uit.careerhub.service.AiPrompts.data;
import static vn.edu.uit.careerhub.service.AiPrompts.object;
import static vn.edu.uit.careerhub.service.AiPrompts.string;
import static vn.edu.uit.careerhub.service.AiPrompts.strings;
import static vn.edu.uit.careerhub.service.AiPrompts.text;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import vn.edu.uit.careerhub.ai.AiPrompt;

/**
 * Prompts and output clean-up for the Đợt E Gemini features. Kept apart from {@link AiPrompts} so neither file
 * grows past what one reader can hold; the helpers are shared from there.
 */
final class AiInsightPrompts {
    private AiInsightPrompts() {}

    // ---- REPORT_NARRATIVE: written reading of the application report for UIT ------------------------------

    private static final String REPORT_SYSTEM = """
            Bạn là trợ lý phân tích số liệu tuyển dụng và thực tập cho Phòng Quan hệ Doanh nghiệp của Trường Đại học Công nghệ Thông tin (UIT).
            Dữ liệu là số liệu tổng hợp của báo cáo hồ sơ ứng tuyển theo bộ lọc cán bộ đang chọn.
            Nhiệm vụ:
            - "headline": 1 câu nêu điều quan trọng nhất của kỳ báo cáo.
            - "findings": 3-5 nhận xét, mỗi nhận xét 1 câu và có ít nhất một con số lấy từ dữ liệu (số hồ sơ, tỉ lệ, khoa, doanh nghiệp).
            - "concerns": tối đa 3 điểm đáng lo (ví dụ khoa có nhiều hồ sơ nhưng ít người có việc, doanh nghiệp để hồ sơ chờ lâu); để rỗng nếu không có.
            - "actions": tối đa 3 việc cụ thể Phòng nên làm tiếp theo.
            Quy tắc:
            - Chỉ dùng con số có trong dữ liệu; được tính tỉ lệ từ các con số đó nhưng không bịa thêm số, không suy đoán nguyên nhân không có căn cứ.
            - Nếu số hồ sơ quá ít (dưới 10) thì nói rõ số liệu còn ít, chưa đủ để kết luận.
            - Không nêu tên sinh viên.
            - %s
            - Trả lời bằng tiếng Việt, đúng cấu trúc JSON được yêu cầu.
            """.formatted(DATA_RULE);

    private static final Map<String, String> STATUS_NAMES = Map.ofEntries(
            Map.entry("UIT_REVIEWING", "UIT đang duyệt"), Map.entry("NEEDS_SUPPLEMENT", "cần bổ sung"),
            Map.entry("FORWARDED_TO_COMPANY", "đã chuyển doanh nghiệp"), Map.entry("COMPANY_REVIEWING", "doanh nghiệp đang xem"),
            Map.entry("INTERVIEW_INVITED", "mời phỏng vấn"), Map.entry("NOT_SUITABLE", "không phù hợp"),
            Map.entry("INTERVIEW_FAILED", "chưa đạt phỏng vấn"), Map.entry("OFFER_PENDING_STUDENT", "chờ sinh viên trả lời offer"),
            Map.entry("ACCEPTED_PENDING_UIT_CONFIRMATION", "chờ UIT xác nhận"), Map.entry("HIRED", "đã nhận việc"),
            Map.entry("OFFER_DECLINED", "từ chối offer"), Map.entry("UIT_REJECTED", "UIT từ chối"), Map.entry("WITHDRAWN", "đã rút"));

    private static final Map<String, String> TYPE_NAMES = Map.of("INTERNSHIP", "thực tập", "FRESHER", "fresher",
            "FULL_TIME", "toàn thời gian", "PART_TIME", "bán thời gian");

    /** {@code scope} describes the filters in words; {@code summary} and {@code groups} come from ReportingRepository. */
    static AiPrompt reportNarrative(String scope, Map<String, Object> summary, Map<String, Object> groups) {
        List<String> lines = new ArrayList<>();
        lines.add("<so_lieu_bao_cao>");
        lines.add("Phạm vi: " + data(scope));
        lines.add("Tổng hồ sơ: " + summary.get("totalApplications") + " · Sinh viên: " + summary.get("uniqueStudents")
                + " · Doanh nghiệp: " + summary.get("companyCount") + " · Đã nhận việc: " + summary.get("hiredCount")
                + " (" + percent(((Number) summary.get("hiredRate")).doubleValue()) + " số hồ sơ)");
        List<String> statuses = new ArrayList<>();
        for (Object row : AiPrompts.list(summary.get("statusCounts"))) {
            Map<?, ?> item = (Map<?, ?>) row;
            statuses.add(STATUS_NAMES.getOrDefault(text(item.get("status")), text(item.get("status"))) + " " + item.get("count"));
        }
        lines.add("Theo trạng thái: " + (statuses.isEmpty() ? "—" : String.join(", ", statuses)));
        lines.add("Hồ sơ chờ UIT duyệt quá 3 ngày: " + groups.get("waitingAtUitOver3Days"));
        group(lines, "Theo khoa", groups.get("faculties"), Map.of());
        group(lines, "Theo doanh nghiệp (8 doanh nghiệp nhiều hồ sơ nhất)", groups.get("companies"), Map.of());
        group(lines, "Theo loại cơ hội", groups.get("opportunityTypes"), TYPE_NAMES);
        lines.add("</so_lieu_bao_cao>");
        return new AiPrompt(REPORT_SYSTEM, String.join("\n", lines), reportSchema());
    }

    private static void group(List<String> lines, String title, Object rows, Map<String, String> names) {
        lines.add(title + ":");
        List<?> items = AiPrompts.list(rows);
        if (items.isEmpty()) lines.add("- (không có)");
        for (Object row : items) {
            Map<?, ?> item = (Map<?, ?>) row;
            String label = text(item.get("label"));
            lines.add("- " + data(names.getOrDefault(label, label.isEmpty() ? "(chưa ghi)" : label)) + ": " + item.get("applications")
                    + " hồ sơ, " + item.get("students") + " sinh viên, " + item.get("hired") + " nhận việc, "
                    + item.get("stalled") + " hồ sơ chờ doanh nghiệp quá 14 ngày");
        }
    }

    static Map<String, Object> normalizeReportNarrative(Map<String, Object> raw) {
        String headline = text(raw.get("headline"));
        if (headline.isEmpty()) throw new IllegalArgumentException("Thiếu headline");
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("headline", headline);
        result.put("findings", strings(raw.get("findings"), 5));
        result.put("concerns", strings(raw.get("concerns"), 3));
        result.put("actions", strings(raw.get("actions"), 3));
        return result;
    }

    private static Map<String, Object> reportSchema() {
        return object(Map.of("headline", string(), "findings", array(string()), "concerns", array(string()), "actions", array(string())),
                List.of("headline", "findings", "concerns", "actions"));
    }

    static String percent(double share) {
        return String.format(Locale.ROOT, "%.1f%%", share * 100).replace('.', ',');
    }
}
