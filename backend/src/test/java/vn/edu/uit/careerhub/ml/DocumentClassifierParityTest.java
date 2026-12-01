package vn.edu.uit.careerhub.ml;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import java.io.InputStream;
import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

/** Replays ml/train_documents.py: same tokens, same probabilities in Java. */
class DocumentClassifierParityTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final DocumentClassifier classifier = new DocumentClassifier(mapper);

    @Test void probabilitiesMatchPython() throws Exception {
        assertThat(classifier.available()).isTrue();
        JsonNode file;
        try (InputStream input = new ClassPathResource("ml/document-cases.json").getInputStream()) { file = mapper.readTree(input); }
        assertThat(file.path("cases").size()).isPositive();
        for (JsonNode c : file.path("cases")) {
            Map<String, Double> probabilities = classifier.probabilities(c.path("text").asText());
            int i = 0;
            for (JsonNode expected : c.path("probabilities")) {
                String label = file.path("classes").get(i++).asText();
                assertThat(probabilities.get(label)).as(label).isCloseTo(expected.asDouble(), within(1e-9));
            }
        }
    }

    @Test void plainTextIsClassifiedSensibly() {
        Map<String, Double> transcript = classifier.probabilities(
                "BẢNG ĐIỂM KẾT QUẢ HỌC TẬP. Mã môn IT001 Nhập môn lập trình 4 tín chỉ điểm 8.5. Điểm trung bình tích lũy hệ 4: 3.2");
        assertThat(transcript.entrySet().stream().max(Map.Entry.comparingByValue()).orElseThrow().getKey()).isEqualTo("TRANSCRIPT");
        Map<String, Double> cv = classifier.probabilities(
                "Mục tiêu nghề nghiệp: trở thành lập trình viên backend. Kỹ năng: Java, Spring Boot, Docker. Dự án: hệ thống đặt vé.");
        assertThat(cv.entrySet().stream().max(Map.Entry.comparingByValue()).orElseThrow().getKey()).isEqualTo("CV");
        assertThat(cv.values().stream().mapToDouble(Double::doubleValue).sum()).isCloseTo(1.0, within(1e-12));
    }
}
