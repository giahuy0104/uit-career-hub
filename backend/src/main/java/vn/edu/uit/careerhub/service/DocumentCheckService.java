package vn.edu.uit.careerhub.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import vn.edu.uit.careerhub.enums.AiFeature;
import vn.edu.uit.careerhub.exception.AppException;
import vn.edu.uit.careerhub.exception.ErrorType;
import vn.edu.uit.careerhub.ml.DocumentClassifier;
import vn.edu.uit.careerhub.repository.AiRepository;
import vn.edu.uit.careerhub.repository.StudentDocumentRepository;
import vn.edu.uit.careerhub.storage.ObjectStorage;

/**
 * DOCUMENT_CHECK: before UIT verifies an uploaded document, read it on the server and say what type it looks like
 * and whether it names the student. The PDF is read into memory with PDFBox and classified by a small model in the
 * backend; nothing is sent to an AI provider and the text is not stored. UIT still verifies or rejects.
 */
@Service
public class DocumentCheckService {
    /** Below this probability the predicted type is shown as uncertain rather than as a mismatch. */
    static final double CONFIDENT = 0.6;
    private static final Logger LOG = LoggerFactory.getLogger(DocumentCheckService.class);

    private final StudentDocumentRepository documents;
    private final DocumentClassifier classifier;
    private final AiRepository aiSettings;
    private final Optional<ObjectStorage> storage;

    public DocumentCheckService(StudentDocumentRepository documents, DocumentClassifier classifier, AiRepository aiSettings,
            Optional<ObjectStorage> storage) {
        this.documents = documents;
        this.classifier = classifier;
        this.aiSettings = aiSettings;
        this.storage = storage;
    }

    public Map<String, Object> check(UUID documentId) {
        Map<String, Object> document = documents.studentDocumentForReview(documentId, false)
                .orElseThrow(() -> new AppException(ErrorType.NOT_FOUND, "DOCUMENT_NOT_FOUND", "Không tìm thấy tài liệu."));
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("documentId", documentId);
        String declared = document.get("documentType").toString();
        result.put("declaredType", declared);
        if (!aiSettings.featureEnabled(AiFeature.DOCUMENT_CHECK) || !classifier.available()) {
            return unavailable(result, "Nhà trường đang tắt chức năng kiểm tra tài liệu tự động.");
        }
        if (!"application/pdf".equals(document.get("mimeType"))) return unavailable(result, "Tài liệu không phải PDF nên chưa đọc tự động được.");
        if (storage.isEmpty()) return unavailable(result, "Máy chủ chưa bật kho lưu trữ tài liệu nên chưa đọc được tệp.");
        long size = ((Number) document.get("fileSizeBytes")).longValue();
        if (size > ProfileReviewService.MAX_CV_BYTES) return unavailable(result, "Tệp lớn hơn 10 MB nên chưa đọc tự động.");
        String text;
        try {
            text = CvText.extract(storage.get().readObjectPrefix(document.get("storageKey").toString(), (int) size));
        } catch (Exception error) {
            LOG.info("Document unreadable {}: {}", documentId, error.getClass().getSimpleName());
            return unavailable(result, "Không mở được tệp (hỏng hoặc có mật khẩu); UIT cần mở file để kiểm tra.");
        }
        result.put("available", true);
        result.put("model", Map.of("version", classifier.version(), "test", classifier.test()));
        result.putAll(judge(declared, text, (Map<?, ?>) document.get("student")));
        return result;
    }

    /** The verdict from the text alone, so it can be unit tested without storage. */
    Map<String, Object> judge(String declared, String text, Map<?, ?> student) {
        Map<String, Object> out = new LinkedHashMap<>();
        List<Map<String, Object>> checks = new ArrayList<>();
        boolean readable = text != null && text.strip().length() >= ProfileChecks.READABLE_CHARS;
        out.put("readable", readable);
        if (!readable) {
            checks.add(check("UNREADABLE", "MEDIUM", "Không đọc được chữ trong tệp (có thể là ảnh scan); UIT cần mở file để kiểm tra."));
            out.put("checks", checks);
            return out;
        }
        Map<String, Double> probabilities = classifier.probabilities(text);
        String predicted = probabilities.entrySet().stream().max(Map.Entry.comparingByValue()).orElseThrow().getKey();
        double confidence = probabilities.get(predicted);
        out.put("predictedType", predicted);
        out.put("confidence", confidence);
        out.put("probabilities", probabilities);
        if (!predicted.equals(declared) && confidence >= CONFIDENT) {
            checks.add(check("TYPE_MISMATCH", "HIGH", "Tệp khai là " + label(declared) + " nhưng nội dung giống " + label(predicted)
                    + " (" + Math.round(confidence * 100) + "%)."));
        } else if (!predicted.equals(declared)) {
            checks.add(check("TYPE_UNCERTAIN", "LOW", "Chưa chắc tệp là " + label(declared) + "; mô hình nghiêng về " + label(predicted)
                    + " (" + Math.round(confidence * 100) + "%)."));
        }
        String plain = JobPostChecks.plain(text);
        String name = student.get("fullName") == null ? null : student.get("fullName").toString();
        String code = student.get("studentCode") == null ? null : student.get("studentCode").toString();
        if (!ProfileChecks.containsName(plain, name)) checks.add(check("NAME_MISSING", "MEDIUM", "Tệp không có họ tên \"" + name + "\" của sinh viên."));
        if (code != null && !"CV".equals(declared) && !text.contains(code)) {
            checks.add(check("CODE_MISSING", "MEDIUM", "Tệp không ghi mã số sinh viên " + code + "."));
        }
        out.put("words", JobPostChecks.words(text).size());
        out.put("checks", checks);
        return out;
    }

    static String label(String type) {
        return switch (type) {
            case "CV" -> "CV";
            case "TRANSCRIPT" -> "bảng điểm";
            case "STUDENT_CONFIRMATION" -> "giấy xác nhận sinh viên";
            default -> "tài liệu khác";
        };
    }

    private static Map<String, Object> check(String code, String severity, String message) {
        Map<String, Object> check = new LinkedHashMap<>();
        check.put("code", code);
        check.put("severity", severity);
        check.put("message", message);
        return check;
    }

    private static Map<String, Object> unavailable(Map<String, Object> result, String message) {
        result.put("available", false);
        result.put("message", message);
        return result;
    }
}
