package vn.edu.uit.careerhub.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import vn.edu.uit.careerhub.ml.DocumentClassifier;

class DocumentCheckServiceTest {
    private final DocumentCheckService service = new DocumentCheckService(null, new DocumentClassifier(new ObjectMapper()), null, Optional.empty());
    private static final Map<String, String> STUDENT = Map.of("fullName", "Nguyễn Minh Khoa", "studentCode", "21520943");
    private static final String TRANSCRIPT = """
            TRƯỜNG ĐẠI HỌC CÔNG NGHỆ THÔNG TIN - BẢNG ĐIỂM KẾT QUẢ HỌC TẬP
            Họ tên: Nguyễn Minh Khoa. MSSV: 21520943. Ngành: Kỹ thuật phần mềm.
            IT001 Nhập môn lập trình 4 tín chỉ 8.5; IT002 Lập trình hướng đối tượng 4 tín chỉ 8.0.
            Điểm trung bình tích lũy hệ 10: 8.1, hệ 4: 3.3. Xếp loại: Giỏi.""";

    @SuppressWarnings("unchecked")
    private static List<String> codes(Map<String, Object> out) {
        return ((List<Map<String, Object>>) out.get("checks")).stream().map(check -> check.get("code").toString()).toList();
    }

    @Test void aMatchingTranscriptRaisesNothing() {
        Map<String, Object> out = service.judge("TRANSCRIPT", TRANSCRIPT, STUDENT);
        assertThat(out.get("predictedType")).isEqualTo("TRANSCRIPT");
        assertThat(codes(out)).isEmpty();
    }

    @Test void aTranscriptUploadedAsCvIsAMismatch() {
        Map<String, Object> out = service.judge("CV", TRANSCRIPT, STUDENT);
        assertThat(codes(out)).containsExactly("TYPE_MISMATCH");
    }

    @Test void someoneElsesDocumentIsFlagged() {
        Map<String, Object> out = service.judge("TRANSCRIPT", TRANSCRIPT, Map.of("fullName", "Trần Thu Hà", "studentCode", "22520101"));
        assertThat(codes(out)).containsExactlyInAnyOrder("NAME_MISSING", "CODE_MISSING");
    }

    @Test void noTextLayerIsReportedNotGuessed() {
        Map<String, Object> out = service.judge("CV", "  ", STUDENT);
        assertThat(out.get("readable")).isEqualTo(false);
        assertThat(codes(out)).containsExactly("UNREADABLE");
        assertThat(out).doesNotContainKey("predictedType");
    }
}
