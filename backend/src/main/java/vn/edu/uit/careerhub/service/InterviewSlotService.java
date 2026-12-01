package vn.edu.uit.careerhub.service;

import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;

import vn.edu.uit.careerhub.enums.AiFeature;
import vn.edu.uit.careerhub.exception.AppException;
import vn.edu.uit.careerhub.exception.ErrorType;
import vn.edu.uit.careerhub.repository.AiRepository;
import vn.edu.uit.careerhub.security.AuthPrincipal;

/**
 * INTERVIEW_SLOTS: times a company could invite an applicant without clashing with interviews already booked.
 * Only booked times are compared, never who or where, so the company learns nothing about the student's other
 * applications beyond "this time is taken".
 */
@Service
public class InterviewSlotService {
    private final AiRepository repository;

    public InterviewSlotService(AiRepository repository) { this.repository = repository; }

    public Map<String, Object> slots(AuthPrincipal principal, UUID applicationId) {
        UUID company = repository.applicationCompany(applicationId).filter(id -> id.equals(principal.companyId()))
                .orElseThrow(() -> new AppException(ErrorType.NOT_FOUND, "APPLICATION_NOT_FOUND", "Không tìm thấy hồ sơ ứng tuyển."));
        Map<String, Object> result = new LinkedHashMap<>();
        if (!repository.featureEnabled(AiFeature.INTERVIEW_SLOTS)) {
            result.put("available", false);
            result.put("message", "Nhà trường đang tắt chức năng gợi ý giờ phỏng vấn.");
            return result;
        }
        OffsetDateTime now = OffsetDateTime.now();
        List<InterviewSlots.Busy> busy = repository.bookedInterviews(applicationId, company, now.minusDays(1), now.plusDays(21)).stream()
                .map(row -> new InterviewSlots.Busy((OffsetDateTime) row[0], (Boolean) row[1])).toList();
        result.put("available", true);
        result.put("busyStudent", busy.stream().filter(InterviewSlots.Busy::student).count());
        result.put("busyCompany", busy.stream().filter(b -> !b.student()).count());
        result.put("slots", InterviewSlots.suggest(now, busy));
        return result;
    }
}
