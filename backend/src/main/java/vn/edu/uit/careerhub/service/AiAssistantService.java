package vn.edu.uit.careerhub.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.OffsetDateTime;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import vn.edu.uit.careerhub.ai.AiClient;
import vn.edu.uit.careerhub.ai.AiClientException;
import vn.edu.uit.careerhub.ai.AiCompletion;
import vn.edu.uit.careerhub.ai.AiPrompt;
import vn.edu.uit.careerhub.config.AiProperties;
import vn.edu.uit.careerhub.dto.RequestMetadata;
import vn.edu.uit.careerhub.dto.request.AiLogFeedbackRequest;
import vn.edu.uit.careerhub.dto.request.AiPlanReviewRequest;
import vn.edu.uit.careerhub.dto.response.AiSuggestion;
import vn.edu.uit.careerhub.entity.AiCachedSuggestion;
import vn.edu.uit.careerhub.entity.AiJobMatchEntry;
import vn.edu.uit.careerhub.entity.AiPlacementContext;
import vn.edu.uit.careerhub.entity.AiWeeklyLogEntry;
import vn.edu.uit.careerhub.entity.JobPreferences;
import vn.edu.uit.careerhub.entity.NamedRef;
import vn.edu.uit.careerhub.enums.AiCallStatus;
import vn.edu.uit.careerhub.enums.AiFeature;
import vn.edu.uit.careerhub.enums.InternshipPlanStatus;
import vn.edu.uit.careerhub.enums.PlacementStatus;
import vn.edu.uit.careerhub.exception.AppException;
import vn.edu.uit.careerhub.exception.ErrorType;
import vn.edu.uit.careerhub.repository.AiRepository;
import vn.edu.uit.careerhub.security.AuthPrincipal;
import vn.edu.uit.careerhub.util.JsonSupport;

/**
 * AI assistant: AI1 (plan feedback for students) and AI2 (weekly log summary for reviewers).
 *
 * <p>Rules from the thesis outline: AI only suggests and never writes to the internship records;
 * it only runs on records the caller may already see; personal data is masked before sending;
 * every call is logged without its content; and when AI is off, slow or failing the caller gets
 * {@code available=false} instead of an error, so the workflow keeps running.
 */
@Service
public class AiAssistantService {
    static final int USAGE_WINDOW_DAYS = 30;

    private final AiRepository repository;
    private final AiClient client;
    private final AiProperties properties;
    private final JsonSupport json;

    public AiAssistantService(AiRepository repository, AiClient client, AiProperties properties, JsonSupport json) {
        this.repository = repository;
        this.client = client;
        this.properties = properties;
        this.json = json;
    }

    /** AI1: feedback on the plan currently in the student's form, before submission. */
    public AiSuggestion reviewPlan(AuthPrincipal principal, UUID placementId, AiPlanReviewRequest input) {
        AiPlacementContext placement = repository.placement(placementId).orElseThrow(this::notFound);
        if (!placement.studentProfileId().equals(principal.studentProfileId())) throw notFound();
        if (placement.placementStatus() == PlacementStatus.COMPLETED || !planEditable(placement.planStatus())) {
            throw new AppException(ErrorType.CONFLICT, "AI_PLAN_REVIEW_NOT_EDITABLE",
                    "Chỉ nhận góp ý AI khi kế hoạch còn là bản nháp hoặc đang cần chỉnh sửa.");
        }
        if (blank(input.objectives()) && blank(input.expectedTasks()) && blank(input.expectedSkills())) {
            throw new AppException(ErrorType.INVALID_INPUT, "AI_PLAN_REVIEW_EMPTY",
                    "Hãy nhập ít nhất mục tiêu, công việc hoặc kỹ năng trước khi nhờ AI góp ý.");
        }
        List<String> known = personalValues(placement);
        AiPrompt prompt = AiPrompts.planReview(PiiMasker.mask(placement.jobTitle(), known),
                PiiMasker.mask(placement.jobDescription(), known), PiiMasker.mask(placement.jobRequirements(), known),
                PiiMasker.mask(input.objectives(), known), PiiMasker.mask(input.expectedTasks(), known),
                PiiMasker.mask(input.expectedSkills(), known));
        return run(principal, AiFeature.PLAN_REVIEW, placementId, prompt, AiPrompts::normalizePlanReview);
    }

