package vn.edu.uit.careerhub.service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import vn.edu.uit.careerhub.entity.NamedRef;
import vn.edu.uit.careerhub.entity.ProfileReviewData;
import vn.edu.uit.careerhub.enums.AiFeature;
import vn.edu.uit.careerhub.exception.AppException;
import vn.edu.uit.careerhub.exception.ErrorType;
import vn.edu.uit.careerhub.repository.AiRepository;
import vn.edu.uit.careerhub.repository.JobPreferenceRepository;
import vn.edu.uit.careerhub.repository.JobRepository;
import vn.edu.uit.careerhub.repository.ProfileReviewRepository;
import vn.edu.uit.careerhub.security.AuthPrincipal;
import vn.edu.uit.careerhub.storage.ObjectStorage;

/**
 * PROFILE_REVIEW: help UIT check an application before forwarding it. The CV is read from storage into memory on
 * the server and compared with the profile; its text is neither stored nor sent to any AI provider.
 */
@Service
public class ProfileReviewService {
    static final int MAX_CV_BYTES = 10 * 1024 * 1024;
    private static final Logger LOG = LoggerFactory.getLogger(ProfileReviewService.class);

    private final ProfileReviewRepository reviews;
    private final JobPreferenceRepository preferences;
    private final JobRepository jobs;
    private final AiRepository aiSettings;
    private final Optional<ObjectStorage> storage;

    public ProfileReviewService(ProfileReviewRepository reviews, JobPreferenceRepository preferences, JobRepository jobs,
            AiRepository aiSettings, Optional<ObjectStorage> storage) {
        this.reviews = reviews;
        this.preferences = preferences;
        this.jobs = jobs;
        this.aiSettings = aiSettings;
        this.storage = storage;
    }

    public Map<String, Object> review(AuthPrincipal principal, UUID applicationId) {
        ProfileReviewData data = reviews.find(applicationId)
                .orElseThrow(() -> new AppException(ErrorType.NOT_FOUND, "APPLICATION_NOT_FOUND", "Không tìm thấy hồ sơ ứng tuyển."));
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("applicationId", applicationId);
        if (!aiSettings.featureEnabled(AiFeature.PROFILE_REVIEW)) {
            result.put("available", false);
            result.put("message", "Nhà trường đang tắt chức năng hỗ trợ duyệt hồ sơ.");
            return result;
        }
        List<String> declared = preferences.find(data.studentProfileId()).skills().stream().map(NamedRef::name).toList();
        List<String> taxonomy = preferences.activeSkills().stream().map(NamedRef::name).toList();
        List<String> required = jobs.findById(data.jobId()).map(JobMatchScorer::skills).orElse(List.of()).stream()
                .filter(JobMatchScorer.Skill::required).map(JobMatchScorer.Skill::name).toList();

        String cvText = null;
        String cvProblem = null;
        ProfileReviewData.Document cv = data.documents().stream().filter(d -> d.type().equals("CV")).findFirst().orElse(null);
        if (cv != null) {
            if (!"application/pdf".equals(cv.mimeType())) cvProblem = "CV không phải PDF nên chưa đọc tự động được.";
            else if (storage.isEmpty()) cvProblem = "Máy chủ chưa bật kho lưu trữ tài liệu nên chưa đọc được CV.";
            else if (cv.sizeBytes() > MAX_CV_BYTES) cvProblem = "CV lớn hơn 10 MB nên chưa đọc tự động.";
            else {
                try {
                    cvText = CvText.extract(storage.get().readObjectPrefix(cv.storageKey(), (int) cv.sizeBytes()));
                } catch (Exception error) {
                    // A damaged or password-protected PDF is a finding for UIT, not a server error.
                    LOG.info("CV unreadable for application {}: {}", applicationId, error.getClass().getSimpleName());
                    cvProblem = "Không mở được CV (tệp hỏng hoặc có mật khẩu); UIT cần mở file để đối chiếu.";
                }
            }
        }
        ProfileChecks.Result checks = ProfileChecks.run(data, declared, taxonomy, required, cvText, cvProblem);
        result.put("available", true);
        result.put("checks", checks.checks());
        result.put("cv", checks.cv());
        return result;
    }
}
