package vn.edu.uit.careerhub.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import vn.edu.uit.careerhub.entity.ProfileReviewData;
import vn.edu.uit.careerhub.ml.TextFeatures;

/**
 * Checks on an application before UIT forwards it: profile gaps, documents, and whether the CV text agrees with what
 * the student declared. Pure functions over text already read on the server; nothing is sent anywhere.
 */
final class ProfileChecks {
    /** Below this many characters the PDF most likely is a scanned image with no text layer. */
    static final int READABLE_CHARS = 80;

    /** The result: ordered checks plus what was found in the CV. */
    record Result(List<Map<String, Object>> checks, Map<String, Object> cv) {}

    private ProfileChecks() {}

    /**
     * @param cvText     text of the CV sent with the application, or null when it could not be read
     * @param cvProblem  why it could not be read (shown to UIT), or null
     */
    static Result run(ProfileReviewData data, List<String> declaredSkills, List<String> taxonomySkills,
            List<String> requiredSkills, String cvText, String cvProblem) {
        List<Map<String, Object>> checks = new ArrayList<>();
        if (!"ACTIVE".equals(data.academicStatus())) add(checks, "ACADEMIC_STATUS", "HIGH",
                "Tình trạng học tập là " + data.academicStatus() + ", không phải đang học.");
        if (declaredSkills.isEmpty()) add(checks, "NO_SKILLS", "MEDIUM", "Sinh viên chưa khai kỹ năng trong hồ sơ.");
        if (data.gpa() == null) add(checks, "MISSING_GPA", "LOW", "Hồ sơ chưa có GPA.");
        if (data.phone() == null || data.phone().isBlank()) add(checks, "MISSING_PHONE", "LOW", "Hồ sơ chưa có số điện thoại.");

        ProfileReviewData.Document cv = document(data, "CV");
        if (cv == null) add(checks, "NO_CV", "HIGH", "Hồ sơ ứng tuyển không kèm CV.");
        else if (!"VERIFIED".equals(cv.verification())) add(checks, "CV_NOT_VERIFIED", "MEDIUM",
                "CV \"" + cv.fileName() + "\" chưa được UIT xác minh (" + (cv.verification() == null ? "tài liệu gốc đã bị xóa" : cv.verification()) + ").");
        if (document(data, "TRANSCRIPT") == null) add(checks, "NO_TRANSCRIPT", "LOW", "Hồ sơ không kèm bảng điểm.");

        List<String> missingRequired = requiredSkills.stream().filter(skill -> !declaredSkills.contains(skill)).toList();
        if (!missingRequired.isEmpty()) add(checks, "MISSING_REQUIRED_SKILLS", "MEDIUM",
                "Chưa khai kỹ năng bắt buộc của tin: " + String.join(", ", missingRequired) + ".");

        Map<String, Object> found = new LinkedHashMap<>();
        boolean readable = cvText != null && cvText.strip().length() >= READABLE_CHARS;
        found.put("read", readable);
        if (cv != null && !readable) {
            add(checks, "CV_UNREADABLE", "MEDIUM", cvProblem != null ? cvProblem
                    : "Không đọc được chữ trong CV (có thể là ảnh scan); UIT cần mở file để đối chiếu.");
        }
        if (readable) {
            String plain = JobPostChecks.plain(cvText);
            found.put("words", JobPostChecks.words(cvText).size());
            if (!containsName(plain, data.fullName())) add(checks, "CV_NAME_MISMATCH", "MEDIUM",
                    "CV không có họ tên \"" + data.fullName() + "\" như trong hồ sơ.");
            if (data.studentCode() != null && !cvText.contains(data.studentCode())) add(checks, "CV_CODE_MISSING", "LOW",
                    "CV không ghi mã số sinh viên " + data.studentCode() + ".");
            List<String> inCv = declaredSkills.stream().filter(skill -> TextFeatures.mention(cvText, skill)[0] > 0).toList();
            List<String> notInCv = declaredSkills.stream().filter(skill -> !inCv.contains(skill)).toList();
            List<String> undeclared = taxonomySkills.stream()
                    .filter(skill -> !declaredSkills.contains(skill) && TextFeatures.mention(cvText, skill)[0] > 0).toList();
            found.put("declaredFound", inCv);
            found.put("declaredMissing", notInCv);
            found.put("undeclared", undeclared);
            if (!notInCv.isEmpty()) add(checks, "SKILLS_NOT_IN_CV", "LOW",
                    "Kỹ năng đã khai nhưng CV không nhắc: " + String.join(", ", notInCv) + ".");
            if (!undeclared.isEmpty()) add(checks, "UNDECLARED_SKILLS", "LOW",
                    "CV có nhắc nhưng hồ sơ chưa khai: " + String.join(", ", undeclared) + " (sinh viên có thể bổ sung).");
        }
        checks.sort((a, b) -> Integer.compare(rank(a.get("severity").toString()), rank(b.get("severity").toString())));
        return new Result(checks, found);
    }

    /** Every word of the name appears, ignoring case, diacritics and order ("Nguyen Van A" matches "Nguyễn Văn A"). */
    static boolean containsName(String plainText, String fullName) {
        if (fullName == null || fullName.isBlank()) return true;
        var words = JobPostChecks.words(plainText);
        return JobPostChecks.words(JobPostChecks.plain(fullName)).stream().allMatch(words::contains);
    }

    private static ProfileReviewData.Document document(ProfileReviewData data, String type) {
        return data.documents().stream().filter(document -> document.type().equals(type)).findFirst().orElse(null);
    }

    private static void add(List<Map<String, Object>> checks, String code, String severity, String message) {
        Map<String, Object> check = new LinkedHashMap<>();
        check.put("code", code);
        check.put("severity", severity);
        check.put("message", message);
        checks.add(check);
    }

    private static int rank(String severity) { return switch (severity) { case "HIGH" -> 0; case "MEDIUM" -> 1; default -> 2; }; }
}