    /**
     * AI2: summary of the weekly logs as last submitted, for the host company or UIT staff. A log the
     * company sent back for revision is summarised from its latest submission, not from the edits the
     * student is still making.
     */
    public AiSuggestion summarizeWeeklyLogs(AuthPrincipal principal, UUID placementId) {
        AiPlacementContext placement = repository.placement(placementId).orElseThrow(this::notFound);
        boolean allowed = switch (principal.role()) {
            case COMPANY -> placement.companyId().equals(principal.companyId());
            case UIT_ADMIN -> true;
            case STUDENT -> false;
        };
        if (!allowed) throw notFound();

        List<AiWeeklyLogEntry> logs = repository.lastSubmittedLogs(placementId);
        if (logs.isEmpty()) {
            return unavailable(AiFeature.WEEKLY_LOG_SUMMARY, "NO_DATA", "Sinh viên chưa nộp nhật ký nào để tóm tắt.");
        }
        List<String> known = personalValues(placement);
        List<AiWeeklyLogEntry> masked = logs.stream().map(log -> new AiWeeklyLogEntry(log.weekNumber(), log.status(),
                PiiMasker.mask(log.workSummary(), known), PiiMasker.mask(log.outcomes(), known),
                PiiMasker.mask(log.difficulties(), known), PiiMasker.mask(log.nextPlan(), known))).toList();
        AiPrompt prompt = AiPrompts.weeklyLogSummary(PiiMasker.mask(placement.jobTitle(), known), masked);
        Set<Integer> weeks = masked.stream().skip(Math.max(0, masked.size() - AiPrompts.MAX_LOG_WEEKS))
                .map(AiWeeklyLogEntry::weekNumber).collect(Collectors.toSet());
        return run(principal, AiFeature.WEEKLY_LOG_SUMMARY, placementId, prompt,
                raw -> AiPrompts.normalizeLogSummary(raw, weeks));
    }

    /**
     * AI3: why the jobs already ranked by the system fit the student. Only skill names the student chose
     * and public job text are sent; nothing that identifies the student.
     */
    AiSuggestion explainJobMatches(AuthPrincipal principal, JobPreferences student, List<AiJobMatchEntry> jobs) {
        if (jobs.isEmpty()) {
            return unavailable(AiFeature.JOB_MATCH, "NO_DATA", "Chưa có tin phù hợp để giải thích.");
        }
        List<AiJobMatchEntry> masked = jobs.stream().map(job -> new AiJobMatchEntry(job.jobId(), PiiMasker.mask(job.title(), List.of()),
                PiiMasker.mask(job.description(), List.of()), PiiMasker.mask(job.requirements(), List.of()),
                job.matchedSkills(), job.missingSkills())).toList();
        AiPrompt prompt = AiPrompts.jobMatch(student.skills().stream().map(NamedRef::name).toList(), masked);
        List<UUID> ids = jobs.stream().map(AiJobMatchEntry::jobId).toList();
        return run(principal, AiFeature.JOB_MATCH, principal.studentProfileId(), prompt, raw -> AiPrompts.normalizeJobMatch(raw, ids));
    }

    /**
     * JOB_MODERATION: Gemini reads a job post for the UIT reviewer. The post is public text; contact details are
     * still masked (the rule checks report them), and the answer only advises.
     */
    AiSuggestion reviewJobPost(AuthPrincipal principal, UUID jobId, Map<String, Object> job, List<String> skills) {
        AiPrompt prompt = AiPrompts.jobModeration(mask(job.get("title")), text(job.get("opportunityType")), text(job.get("workMode")),
                mask(job.get("location")), job.get("positions"), job.get("deadline"), mask(job.get("description")),
                mask(job.get("requirements")), mask(job.get("benefits")), skills);
        return run(principal, AiFeature.JOB_MODERATION, jobId, prompt, AiPrompts::normalizeJobModeration);
    }

