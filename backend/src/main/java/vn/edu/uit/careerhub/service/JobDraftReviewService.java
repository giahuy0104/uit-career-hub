package vn.edu.uit.careerhub.service;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;

import vn.edu.uit.careerhub.dto.request.JobDraftReviewRequest;
import vn.edu.uit.careerhub.dto.response.AiSuggestion;
import vn.edu.uit.careerhub.exception.AppException;
import vn.edu.uit.careerhub.exception.ErrorType;
import vn.edu.uit.careerhub.repository.JobRepository;
import vn.edu.uit.careerhub.security.AuthPrincipal;

/**
 * JOB_DRAFT_REVIEW for companies: the same rule checks UIT sees when reviewing (JobPostChecks), run on the form
 * before it is sent, plus an optional Gemini reading with a clearer rewrite. Nothing is saved.
 */
@Service
public class JobDraftReviewService {
    private final JobRepository jobs;
    private final AiAssistantService ai;

    public JobDraftReviewService(JobRepository jobs, AiAssistantService ai) {
        this.jobs = jobs;
        this.ai = ai;
    }

    public Map<String, Object> review(AuthPrincipal principal, JobDraftReviewRequest input) {
        UUID companyId = principal.companyId();
        if (companyId == null) throw new AppException(ErrorType.FORBIDDEN, "COMPANY_REQUIRED", "Tài khoản chưa gắn với doanh nghiệp.");
        UUID exclude = input.jobId() == null ? new UUID(0, 0) : input.jobId();
        if (input.jobId() != null) {
            boolean own = jobs.findById(input.jobId()).map(job -> ((Map<?, ?>) job.get("company")).get("id").toString())
                    .filter(companyId.toString()::equals).isPresent();
            if (!own) throw new AppException(ErrorType.NOT_FOUND, "JOB_NOT_FOUND", "Không tìm thấy tin tuyển dụng.");
        }
        Map<String, Object> job = new HashMap<>();
        job.put("title", input.title());
        job.put("description", input.description());
        job.put("requirements", input.requirements());
        job.put("benefits", input.benefits());
        job.put("skills", input.skillIds() == null ? List.of() : input.skillIds());
        job.put("categories", input.categoryIds() == null ? List.of() : input.categoryIds());
        job.put("positions", input.positions());
        job.put("deadline", input.deadline() == null ? null : input.deadline().toString());
        List<JobPostChecks.OtherPost> others = jobs.otherCompanyPosts(companyId, exclude).stream()
                .map(row -> new JobPostChecks.OtherPost(row[0], row[1], row[2])).toList();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("checks", JobPostChecks.run(job, others, LocalDate.now(JobRecommendationService.VIETNAM)));
        AiSuggestion reading = null;
        if (input.withAi()) {
            if (blank(input.description()) && blank(input.requirements())) {
                throw new AppException(ErrorType.INVALID_INPUT, "JOB_DRAFT_EMPTY", "Hãy viết mô tả hoặc yêu cầu trước khi nhờ AI góp ý.");
            }
            reading = ai.reviewJobDraft(principal, input.title(), input.opportunityType(), input.workMode(), input.location(),
                    input.positions(), input.deadline(), input.description(), input.requirements(), input.benefits(),
                    jobs.skillNames(input.skillIds()));
        }
        result.put("ai", reading);
        return result;
    }

    private static boolean blank(String value) { return value == null || value.isBlank(); }
}
