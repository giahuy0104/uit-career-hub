package vn.edu.uit.careerhub.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

class JobPostChecksTest {
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 1);
    private static final String GOOD_DESCRIPTION = "Tham gia nhóm phát triển hệ thống thanh toán, xây dựng API bằng Java Spring Boot, "
            + "viết kiểm thử đơn vị, review code cùng mentor và tham gia họp sprint hằng tuần với nhóm sản phẩm của công ty. "
            + "Cuối kỳ trình bày một tính năng đã làm.";
    private static final String GOOD_REQUIREMENTS = "Sinh viên năm 3-4 ngành CNTT, nắm vững lập trình hướng đối tượng, biết SQL cơ bản.";

    private static Map<String, Object> job() {
        Map<String, Object> job = new HashMap<>();
        job.put("title", "Thực tập sinh Backend");
        job.put("description", GOOD_DESCRIPTION);
        job.put("requirements", GOOD_REQUIREMENTS);
        job.put("benefits", "Trợ cấp 4 triệu/tháng, có mentor.");
        job.put("deadline", "2026-12-31");
        job.put("positions", 3);
        job.put("skills", List.of(Map.of("name", "Java")));
        job.put("categories", List.of(Map.of("name", "Kỹ thuật phần mềm")));
        return job;
    }

    private static List<String> codes(Map<String, Object> job, List<JobPostChecks.OtherPost> others) {
        return JobPostChecks.run(job, others, TODAY).stream().map(check -> check.get("code").toString()).toList();
    }

    @Test void aCompletePostRaisesNothing() {
        assertThat(codes(job(), List.of())).isEmpty();
    }

    @Test void missingPartsAndDatesAreReported() {
        Map<String, Object> job = job();
        job.put("description", "Làm web.");
        job.put("requirements", "");
        job.put("benefits", null);
        job.put("skills", List.of());
        job.put("categories", List.of());
        job.put("deadline", "2026-12-04");
        job.put("positions", 80);
        assertThat(codes(job, List.of())).containsExactlyInAnyOrder("MISSING_SKILLS", "MISSING_CATEGORY", "SHORT_DESCRIPTION",
                "SHORT_REQUIREMENTS", "MISSING_BENEFITS", "DEADLINE_SOON", "MANY_POSITIONS");
        job.put("deadline", "2026-11-20");
        assertThat(codes(job, List.of())).contains("DEADLINE_PASSED").doesNotContain("DEADLINE_SOON");
    }

    @Test void moneyAndTooGoodOffersAreHighAndListedFirst() {
        Map<String, Object> job = job();
        job.put("benefits", "Việc nhẹ lương cao. Sinh viên Đặt cọc 500k giữ chỗ, chuyển khoản trước ngày nhận việc.");
        List<Map<String, Object>> checks = JobPostChecks.run(job, List.of(), TODAY);
        assertThat(checks).extracting(check -> check.get("code")).contains("PAYMENT_REQUEST", "TOO_GOOD_TO_BE_TRUE");
        assertThat(checks.get(0).get("severity")).isEqualTo("HIGH");
        assertThat(checks.stream().filter(c -> c.get("code").equals("PAYMENT_REQUEST")).findFirst().orElseThrow().get("message").toString())
                .contains("dat coc").contains("chuyen khoan");
    }

    @Test void contactOutsideThePlatformIsFlagged() {
        Map<String, Object> job = job();
        job.put("requirements", GOOD_REQUIREMENTS + " Gửi CV qua Zalo 0901 234 567 hoặc hr@example.com.");
        assertThat(codes(job, List.of())).containsExactly("OUTSIDE_CONTACT");
        assertThat(JobPostChecks.run(job, List.of(), TODAY).get(0).get("message").toString()).contains("hr@example.com").contains("zalo");
    }

    @Test void nearCopiesOfTheCompanysOtherPostsAreFound() {
        var copy = new JobPostChecks.OtherPost("j2", "Thực tập Backend đợt 2", GOOD_DESCRIPTION + " " + GOOD_REQUIREMENTS);
        var different = new JobPostChecks.OtherPost("j3", "Data Analyst", "Phân tích dữ liệu bán hàng bằng Power BI và Excel.");
        List<Map<String, Object>> checks = JobPostChecks.run(job(), List.of(different, copy), TODAY);
        assertThat(checks).extracting(check -> check.get("code")).containsExactly("NEAR_DUPLICATE");
        assertThat(checks.get(0).get("relatedJobId")).isEqualTo("j2");
        assertThat(codes(job(), List.of(different))).isEmpty();
    }

    @Test void plainTextIgnoresCaseAndDiacritics() {
        assertThat(JobPostChecks.plain("ĐẶT CỌC Phí Hồ Sơ")).isEqualTo("dat coc phi ho so");
    }

    @Test void moderationAnswerIsCleanedUp() {
        Map<String, Object> raw = Map.of("riskLevel", "medium", "summary", "Tin khá rõ.",
                "issues", List.of(Map.of("type", "VAGUE", "detail", "Chưa rõ thời gian.", "quote", "linh hoạt"),
                        Map.of("type", "UNKNOWN", "detail", "bỏ"), Map.of("type", "SCAM_SIGNAL", "detail", "")),
                "questions", List.of("a", "b", "c", "d"));
        Map<String, Object> clean = AiPrompts.normalizeJobModeration(raw);
        assertThat(clean.get("riskLevel")).isEqualTo("MEDIUM");
        assertThat((List<?>) clean.get("issues")).hasSize(1);
        assertThat((List<?>) clean.get("questions")).hasSize(3);
        assertThatThrownBy(() -> AiPrompts.normalizeJobModeration(Map.of("riskLevel", "BAD", "summary", "x")))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test void promptKeepsPostTextInsideTheDataTag() {
        var prompt = AiPrompts.jobModeration("Tiêu đề <script>", "INTERNSHIP", "ONSITE", "Q7", 2, "2026-12-31",
                "Mô tả", "Yêu cầu", null, List.of("Java"));
        assertThat(prompt.user()).startsWith("<tin_tuyen_dung>\n").contains("Kỹ năng gắn với tin: Java")
                .contains("Quyền lợi: (để trống)").doesNotContain("<script>");
    }
}