    /**
     * LOG_FEEDBACK: feedback on the weekly log draft in the student's form, against the job, the plan objectives and
     * last week's submitted log (to spot copied weeks). Same rules as AI1: own placement only, masked, advice only.
     */
    public AiSuggestion reviewWeeklyLog(AuthPrincipal principal, UUID placementId, AiLogFeedbackRequest input) {
        AiPlacementContext placement = repository.placement(placementId).orElseThrow(this::notFound);
        if (!placement.studentProfileId().equals(principal.studentProfileId())) throw notFound();
        if (placement.placementStatus() != PlacementStatus.STARTED) {
            throw new AppException(ErrorType.CONFLICT, "AI_LOG_FEEDBACK_NOT_STARTED", "Chỉ nhận góp ý nhật ký khi kỳ thực tập đang diễn ra.");
        }
        if (blank(input.workSummary()) && blank(input.outcomes()) && blank(input.difficulties()) && blank(input.nextPlan())) {
            throw new AppException(ErrorType.INVALID_INPUT, "AI_LOG_FEEDBACK_EMPTY", "Hãy viết nhật ký trước khi nhờ AI góp ý.");
        }
        List<String> known = personalValues(placement);
        AiWeeklyLogEntry previous = repository.lastSubmittedLogs(placementId).stream()
                .filter(log -> log.weekNumber() < input.weekNumber()).reduce((a, b) -> b).orElse(null);
        AiWeeklyLogEntry maskedPrevious = previous == null ? null : new AiWeeklyLogEntry(previous.weekNumber(), previous.status(),
                PiiMasker.mask(previous.workSummary(), known), PiiMasker.mask(previous.outcomes(), known),
                PiiMasker.mask(previous.difficulties(), known), PiiMasker.mask(previous.nextPlan(), known));
        AiPrompt prompt = AiPrompts.logFeedback(PiiMasker.mask(placement.jobTitle(), known),
                PiiMasker.mask(repository.planObjectives(placementId).orElse(null), known), maskedPrevious, input.weekNumber(),
                PiiMasker.mask(input.workSummary(), known), PiiMasker.mask(input.outcomes(), known),
                PiiMasker.mask(input.difficulties(), known), PiiMasker.mask(input.nextPlan(), known));
        return run(principal, AiFeature.LOG_FEEDBACK, placementId, prompt, AiPrompts::normalizeLogFeedback);
    }

    /**
     * EVALUATION_SUMMARY: end-of-term summary for UIT from the company's questionnaire, the student's self-evaluation
     * and the weekly logs as last submitted. Names, codes and emails are masked; nothing is written to the records.
     */
    AiSuggestion summarizeEvaluations(AuthPrincipal principal, UUID placementId, List<Map<String, Object>> evaluations) {
        AiPlacementContext placement = repository.placement(placementId).orElseThrow(this::notFound);
        if (evaluations.isEmpty()) {
            return unavailable(AiFeature.EVALUATION_SUMMARY, "NO_DATA", "Chưa có phiếu đánh giá cuối kỳ nào để tổng kết.");
        }
        List<String> known = personalValues(placement);
        List<AiPrompts.EvaluationEntry> entries = evaluations.stream().map(e -> new AiPrompts.EvaluationEntry(
                text(e.get("respondentRole")), number(e.get("workQualityRating")), number(e.get("collaborationRating")),
                number(e.get("professionalismRating")), number(e.get("overallRating")),
                e.get("recommendation") instanceof Boolean flag ? flag : null,
                PiiMasker.mask(text(e.get("strengths")), known), PiiMasker.mask(text(e.get("improvements")), known))).toList();
        List<AiWeeklyLogEntry> logs = repository.lastSubmittedLogs(placementId).stream().map(log -> new AiWeeklyLogEntry(log.weekNumber(),
                log.status(), PiiMasker.mask(log.workSummary(), known), PiiMasker.mask(log.outcomes(), known),
                PiiMasker.mask(log.difficulties(), known), PiiMasker.mask(log.nextPlan(), known))).toList();
        AiPrompt prompt = AiPrompts.evaluationSummary(PiiMasker.mask(placement.jobTitle(), known), entries, logs);
        return run(principal, AiFeature.EVALUATION_SUMMARY, placementId, prompt, AiPrompts::normalizeEvaluationSummary);
    }

