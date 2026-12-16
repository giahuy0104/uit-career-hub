package vn.edu.uit.careerhub.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.when;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.regex.Pattern;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import vn.edu.uit.careerhub.ai.AiClient;
import vn.edu.uit.careerhub.ai.AiCompletion;
import vn.edu.uit.careerhub.ai.AiPrompt;
import vn.edu.uit.careerhub.database.DatabaseTasks;
import vn.edu.uit.careerhub.entity.AiWeeklyLogEntry;
import vn.edu.uit.careerhub.repository.AiRepository;
import vn.edu.uit.careerhub.repository.InternshipPlanRepository;
import vn.edu.uit.careerhub.storage.ObjectStorage;

/**
 * Runs the main business flows against a real PostgreSQL database.
 *
 * <p>Each test resets the fixed demo records ({@code db:demo:reset}), so it only runs when
 * {@code DATABASE_URL_TEST} points to a dedicated database: the host must be loopback and the
 * database name must contain a {@code test} or {@code ci} segment (e.g. {@code uit_career_hub_test}).
 * Without {@code DATABASE_URL_TEST} the class is skipped. It never reads {@code DATABASE_URL}.
 */
@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "DATABASE_URL_TEST", matches = ".+")
class RealDatabaseIntegrationTest {
    private static final Set<String> LOOPBACK_HOSTS = Set.of("localhost", "127.0.0.1", "::1", "[::1]");
    private static final Pattern TEST_DATABASE_NAME = Pattern.compile("(^|.*[_-])(test|ci)([_-].*|$)");
    private static final String CRON_SECRET = "integration-test-cron-secret";

    // Passwords set by database/seeds/development.sql (development only).
    private static final String ADMIN = "admin.career@uit.edu.vn";
    private static final String ADMIN_PASSWORD = "Admin@12345";
    private static final String VNG = "recruiter@vng.example";
    private static final String FPT = "recruiter@fpt.example";
    private static final String COMPANY_PASSWORD = "Company@12345";
    private static final String STUDENT_PASSWORD = "Student@12345";
    private static final String NEW_RECRUITER_PASSWORD = "Password!123";
    /** Seed application of student 21520881 for the VNG job, status INTERVIEW_INVITED. */
    private static final String SEED_INTERVIEW_APPLICATION = "00000000-0000-4000-8000-000000008004";

    private static boolean migrated;

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired JdbcClient db;
    @Autowired DatabaseTasks tasks;
    @Autowired PasswordEncoder encoder;
    @Autowired AiRepository aiRepository;
    @Autowired vn.edu.uit.careerhub.service.MlTrainingDataService trainingData;
    @MockitoBean ObjectStorage storage;
    /** Stands in for Gemini: the AI SQL and endpoints run for real, no request leaves the machine. */
    @MockitoBean AiClient aiClient;
    /** Embeddings come from a deterministic fake; no request leaves the machine. */
    @MockitoBean vn.edu.uit.careerhub.ai.EmbeddingClient embeddingClient;
    private final vn.edu.uit.careerhub.ai.FakeEmbeddingClient fakeEmbeddings = new vn.edu.uit.careerhub.ai.FakeEmbeddingClient();
    @MockitoSpyBean InternshipPlanRepository planRepository;

    @DynamicPropertySource
    static void useDedicatedTestDatabase(DynamicPropertyRegistry registry) {
        String url = System.getenv("DATABASE_URL_TEST");
        assertSafeTestDatabase(url);
        registry.add("app.database.url", () -> url);
        registry.add("app.database.direct-url", () -> "");
        registry.add("app.environment", () -> "test");
        registry.add("app.cron-secret", () -> CRON_SECRET);
        registry.add("app.security.trusted-proxy-hops", () -> "0");
        registry.add("app.email.enabled", () -> "false");
        registry.add("app.storage.enabled", () -> "false");
        registry.add("app.storage.database-fallback", () -> "false");
        registry.add("app.ai.api-key", () -> "integration-test-key");
        registry.add("app.ai.daily-limit-per-user", () -> "0");
    }

    static void assertSafeTestDatabase(String url) {
        URI uri = URI.create(url.strip().replaceFirst("^postgres(ql)?://", "http://"));
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
        String name = uri.getPath() == null ? "" : uri.getPath().replaceFirst("^/", "").toLowerCase(Locale.ROOT);
        if (!LOOPBACK_HOSTS.contains(host) || !TEST_DATABASE_NAME.matcher(name).matches()) {
            throw new IllegalStateException("DATABASE_URL_TEST phải trỏ tới database riêng trên máy local, tên có đoạn "
                    + "'test' hoặc 'ci' (ví dụ uit_career_hub_test); nhận host='" + host + "', database='" + name
                    + "'. Test này reset dữ liệu demo nên từ chối chạy.");
        }
    }

    @BeforeEach
    void prepare() {
        if (!migrated) {
            tasks.migrate();
            migrated = true;
        }
        tasks.resetDemo();
        when(storage.maxObjectBytes()).thenReturn(Long.MAX_VALUE);
        when(storage.createUploadUrl(anyString(), anyString(), anyLong())).thenReturn("https://storage.test/upload");
        when(storage.createDownloadUrl(anyString(), anyString(), anyLong())).thenReturn("https://storage.test/download");
        when(storage.headObject(anyString())).thenReturn(new ObjectStorage.Metadata(1000, "application/pdf", "etag-1"));
        when(aiClient.model()).thenReturn("gemini-test");
        when(embeddingClient.model()).thenReturn("fake-embedding");
        when(embeddingClient.embed(org.mockito.ArgumentMatchers.anyList())).thenAnswer(invocation -> fakeEmbeddings.embed(invocation.getArgument(0)));
        when(aiClient.generate(any(AiPrompt.class))).thenAnswer(invocation -> {
            AiPrompt prompt = invocation.getArgument(0);
            String text = prompt.user().contains("<tu_choi>")
                    ? "{\"note\":\"Cảm ơn bạn đã ứng tuyển. Lần này hồ sơ chưa phù hợp, bạn nên bổ sung SQL.\",\"improvements\":[\"SQL\",\" \"]}"
                    : prompt.user().contains("<phong_van>")
                    ? "{\"focusAreas\":[\"Kiểm tra SQL\"],\"questions\":[{\"question\":\"Bạn đã dùng Java vào dự án nào?\",\"kind\":\"experience\",\"skill\":\"Java\",\"listenFor\":\"Nêu vai trò cụ thể\"},{\"question\":\" \",\"kind\":\"TECHNICAL\"}]}"
                    : prompt.user().contains("<tin_nhap>")
                    ? "{\"overall\":\"Tin còn chung chung\",\"issues\":[{\"field\":\"lạ\",\"comment\":\"Chưa nói rõ công việc\",\"suggestion\":\"Liệt kê việc hằng ngày\"}],\"description\":\"- Viết API\",\"requirements\":\"\"}"
                    : prompt.user().contains("<so_lieu_bao_cao>")
                    ? "{\"headline\":\"Tỉ lệ nhận việc còn thấp\",\"findings\":[\"Có 3 hồ sơ\"],\"concerns\":[],\"actions\":[\"Nhắc doanh nghiệp\"]}"
                    : prompt.user().contains("<tin so=") ? "{\"items\":[{\"index\":1,\"why\":\"Cùng dùng Java\",\"prepare\":\"Ôn kiểm thử\"}]}"
                    : prompt.user().contains("<tin_tuyen_dung>")
                    ? "{\"riskLevel\":\"HIGH\",\"summary\":\"Có dấu hiệu thu tiền\",\"issues\":[{\"type\":\"SCAM_SIGNAL\",\"detail\":\"Yêu cầu đặt cọc\",\"quote\":\"đặt cọc\"}],\"questions\":[\"Vì sao cần đặt cọc?\"]}"
                    : prompt.user().contains("<cau_hoi>")
                    ? "{\"covered\":true,\"answer\":\"Vào Hồ sơ & CV để tải tài liệu.\",\"sources\":[1]}"
                    : prompt.user().contains("<ban_nhap")
                    ? "{\"overall\":\"Nhật ký khá rõ\",\"strengths\":[\"Có số liệu\"],\"issues\":[{\"field\":\"outcomes\",\"severity\":\"MEDIUM\",\"comment\":\"Kết quả chưa đo được\",\"suggestion\":\"Nêu số liệu\"}]}"
                    : prompt.user().contains("<phieu_danh_gia")
                    ? "{\"overview\":\"Hoàn thành tốt kỳ thực tập\",\"strengths\":[\"Chủ động\"],\"improvements\":[\"Viết tài liệu\"],\"consistency\":{\"level\":\"MIXED\",\"detail\":\"Nhật ký ngắn hơn nhận xét\"},\"followUps\":[\"Hỏi thêm mentor\"]}"
                    : prompt.user().contains("<ke_hoach_sinh_vien>")
                    ? "{\"overall\":\"Kế hoạch khá rõ\",\"strengths\":[],\"issues\":[]}"
                    : "{\"overview\":\"Tiến độ ổn\",\"keyPoints\":[\"API\"],\"flags\":[{\"weekNumber\":1,\"type\":\"TOO_SHORT\",\"detail\":\"Ngắn\"}]}";
            return new AiCompletion(text, 50, 10);
        });
        when(storage.readObjectPrefix(anyString(), anyInt())).thenReturn("%PDF-1.7".getBytes(StandardCharsets.US_ASCII));
    }

