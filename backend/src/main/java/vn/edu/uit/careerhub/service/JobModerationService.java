package vn.edu.uit.careerhub.service;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;

import vn.edu.uit.careerhub.dto.response.AiSuggestion;
import vn.edu.uit.careerhub.exception.AppException;
import vn.edu.uit.careerhub.exception.ErrorType;
import vn.edu.uit.careerhub.repository.JobRepository;
import vn.edu.uit.careerhub.security.AuthPrincipal;

/**
 * Help for UIT staff reviewing a job post: rule checks always (no AI needed), plus a Gemini reading when the
 * feature is on. Neither changes the post or its status; UIT still approves, asks for changes or rejects.
 */
@Service
public class JobModerationService {
    private final JobRepository jobs;
    private final AiAssistantService ai;
    private final TextIntelligenceService text;

    public JobModerationService(JobRepository jobs, AiAssistantService ai, TextIntelligenceService text) {
        this.jobs = jobs;
        this.ai = ai;
        this.text = text;
    }

    /** DUPLICATE_JOBS: posts of any company that read as the same job. */
    public Map<String, Object> similar(AuthPrincipal principal, UUID jobId) {
        return text.similarJobs(principal, jobs.findById(jobId)
                .orElseThrow(() -> new AppException(ErrorType.NOT_FOUND, "JOB_NOT_FOUND", "Không tìm thấy tin tuyển dụng.")));
    }

    public Map<String, Object> review(AuthPrincipal principal, UUID jobId, boolean withAi) {
        Map<String, Object> job = jobs.findById(jobId)
                .orElseThrow(() -> new AppException(ErrorType.NOT_FOUND, "JOB_NOT_FOUND", "Không tìm thấy tin tuyển dụng."));
        UUID companyId = UUID.fromString(((Map<?, ?>) job.get("company")).get("id").toString());
        List<JobPostChecks.OtherPost> others = jobs.otherCompanyPosts(companyId, jobId).stream()
                .map(row -> new JobPostChecks.OtherPost(row[0], row[1], row[2])).toList();
        List<String> skills = job.get("skills") instanceof List<?> list
                ? list.stream().map(item -> ((Map<?, ?>) item).get("name").toString()).toList() : List.of();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("jobId", jobId);
        result.put("checks", JobPostChecks.run(job, others, LocalDate.now(JobRecommendationService.VIETNAM)));
        AiSuggestion reading = withAi ? ai.reviewJobPost(principal, jobId, job, skills) : null;
        result.put("ai", reading);
        return result;
    }
}
