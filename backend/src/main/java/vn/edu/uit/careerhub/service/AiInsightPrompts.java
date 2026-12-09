package vn.edu.uit.careerhub.service;

import static vn.edu.uit.careerhub.service.AiPrompts.DATA_RULE;
import static vn.edu.uit.careerhub.service.AiPrompts.array;
import static vn.edu.uit.careerhub.service.AiPrompts.data;
import static vn.edu.uit.careerhub.service.AiPrompts.enumOf;
import static vn.edu.uit.careerhub.service.AiPrompts.object;
import static vn.edu.uit.careerhub.service.AiPrompts.orDash;
import static vn.edu.uit.careerhub.service.AiPrompts.orEmpty;
import static vn.edu.uit.careerhub.service.AiPrompts.string;
import static vn.edu.uit.careerhub.service.AiPrompts.strings;
import static vn.edu.uit.careerhub.service.AiPrompts.text;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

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

    // ---- JOB_DRAFT_REVIEW: help the company write the post before UIT reviews it -------------------------

    static final Set<String> DRAFT_FIELDS = Set.of("title", "description", "requirements", "benefits", "general");
    static final int MAX_REWRITE = 4000;

    private static final String DRAFT_SYSTEM = """
            Bạn là trợ lý giúp doanh nghiệp viết tin tuyển dụng thực tập/việc làm cho sinh viên Công nghệ thông tin
            của Trường Đại học Công nghệ Thông tin (UIT) trước khi gửi UIT duyệt.
            Nhiệm vụ:
            - "overall": 1-2 câu nhận xét chung về độ rõ ràng của tin.
            - "issues": tối đa 5 điểm nên sửa, mỗi mục có "field" (title, description, requirements, benefits hoặc general),
              "comment" (1 câu nêu vấn đề) và "suggestion" (việc cụ thể nên làm).
              Ưu tiên: sinh viên sẽ làm gì hằng ngày, công nghệ dùng, yêu cầu có hợp với thực tập không, thời gian, người hướng dẫn, quyền lợi.
            - "description": bản viết lại của phần mô tả công việc, rõ ràng, chia ý bằng gạch đầu dòng; để rỗng nếu bản gốc đã tốt.
            - "requirements": bản viết lại của phần yêu cầu, tách "bắt buộc" và "ưu tiên"; để rỗng nếu bản gốc đã tốt.
            Quy tắc:
            - Giữ đúng nội dung doanh nghiệp đã viết; không thêm mức lương, phụ cấp, công nghệ hay quyền lợi mà tin không nói tới.
              Chỗ còn thiếu thì ghi trong "issues", không tự bịa.
            - Không viết yêu cầu phân biệt giới tính, tuổi, ngoại hình, quê quán; không yêu cầu sinh viên đóng bất kỳ khoản phí nào.
            - %s
            - Trả lời bằng tiếng Việt, đúng cấu trúc JSON được yêu cầu.
            """.formatted(DATA_RULE);

    static AiPrompt jobDraft(String title, String opportunityType, String workMode, String location, Object positions, Object deadline,
            String description, String requirements, String benefits, List<String> skills) {
        String user = String.join("\n",
                "<tin_nhap>",
                "Tiêu đề: " + orDash(title),
                "Loại cơ hội: " + orDash(opportunityType) + " · Hình thức: " + orDash(workMode) + " · Địa điểm: " + orDash(location),
                "Số lượng: " + (positions == null ? "—" : positions) + " · Hạn nộp: " + (deadline == null ? "—" : deadline),
                "Kỹ năng gắn với tin: " + (skills.isEmpty() ? "—" : data(String.join(", ", skills))),
                "Mô tả công việc: " + orEmpty(clip(description, MAX_REWRITE)),
                "Yêu cầu: " + orEmpty(clip(requirements, MAX_REWRITE)),
                "Quyền lợi: " + orEmpty(clip(benefits, 1500)),
                "</tin_nhap>", "");
        return new AiPrompt(DRAFT_SYSTEM, user, draftSchema());
    }

    static Map<String, Object> normalizeJobDraft(Map<String, Object> raw) {
        String overall = text(raw.get("overall"));
        if (overall.isEmpty()) throw new IllegalArgumentException("Thiếu overall");
        List<Map<String, Object>> issues = new ArrayList<>();
        for (Object item : AiPrompts.list(raw.get("issues"))) {
            if (!(item instanceof Map<?, ?> issue) || issues.size() == 5) continue;
            String field = text(issue.get("field"));
            String comment = text(issue.get("comment"));
            if (comment.isEmpty()) continue;
            Map<String, Object> clean = new LinkedHashMap<>();
            clean.put("field", DRAFT_FIELDS.contains(field) ? field : "general");
            clean.put("comment", comment);
            clean.put("suggestion", text(issue.get("suggestion")));
            issues.add(clean);
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("overall", overall);
        result.put("issues", issues);
        result.put("description", clip(text(raw.get("description")), MAX_REWRITE));
        result.put("requirements", clip(text(raw.get("requirements")), MAX_REWRITE));
        return result;
    }

    private static Map<String, Object> draftSchema() {
        return object(Map.of("overall", string(),
                "issues", array(object(Map.of("field", enumOf(List.copyOf(new java.util.TreeSet<>(DRAFT_FIELDS))), "comment", string(),
                        "suggestion", string()), List.of("field", "comment", "suggestion"))),
                "description", string(), "requirements", string()),
                List.of("overall", "issues", "description", "requirements"));
    }

    static String clip(String value, int max) {
        return value == null || value.length() <= max ? value : value.substring(0, max);
    }

    // ---- INTERVIEW_QUESTIONS: questions for the company's interviewer --------------------------------------

    static final Set<String> QUESTION_KINDS = Set.of("TECHNICAL", "EXPERIENCE", "BEHAVIORAL");

    private static final String QUESTIONS_SYSTEM = """
            Bạn là trợ lý giúp người phỏng vấn của doanh nghiệp chuẩn bị buổi phỏng vấn sinh viên Công nghệ thông tin
            của Trường Đại học Công nghệ Thông tin (UIT) cho một vị trí thực tập/việc làm.
            Dữ liệu gồm tin tuyển dụng và kỹ năng sinh viên tự khai báo: kỹ năng khớp với tin, kỹ năng tin cần mà sinh viên chưa khai báo.
            Nhiệm vụ:
            - "focusAreas": tối đa 3 điểm nên tập trung kiểm tra, mỗi điểm 1 câu.
            - "questions": 6-8 câu hỏi, mỗi câu có "question", "kind" (TECHNICAL: kiến thức kỹ thuật; EXPERIENCE: dự án, việc đã làm;
              BEHAVIORAL: cách làm việc, phối hợp), "skill" (kỹ năng liên quan, có thể rỗng) và "listenFor" (1 câu: câu trả lời tốt nên có gì).
              Với kỹ năng sinh viên chưa khai báo, hỏi theo hướng tìm hiểu mức độ đã biết và khả năng học, không bắt bẻ.
            Quy tắc:
            - Câu hỏi phù hợp trình độ sinh viên thực tập, gắn với công việc trong tin.
            - Không hỏi về tuổi, giới tính, hôn nhân, tôn giáo, quê quán, sức khoẻ hay thông tin cá nhân không liên quan công việc.
            - Không đánh giá hay kết luận về sinh viên.
            - %s
            - Trả lời bằng tiếng Việt, đúng cấu trúc JSON được yêu cầu.
            """.formatted(DATA_RULE);

    static AiPrompt interviewQuestions(String title, String opportunityType, String description, String requirements,
            List<String> matched, List<String> missing, List<String> otherSkills) {
        String user = String.join("\n",
                "<phong_van>",
                "Vị trí: " + orDash(title) + " · Loại cơ hội: " + orDash(opportunityType),
                "Mô tả công việc: " + orEmpty(clip(description, 2000)),
                "Yêu cầu: " + orEmpty(clip(requirements, 2000)),
                "Kỹ năng khớp với tin: " + names(matched),
                "Kỹ năng tin cần mà sinh viên chưa khai báo: " + names(missing),
                "Kỹ năng khác sinh viên khai báo: " + names(otherSkills),
                "</phong_van>", "");
        return new AiPrompt(QUESTIONS_SYSTEM, user, questionsSchema());
    }

    static Map<String, Object> normalizeInterviewQuestions(Map<String, Object> raw) {
        List<Map<String, Object>> questions = new ArrayList<>();
        for (Object item : AiPrompts.list(raw.get("questions"))) {
            if (!(item instanceof Map<?, ?> given) || questions.size() == 8) continue;
            String question = text(given.get("question"));
            if (question.isEmpty()) continue;
            String kind = text(given.get("kind")).toUpperCase(Locale.ROOT);
            Map<String, Object> clean = new LinkedHashMap<>();
            clean.put("question", question);
            clean.put("kind", QUESTION_KINDS.contains(kind) ? kind : "TECHNICAL");
            clean.put("skill", text(given.get("skill")));
            clean.put("listenFor", text(given.get("listenFor")));
            questions.add(clean);
        }
        if (questions.isEmpty()) throw new IllegalArgumentException("Không có câu hỏi");
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("focusAreas", strings(raw.get("focusAreas"), 3));
        result.put("questions", questions);
        return result;
    }

    private static Map<String, Object> questionsSchema() {
        return object(Map.of("focusAreas", array(string()),
                "questions", array(object(Map.of("question", string(), "kind", enumOf(List.of("TECHNICAL", "EXPERIENCE", "BEHAVIORAL")),
                        "skill", string(), "listenFor", string()), List.of("question", "kind", "skill", "listenFor")))),
                List.of("focusAreas", "questions"));
    }

    static final int MAX_NOTE = 800;

    private static final String REJECTION_SYSTEM = """
            Bạn giúp doanh nghiệp viết lời nhắn gửi sinh viên Công nghệ thông tin của Trường Đại học Công nghệ Thông tin (UIT)
            khi hồ sơ ứng tuyển thực tập/việc làm không được chọn. Lời nhắn được UIT và sinh viên đọc.
            Dữ liệu gồm vị trí, giai đoạn (sàng lọc hồ sơ hoặc sau phỏng vấn), kỹ năng khớp và kỹ năng tin cần mà sinh viên chưa khai báo,
            và có thể có lý do ngắn doanh nghiệp tự ghi.
            Nhiệm vụ: "note" là lời nhắn 3-5 câu, xưng "chúng tôi", gọi "bạn":
            - cảm ơn sinh viên đã ứng tuyển, nói rõ lần này hồ sơ chưa phù hợp với vị trí;
            - nêu 1-2 điểm cụ thể nên bổ sung, dựa trên kỹ năng còn thiếu hoặc lý do doanh nghiệp ghi; ghi nhận 1 điểm mạnh nếu có kỹ năng khớp;
            - kết thúc bằng lời động viên ngắn.
            "improvements": tối đa 3 gợi ý ngắn (mỗi gợi ý vài từ) để sinh viên học thêm.
            Quy tắc:
            - Lịch sự, tôn trọng, không chê bai, không so sánh với ứng viên khác, không hứa hẹn tuyển sau.
            - Không nhắc tuổi, giới tính, hôn nhân, tôn giáo, quê quán, sức khoẻ.
            - Không bịa điểm yếu không có trong dữ liệu.
            - %s
            - Trả lời bằng tiếng Việt, đúng cấu trúc JSON được yêu cầu.
            """.formatted(DATA_RULE);

    static AiPrompt rejectionNote(String title, String stage, List<String> matched, List<String> missing, String hint) {
        String user = String.join("\n",
                "<tu_choi>",
                "Vị trí: " + orDash(title),
                "Giai đoạn: " + ("INTERVIEW".equals(stage) ? "sau phỏng vấn" : "sàng lọc hồ sơ"),
                "Kỹ năng khớp với tin: " + names(matched),
                "Kỹ năng tin cần mà sinh viên chưa khai báo: " + names(missing),
                "Lý do doanh nghiệp ghi: " + (hint == null || hint.isBlank() ? "—" : data(clip(hint.strip(), 300))),
                "</tu_choi>", "");
        return new AiPrompt(REJECTION_SYSTEM, user, object(Map.of("note", string(), "improvements", array(string())), List.of("note", "improvements")));
    }

    static Map<String, Object> normalizeRejectionNote(Map<String, Object> raw) {
        String note = text(raw.get("note"));
        if (note.length() < 20) throw new IllegalArgumentException("Thiếu lời nhắn");
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("note", clip(note, MAX_NOTE));
        result.put("improvements", strings(raw.get("improvements"), 3));
        return result;
    }

    private static String names(List<String> values) { return values.isEmpty() ? "—" : data(String.join(", ", values)); }

    static String percent(double share) {
        return String.format(Locale.ROOT, "%.1f%%", share * 100).replace('.', ',');
    }
}
