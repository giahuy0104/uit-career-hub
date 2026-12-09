package vn.edu.uit.careerhub.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import vn.edu.uit.careerhub.entity.NamedRef;

class SkillDuplicatesTest {
    private static NamedRef skill(String name) { return new NamedRef(UUID.randomUUID(), name); }

    @Test void spellingIgnoresAccentsCasePunctuationAndTrailingJs() {
        assertThat(TextIntelligenceService.skillKey("React.JS")).isEqualTo(TextIntelligenceService.skillKey("react"));
        assertThat(TextIntelligenceService.skillKey("Đồ hoạ máy tính")).isEqualTo("dohoamaytinh");
        assertThat(TextIntelligenceService.skillKey("C++")).isNotEqualTo(TextIntelligenceService.skillKey("C#"));
        assertThat(TextIntelligenceService.skillKey("Java")).isNotEqualTo(TextIntelligenceService.skillKey("JavaScript"));
    }

    @Test void pairsBySpellingAndMeaningAndKeepsTheBusierSkillFirst() {
        NamedRef react = skill("React"), reactJs = skill("ReactJS"), ml = skill("Machine Learning"), hocMay = skill("Học máy"), sql = skill("SQL");
        Map<UUID, float[]> vectors = Map.of(ml.id(), new float[] {1, 0}, hocMay.id(), new float[] {0.96f, 0.28f}, sql.id(), new float[] {0, 1});
        List<Map<String, Object>> pairs = TextIntelligenceService.duplicateSkills(List.of(react, reactJs, ml, hocMay, sql), vectors,
                Map.of(reactJs.id(), 9L, react.id(), 2L, hocMay.id(), 1L));
        assertThat(pairs).hasSize(2);
        assertThat(pairs.get(0).get("reason")).isEqualTo("SPELLING");
        assertThat(((Map<?, ?>) pairs.get(0).get("keep")).get("name")).isEqualTo("ReactJS");
        assertThat(pairs.get(1).get("reason")).isEqualTo("MEANING");
        assertThat(((Map<?, ?>) pairs.get(1).get("keep")).get("name")).isEqualTo("Học máy");
    }
}
