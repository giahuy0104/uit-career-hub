package vn.edu.uit.careerhub.service;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Service;

import vn.edu.uit.careerhub.dto.response.AiSuggestion;
import vn.edu.uit.careerhub.entity.JobMatch;
import vn.edu.uit.careerhub.entity.JobPreferences;
import vn.edu.uit.careerhub.entity.NamedRef;
import vn.edu.uit.careerhub.exception.AppException;
import vn.edu.uit.careerhub.exception.ErrorType;
import vn.edu.uit.careerhub.repository.AiRepository;
import vn.edu.uit.careerhub.repository.JobPreferenceRepository;
import vn.edu.uit.careerhub.repository.JobRepository;
import vn.edu.uit.careerhub.security.AuthPrincipal;

/**
 * Gemini help for the company that received an application, built on the skills matched and missing:
 * interview questions (INTERVIEW_QUESTIONS) and a polite "not suitable" note (REJECTION_NOTE).
 */
@Service
public class InterviewQuestionsService {
    private final AiRepository repository;
    private final JobRepository jobs;
    private final JobPreferenceRepository preferences;
    private final AiAssistantService ai;

    public InterviewQuestionsService(AiRepository repository, JobRepository jobs, JobPreferenceRepository preferences, AiAssistantService ai) {
        this.repository = repository;
        this.jobs = jobs;
        this.preferences = preferences;
        this.ai = ai;
    }

    public AiSuggestion questions(AuthPrincipal principal, UUID applicationId) {
        Applicant applicant = applicant(principal, applicationId);
        Set<String> used = new java.util.HashSet<>(applicant.match().matchedSkills());
        List<String> others = applicant.student().skills().stream().map(NamedRef::name).filter(name -> !used.contains(name)).limit(15).toList();
        return ai.interviewQuestions(principal, applicationId, applicant.job(), applicant.match().matchedSkills(), applicant.match().missingSkills(), others);
    }

    public AiSuggestion rejectionNote(AuthPrincipal principal, UUID applicationId, String stage, String hint) {
        Applicant applicant = applicant(principal, applicationId);
        return ai.rejectionNote(principal, applicationId, applicant.job(), stage, applicant.match().matchedSkills(),
                applicant.match().missingSkills(), hint);
    }

    private Applicant applicant(AuthPrincipal principal, UUID applicationId) {
        UUID[] parties = repository.applicationParties(applicationId).filter(p -> p[0].equals(principal.companyId()))
                .orElseThrow(() -> new AppException(ErrorType.NOT_FOUND, "APPLICATION_NOT_FOUND", "Không tìm thấy hồ sơ ứng tuyển."));
        Map<String, Object> job = jobs.findById(parties[1])
                .orElseThrow(() -> new AppException(ErrorType.NOT_FOUND, "JOB_NOT_FOUND", "Không tìm thấy tin tuyển dụng."));
        JobPreferences student = preferences.find(parties[2]);
        JobMatch match = JobMatchScorer.score(student, JobMatchScorer.skills(job), JobMatchScorer.categoryIds(job),
                job.get("opportunityType").toString());
        return new Applicant(job, student, match);
    }

    private record Applicant(Map<String, Object> job, JobPreferences student, JobMatch match) {}
}