    /**
     * HELP_ASSISTANT: answer from the help sections retrieved for this question. The question is masked; the cache
     * is per user, so a repeated question costs nothing.
     */
    AiSuggestion answerHelp(AuthPrincipal principal, String question, List<String[]> sections) {
        String role = switch (principal.role()) {
            case STUDENT -> "sinh viên";
            case COMPANY -> "người của doanh nghiệp đối tác";
            case UIT_ADMIN -> "cán bộ UIT";
        };
        AiPrompt prompt = AiPrompts.helpAnswer(role, PiiMasker.mask(question, List.of()), sections);
        return run(principal, AiFeature.HELP_ASSISTANT, principal.userId(), prompt, raw -> AiPrompts.normalizeHelpAnswer(raw, sections.size()));
    }

    /**
     * SCHOOL_ASSISTANT: answer a question about the school from pages of uit.edu.vn ({title, url, text}). The question is
     * masked; the model also refuses what is not about the school. Cached per user like the help answers.
     */
    AiSuggestion answerSchool(AuthPrincipal principal, String question, List<String[]> pages) {
        String role = switch (principal.role()) {
            case STUDENT -> "sinh viên";
            case COMPANY -> "người của doanh nghiệp đối tác";
            case UIT_ADMIN -> "cán bộ UIT";
        };
        AiPrompt prompt = AiPrompts.schoolAnswer(role, PiiMasker.mask(question, List.of()), pages);
        return run(principal, AiFeature.SCHOOL_ASSISTANT, principal.userId(), prompt, raw -> AiPrompts.normalizeSchoolAnswer(raw, pages.size()));
    }

    /**
     * REPORT_NARRATIVE: written reading of the report totals for UIT. Only aggregates are sent (no student names);
     * the target is derived from the filters, so the same view hits the cache.
     */
    AiSuggestion narrateReport(AuthPrincipal principal, UUID viewId, String scope, Map<String, Object> summary, Map<String, Object> groups) {
        if (((Number) summary.get("totalApplications")).longValue() == 0) {
            return unavailable(AiFeature.REPORT_NARRATIVE, "NO_DATA", "Không có hồ sơ nào theo bộ lọc này để nhận xét.");
        }
        AiPrompt prompt = AiInsightPrompts.reportNarrative(scope, summary, groups);
        return run(principal, AiFeature.REPORT_NARRATIVE, viewId, prompt, AiInsightPrompts::normalizeReportNarrative);
    }

    /**
     * JOB_DRAFT_REVIEW: Gemini reads the post in the company's form and suggests fixes and a clearer rewrite.
     * Emails and phone numbers are masked; nothing is saved to the post.
     */
    AiSuggestion reviewJobDraft(AuthPrincipal principal, String title, String opportunityType, String workMode, String location,
            Integer positions, Object deadline, String description, String requirements, String benefits, List<String> skills) {
        AiPrompt prompt = AiInsightPrompts.jobDraft(mask(title), opportunityType, workMode, mask(location), positions, deadline,
                mask(description), mask(requirements), mask(benefits), skills);
        return run(principal, AiFeature.JOB_DRAFT_REVIEW, principal.userId(), prompt, AiInsightPrompts::normalizeJobDraft);
    }

    /**
     * INTERVIEW_QUESTIONS: questions for the company's interviewer from the job and the applicant's declared skills.
     * No name, code or contact of the student is sent; contacts in the job text are masked.
     */
    AiSuggestion interviewQuestions(AuthPrincipal principal, UUID applicationId, Map<String, Object> job, List<String> matched,
            List<String> missing, List<String> otherSkills) {
        AiPrompt prompt = AiInsightPrompts.interviewQuestions(mask(job.get("title")), text(job.get("opportunityType")),
                mask(job.get("description")), mask(job.get("requirements")), matched, missing, otherSkills);
        return run(principal, AiFeature.INTERVIEW_QUESTIONS, applicationId, prompt, AiInsightPrompts::normalizeInterviewQuestions);
    }

