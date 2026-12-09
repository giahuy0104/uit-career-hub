package vn.edu.uit.careerhub.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import vn.edu.uit.careerhub.repository.LogSimilarityRepository.SubmittedLog;

class LogSimilarityServiceTest {
    private static final String WORK = "Xây dựng API đối soát giao dịch theo ngày, viết kiểm thử đơn vị và kiểm thử tích hợp với PostgreSQL trên staging";
    private final UUID ha = UUID.randomUUID(), bao = UUID.randomUUID(), minh = UUID.randomUUID();

    private SubmittedLog log(UUID placement, int week, String text) {
        return new SubmittedLog(UUID.randomUUID(), placement, week, "SV " + week, "2252010" + week, "VNG", text);
    }

    @Test void flagsAnotherStudentsLogEvenWithSmallEditsAndPunctuation() {
        List<Map<String, Object>> pairs = LogSimilarityService.pairs(List.of(
                log(ha, 3, WORK),
                log(bao, 3, WORK.toUpperCase().replace(",", " ;") + " nữa"),
                log(minh, 3, "Học Docker, đọc tài liệu, cài môi trường, build image cho dự án và sửa cấu hình mạng nội bộ của nhóm")));
        assertThat(pairs).hasSize(1);
        assertThat(pairs.get(0).get("kind")).isEqualTo("OTHER_STUDENT");
        assertThat((double) pairs.get(0).get("similarity")).isGreaterThan(0.8);
    }

    @Test void flagsAStudentRepeatingAnEarlierWeekButNotShortLogs() {
        List<Map<String, Object>> pairs = LogSimilarityService.pairs(List.of(
                log(ha, 1, WORK), log(ha, 2, WORK), log(bao, 1, "Học docker đọc tài liệu"), log(minh, 1, "Học docker đọc tài liệu")));
        assertThat(pairs).hasSize(1);
        assertThat(pairs.get(0).get("kind")).isEqualTo("SAME_STUDENT");
    }

    @Test void jaccardIsShareOfCommonPieces() {
        assertThat(LogSimilarityService.jaccard(java.util.Set.of("a", "b", "c"), java.util.Set.of("b", "c", "d"))).isEqualTo(0.5);
        assertThat(LogSimilarityService.shingles(null)).isEmpty();
    }
}