    private JsonNode call(String method, String path, String token, Object body, int expected, boolean idempotent, String... headers) throws Exception {
        MockHttpServletRequestBuilder request = MockMvcRequestBuilders.request(HttpMethod.valueOf(method), "/api/v1" + path);
        if (token != null) request.header("Authorization", "Bearer " + token);
        if (idempotent) request.header("Idempotency-Key", UUID.randomUUID().toString());
        for (int i = 0; i < headers.length; i += 2) request.header(headers[i], headers[i + 1]);
        if (body != null) request.contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(body));
        var response = mvc.perform(request).andReturn().getResponse();
        String text = response.getContentAsString(StandardCharsets.UTF_8);
        assertThat(response.getStatus()).as(method + " " + path + " -> " + text).isEqualTo(expected);
        return text.isBlank() || !text.startsWith("{") ? mapper.nullNode() : mapper.readTree(text);
    }

    private String login(String email, String password) throws Exception {
        return call("POST", "/auth/login", null, Map.of("email", email, "password", password), 200, false).at("/data/accessToken").asText();
    }

    private Map<String, Object> jobDraft(String title) {
        Map<String, Object> job = new LinkedHashMap<>();
        job.put("title", title);
        job.put("opportunityType", "INTERNSHIP");
        job.put("workMode", "HYBRID");
        job.put("location", "TP. Hồ Chí Minh");
        job.put("description", "Mô tả công việc đủ dài để vượt qua kiểm tra.");
        job.put("requirements", "Yêu cầu công việc đủ dài.");
        job.put("positions", 2);
        job.put("deadline", LocalDate.now().plusDays(30).toString());
        return job;
    }

    private String recruitingJob(String company, String admin, String title) throws Exception {
        String id = call("POST", "/companies/me/jobs", company, jobDraft(title), 201, false).at("/data/id").asText();
        call("POST", "/companies/me/jobs/" + id + "/submit", company, null, 200, true);
        call("POST", "/uit/jobs/" + id + "/approve", admin, null, 200, true);
        return id;
    }

    /** An application of the first student to a new VNG post, forwarded by UIT and opened by VNG. */
    private String applicationAtCompany(String student, String vng, String admin, String title) throws Exception {
        String job = recruitingJob(vng, admin, title + " " + System.nanoTime());
        String cv = verifiedDocument(student, admin, "CV");
        String app = call("POST", "/applications", student, Map.of("jobId", job, "documents", List.of(Map.of("documentId", cv)), "consentToShare", true), 201, true).at("/data/id").asText();
        call("POST", "/uit/applications/" + app + "/forward", admin, null, 200, true);
        call("POST", "/companies/me/applications/" + app + "/start-review", vng, null, 200, true);
        return app;
    }

    private String studentEmail() {
        return db.sql("""
                SELECT u.email FROM users u JOIN student_profiles sp ON sp.user_id=u.id
                WHERE sp.academic_status='ACTIVE' AND u.status='ACTIVE' AND u.email LIKE '%@student.uit.edu.vn'
                AND NOT EXISTS(SELECT 1 FROM applications a WHERE a.student_profile_id=sp.id AND a.status IN ('ACCEPTED_PENDING_UIT_CONFIRMATION','HIRED'))
                ORDER BY u.email LIMIT 1""").query(String.class).single();
    }

    private String verifiedDocument(String student, String admin, String type) throws Exception {
        String upload = call("POST", "/students/me/documents/uploads", student, Map.of("documentType", type, "fileName", type + ".pdf", "mimeType", "application/pdf", "fileSizeBytes", 1000), 201, false).at("/data/uploadId").asText();
        call("POST", "/students/me/documents/uploads/" + upload + "/complete", student, null, 201, false);
        String id = db.sql("SELECT student_document_id FROM student_document_uploads WHERE id=:id").param("id", UUID.fromString(upload)).query(UUID.class).single().toString();
        call("POST", "/uit/student-documents/" + id + "/review", admin, Map.of("decision", "VERIFY"), 200, false);
        return id;
    }

    private String status(String table, String id) {
        return db.sql("SELECT status FROM " + table + " WHERE id=:id").param("id", UUID.fromString(id)).query(String.class).single();
    }

    private String userStatus(UUID userId) {
        return db.sql("SELECT status FROM users WHERE id=:id").param("id", userId).query(String.class).single();
    }

    private long reportExportAudits() {
        return db.sql("SELECT count(*) FROM audit_logs WHERE action='UIT_APPLICATION_REPORT_EXPORTED' AND target_id IS NULL").query(Long.class).single();
    }

    @Test
    void fullLifecycleAgainstRealSql() throws Exception {
        String admin = login(ADMIN, ADMIN_PASSWORD), vng = login(VNG, COMPANY_PASSWORD), fpt = login(FPT, COMPANY_PASSWORD);
        String student = login(studentEmail(), STUDENT_PASSWORD);
        call("GET", "/students/me", student, null, 200, false);
        call("PATCH", "/students/me", student, Map.of("phone", "0901234567"), 200, false);
        call("GET", "/students/me/dashboard", student, null, 200, false);
        call("GET", "/companies/me/dashboard", vng, null, 200, false);
        call("GET", "/uit/dashboard", admin, null, 200, false);
        call("GET", "/jobs", student, null, 200, false);
        call("GET", "/companies", student, null, 200, false);
        call("GET", "/uit/companies", admin, null, 200, false);
        call("GET", "/uit/taxonomy/categories", admin, null, 200, false);

        String jobId = recruitingJob(vng, admin, "Thực tập sinh kiểm thử tích hợp");
        String cv = verifiedDocument(student, admin, "CV");
        call("POST", "/students/me/documents/" + cv + "/default", student, null, 200, false);
        call("POST", "/students/me/documents/" + cv + "/download", student, null, 200, false);

        // Missing documents is a validation error, not a 500.
        Map<String, Object> noDocuments = new LinkedHashMap<>();
        noDocuments.put("jobId", jobId);
        noDocuments.put("consentToShare", true);
        call("POST", "/applications", student, noDocuments, 400, true);

        String app = call("POST", "/applications", student, Map.of("jobId", jobId, "documents", List.of(Map.of("documentId", cv)), "consentToShare", true), 201, true).at("/data/id").asText();
        call("GET", "/applications/" + app, student, null, 200, false);
        call("GET", "/uit/applications/review-queue", admin, null, 200, false);
        Map<String, Object> noTypes = new LinkedHashMap<>();
        noTypes.put("reasonCode", "MISSING");
        noTypes.put("note", "Thiếu bảng điểm");
        noTypes.put("dueAt", OffsetDateTime.now().plusDays(3).toString());
        call("POST", "/uit/applications/" + app + "/request-supplement", admin, noTypes, 400, true);
        call("POST", "/uit/applications/" + app + "/request-supplement", admin, Map.of("reasonCode", "MISSING", "note", "Thiếu bảng điểm", "requiredDocumentTypes", List.of("TRANSCRIPT"), "dueAt", OffsetDateTime.now().plusDays(3).toString()), 200, true);
        String transcript = verifiedDocument(student, admin, "TRANSCRIPT");
        call("POST", "/applications/" + app + "/resubmit", student, Map.of("documents", List.of(Map.of("documentId", transcript)), "consentToShare", true), 200, true);
        call("POST", "/uit/applications/" + app + "/forward", admin, null, 200, true);
        String applicationDocument = call("GET", "/applications/" + app, student, null, 200, false).at("/data/documents/0/id").asText();
        call("POST", "/uit/applications/" + app + "/documents/" + applicationDocument + "/download", admin, null, 200, false);
        call("POST", "/companies/me/applications/" + app + "/documents/" + applicationDocument + "/download", vng, null, 200, false);
        call("POST", "/companies/me/applications/" + app + "/documents/" + applicationDocument + "/download", fpt, null, 404, false);
        call("GET", "/companies/me/candidates", vng, null, 200, false);
        call("POST", "/companies/me/applications/" + app + "/start-review", vng, null, 200, true);
        JsonNode interview = call("POST", "/companies/me/applications/" + app + "/interviews", vng, Map.of("scheduledAt", OffsetDateTime.now().plusDays(2).toString(), "timeZone", "Asia/Ho_Chi_Minh", "mode", "ONSITE", "location", "Quận 7", "interviewerName", "Nguyễn Văn A"), 201, true);
        call("GET", "/companies/me/interviews", vng, null, 200, false);
        call("GET", "/students/me/interviews", student, null, 200, false);
        call("POST", "/students/me/interviews/" + interview.at("/data/id").asText() + "/confirm", student, null, 200, false);

        String offer = call("POST", "/companies/me/applications/" + app + "/offer-document/uploads", vng, Map.of("fileName", "offer.pdf", "mimeType", "application/pdf", "fileSizeBytes", 1000), 201, false).at("/data/uploadId").asText();
        call("POST", "/companies/me/applications/" + app + "/offer-document/uploads/" + offer + "/complete", vng, null, 200, false);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("outcome", "PASS");
        result.put("startDate", LocalDate.now().plusDays(1).toString());
        result.put("offerUploadId", offer);
        call("POST", "/companies/me/applications/" + app + "/results", vng, result, 200, true);

        // Each role sees its own offer document; another company does not.
        call("POST", "/applications/" + app + "/offer-document/download", student, null, 200, false);
        call("POST", "/uit/applications/" + app + "/offer-document/download", admin, null, 200, false);
        call("POST", "/companies/me/applications/" + app + "/offer-document/download", vng, null, 200, false);
        call("POST", "/companies/me/applications/" + app + "/offer-document/download", fpt, null, 404, false);

        call("POST", "/applications/" + app + "/offer/accept", student, null, 200, true);
        call("GET", "/uit/applications/placement-queue", admin, null, 200, false);
        call("POST", "/uit/applications/" + app + "/confirm-placement", admin, Map.of("startDate", LocalDate.now().toString(), "note", "Xác nhận"), 200, true);

        String placement = db.sql("SELECT id FROM internship_placements WHERE application_id=:id").param("id", UUID.fromString(app)).query(UUID.class).single().toString();
        call("GET", "/uit/placements", admin, null, 200, false);
        call("POST", "/uit/placements/" + placement + "/start", admin, Map.of("expectedVersion", 1, "effectiveDate", LocalDate.now().toString(), "note", "Bắt đầu kỳ thực tập"), 200, true);

        // A failure after the state change must roll the whole plan review back.
        Map<String, Object> plan = new LinkedHashMap<>();
        plan.put("title", "Kế hoạch thực tập");
        plan.put("department", "Kỹ thuật");
        plan.put("companySupervisorName", "Nguyễn Văn B");
        plan.put("companySupervisorEmail", "mentor@vng.example");
        plan.put("objectives", "Mục tiêu học tập rõ ràng.");
        plan.put("expectedTasks", "Các công việc dự kiến.");
        plan.put("expectedSkills", "Java, Spring.");
        plan.put("startDate", LocalDate.now().toString());
        plan.put("endDate", LocalDate.now().plusMonths(2).toString());
        int version = call("PUT", "/student/internships/" + placement + "/plan", student, plan, 200, false).at("/data/plan/version").asInt();
        aiAgainstRealSql(placement, student, vng, admin, plan, version);
        version = call("POST", "/student/internships/" + placement + "/plan/submit", student, Map.of("expectedVersion", version), 200, true).at("/data/plan/version").asInt();
        UUID placementId = UUID.fromString(placement);
        doThrow(new IllegalStateException("boom after transition")).when(planRepository).find(eq(placementId));
        Map<String, Object> review = new LinkedHashMap<>();
        review.put("expectedVersion", version);
        call("POST", "/company/internships/" + placement + "/plan/confirm", vng, review, 500, true);
        reset(planRepository);
        String planStatus = db.sql("SELECT status FROM internship_plans WHERE placement_id=:id").param("id", placementId).query(String.class).single();
        long historyAfterFailure = db.sql("SELECT count(*) FROM internship_plan_history h JOIN internship_plans p ON p.id=h.plan_id WHERE p.placement_id=:id AND h.action='COMPANY_CONFIRM'").param("id", placementId).query(Long.class).single();
        assertThat(planStatus).as("review must roll back").isEqualTo("PENDING_COMPANY_REVIEW");
        assertThat(historyAfterFailure).isZero();

        version = call("POST", "/company/internships/" + placement + "/plan/confirm", vng, review, 200, true).at("/data/plan/version").asInt();
        call("POST", "/uit/internship-supervision/" + placement + "/plan/approve", admin, Map.of("expectedVersion", version), 200, true);

        Map<String, Object> log = new LinkedHashMap<>();
        log.put("weekNumber", 1);
        log.put("workSummary", "Tóm tắt công việc.");
        log.put("outcomes", "Kết quả.");
        log.put("difficulties", "Khó khăn.");
        log.put("nextPlan", "Kế hoạch.");
        call("POST", "/student/internships/" + placement + "/weekly-logs", student, log, 200, false);
        String logId = db.sql("SELECT id FROM internship_weekly_logs WHERE placement_id=:id").param("id", placementId).query(UUID.class).single().toString();
        int logVersion = db.sql("SELECT version FROM internship_weekly_logs WHERE id=:id").param("id", UUID.fromString(logId)).query(Integer.class).single();
        call("POST", "/student/internships/" + placement + "/weekly-logs/" + logId + "/submit", student, Map.of("expectedVersion", logVersion), 200, true);
        logVersion = db.sql("SELECT version FROM internship_weekly_logs WHERE id=:id").param("id", UUID.fromString(logId)).query(Integer.class).single();
        call("POST", "/company/internships/" + placement + "/weekly-logs/" + logId + "/confirm", vng, Map.of("expectedVersion", logVersion), 200, true);
        aiLogSummaryAgainstRealSql(placement, student, vng, admin);
        evaluationSummaryAgainstRealSql(placement, student, vng, admin);
        logFeedbackAgainstRealSql(placement, student, vng, admin);

        // Early warning: one submitted week is not enough to score, and only UIT can see it.
        JsonNode risk = call("GET", "/uit/internship-supervision/risk", admin, null, 200, false).at("/data");
        assertThat(risk.at("/available").asBoolean()).isTrue();
        JsonNode riskItem = null;
        for (JsonNode item : risk.at("/items")) if (item.at("/placementId").asText().equals(placement)) riskItem = item;
        assertThat(riskItem).isNotNull();
        assertThat(riskItem.at("/submittedWeeks").asInt()).isEqualTo(1);
        assertThat(riskItem.at("/level").asText()).isEqualTo("INSUFFICIENT_DATA");
        call("GET", "/uit/internship-supervision/risk", student, null, 403, false);
        call("GET", "/uit/internship-supervision/risk", vng, null, 403, false);
        // Copied-log check reads the submitted log, finds nothing to pair it with, and is UIT only.
        JsonNode similar = call("GET", "/uit/internship-supervision/log-similarity", admin, null, 200, false).at("/data");
        assertThat(similar.at("/available").asBoolean()).isTrue();
        assertThat(similar.at("/checked").asInt()).isPositive();
        for (JsonNode pair : similar.at("/pairs")) assertThat(pair.at("/first/logId").asText()).isNotEqualTo(logId);
        call("GET", "/uit/internship-supervision/log-similarity", student, null, 403, false);
        call("GET", "/uit/internship-supervision/log-similarity", vng, null, 403, false);
        call("POST", "/ai/feedback", admin, Map.of("feature", "INTERNSHIP_RISK", "subjectId", placement, "helpful", true), 204, false);
        call("POST", "/ai/feedback", student, Map.of("feature", "INTERNSHIP_RISK", "subjectId", placement, "helpful", true), 404, false);
        call("GET", "/uit/internship-supervision/summary", admin, null, 200, false);
        call("GET", "/uit/internship-supervision/overdue", admin, null, 200, false);

        // Report exports are audited without a target id.
        long auditsBefore = reportExportAudits();
        call("GET", "/uit/reports/applications", admin, null, 200, false);
        call("POST", "/uit/reports/applications/exports", admin, Map.of("format", "CSV"), 200, false);
        call("POST", "/uit/reports/applications/exports", admin, Map.of("format", "XLSX"), 200, false);
        assertThat(reportExportAudits() - auditsBefore).isEqualTo(2);

        // The cron endpoint accepts only its shared secret.
        var cron = mvc.perform(MockMvcRequestBuilders.get("/api/v1/cron/daily-pending-notifications").header("Authorization", "Bearer " + CRON_SECRET)).andReturn().getResponse();
        assertThat(cron.getStatus()).as(cron.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(200);
        var wrongCron = mvc.perform(MockMvcRequestBuilders.get("/api/v1/cron/daily-pending-notifications").header("Authorization", "Bearer wrong-secret")).andReturn().getResponse();
        assertThat(wrongCron.getStatus()).isEqualTo(401);
        assertThat(wrongCron.getContentAsString(StandardCharsets.UTF_8)).contains("CRON_UNAUTHORIZED");
        var missingCron = mvc.perform(MockMvcRequestBuilders.get("/api/v1/cron/daily-pending-notifications")).andReturn().getResponse();
        assertThat(missingCron.getStatus()).isEqualTo(401);
        assertThat(mvc.perform(MockMvcRequestBuilders.get("/api/health/database")).andReturn().getResponse().getStatus()).isEqualTo(200);
    }

    /** AI1 on the draft plan: answer is cached, the plan row is untouched, the call is logged without content. */
    private void aiAgainstRealSql(String placement, String student, String vng, String admin, Map<String, Object> plan, int planVersion) throws Exception {
        UUID placementId = UUID.fromString(placement);
        Map<String, Object> draft = Map.of("objectives", plan.get("objectives"), "expectedTasks", plan.get("expectedTasks"),
                "expectedSkills", plan.get("expectedSkills"));
        String path = "/student/internships/" + placement + "/plan/ai-review";

        assertThat(call("POST", path, student, draft, 200, false).at("/data/status").asText()).isEqualTo("SUCCESS");
        JsonNode cached = call("POST", path, student, draft, 200, false).at("/data");
        assertThat(cached.at("/status").asText()).isEqualTo("CACHED");
        assertThat(cached.at("/result/overall").asText()).isEqualTo("Kế hoạch khá rõ");
        call("POST", path, vng, draft, 403, false);
        call("POST", path, student, Map.of("objectives", " "), 400, false);

        assertThat(db.sql("SELECT status FROM internship_plans WHERE placement_id=:id").param("id", placementId).query(String.class).single())
                .isEqualTo("DRAFT");
        assertThat(db.sql("SELECT version FROM internship_plans WHERE placement_id=:id").param("id", placementId).query(Integer.class).single())
                .isEqualTo(planVersion);
        assertThat(db.sql("SELECT count(*) FROM ai_suggestions WHERE feature='PLAN_REVIEW' AND target_id=:id").param("id", placementId).query(Long.class).single())
                .isEqualTo(1);

        // Switching AI off answers "no suggestion" (not an error) and is audited; switching back restores it.
        call("PUT", "/uit/ai/settings", admin, Map.of("enabled", false), 200, false);
        JsonNode disabled = call("POST", path, student, Map.of("objectives", "Một mục tiêu mới"), 200, false).at("/data");
        assertThat(disabled.at("/available").asBoolean()).isFalse();
        assertThat(disabled.at("/status").asText()).isEqualTo("DISABLED");
        JsonNode settings = call("PUT", "/uit/ai/settings", admin, Map.of("enabled", true), 200, false).at("/data");
        assertThat(settings.at("/enabled").asBoolean()).isTrue();
        assertThat(settings.at("/configured").asBoolean()).isTrue();
        assertThat(settings.at("/updatedBy").asText()).isNotBlank();
        assertThat(db.sql("SELECT count(*) FROM audit_logs WHERE action IN ('AI_ENABLED','AI_DISABLED') AND created_at > now() - interval '1 minute'")
                .query(Long.class).single()).isGreaterThanOrEqualTo(2);
        call("GET", "/uit/ai/settings", student, null, 403, false);

        // A rated suggestion must be the rater's own.
        String suggestionId = cached.at("/suggestionId").asText();
        assertThat(suggestionId).isNotBlank();
        call("POST", "/ai/feedback", student, Map.of("feature", "PLAN_REVIEW", "subjectId", suggestionId, "helpful", true), 204, false);
        call("POST", "/ai/feedback", vng, Map.of("feature", "PLAN_REVIEW", "subjectId", suggestionId, "helpful", true), 404, false);
        call("POST", "/ai/feedback", student, Map.of("feature", "JOB_MATCH", "subjectId", suggestionId, "helpful", true), 404, false);

        // One feature off leaves the others on; a per-feature limit caps calls to Gemini.
        call("PUT", "/uit/ai/features/PLAN_REVIEW", admin, Map.of("enabled", false), 200, false);
        assertThat(call("POST", path, student, Map.of("objectives", "Mục tiêu khác hẳn"), 200, false).at("/data/status").asText()).isEqualTo("DISABLED");
        call("PUT", "/uit/ai/features/PLAN_REVIEW", admin, Map.of("enabled", true, "dailyLimitPerUser", 1), 200, false);
        assertThat(call("POST", path, student, Map.of("objectives", "Mục tiêu số một"), 200, false).at("/data/status").asText()).isEqualTo("SUCCESS");
        assertThat(call("POST", path, student, Map.of("objectives", "Mục tiêu số hai"), 200, false).at("/data/status").asText()).isEqualTo("RATE_LIMITED");
        call("PUT", "/uit/ai/features/PLAN_REVIEW", admin, Map.of("enabled", true), 200, false);
        db.sql("DELETE FROM ai_feature_daily_usage").update();
    }

    /** Feedback on next week's draft: the student's own placement only, with last week's log as context. */
    private void logFeedbackAgainstRealSql(String placement, String student, String vng, String admin) throws Exception {
        String path = "/student/internships/" + placement + "/weekly-logs/ai-feedback";
        Map<String, Object> draft = Map.of("weekNumber", 2, "workSummary", "Làm tiếp API đăng nhập.", "outcomes", "Xong.",
                "difficulties", "", "nextPlan", "Viết kiểm thử.");
        JsonNode feedback = call("POST", path, student, draft, 200, false).at("/data");
        assertThat(feedback.at("/status").asText()).isEqualTo("SUCCESS");
        assertThat(feedback.at("/result/issues/0/field").asText()).isEqualTo("outcomes");
        org.mockito.ArgumentCaptor<AiPrompt> sent = org.mockito.ArgumentCaptor.forClass(AiPrompt.class);
        org.mockito.Mockito.verify(aiClient, org.mockito.Mockito.atLeastOnce()).generate(sent.capture());
        AiPrompt last = sent.getAllValues().stream().filter(p -> p.user().contains("<ban_nhap")).reduce((a, b) -> b).orElseThrow();
        assertThat(last.user()).contains("<nhat_ky_tuan_truoc tuan=\"1\">").contains("Mục tiêu học tập rõ ràng");
        assertThat(call("POST", path, student, draft, 200, false).at("/data/status").asText()).isEqualTo("CACHED");
        call("POST", path, student, Map.of("weekNumber", 2, "workSummary", " ", "outcomes", "", "difficulties", "", "nextPlan", ""), 400, false);
        call("POST", path, vng, draft, 403, false);
        call("POST", path, admin, draft, 403, false);
        call("POST", "/ai/feedback", student, Map.of("feature", "LOG_FEEDBACK", "subjectId", feedback.at("/suggestionId").asText(), "helpful", true), 204, false);
        call("POST", "/ai/feedback", vng, Map.of("feature", "LOG_FEEDBACK", "subjectId", feedback.at("/suggestionId").asText(), "helpful", true), 404, false);
    }

    /** End-of-term summary: only UIT, only once a questionnaire exists, and personal data never reaches the prompt. */
    private void evaluationSummaryAgainstRealSql(String placement, String student, String vng, String admin) throws Exception {
        String path = "/uit/placements/" + placement + "/evaluation-summary";
        assertThat(call("POST", path, admin, null, 200, false).at("/data/status").asText()).isEqualTo("NO_DATA");
        UUID companyUser = db.sql("SELECT id FROM users WHERE email=:e").param("e", VNG).query(UUID.class).single();
        String[] profile = db.sql("""
                SELECT sp.full_name,sp.student_code FROM internship_placements ip JOIN applications a ON a.id=ip.application_id
                JOIN student_profiles sp ON sp.id=a.student_profile_id WHERE ip.id=:id""")
                .param("id", UUID.fromString(placement)).query((row, n) -> new String[]{row.getString(1), row.getString(2)}).single();
        // Inserted directly: completing a placement needs weeks of logs, and the questionnaire rules are tested elsewhere.
        db.sql("""
                INSERT INTO internship_evaluations(placement_id,respondent_role,submitted_by_user_id,command_id,work_quality_rating,
                  collaboration_rating,professionalism_rating,overall_rating,recommendation,strengths,improvements)
                VALUES(:p,'COMPANY',:u,gen_random_uuid(),5,4,5,5,true,:s,'Cần viết tài liệu kỹ hơn')""")
                .param("p", UUID.fromString(placement)).param("u", companyUser)
                .param("s", "Bạn " + profile[0] + " (" + profile[1] + ") chủ động và học nhanh.").update();

        JsonNode summary = call("POST", path, admin, null, 200, false).at("/data");
        assertThat(summary.at("/status").asText()).isEqualTo("SUCCESS");
        assertThat(summary.at("/result/consistency/level").asText()).isEqualTo("MIXED");
        assertThat(summary.at("/result/strengths/0").asText()).isEqualTo("Chủ động");
        org.mockito.ArgumentCaptor<AiPrompt> sent = org.mockito.ArgumentCaptor.forClass(AiPrompt.class);
        org.mockito.Mockito.verify(aiClient, org.mockito.Mockito.atLeastOnce()).generate(sent.capture());
        AiPrompt last = sent.getAllValues().stream().filter(p -> p.user().contains("<phieu_danh_gia")).reduce((a, b) -> b).orElseThrow();
        assertThat(last.user()).contains("5/5").doesNotContain(profile[0]).doesNotContain(profile[1]);
        assertThat(call("POST", path, admin, null, 200, false).at("/data/status").asText()).isEqualTo("CACHED");
        call("POST", path, vng, null, 403, false);
        call("POST", path, student, null, 403, false);
        call("POST", "/uit/placements/" + UUID.randomUUID() + "/evaluation-summary", admin, null, 404, false);
        String suggestion = summary.at("/suggestionId").asText();
        call("POST", "/ai/feedback", admin, Map.of("feature", "EVALUATION_SUMMARY", "subjectId", suggestion, "helpful", true), 204, false);
        call("POST", "/ai/feedback", vng, Map.of("feature", "EVALUATION_SUMMARY", "subjectId", suggestion, "helpful", true), 404, false);
        db.sql("DELETE FROM internship_evaluations WHERE placement_id=:p").param("p", UUID.fromString(placement)).update();
    }

    /** AI2 on the submitted log, for the host company and UIT; other companies cannot see it. */
    private void aiLogSummaryAgainstRealSql(String placement, String student, String vng, String admin) throws Exception {
        UUID placementId = UUID.fromString(placement);
        JsonNode company = call("POST", "/company/internships/" + placement + "/weekly-logs/ai-summary", vng, null, 200, false).at("/data");
        assertThat(company.at("/status").asText()).isEqualTo("SUCCESS");
        assertThat(company.at("/result/flags/0/weekNumber").asInt()).isEqualTo(1);
        assertThat(company.at("/result/weekCount").asInt()).isEqualTo(1);
        assertThat(call("POST", "/uit/internship-supervision/" + placement + "/weekly-logs/ai-summary", admin, null, 200, false)
                .at("/data/status").asText()).isEqualTo("CACHED");
        call("POST", "/company/internships/" + placement + "/weekly-logs/ai-summary", login(FPT, COMPANY_PASSWORD), null, 404, false);
        call("POST", "/company/internships/" + placement + "/weekly-logs/ai-summary", student, null, 403, false);

        JsonNode usage = call("GET", "/uit/ai/settings", admin, null, 200, false).at("/data/usage");
        assertThat(usage.isArray()).isTrue();
        assertThat(db.sql("""
                SELECT count(*) FROM ai_call_logs
                WHERE target_id=:id AND status='SUCCESS' AND prompt_tokens=50 AND output_tokens=10 AND latency_ms IS NOT NULL
                """).param("id", placementId).query(Long.class).single()).as("AI1 twice (incl. the feature-limit check) and AI2 once").isEqualTo(3);

        // While a log is back for revision the student edits the live row; AI2 must still read the
        // content of the latest submission, not the unsubmitted edits.
        db.sql("UPDATE internship_weekly_logs SET status='COMPANY_REVISION_REQUIRED',work_summary='Đang sửa, chưa nộp' WHERE placement_id=:id")
                .param("id", placementId).update();
        List<AiWeeklyLogEntry> sent = aiRepository.lastSubmittedLogs(placementId);
        assertThat(sent).hasSize(1);
        assertThat(sent.get(0).workSummary()).isEqualTo("Tóm tắt công việc.");
    }

    /** Đợt B: tag suggestions while writing a post, and search by meaning with stored job embeddings. */
    @Test
    void textIntelligenceSuggestsTagsAndSearchesByMeaning() throws Exception {
        String admin = login(ADMIN, ADMIN_PASSWORD);
        String vng = login(VNG, COMPANY_PASSWORD);
        String student = login(studentEmail(), STUDENT_PASSWORD);

        Map<String, Object> post = Map.of("title", "Thực tập sinh Java Backend",
                "description", "Phát triển REST API bằng Java và Spring Boot, viết truy vấn PostgreSQL cho hệ thống thanh toán.",
                "requirements", "Biết Java, có kiến thức PostgreSQL và Git.");
        JsonNode tags = call("POST", "/companies/me/jobs/tag-suggestions", vng, post, 200, false).at("/data");
        assertThat(tags.at("/available").asBoolean()).isTrue();
        List<String> names = new java.util.ArrayList<>();
        tags.at("/skills").forEach(item -> names.add(item.at("/name").asText()));
        assertThat(names).contains("Java");
        assertThat(tags.at("/categories")).isNotEmpty();
        assertThat(call("POST", "/companies/me/jobs/tag-suggestions", vng, Map.of("title", "Tin", "description", "ngắn"), 200, false)
                .at("/data/status").asText()).isEqualTo("TOO_SHORT");
        call("POST", "/companies/me/jobs/tag-suggestions", student, post, 403, false);

        JsonNode search = call("POST", "/students/me/job-search", student, Map.of("query", "lập trình React giao diện"), 200, false).at("/data");
        assertThat(search.at("/available").asBoolean()).isTrue();
        long open = db.sql("SELECT count(*) FROM job_posts j JOIN companies c ON c.id=j.company_id WHERE j.status='RECRUITING' AND j.deadline>=current_date AND c.partner_status='ACTIVE'")
                .query(Long.class).single();
        assertThat(search.at("/items")).hasSize((int) open);
        assertThat(search.at("/items/0/score").asDouble()).isGreaterThanOrEqualTo(search.at("/items/1/score").asDouble());
        assertThat(db.sql("SELECT count(*) FROM text_embeddings WHERE kind='JOB_DOCUMENT'").query(Long.class).single()).isGreaterThanOrEqualTo(open);

        int callsBefore = fakeEmbeddings.calls;
        call("POST", "/students/me/job-search", student, Map.of("query", "lập trình React giao diện"), 200, false);
        assertThat(fakeEmbeddings.calls).as("query and job vectors are reused").isEqualTo(callsBefore);
        call("POST", "/students/me/job-search", vng, Map.of("query", "React"), 403, false);
        call("POST", "/students/me/job-search", student, Map.of("query", " "), 400, false);

        call("PUT", "/uit/ai/features/SEMANTIC_SEARCH", admin, Map.of("enabled", false), 200, false);
        assertThat(call("POST", "/students/me/job-search", student, Map.of("query", "dữ liệu Python"), 200, false).at("/data/status").asText()).isEqualTo("DISABLED");
        call("PUT", "/uit/ai/features/SEMANTIC_SEARCH", admin, Map.of("enabled", true), 200, false);

        fakeEmbeddings.failure = new vn.edu.uit.careerhub.ai.AiClientException("HTTP_503", "overloaded");
        assertThat(call("POST", "/students/me/job-search", student, Map.of("query", "kiểm thử tự động"), 200, false).at("/data/status").asText()).isEqualTo("FAILED");
        fakeEmbeddings.failure = null;
        assertThat(db.sql("SELECT count(*) FROM ai_call_logs WHERE feature='SEMANTIC_SEARCH' AND status='SUCCESS'").query(Long.class).single()).isGreaterThanOrEqualTo(2);
        assertThat(db.sql("SELECT count(*) FROM ai_call_logs WHERE feature='SKILL_SUGGEST' AND status='SUCCESS'").query(Long.class).single()).isGreaterThanOrEqualTo(1);
    }

    /** AI3: preferences drive the ranking, applied jobs disappear, and the explanation is cached. */
    @Test
    void jobRecommendationsFollowTheStudentsPreferences() throws Exception {
        String admin = login(ADMIN, ADMIN_PASSWORD);
        String vng = login(VNG, COMPANY_PASSWORD);
        String student = login(studentEmail(), STUDENT_PASSWORD);

        JsonNode options = call("GET", "/taxonomy/options", student, null, 200, false).at("/data");
        call("GET", "/taxonomy/options", vng, null, 200, false);
        call("GET", "/taxonomy/options", admin, null, 403, false);
        String java = id(options.at("/skills"), "Java");
        String react = id(options.at("/skills"), "React");
        String software = id(options.at("/categories"), "Kỹ thuật phần mềm");

        assertThat(call("GET", "/students/me/job-recommendations", student, null, 200, false).at("/data/needsSkills").asBoolean()).isTrue();
        assertThat(call("POST", "/students/me/job-recommendations/ai-explanation", student, null, 200, false).at("/data/status").asText()).isEqualTo("NO_DATA");

        Map<String, Object> draft = jobDraft("Tin gợi ý " + System.nanoTime());
        draft.put("skillIds", List.of(java));
        draft.put("categoryIds", List.of(software));
        String good = call("POST", "/companies/me/jobs", vng, draft, 201, false).at("/data/id").asText();
        call("POST", "/companies/me/jobs/" + good + "/submit", vng, null, 200, true);
        call("POST", "/uit/jobs/" + good + "/approve", admin, null, 200, true);
        String untagged = recruitingJob(vng, admin, "Tin không gắn thẻ " + System.nanoTime());

        Map<String, Object> preferences = Map.of("skillIds", List.of(java, java), "categoryIds", List.of(software), "opportunityTypes", List.of("INTERNSHIP"));
        JsonNode saved = call("PUT", "/students/me/job-preferences", student, preferences, 200, false).at("/data");
        assertThat(saved.at("/skills")).hasSize(1);
        assertThat(saved.at("/opportunityTypes/0").asText()).isEqualTo("INTERNSHIP");
        assertThat(call("GET", "/students/me/job-preferences", student, null, 200, false).at("/data")).isEqualTo(saved);
        call("PUT", "/students/me/job-preferences", vng, preferences, 403, false);
        call("PUT", "/students/me/job-preferences", student, Map.of("skillIds", List.of(UUID.randomUUID()), "categoryIds", List.of(), "opportunityTypes", List.of()), 400, false);
        call("PUT", "/students/me/job-preferences", student, Map.of("skillIds", List.of()), 400, false);
        assertThat(call("GET", "/students/me/job-preferences", student, null, 200, false).at("/data")).as("a rejected save changes nothing").isEqualTo(saved);

        JsonNode recommendations = call("GET", "/students/me/job-recommendations", student, null, 200, false).at("/data");
        assertThat(recommendations.at("/ranking").asText()).as("ranked by the bundled model").isEqualTo("MODEL");
        assertThat(recommendations.at("/model/version").asText()).isNotBlank();
        JsonNode items = recommendations.at("/items");
        JsonNode goodItem = null;
        for (JsonNode item : items) if (item.at("/job/id").asText().equals(good)) goodItem = item;
        assertThat(goodItem).isNotNull();
        assertThat(goodItem.at("/ruleScore").asInt()).isEqualTo(100);
        assertThat(goodItem.at("/score").asInt()).isBetween(0, 100);
        assertThat(goodItem.at("/factors").isArray()).isTrue();

        // Behaviour is logged for retraining; only the student's own events, only real open jobs.
        call("POST", "/students/me/job-events", student, Map.of("jobId", good, "type", "IMPRESSION", "source", "RECOMMENDATIONS", "position", 0,
                "modelVersion", recommendations.at("/model/version").asText()), 204, false);
        call("POST", "/students/me/job-events", student, Map.of("jobId", good, "type", "RECOMMENDATION_CLICK", "source", "RECOMMENDATIONS", "position", 0), 204, false);
        call("POST", "/students/me/job-events", student, Map.of("jobId", UUID.randomUUID(), "type", "VIEW", "source", "JOB_LIST"), 404, false);
        call("POST", "/students/me/job-events", student, Map.of("jobId", good, "type", "BUY", "source", "JOB_LIST"), 400, false);
        call("POST", "/students/me/job-events", vng, Map.of("jobId", good, "type", "VIEW", "source", "JOB_LIST"), 403, false);
        assertThat(db.sql("SELECT count(*) FROM job_interaction_events WHERE job_post_id=:id").param("id", UUID.fromString(good))
                .query(Long.class).single()).isEqualTo(2);

        // Impressions become training rows with the live feature code: features..., label, group.
        List<double[]> rows = trainingData.rankerRows();
        assertThat(rows).isNotEmpty();
        assertThat(rows.get(0)).hasSize(vn.edu.uit.careerhub.ml.JobRankingFeatures.NAMES.size() + 2);

        // Helpful / not helpful on a recommended job; UIT cannot rate a student's recommendation.
        call("POST", "/ai/feedback", student, Map.of("feature", "JOB_RANKER", "subjectId", good, "helpful", true), 204, false);
        call("POST", "/ai/feedback", student, Map.of("feature", "JOB_RANKER", "subjectId", good, "helpful", false), 204, false);
        call("POST", "/ai/feedback", admin, Map.of("feature", "JOB_RANKER", "subjectId", good, "helpful", true), 404, false);
        assertThat(db.sql("SELECT count(*) FROM ai_feedback WHERE subject_id=:id AND NOT helpful").param("id", UUID.fromString(good))
                .query(Long.class).single()).as("a second vote replaces the first").isEqualTo(1);

        // UIT can switch the learned ranking off: the formula ranks instead, and back on.
        call("PUT", "/uit/ai/features/JOB_RANKER", admin, Map.of("enabled", false), 200, false);
        assertThat(call("GET", "/students/me/job-recommendations", student, null, 200, false).at("/data/ranking").asText()).isEqualTo("RULE");
        JsonNode dashboard = call("PUT", "/uit/ai/features/JOB_RANKER", admin, Map.of("enabled", true), 200, false).at("/data");
        assertThat(dashboard.at("/features")).hasSize(vn.edu.uit.careerhub.enums.AiFeature.values().length);
        JsonNode rankerRow = null;
        for (JsonNode row : dashboard.at("/features")) if (row.at("/feature").asText().equals("JOB_RANKER")) rankerRow = row;
        assertThat(rankerRow.at("/enabled").asBoolean()).isTrue();
        assertThat(rankerRow.at("/model/version").asText()).isNotBlank();
        assertThat(rankerRow.at("/feedback/notHelpful").asLong()).isGreaterThanOrEqualTo(1);
        assertThat(rankerRow.at("/online/impressions").asLong()).isGreaterThanOrEqualTo(1);
        call("PUT", "/uit/ai/features/JOB_RANKER", student, Map.of("enabled", false), 403, false);
        call("PUT", "/uit/ai/features/NOT_A_FEATURE", admin, Map.of("enabled", false), 400, false);
        assertThat(db.sql("SELECT count(*) FROM audit_logs WHERE action='AI_FEATURE_UPDATED' AND created_at>now()-interval '1 minute'")
                .query(Long.class).single()).isGreaterThanOrEqualTo(2);
        List<String> ids = new java.util.ArrayList<>();
        items.forEach(item -> ids.add(item.at("/job/id").asText()));
        assertThat(ids).contains(good).doesNotContain(untagged);

        JsonNode answer = call("POST", "/students/me/job-recommendations/ai-explanation", student, null, 200, false).at("/data");
        assertThat(answer.at("/status").asText()).isEqualTo("SUCCESS");
        assertThat(answer.at("/result/items/0/jobId").asText()).isEqualTo(items.at("/0/job/id").asText());
        assertThat(call("POST", "/students/me/job-recommendations/ai-explanation", student, null, 200, false).at("/data/status").asText()).isEqualTo("CACHED");
        call("POST", "/students/me/job-recommendations/ai-explanation", vng, null, 403, false);

        String cv = verifiedDocument(student, admin, "CV");
        call("POST", "/applications", student, Map.of("jobId", good, "documents", List.of(Map.of("documentId", cv)), "consentToShare", true), 201, true);
        List<String> after = new java.util.ArrayList<>();
        call("GET", "/students/me/job-recommendations", student, null, 200, false).at("/data/items").forEach(item -> after.add(item.at("/job/id").asText()));
        assertThat(after).doesNotContain(good);

        call("PUT", "/students/me/job-preferences", student, Map.of("skillIds", List.of(react), "categoryIds", List.of(), "opportunityTypes", List.of()), 200, false);
        call("GET", "/students/me/job-recommendations", student, null, 200, false).at("/data/items")
                .forEach(item -> assertThat(item.at("/matchedSkills").toString()).contains("React"));
    }

    @Test
    void applicantsAreRankedForTheCompanyThatOwnsTheJob() throws Exception {
        String admin = login(ADMIN, ADMIN_PASSWORD), vng = login(VNG, COMPANY_PASSWORD), fpt = login(FPT, COMPANY_PASSWORD);
        String student = login(studentEmail(), STUDENT_PASSWORD);
        JsonNode options = call("GET", "/taxonomy/options", student, null, 200, false).at("/data");
        String java = id(options.at("/skills"), "Java");
        String software = id(options.at("/categories"), "Kỹ thuật phần mềm");

        Map<String, Object> draft = jobDraft("Tin xếp ứng viên " + System.nanoTime());
        draft.put("skillIds", List.of(java));
        draft.put("categoryIds", List.of(software));
        String job = call("POST", "/companies/me/jobs", vng, draft, 201, false).at("/data/id").asText();
        call("POST", "/companies/me/jobs/" + job + "/submit", vng, null, 200, true);
        call("POST", "/uit/jobs/" + job + "/approve", admin, null, 200, true);
        call("PUT", "/students/me/job-preferences", student,
                Map.of("skillIds", List.of(java), "categoryIds", List.of(software), "opportunityTypes", List.of("INTERNSHIP")), 200, false);

        String ranking = "/companies/me/jobs/" + job + "/applicant-ranking";
        assertThat(call("GET", ranking, vng, null, 200, false).at("/data/items")).as("nobody forwarded yet").isEmpty();

        String cv = verifiedDocument(student, admin, "CV");
        String app = call("POST", "/applications", student, Map.of("jobId", job, "documents", List.of(Map.of("documentId", cv)), "consentToShare", true), 201, true).at("/data/id").asText();
        assertThat(call("GET", ranking, vng, null, 200, false).at("/data/items")).as("UIT has not forwarded it").isEmpty();
        call("POST", "/uit/applications/" + app + "/forward", admin, null, 200, true);

        JsonNode ranked = call("GET", ranking, vng, null, 200, false).at("/data");
        assertThat(ranked.at("/ranking").asText()).isEqualTo("MODEL");
        assertThat(ranked.at("/model/version").asText()).isNotBlank();
        JsonNode applicant = ranked.at("/items/0");
        assertThat(applicant.at("/applicationId").asText()).isEqualTo(app);
        assertThat(applicant.at("/ruleScore").asInt()).isEqualTo(100);
        assertThat(applicant.at("/score").asInt()).isBetween(0, 100);
        assertThat(applicant.at("/matchedSkills").toString()).contains("Java");
        assertThat(applicant.at("/factors").isArray()).isTrue();

        // Only the company that owns the job; students cannot rank anyone.
        call("GET", ranking, fpt, null, 404, false);
        call("GET", ranking, student, null, 403, false);
        call("GET", "/companies/me/jobs/" + UUID.randomUUID() + "/applicant-ranking", vng, null, 404, false);

        call("POST", "/ai/feedback", vng, Map.of("feature", "APPLICANT_RANKER", "subjectId", app, "helpful", true), 204, false);
        call("POST", "/ai/feedback", fpt, Map.of("feature", "APPLICANT_RANKER", "subjectId", app, "helpful", true), 404, false);
        call("POST", "/ai/feedback", student, Map.of("feature", "APPLICANT_RANKER", "subjectId", app, "helpful", true), 404, false);

        // Switched off, the formula orders applicants and the score is the rule score.
        call("PUT", "/uit/ai/features/APPLICANT_RANKER", admin, Map.of("enabled", false), 200, false);
        JsonNode rule = call("GET", ranking, vng, null, 200, false).at("/data");
        assertThat(rule.at("/ranking").asText()).isEqualTo("RULE");
        assertThat(rule.at("/items/0/score").asInt()).isEqualTo(100);
        JsonNode dashboard = call("PUT", "/uit/ai/features/APPLICANT_RANKER", admin, Map.of("enabled", true), 200, false).at("/data");
        JsonNode row = null;
        for (JsonNode feature : dashboard.at("/features")) if (feature.at("/feature").asText().equals("APPLICANT_RANKER")) row = feature;
        assertThat(row.at("/kind").asText()).isEqualTo("MODEL");
        assertThat(row.at("/model/version").asText()).isNotBlank();
        assertThat(row.at("/feedback/helpful").asLong()).isGreaterThanOrEqualTo(1);
    }

    @Test
    void uitGetsRuleChecksAndAnAiReadingOfAJobPost() throws Exception {
        String admin = login(ADMIN, ADMIN_PASSWORD), vng = login(VNG, COMPANY_PASSWORD);
        Map<String, Object> draft = jobDraft("Tin cần kiểm tra " + System.nanoTime());
        draft.put("benefits", "Việc nhẹ lương cao, sinh viên đặt cọc 500k giữ chỗ. Liên hệ Zalo 0901234567.");
        String job = call("POST", "/companies/me/jobs", vng, draft, 201, false).at("/data/id").asText();
        call("POST", "/companies/me/jobs/" + job + "/submit", vng, null, 200, true);

        JsonNode checks = call("GET", "/uit/jobs/" + job + "/checks", admin, null, 200, false).at("/data");
        List<String> codes = new java.util.ArrayList<>();
        checks.at("/checks").forEach(check -> codes.add(check.at("/code").asText()));
        assertThat(codes).contains("PAYMENT_REQUEST", "TOO_GOOD_TO_BE_TRUE", "OUTSIDE_CONTACT");
        assertThat(checks.at("/checks/0/severity").asText()).isEqualTo("HIGH");
        assertThat(checks.at("/ai").isNull()).as("rules alone never call Gemini").isTrue();
        call("GET", "/uit/jobs/" + job + "/checks", vng, null, 403, false);
        call("GET", "/uit/jobs/" + UUID.randomUUID() + "/checks", admin, null, 404, false);

        JsonNode reviewed = call("POST", "/uit/jobs/" + job + "/ai-review", admin, null, 200, false).at("/data");
        assertThat(reviewed.at("/checks")).isNotEmpty();
        assertThat(reviewed.at("/ai/status").asText()).isEqualTo("SUCCESS");
        assertThat(reviewed.at("/ai/result/riskLevel").asText()).isEqualTo("HIGH");
        assertThat(reviewed.at("/ai/result/issues/0/type").asText()).isEqualTo("SCAM_SIGNAL");
        assertThat(call("POST", "/uit/jobs/" + job + "/ai-review", admin, null, 200, false).at("/data/ai/status").asText()).isEqualTo("CACHED");
        call("POST", "/uit/jobs/" + job + "/ai-review", vng, null, 403, false);
        String suggestion = reviewed.at("/ai/suggestionId").asText();
        call("POST", "/ai/feedback", admin, Map.of("feature", "JOB_MODERATION", "subjectId", suggestion, "helpful", true), 204, false);
        call("POST", "/ai/feedback", vng, Map.of("feature", "JOB_MODERATION", "subjectId", suggestion, "helpful", true), 404, false);
        assertThat(db.sql("SELECT status FROM job_posts WHERE id=:id").param("id", UUID.fromString(job)).query(String.class).single())
                .as("advice never changes the post").isEqualTo("PENDING_UIT_REVIEW");

        call("PUT", "/uit/ai/features/JOB_MODERATION", admin, Map.of("enabled", false), 200, false);
        JsonNode off = call("POST", "/uit/jobs/" + job + "/ai-review", admin, null, 200, false).at("/data");
        assertThat(off.at("/ai/available").asBoolean()).isFalse();
        assertThat(off.at("/checks")).as("rule checks still run when AI is off").isNotEmpty();
        call("PUT", "/uit/ai/features/JOB_MODERATION", admin, Map.of("enabled", true), 200, false);
    }

    @Test
    void uitChecksAnApplicationAgainstTheCvReadOnTheServer() throws Exception {
        String admin = login(ADMIN, ADMIN_PASSWORD), vng = login(VNG, COMPANY_PASSWORD);
        String email = studentEmail();
        String student = login(email, STUDENT_PASSWORD);
        String[] profile = db.sql("SELECT sp.full_name,sp.student_code FROM student_profiles sp JOIN users u ON u.id=sp.user_id WHERE u.email=:e")
                .param("e", email).query((row, n) -> new String[]{row.getString(1), row.getString(2)}).single();
        String asciiName = java.text.Normalizer.normalize(profile[0].replace('Đ', 'D').replace('đ', 'd'), java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "");
        JsonNode options = call("GET", "/taxonomy/options", student, null, 200, false).at("/data");
        String java = id(options.at("/skills"), "Java");
        String react = id(options.at("/skills"), "React");
        call("PUT", "/students/me/job-preferences", student, Map.of("skillIds", List.of(java, react), "categoryIds", List.of(), "opportunityTypes", List.of()), 200, false);

        // Every CV read in this test (more than a header) returns this real PDF: right name and code, Java and Python but no React.
        byte[] pdf = vn.edu.uit.careerhub.service.TestPdfs.withLines(asciiName.toUpperCase(), "MSSV " + profile[1],
                "Ky nang: Java, Python. Du an: xay dung REST API cho he thong dat ve va viet kiem thu tu dong.");
        when(storage.readObjectPrefix(anyString(), org.mockito.ArgumentMatchers.intThat(n -> n >= 1000))).thenReturn(pdf);

        String job = recruitingJob(vng, admin, "Tin duyệt hồ sơ " + System.nanoTime());
        String cv = verifiedDocument(student, admin, "CV");
        String app = call("POST", "/applications", student, Map.of("jobId", job, "documents", List.of(Map.of("documentId", cv)), "consentToShare", true), 201, true).at("/data/id").asText();

        JsonNode review = call("GET", "/uit/applications/" + app + "/profile-review", admin, null, 200, false).at("/data");
        assertThat(review.at("/available").asBoolean()).isTrue();
        assertThat(review.at("/cv/read").asBoolean()).isTrue();
        assertThat(review.at("/cv/declaredFound").toString()).contains("Java");
        assertThat(review.at("/cv/declaredMissing").toString()).contains("React");
        assertThat(review.at("/cv/undeclared").toString()).contains("Python");
        List<String> codes = new java.util.ArrayList<>();
        review.at("/checks").forEach(check -> codes.add(check.at("/code").asText()));
        assertThat(codes).contains("SKILLS_NOT_IN_CV", "UNDECLARED_SKILLS", "NO_TRANSCRIPT")
                .doesNotContain("CV_NAME_MISMATCH", "CV_CODE_MISSING", "NO_CV", "CV_UNREADABLE");
        org.mockito.Mockito.verify(aiClient, org.mockito.Mockito.never()).generate(org.mockito.ArgumentMatchers.<AiPrompt>argThat(
                prompt -> prompt.user().contains(profile[1]))); // the CV never goes to Gemini

        call("GET", "/uit/applications/" + app + "/profile-review", vng, null, 403, false);
        call("GET", "/uit/applications/" + app + "/profile-review", student, null, 403, false);
        call("GET", "/uit/applications/" + UUID.randomUUID() + "/profile-review", admin, null, 404, false);
        call("POST", "/ai/feedback", admin, Map.of("feature", "PROFILE_REVIEW", "subjectId", app, "helpful", true), 204, false);
        call("POST", "/ai/feedback", vng, Map.of("feature", "PROFILE_REVIEW", "subjectId", app, "helpful", true), 404, false);

        // A CV with no text layer is a finding, not an error.
        when(storage.readObjectPrefix(anyString(), org.mockito.ArgumentMatchers.intThat(n -> n >= 1000)))
                .thenReturn(vn.edu.uit.careerhub.service.TestPdfs.blank());
        JsonNode scanned = call("GET", "/uit/applications/" + app + "/profile-review", admin, null, 200, false).at("/data");
        assertThat(scanned.at("/checks").toString()).contains("CV_UNREADABLE");

        call("PUT", "/uit/ai/features/PROFILE_REVIEW", admin, Map.of("enabled", false, "dailyLimitPerUser", 5), 200, false);
        assertThat(call("GET", "/uit/applications/" + app + "/profile-review", admin, null, 200, false).at("/data/available").asBoolean()).isFalse();
        JsonNode dashboard = call("PUT", "/uit/ai/features/PROFILE_REVIEW", admin, Map.of("enabled", true), 200, false).at("/data");
        for (JsonNode row : dashboard.at("/features")) if (row.at("/feature").asText().equals("PROFILE_REVIEW")) {
            assertThat(row.at("/kind").asText()).isEqualTo("RULES");
            assertThat(row.at("/dailyLimitPerUser").isNull()).as("no Gemini call, so no daily limit").isTrue();
        }
    }

    private String id(JsonNode options, String name) {
        for (JsonNode option : options) if (name.equals(option.at("/name").asText())) return option.at("/id").asText();
        throw new AssertionError("Không có " + name);
    }

    /** Answers come only from the guide: a close question is answered with sources, an unrelated one never reaches Gemini. */
    @Test
    void theHelpAssistantAnswersOnlyFromTheGuide() throws Exception {
        String student = login(studentEmail(), STUDENT_PASSWORD), vng = login(VNG, COMPANY_PASSWORD), admin = login(ADMIN, ADMIN_PASSWORD);
        // The fake embeddings are word overlap, so a question made of a section's own words is close to it.
        String close = "Sinh viên tải CV, bảng điểm, giấy xác nhận sinh viên ở Hồ sơ & CV. Chỉ nhận tệp PDF, tối đa 10 MB, UIT xác minh?";
        JsonNode answered = call("POST", "/help/ask", student, Map.of("question", close), 200, false).at("/data");
        assertThat(answered.at("/available").asBoolean()).isTrue();
        assertThat(answered.at("/answered").asBoolean()).isTrue();
        assertThat(answered.at("/suggestion/result/answer").asText()).contains("Hồ sơ & CV");
        assertThat(answered.at("/sources/0").asText()).isEqualTo("Tải lên và xác minh tài liệu");
        assertThat(db.sql("SELECT count(*) FROM text_embeddings WHERE kind='HELP_CHUNK'").query(Long.class).single()).isPositive();
        int callsBefore = org.mockito.Mockito.mockingDetails(aiClient).getInvocations().size();
        JsonNode refused = call("POST", "/help/ask", vng, Map.of("question", "Công thức nấu phở bò ngon nhất là gì?"), 200, false).at("/data");
        assertThat(refused.at("/answered").asBoolean()).isFalse();
        assertThat(refused.at("/sources")).isEmpty();
        assertThat(org.mockito.Mockito.mockingDetails(aiClient).getInvocations().size()).as("Gemini is not asked").isEqualTo(callsBefore);
        call("POST", "/help/ask", admin, Map.of("question", "a"), 400, false);
        call("POST", "/ai/feedback", student, Map.of("feature", "HELP_ASSISTANT", "subjectId", answered.at("/suggestion/suggestionId").asText(), "helpful", true), 204, false);
        call("POST", "/ai/feedback", vng, Map.of("feature", "HELP_ASSISTANT", "subjectId", answered.at("/suggestion/suggestionId").asText(), "helpful", true), 404, false);
        call("PUT", "/uit/ai/features/HELP_ASSISTANT", admin, Map.of("enabled", false), 200, false);
        assertThat(call("POST", "/help/ask", student, Map.of("question", close), 200, false).at("/data/available").asBoolean()).isFalse();
        call("PUT", "/uit/ai/features/HELP_ASSISTANT", admin, Map.of("enabled", true), 200, false);
    }

    /** The forecast counts this season's applicants: placed ones as placed, the rest by the model. */
    @Test
    void uitGetsAPlacementForecastForThisSeason() throws Exception {
        String admin = login(ADMIN, ADMIN_PASSWORD), vng = login(VNG, COMPANY_PASSWORD);
        String student = login(studentEmail(), STUDENT_PASSWORD);
        String job = recruitingJob(vng, admin, "Tin dự báo " + System.nanoTime());
        String cv = verifiedDocument(student, admin, "CV");
        call("POST", "/applications", student, Map.of("jobId", job, "documents", List.of(Map.of("documentId", cv)), "consentToShare", true), 201, true);

        String end = LocalDate.now().plusWeeks(8).toString();
        JsonNode forecast = call("GET", "/uit/reports/placement-forecast?endDate=" + end, admin, null, 200, false).at("/data");
        assertThat(forecast.at("/available").asBoolean()).isTrue();
        assertThat(forecast.at("/endDate").asText()).isEqualTo(end);
        int students = forecast.at("/students").asInt();
        assertThat(students).isPositive();
        double expected = forecast.at("/expected").asDouble();
        assertThat(expected).isBetween(forecast.at("/placed").asDouble(), (double) students);
        assertThat(forecast.at("/low").asDouble()).isLessThanOrEqualTo(expected);
        assertThat(forecast.at("/high").asDouble()).isGreaterThanOrEqualTo(expected);
        assertThat(forecast.at("/needSupport/0/probability").asDouble()).isBetween(0.0, 1.0);
        assertThat(forecast.at("/model/version").asText()).isNotBlank();

        call("GET", "/uit/reports/placement-forecast", vng, null, 403, false);
        call("GET", "/uit/reports/placement-forecast?endDate=" + LocalDate.now().minusDays(1), admin, null, 400, false);
        call("GET", "/uit/reports/placement-forecast?endDate=" + LocalDate.now().plusWeeks(30), admin, null, 400, false);
        call("PUT", "/uit/ai/features/PLACEMENT_FORECAST", admin, Map.of("enabled", false), 200, false);
        assertThat(call("GET", "/uit/reports/placement-forecast", admin, null, 200, false).at("/data/available").asBoolean()).isFalse();
        call("PUT", "/uit/ai/features/PLACEMENT_FORECAST", admin, Map.of("enabled", true), 200, false);
    }

    /** Report narrative: UIT only, aggregates only (no student name or code), cached per filter set. */
    @Test
    void uitGetsAWrittenReadingOfTheReport() throws Exception {
        String admin = login(ADMIN, ADMIN_PASSWORD), vng = login(VNG, COMPANY_PASSWORD);
        String student = login(studentEmail(), STUDENT_PASSWORD);
        String job = recruitingJob(vng, admin, "Tin báo cáo " + System.nanoTime());
        String cv = verifiedDocument(student, admin, "CV");
        call("POST", "/applications", student, Map.of("jobId", job, "documents", List.of(Map.of("documentId", cv)), "consentToShare", true), 201, true);
        String[] profile = db.sql("SELECT full_name,student_code FROM student_profiles sp JOIN users u ON u.id=sp.user_id WHERE u.email=:e")
                .param("e", studentEmail()).query((row, n) -> new String[]{row.getString(1), row.getString(2)}).single();

        db.sql("DELETE FROM ai_suggestions WHERE feature='REPORT_NARRATIVE'").update();   // a rerun on the same database starts uncached
        JsonNode reading = call("POST", "/uit/reports/narrative", admin, Map.of(), 200, false).at("/data");
        assertThat(reading.at("/status").asText()).isEqualTo("SUCCESS");
        assertThat(reading.at("/result/headline").asText()).isEqualTo("Tỉ lệ nhận việc còn thấp");
        org.mockito.ArgumentCaptor<AiPrompt> sent = org.mockito.ArgumentCaptor.forClass(AiPrompt.class);
        org.mockito.Mockito.verify(aiClient, org.mockito.Mockito.atLeastOnce()).generate(sent.capture());
        AiPrompt last = sent.getAllValues().stream().filter(p -> p.user().contains("<so_lieu_bao_cao>")).reduce((a, b) -> b).orElseThrow();
        assertThat(last.user()).contains("Tổng hồ sơ:").contains("Theo khoa:").doesNotContain(profile[0]).doesNotContain(profile[1]);
        assertThat(call("POST", "/uit/reports/narrative", admin, Map.of(), 200, false).at("/data/status").asText()).isEqualTo("CACHED");
        // A search for the student narrows the view but the query text itself is never sent.
        call("POST", "/uit/reports/narrative", admin, Map.of("query", profile[1]), 200, false);
        org.mockito.Mockito.verify(aiClient, org.mockito.Mockito.atLeastOnce()).generate(sent.capture());
        last = sent.getAllValues().stream().filter(p -> p.user().contains("<so_lieu_bao_cao>")).reduce((a, b) -> b).orElseThrow();
        assertThat(last.user()).contains("có lọc thêm theo từ khoá").doesNotContain(profile[1]);
        assertThat(call("POST", "/uit/reports/narrative", admin, Map.of("query", "khong-co-ho-so-nao"), 200, false).at("/data/status").asText())
                .isEqualTo("NO_DATA");
        call("POST", "/uit/reports/narrative", vng, Map.of(), 403, false);
        call("POST", "/ai/feedback", admin, Map.of("feature", "REPORT_NARRATIVE", "subjectId", reading.at("/suggestionId").asText(), "helpful", true), 204, false);
    }

    /** Skill gap: a skill the new post asks for and no student in scope lists shows up as a shortage; UIT only. */
    @Test
    void uitSeesSkillsStudentsLackComparedWithJobPosts() throws Exception {
        String admin = login(ADMIN, ADMIN_PASSWORD), vng = login(VNG, COMPANY_PASSWORD);
        String skill = db.sql("INSERT INTO skills(slug,name) VALUES(:s,:n) RETURNING id::text")
                .param("s", "gap-" + System.nanoTime()).param("n", "Kỹ năng hiếm " + System.nanoTime()).query(String.class).single();
        Map<String, Object> draft = new java.util.HashMap<>(jobDraft("Tin khoảng trống " + System.nanoTime()));
        draft.put("skillIds", List.of(skill));
        String job = call("POST", "/companies/me/jobs", vng, draft, 201, false).at("/data/id").asText();
        call("POST", "/companies/me/jobs/" + job + "/submit", vng, null, 200, true);

        JsonNode gap = call("GET", "/uit/reports/skill-gap", admin, null, 200, false).at("/data");
        assertThat(gap.at("/available").asBoolean()).isTrue();
        assertThat(gap.at("/jobs").asLong()).isPositive();
        assertThat(gap.at("/noStudentHas").toString()).contains("Kỹ năng hiếm");
        assertThat(gap.at("/shortages").toString()).contains(skill);
        String faculty = db.sql("SELECT faculty FROM student_profiles LIMIT 1").query(String.class).single();
        assertThat(call("GET", "/uit/reports/skill-gap?faculty=" + faculty, admin, null, 200, false)
                .at("/data/faculty").asText()).isEqualTo(faculty);
        call("GET", "/uit/reports/skill-gap", vng, null, 403, false);
        call("PUT", "/uit/ai/features/SKILL_GAP", admin, Map.of("enabled", false), 200, false);
        assertThat(call("GET", "/uit/reports/skill-gap", admin, null, 200, false).at("/data/available").asBoolean()).isFalse();
        call("PUT", "/uit/ai/features/SKILL_GAP", admin, Map.of("enabled", true), 200, false);
    }

    /** Draft review: the company's own form is checked with UIT's rules, and Gemini sees it with contacts masked. */
    @Test
    void companiesCheckAJobPostBeforeSendingIt() throws Exception {
        String admin = login(ADMIN, ADMIN_PASSWORD), vng = login(VNG, COMPANY_PASSWORD);
        Map<String, Object> form = new java.util.HashMap<>(Map.of("title", "Thực tập sinh " + System.nanoTime(), "description",
                "Làm việc tại văn phòng, liên hệ 0901234567 hoặc hr@vng.example để được hướng dẫn.", "requirements", "Chăm chỉ",
                "positions", 50, "withAi", false));
        JsonNode rules = call("POST", "/companies/me/jobs/draft-review", vng, form, 200, false).at("/data");
        assertThat(rules.at("/checks").toString()).contains("OUTSIDE_CONTACT").contains("MANY_POSITIONS").contains("MISSING_SKILLS");
        assertThat(rules.at("/ai").isNull()).isTrue();

        form.put("withAi", true);
        JsonNode reading = call("POST", "/companies/me/jobs/draft-review", vng, form, 200, false).at("/data/ai");
        assertThat(reading.at("/status").asText()).isEqualTo("SUCCESS");
        assertThat(reading.at("/result/issues/0/field").asText()).isEqualTo("general");
        assertThat(reading.at("/result/description").asText()).isEqualTo("- Viết API");
        org.mockito.ArgumentCaptor<AiPrompt> sent = org.mockito.ArgumentCaptor.forClass(AiPrompt.class);
        org.mockito.Mockito.verify(aiClient, org.mockito.Mockito.atLeastOnce()).generate(sent.capture());
        AiPrompt last = sent.getAllValues().stream().filter(p -> p.user().contains("<tin_nhap>")).reduce((a, b) -> b).orElseThrow();
        assertThat(last.user()).doesNotContain("0901234567").doesNotContain("hr@vng.example");
        call("POST", "/ai/feedback", vng, Map.of("feature", "JOB_DRAFT_REVIEW", "subjectId", reading.at("/suggestionId").asText(), "helpful", true), 204, false);
        call("POST", "/ai/feedback", admin, Map.of("feature", "JOB_DRAFT_REVIEW", "subjectId", reading.at("/suggestionId").asText(), "helpful", true), 404, false);

        String otherJob = db.sql("SELECT j.id::text FROM job_posts j JOIN companies c ON c.id=j.company_id WHERE c.code<>'VNG' LIMIT 1").query(String.class).single();
        form.put("jobId", otherJob);
        call("POST", "/companies/me/jobs/draft-review", vng, form, 404, false);
        call("POST", "/companies/me/jobs/draft-review", vng, Map.of("withAi", true), 400, false);
        call("POST", "/companies/me/jobs/draft-review", admin, Map.of("withAi", false), 403, false);
    }

    /** Interview questions: only the company holding the application, and the student's name and code never reach Gemini. */
    @Test
    void companiesGetInterviewQuestionsForAnApplicant() throws Exception {
        String admin = login(ADMIN, ADMIN_PASSWORD), vng = login(VNG, COMPANY_PASSWORD), fpt = login(FPT, COMPANY_PASSWORD);
        String student = login(studentEmail(), STUDENT_PASSWORD);
        String app = applicationAtCompany(student, vng, admin, "Tin câu hỏi phỏng vấn");
        String[] profile = db.sql("SELECT sp.full_name,sp.student_code FROM applications a JOIN student_profiles sp ON sp.id=a.student_profile_id WHERE a.id=:id")
                .param("id", UUID.fromString(app)).query((row, n) -> new String[]{row.getString(1), row.getString(2)}).single();

        String path = "/companies/me/applications/" + app + "/interview-questions";
        JsonNode result = call("POST", path, vng, null, 200, false).at("/data");
        assertThat(result.at("/status").asText()).isEqualTo("SUCCESS");
        assertThat(result.at("/result/questions")).hasSize(1);
        assertThat(result.at("/result/questions/0/kind").asText()).isEqualTo("EXPERIENCE");
        org.mockito.ArgumentCaptor<AiPrompt> sent = org.mockito.ArgumentCaptor.forClass(AiPrompt.class);
        org.mockito.Mockito.verify(aiClient, org.mockito.Mockito.atLeastOnce()).generate(sent.capture());
        AiPrompt last = sent.getAllValues().stream().filter(p -> p.user().contains("<phong_van>")).reduce((a, b) -> b).orElseThrow();
        assertThat(last.user()).contains("Kỹ năng khớp với tin").doesNotContain(profile[0]).doesNotContain(profile[1]);
        call("POST", path, fpt, null, 404, false);
        call("POST", path, student, null, 403, false);
        call("POST", "/ai/feedback", vng, Map.of("feature", "INTERVIEW_QUESTIONS", "subjectId", result.at("/suggestionId").asText(), "helpful", true), 204, false);
        call("POST", "/ai/feedback", fpt, Map.of("feature", "INTERVIEW_QUESTIONS", "subjectId", result.at("/suggestionId").asText(), "helpful", true), 404, false);
    }

    /** Skills spelled the same apart from accents, case and punctuation are reported as one pair; UIT only. */
    @Test
    void uitFindsSkillsThatAreTheSameUnderTwoNames() throws Exception {
        String admin = login(ADMIN, ADMIN_PASSWORD), vng = login(VNG, COMPANY_PASSWORD);
        long n = System.nanoTime();
        String first = call("POST", "/uit/taxonomy/skills", admin, Map.of("slug", "trung-a-" + n, "name", "Kỹ năng trùng " + n), 201, true).at("/data/id").asText();
        String second = call("POST", "/uit/taxonomy/skills", admin, Map.of("slug", "trung-b-" + n, "name", "KY-NANG.TRUNG" + n), 201, true).at("/data/id").asText();
        try {
            JsonNode result = call("GET", "/uit/taxonomy/skills/duplicates", admin, null, 200, false).at("/data");
            assertThat(result.at("/available").asBoolean()).isTrue();
            JsonNode found = null;
            for (JsonNode pair : result.at("/pairs")) {
                java.util.Set<String> ids = java.util.Set.of(pair.at("/keep/id").asText(), pair.at("/other/id").asText());
                if (ids.equals(java.util.Set.of(first, second))) found = pair;
            }
            assertThat(found).as("pair of the two new skills").isNotNull();
            assertThat(found.at("/reason").asText()).isEqualTo("SPELLING");
            call("GET", "/uit/taxonomy/skills/duplicates", vng, null, 403, false);
        } finally {
            db.sql("UPDATE skills SET is_active=false WHERE id IN (:ids)").param("ids", List.of(UUID.fromString(first), UUID.fromString(second))).update();
        }
    }

    /** Rejection note: drafted for the company holding the application, with its typed reason masked before Gemini. */
    @Test
    void companiesGetADraftNoteWhenRejectingAnApplicant() throws Exception {
        String admin = login(ADMIN, ADMIN_PASSWORD), vng = login(VNG, COMPANY_PASSWORD), fpt = login(FPT, COMPANY_PASSWORD);
        String student = login(studentEmail(), STUDENT_PASSWORD);
        String app = applicationAtCompany(student, vng, admin, "Tin lời nhắn từ chối");
        String path = "/companies/me/applications/" + app + "/rejection-note";
        Map<String, Object> body = Map.of("stage", "SCREENING", "hint", "Chưa làm SQL, gọi 0909123456 nếu cần");

        JsonNode result = call("POST", path, vng, body, 200, false).at("/data");
        assertThat(result.at("/status").asText()).isEqualTo("SUCCESS");
        assertThat(result.at("/result/note").asText()).startsWith("Cảm ơn bạn");
        assertThat(result.at("/result/improvements")).hasSize(1);
        org.mockito.ArgumentCaptor<AiPrompt> sent = org.mockito.ArgumentCaptor.forClass(AiPrompt.class);
        org.mockito.Mockito.verify(aiClient, org.mockito.Mockito.atLeastOnce()).generate(sent.capture());
        AiPrompt last = sent.getAllValues().stream().filter(p -> p.user().contains("<tu_choi>")).reduce((a, b) -> b).orElseThrow();
        assertThat(last.user()).contains("sàng lọc hồ sơ").contains("Chưa làm SQL").doesNotContain("0909123456");

        call("POST", path, vng, Map.of("stage", "OFFER"), 400, false);
        call("POST", path, fpt, body, 404, false);
        call("POST", path, student, body, 403, false);
        call("POST", "/ai/feedback", vng, Map.of("feature", "REJECTION_NOTE", "subjectId", result.at("/suggestionId").asText(), "helpful", true), 204, false);
    }

    /** Stalled applications: the model scores every application waiting on a company, for UIT only. */
    @Test
    void uitSeesApplicationsLikelyToBeLeftUndecided() throws Exception {
        String admin = login(ADMIN, ADMIN_PASSWORD), vng = login(VNG, COMPANY_PASSWORD);
        String student = login(studentEmail(), STUDENT_PASSWORD);
        String app = applicationAtCompany(student, vng, admin, "Tin hồ sơ chờ lâu");

        JsonNode result = call("GET", "/uit/applications/stalled", admin, null, 200, false).at("/data");
        assertThat(result.at("/available").asBoolean()).isTrue();
        assertThat(result.at("/model/name").asText()).isEqualTo("stalled-applications");
        assertThat(result.at("/waiting").asInt()).isPositive();
        assertThat(result.at("/items")).isNotEmpty();
        double previous = 1;
        for (JsonNode item : result.at("/items")) {
            assertThat(item.at("/probability").asDouble()).isBetween(0.0, previous);
            assertThat(item.at("/level").asText()).isIn("HIGH", "MEDIUM", "LOW");
            previous = item.at("/probability").asDouble();
        }
        call("GET", "/uit/applications/stalled", vng, null, 403, false);
        call("GET", "/uit/applications/stalled", student, null, 403, false);
        call("POST", "/ai/feedback", admin, Map.of("feature", "STALLED_APPLICATIONS", "subjectId", app, "helpful", true), 204, false);
        call("POST", "/ai/feedback", vng, Map.of("feature", "STALLED_APPLICATIONS", "subjectId", app, "helpful", true), 404, false);
    }

    /** Suggested interview times skip a booked interview; only the company that received the application asks. */
    @Test
    void companiesGetInterviewTimesThatAvoidBookedInterviews() throws Exception {
        String admin = login(ADMIN, ADMIN_PASSWORD), vng = login(VNG, COMPANY_PASSWORD), fpt = login(FPT, COMPANY_PASSWORD);
        String student = login(studentEmail(), STUDENT_PASSWORD);
        String job = recruitingJob(vng, admin, "Tin hẹn phỏng vấn " + System.nanoTime());
        String cv = verifiedDocument(student, admin, "CV");
        String app = call("POST", "/applications", student, Map.of("jobId", job, "documents", List.of(Map.of("documentId", cv)), "consentToShare", true), 201, true).at("/data/id").asText();
        call("POST", "/uit/applications/" + app + "/forward", admin, null, 200, true);
        call("POST", "/companies/me/applications/" + app + "/start-review", vng, null, 200, true);

        String path = "/companies/me/applications/" + app + "/interview-slots";
        JsonNode before = call("GET", path, vng, null, 200, false).at("/data");
        assertThat(before.at("/available").asBoolean()).isTrue();
        assertThat(before.at("/slots")).hasSizeBetween(1, 6);
        String first = before.at("/slots/0/scheduledAt").asText();
        call("POST", "/companies/me/applications/" + app + "/interviews", vng, Map.of("scheduledAt", first, "timeZone", "Asia/Ho_Chi_Minh",
                "mode", "ONLINE", "meetingUrl", "https://meet.example/abc", "interviewerName", "Nguyễn Văn A"), 201, true);
        JsonNode after = call("GET", path, vng, null, 200, false).at("/data");
        List<String> times = new java.util.ArrayList<>();
        after.at("/slots").forEach(slot -> times.add(slot.at("/scheduledAt").asText()));
        assertThat(times).as("the booked time is no longer suggested").doesNotContain(first);
        assertThat(after.at("/busyStudent").asLong()).isGreaterThanOrEqualTo(1);

        call("GET", path, fpt, null, 404, false);
        call("GET", path, student, null, 403, false);
        call("PUT", "/uit/ai/features/INTERVIEW_SLOTS", admin, Map.of("enabled", false), 200, false);
        assertThat(call("GET", path, vng, null, 200, false).at("/data/available").asBoolean()).isFalse();
        call("PUT", "/uit/ai/features/INTERVIEW_SLOTS", admin, Map.of("enabled", true), 200, false);
    }

    /** UIT sees the predicted type of an uploaded PDF, read and classified on the server. */
    @Test
    void uitSeesThePredictedTypeOfAnUploadedDocument() throws Exception {
        String admin = login(ADMIN, ADMIN_PASSWORD), vng = login(VNG, COMPANY_PASSWORD);
        String student = login(studentEmail(), STUDENT_PASSWORD);
        byte[] pdf = vn.edu.uit.careerhub.service.TestPdfs.withLines("Ho ten: Nguyen Van Test", "Ky nang: Java, Spring Boot, Docker",
                "Du an: he thong dat ve xe, xay dung REST API, viet kiem thu tu dong va trien khai bang Docker.");
        when(storage.readObjectPrefix(anyString(), org.mockito.ArgumentMatchers.intThat(n -> n >= 1000))).thenReturn(pdf);
        String upload = call("POST", "/students/me/documents/uploads", student, Map.of("documentType", "TRANSCRIPT", "fileName", "bang-diem.pdf",
                "mimeType", "application/pdf", "fileSizeBytes", 1000), 201, false).at("/data/uploadId").asText();
        call("POST", "/students/me/documents/uploads/" + upload + "/complete", student, null, 201, false);
        String document = db.sql("SELECT student_document_id FROM student_document_uploads WHERE id=:id")
                .param("id", UUID.fromString(upload)).query(UUID.class).single().toString();

        JsonNode check = call("GET", "/uit/student-documents/" + document + "/check", admin, null, 200, false).at("/data");
        assertThat(check.at("/available").asBoolean()).isTrue();
        assertThat(check.at("/readable").asBoolean()).isTrue();
        assertThat(check.at("/declaredType").asText()).isEqualTo("TRANSCRIPT");
        assertThat(check.at("/predictedType").asText()).isIn("CV", "TRANSCRIPT", "STUDENT_CONFIRMATION", "OTHER");
        assertThat(check.at("/probabilities").size()).isEqualTo(4);
        assertThat(check.at("/checks").toString()).as("the student's name is not in this file").contains("NAME_MISSING");
        org.mockito.Mockito.verify(aiClient, org.mockito.Mockito.never()).generate(org.mockito.ArgumentMatchers.<AiPrompt>argThat(
                prompt -> prompt.user().contains("Nguyen Van Test")));

        call("GET", "/uit/student-documents/" + document + "/check", vng, null, 403, false);
        call("GET", "/uit/student-documents/" + document + "/check", student, null, 403, false);
        call("GET", "/uit/student-documents/" + UUID.randomUUID() + "/check", admin, null, 404, false);
        call("POST", "/ai/feedback", admin, Map.of("feature", "DOCUMENT_CHECK", "subjectId", document, "helpful", true), 204, false);
        call("POST", "/ai/feedback", vng, Map.of("feature", "DOCUMENT_CHECK", "subjectId", document, "helpful", true), 404, false);

        call("PUT", "/uit/ai/features/DOCUMENT_CHECK", admin, Map.of("enabled", false), 200, false);
        assertThat(call("GET", "/uit/student-documents/" + document + "/check", admin, null, 200, false).at("/data/available").asBoolean()).isFalse();
        call("PUT", "/uit/ai/features/DOCUMENT_CHECK", admin, Map.of("enabled", true), 200, false);
    }

    /** A repost of the same job is found across companies; an unrelated post is not. */
    @Test
    void uitFindsTheSameJobRepostedByEmbeddings() throws Exception {
        String admin = login(ADMIN, ADMIN_PASSWORD), vng = login(VNG, COMPANY_PASSWORD), fpt = login(FPT, COMPANY_PASSWORD);
        String marker = "m" + System.nanoTime();
        Map<String, Object> original = jobDraft("Thực tập sinh lập trình nhúng " + marker);
        original.put("description", "Lập trình vi điều khiển cho thiết bị đo " + marker + " viết firmware và kiểm thử trên bo mạch thật.");
        original.put("requirements", "Biết ngôn ngữ C và đọc sơ đồ mạch điện tử cơ bản " + marker + ".");
        String first = call("POST", "/companies/me/jobs", vng, original, 201, false).at("/data/id").asText();
        call("POST", "/companies/me/jobs/" + first + "/submit", vng, null, 200, true);
        Map<String, Object> repost = new LinkedHashMap<>(original);
        repost.put("title", "Tuyển thực tập nhúng " + marker);
        String copy = call("POST", "/companies/me/jobs", fpt, repost, 201, false).at("/data/id").asText();
        call("POST", "/companies/me/jobs/" + copy + "/submit", fpt, null, 200, true);
        Map<String, Object> other = jobDraft("Thực tập sinh phân tích dữ liệu " + marker);
        other.put("description", "Làm báo cáo doanh số bằng Power BI và Excel cho phòng kinh doanh, tổng hợp số liệu hằng tuần.");
        other.put("requirements", "Thành thạo hàm Excel, biết SQL cơ bản và trình bày biểu đồ rõ ràng.");
        String unrelated = call("POST", "/companies/me/jobs", vng, other, 201, false).at("/data/id").asText();
        call("POST", "/companies/me/jobs/" + unrelated + "/submit", vng, null, 200, true);

        JsonNode found = call("POST", "/uit/jobs/" + first + "/similar", admin, null, 200, false).at("/data");
        assertThat(found.at("/available").asBoolean()).isTrue();
        assertThat(found.at("/model/threshold").asDouble()).isBetween(0.5, 1.0);
        List<String> ids = new java.util.ArrayList<>();
        found.at("/items").forEach(item -> ids.add(item.at("/jobId").asText()));
        assertThat(ids).contains(copy).doesNotContain(unrelated, first);
        for (JsonNode item : found.at("/items")) if (item.at("/jobId").asText().equals(copy)) {
            assertThat(item.at("/sameCompany").asBoolean()).isFalse();
            assertThat(item.at("/similarity").asDouble()).isGreaterThanOrEqualTo(found.at("/model/threshold").asDouble());
        }
        int textsBefore = fakeEmbeddings.texts;
        call("POST", "/uit/jobs/" + first + "/similar", admin, null, 200, false);
        assertThat(fakeEmbeddings.texts).as("stored vectors are reused").isEqualTo(textsBefore);
        call("POST", "/uit/jobs/" + first + "/similar", vng, null, 403, false);
        call("POST", "/uit/jobs/" + UUID.randomUUID() + "/similar", admin, null, 404, false);

        call("PUT", "/uit/ai/features/DUPLICATE_JOBS", admin, Map.of("enabled", false), 200, false);
        assertThat(call("POST", "/uit/jobs/" + first + "/similar", admin, null, 200, false).at("/data/available").asBoolean()).isFalse();
        call("PUT", "/uit/ai/features/DUPLICATE_JOBS", admin, Map.of("enabled", true), 200, false);
    }

    /** The daily limit is a hard cap: parallel requests cannot all take the last slots. */
    @Test
    void studentsGetSkillsWorthAddingFromTheJobsTheyLookAt() throws Exception {
        String admin = login(ADMIN, ADMIN_PASSWORD), vng = login(VNG, COMPANY_PASSWORD);
        String student = login(studentEmail(), STUDENT_PASSWORD);
        JsonNode options = call("GET", "/taxonomy/options", student, null, 200, false).at("/data");
        String java = id(options.at("/skills"), "Java");
        String spring = id(options.at("/skills"), "Spring Boot");
        String software = id(options.at("/categories"), "Kỹ thuật phần mềm");
        call("PUT", "/students/me/job-preferences", student,
                Map.of("skillIds", List.of(java), "categoryIds", List.of(software), "opportunityTypes", List.of("INTERNSHIP")), 200, false);

        String title = "Tin gợi ý kỹ năng " + System.nanoTime();
        Map<String, Object> draft = jobDraft(title);
        draft.put("skillIds", List.of(java, spring));
        draft.put("categoryIds", List.of(software));
        String job = call("POST", "/companies/me/jobs", vng, draft, 201, false).at("/data/id").asText();
        call("POST", "/companies/me/jobs/" + job + "/submit", vng, null, 200, true);
        call("POST", "/uit/jobs/" + job + "/approve", admin, null, 200, true);
        call("POST", "/students/me/job-events", student, Map.of("jobId", job, "type", "VIEW", "source", "JOB_LIST"), 204, false);

        JsonNode tips = call("GET", "/students/me/profile-tips", student, null, 200, false).at("/data");
        assertThat(tips.at("/available").asBoolean()).isTrue();
        assertThat(tips.at("/method").asText()).isEqualTo("MODEL");
        assertThat(tips.at("/basedOn").asText()).isEqualTo("INTEREST");
        JsonNode springTip = null;
        for (JsonNode tip : tips.at("/tips")) if (tip.at("/skillId").asText().equals(spring)) springTip = tip;
        assertThat(springTip).as("Spring Boot is asked by a job the student opened").isNotNull();
        assertThat(springTip.at("/gainPoints").asDouble()).isPositive();
        assertThat(springTip.at("/askedBy").asInt()).isGreaterThanOrEqualTo(1);
        assertThat(springTip.at("/examples").toString()).contains(title);
        for (JsonNode tip : tips.at("/tips")) assertThat(tip.at("/skillId").asText()).as("never suggests an owned skill").isNotEqualTo(java);

        call("POST", "/ai/feedback", student, Map.of("feature", "PROFILE_TIPS", "subjectId", spring, "helpful", true), 204, false);
        call("POST", "/ai/feedback", student, Map.of("feature", "PROFILE_TIPS", "subjectId", UUID.randomUUID(), "helpful", true), 404, false);
        call("GET", "/students/me/profile-tips", vng, null, 403, false);

        call("PUT", "/uit/ai/features/PROFILE_TIPS", admin, Map.of("enabled", false), 200, false);
        assertThat(call("GET", "/students/me/profile-tips", student, null, 200, false).at("/data/available").asBoolean()).isFalse();
        call("PUT", "/uit/ai/features/PROFILE_TIPS", admin, Map.of("enabled", true), 200, false);
    }

    @Test
    void dailyAiSlotsCannotBeOverbookedByConcurrentRequests() throws Exception {
        UUID userId = db.sql("SELECT id FROM users WHERE email=:e").param("e", ADMIN).query(UUID.class).single();
        db.sql("DELETE FROM ai_daily_usage WHERE user_id=:id").param("id", userId).update();
        int limit = 3;
        int requests = 12;
        ExecutorService pool = Executors.newFixedThreadPool(requests);
        try {
            CountDownLatch start = new CountDownLatch(1);
            List<Future<Boolean>> results = new java.util.ArrayList<>();
            for (int i = 0; i < requests; i++) {
                results.add(pool.submit(() -> {
                    start.await();
                    return aiRepository.reserveProviderCall(userId, limit);
                }));
            }
            start.countDown();
            long granted = 0;
            for (Future<Boolean> result : results) if (result.get()) granted++;
            assertThat(granted).isEqualTo(limit);

            aiRepository.releaseProviderCall(userId);
            assertThat(aiRepository.reserveProviderCall(userId, limit)).as("a released slot can be used again").isTrue();
            assertThat(aiRepository.reserveProviderCall(userId, limit)).isFalse();
            for (int i = 0; i <= limit; i++) aiRepository.releaseProviderCall(userId);
            assertThat(db.sql("SELECT count(*) FROM ai_daily_usage WHERE user_id=:id").param("id", userId).query(Long.class).single()).isZero();
        } finally {
            pool.shutdownNow();
            db.sql("DELETE FROM ai_daily_usage WHERE user_id=:id").param("id", userId).update();
        }
    }

    @Test
    void suspendedAccountStaysSuspended() throws Exception {
        String admin = login(ADMIN, ADMIN_PASSWORD);
        String code = "T" + Long.toString(System.nanoTime(), 36).toUpperCase(Locale.ROOT);
        String recruiterEmail = "r" + code.toLowerCase(Locale.ROOT) + "@example.com";
        JsonNode created = call("POST", "/uit/companies", admin, Map.of("code", code, "name", "Cty " + code, "primaryRecruiter", Map.of("email", recruiterEmail, "fullName", "Tuyển dụng")), 201, false);
        String companyId = created.at("/data/company/id").asText();
        UUID userId = db.sql("SELECT id FROM users WHERE email=:e").param("e", recruiterEmail).query(UUID.class).single();
        // Only the recruiter created by this test gets a password, in place of the activation e-mail.
        db.sql("UPDATE users SET password_hash=:h,status='ACTIVE' WHERE id=:id").param("h", encoder.encode(NEW_RECRUITER_PASSWORD)).param("id", userId).update();
        login(recruiterEmail, NEW_RECRUITER_PASSWORD);

        call("POST", "/uit/companies/" + companyId + "/recruiters/" + userId + "/suspend", admin, Map.of("reason", "Tạm ngưng để kiểm thử"), 200, false);
        for (int i = 0; i < 6; i++) call("POST", "/auth/login", null, Map.of("email", recruiterEmail, "password", "wrong-password"), 401, false);
        assertThat(userStatus(userId)).isEqualTo("SUSPENDED");
        call("POST", "/auth/login", null, Map.of("email", recruiterEmail, "password", NEW_RECRUITER_PASSWORD), 403, false);

        // A row already corrupted by the old code unlocks back to SUSPENDED, not ACTIVE.
        db.sql("UPDATE users SET status='LOCKED',locked_until=now()-interval '1 minute' WHERE id=:id").param("id", userId).update();
        call("POST", "/auth/login", null, Map.of("email", recruiterEmail, "password", NEW_RECRUITER_PASSWORD), 403, false);
        assertThat(userStatus(userId)).isEqualTo("SUSPENDED");

        // Attempts made while suspended must not count against the account once it is reactivated.
        for (int i = 0; i < 5; i++) call("POST", "/auth/login", null, Map.of("email", recruiterEmail, "password", "wrong-password"), 401, false);
        call("POST", "/uit/companies/" + companyId + "/recruiters/" + userId + "/reactivate", admin, Map.of("reason", "Mở lại để kiểm thử"), 200, false);
        assertThat(db.sql("SELECT failed_login_attempts FROM users WHERE id=:id").param("id", userId).query(Integer.class).single()).isZero();

        // Normal lockout still works.
        for (int i = 0; i < 5; i++) call("POST", "/auth/login", null, Map.of("email", recruiterEmail, "password", "wrong-password"), 401, false);
        assertThat(userStatus(userId)).isEqualTo("LOCKED");
        call("POST", "/auth/login", null, Map.of("email", recruiterEmail, "password", NEW_RECRUITER_PASSWORD), 423, false);

        // Suspending a company also catches a recruiter who is temporarily LOCKED.
        int version = call("GET", "/uit/companies/" + companyId, admin, null, 200, false).at("/data/version").asInt();
        call("POST", "/uit/companies/" + companyId + "/suspend", admin, Map.of("expectedVersion", version, "reason", "Tạm ngưng doanh nghiệp"), 200, false);
        assertThat(db.sql("SELECT status||'/'||suspension_reason FROM users WHERE id=:id").param("id", userId).query(String.class).single()).isEqualTo("SUSPENDED/COMPANY_SUSPENDED");
        version = call("GET", "/uit/companies/" + companyId, admin, null, 200, false).at("/data/version").asInt();
        call("POST", "/uit/companies/" + companyId + "/reactivate", admin, Map.of("expectedVersion", version, "reason", "Mở lại doanh nghiệp"), 200, false);
        assertThat(userStatus(userId)).isEqualTo("ACTIVE");
        assertThat(db.sql("SELECT failed_login_attempts=0 AND locked_until IS NULL FROM users WHERE id=:id").param("id", userId).query(Boolean.class).single()).isTrue();
        login(recruiterEmail, NEW_RECRUITER_PASSWORD);
    }

    @Test
    void forwardedHeaderCannotBreakOrForgeAudit() throws Exception {
        for (String junk : new String[] {"abc", "1.2.3.4", "999.9.9.9, x"}) {
            call("POST", "/auth/login", null, Map.of("email", ADMIN, "password", ADMIN_PASSWORD), 200, false, "X-Forwarded-For", junk);
            String ip = db.sql("SELECT host(ip_address) FROM audit_logs WHERE action='AUTH_LOGIN_SUCCEEDED' ORDER BY created_at DESC,id DESC LIMIT 1").query(String.class).single();
            assertThat(ip).as("audit IP for X-Forwarded-For [" + junk + "]").isEqualTo("127.0.0.1");
        }
    }

    @Test
    void expiryIsCommittedForStudentAndOfferUploads() throws Exception {
        String vng = login(VNG, COMPANY_PASSWORD), student = login("21520943@student.uit.edu.vn", STUDENT_PASSWORD);
        UUID upload = UUID.fromString(call("POST", "/students/me/documents/uploads", student, Map.of("documentType", "OTHER", "fileName", "x.pdf", "mimeType", "application/pdf", "fileSizeBytes", 1000), 201, false).at("/data/uploadId").asText());
        db.sql("UPDATE student_document_uploads SET expires_at=now()-interval '1 minute' WHERE id=:id").param("id", upload).update();
        JsonNode first = call("POST", "/students/me/documents/uploads/" + upload + "/complete", student, null, 410, false);
        assertThat(first.at("/error/code").asText()).isEqualTo("STUDENT_DOCUMENT_UPLOAD_EXPIRED");
        assertThat(status("student_document_uploads", upload.toString())).isEqualTo("EXPIRED");
        call("POST", "/students/me/documents/uploads/" + upload + "/complete", student, null, 410, false);

        assertThat(status("applications", SEED_INTERVIEW_APPLICATION)).isEqualTo("INTERVIEW_INVITED");
        UUID offer = UUID.fromString(call("POST", "/companies/me/applications/" + SEED_INTERVIEW_APPLICATION + "/offer-document/uploads", vng, Map.of("fileName", "o.pdf", "mimeType", "application/pdf", "fileSizeBytes", 1000), 201, false).at("/data/uploadId").asText());
        db.sql("UPDATE offer_document_uploads SET expires_at=now()-interval '1 minute' WHERE id=:id").param("id", offer).update();
        call("POST", "/companies/me/applications/" + SEED_INTERVIEW_APPLICATION + "/offer-document/uploads/" + offer + "/complete", vng, null, 410, false);
        assertThat(status("offer_document_uploads", offer.toString())).isEqualTo("EXPIRED");
    }
}