    AiSuggestion rejectionNote(AuthPrincipal principal, UUID applicationId, Map<String, Object> job, String stage, List<String> matched,
            List<String> missing, String hint) {
        AiPrompt prompt = AiInsightPrompts.rejectionNote(mask(job.get("title")), stage, matched, missing, mask(hint));
        return run(principal, AiFeature.REJECTION_NOTE, applicationId, prompt, AiInsightPrompts::normalizeRejectionNote);
    }

    private static Integer number(Object value) { return value instanceof Number n ? n.intValue() : null; }

    private static String mask(Object value) { return value == null ? null : PiiMasker.mask(value.toString(), List.of()); }

    private static String text(Object value) { return value == null ? null : value.toString(); }

    public Map<String, Object> settings() {
        return settings(List.of());
    }

    /** Settings plus the per-feature rows the platform service adds. */
    public Map<String, Object> settings(List<Map<String, Object>> features) {
        Map<String, Object> result = new LinkedHashMap<>(repository.settings());
        result.put("features", features);
        result.put("configured", properties.generationConfigured());
        result.put("model", client.model());
        result.put("fallbackModel", properties.fallback().configured() ? properties.fallback().model() : null);
        result.put("dailyLimitPerUser", properties.dailyLimitPerUser());
        result.put("usageWindowDays", USAGE_WINDOW_DAYS);
        result.put("usage", repository.usage(USAGE_WINDOW_DAYS));
        return result;
    }

    @Transactional
    public Map<String, Object> updateSettings(AuthPrincipal principal, boolean enabled, RequestMetadata request) {
        repository.updateSettings(enabled, principal.userId(), request);
        return settings();
    }

    private AiSuggestion run(AuthPrincipal principal, AiFeature feature, UUID targetId, AiPrompt prompt,
            Function<Map<String, Object>, Map<String, Object>> normalize) {
        String model = client.model();
        if (!properties.generationConfigured()) {
            log(principal, feature, targetId, AiCallStatus.NOT_CONFIGURED, model, null, null, null);
            return unavailable(feature, AiCallStatus.NOT_CONFIGURED.name(), "Hệ thống chưa cấu hình AI nên chưa có gợi ý.");
        }
        if (!repository.enabled()) {
            log(principal, feature, targetId, AiCallStatus.DISABLED, model, null, null, null);
            return unavailable(feature, AiCallStatus.DISABLED.name(), "Nhà trường đang tắt trợ lý AI nên chưa có gợi ý.");
        }
        if (!repository.featureEnabled(feature)) {
            log(principal, feature, targetId, AiCallStatus.DISABLED, model, null, null, null);
            return unavailable(feature, AiCallStatus.DISABLED.name(), "Nhà trường đang tắt chức năng AI này nên chưa có gợi ý.");
        }

        String hash = sha256(model + "\n" + prompt.system() + "\n" + prompt.user());
        AiCachedSuggestion cached = repository.cached(feature, targetId, hash).orElse(null);
        if (cached != null) {
            log(principal, feature, targetId, AiCallStatus.CACHED, cached.model(), null, null, null);
            return new AiSuggestion(true, feature.name(), AiCallStatus.CACHED.name(), null, cached.result(),
                    cached.model(), cached.createdAt().toString(), cached.id());
        }

        int limit = properties.dailyLimitPerUser();
        // Take the slot before calling the provider, in one atomic statement, so parallel requests
        // cannot both see the last free slot and both reach Gemini.
        if (limit > 0 && !repository.reserveProviderCall(principal.userId(), limit)) {
            log(principal, feature, targetId, AiCallStatus.RATE_LIMITED, model, null, null, null);
            return unavailable(feature, AiCallStatus.RATE_LIMITED.name(),
                    "Bạn đã dùng hết " + limit + " lượt AI hôm nay. Vui lòng thử lại vào ngày mai.");
        }
        Integer featureLimit = repository.featureLimit(feature).orElse(null);
        if (featureLimit != null && !repository.reserveFeatureCall(principal.userId(), feature, featureLimit)) {
            if (limit > 0) repository.releaseProviderCall(principal.userId());
            log(principal, feature, targetId, AiCallStatus.RATE_LIMITED, model, null, null, null);
            return unavailable(feature, AiCallStatus.RATE_LIMITED.name(),
                    "Bạn đã dùng hết " + featureLimit + " lượt của chức năng này hôm nay. Vui lòng thử lại vào ngày mai.");
        }

        long started = System.nanoTime();
        AiCompletion completion = null;
        Map<String, Object> result;
        try {
            completion = client.generate(prompt);
            result = normalize.apply(json.object(completion.text()));
        } catch (AiClientException error) {
            log(principal, feature, targetId, AiCallStatus.FAILED, model, elapsedMs(started), null, error.code());
            if (error.providerOverloaded()) {
                if (limit > 0) repository.releaseProviderCall(principal.userId());
                if (featureLimit != null) repository.releaseFeatureCall(principal.userId(), feature);
                return unavailable(feature, AiCallStatus.FAILED.name(),
                        "AI đang quá tải nên chưa có gợi ý. Lượt này không bị tính, vui lòng thử lại sau ít phút.");
            }
            return unavailable(feature, AiCallStatus.FAILED.name(),
                    "AI đang lỗi hoặc phản hồi chậm nên chưa có gợi ý. Vui lòng thử lại sau.");
        } catch (RuntimeException error) {
            // Only the provider call and parsing run in this block, so any other failure here means
            // the answer could not be used (e.g. "null", wrong JSON shape) and must not become a 500.
            log(principal, feature, targetId, AiCallStatus.FAILED, model, elapsedMs(started), completion, "INVALID_OUTPUT");
            return unavailable(feature, AiCallStatus.FAILED.name(),
                    "AI trả về kết quả không đúng định dạng nên chưa có gợi ý. Vui lòng thử lại.");
        }
        int latency = elapsedMs(started);
        String answeredBy = completion.model() != null ? completion.model() : model;
        AiCachedSuggestion saved = repository.saveSuggestion(feature, targetId, hash, answeredBy, result);
        log(principal, feature, targetId, AiCallStatus.SUCCESS, answeredBy, latency, completion, null);
        return new AiSuggestion(true, feature.name(), AiCallStatus.SUCCESS.name(), null, result, answeredBy,
                saved.createdAt().toString(), saved.id());
    }

    private void log(AuthPrincipal principal, AiFeature feature, UUID targetId, AiCallStatus status, String model,
            Integer latencyMs, AiCompletion completion, String errorCode) {
        repository.logCall(principal.userId(), principal.role(), feature, targetId, status, model, latencyMs,
                completion == null ? null : completion.promptTokens(),
                completion == null ? null : completion.outputTokens(), errorCode);
    }

    private static AiSuggestion unavailable(AiFeature feature, String status, String message) {
        return new AiSuggestion(false, feature.name(), status, message, null, null, null, null);
    }

    private static List<String> personalValues(AiPlacementContext placement) {
        return Arrays.asList(placement.studentName(), placement.studentCode(), placement.studentEmail(),
                placement.supervisorName(), placement.supervisorEmail());
    }

    private static boolean planEditable(InternshipPlanStatus status) {
        return status == null || status == InternshipPlanStatus.DRAFT
                || status == InternshipPlanStatus.COMPANY_REVISION_REQUIRED
                || status == InternshipPlanStatus.UIT_REVISION_REQUIRED;
    }

    private static int elapsedMs(long startedNanos) {
        return (int) Math.min(Integer.MAX_VALUE, (System.nanoTime() - startedNanos) / 1_000_000);
    }

    private static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException error) {
            throw new IllegalStateException(error);
        }
    }

    private static boolean blank(String value) { return value == null || value.isBlank(); }

    private AppException notFound() {
        return new AppException(ErrorType.NOT_FOUND, "INTERNSHIP_PLACEMENT_NOT_FOUND", "Không tìm thấy kỳ thực tập.");
    }
}
