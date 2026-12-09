package vn.edu.uit.careerhub.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import vn.edu.uit.careerhub.repository.SkillGapRepository.SkillCount;

class SkillGapServiceTest {
    private final UUID java = UUID.randomUUID(), docker = UUID.randomUUID(), excel = UUID.randomUUID(), react = UUID.randomUUID();

    @Test void skillsAskedMoreThanStudentsHaveThemComeFirst() {
        // 10 posts: Java in 6, Docker in 5, React in 2. 40 students listed skills: Java 30, React 8, Excel 20, nobody Docker.
        Map<String, Object> result = SkillGapService.compare(10,
                List.of(new SkillCount(java, "Java", 6), new SkillCount(docker, "Docker", 5), new SkillCount(react, "React", 2)),
                55, 40, List.of(new SkillCount(java, "Java", 30), new SkillCount(react, "React", 8), new SkillCount(excel, "Excel", 20)));

        List<?> shortages = (List<?>) result.get("shortages");
        assertThat(shortages).hasSize(1);   // Java 0.6 vs 0.75 and React 0.2 vs 0.2 are not short
        Map<?, ?> first = (Map<?, ?>) shortages.get(0);
        assertThat(first.get("name")).isEqualTo("Docker");
        assertThat(first.get("gap")).isEqualTo(0.5);
        assertThat(result.get("noStudentHas")).isEqualTo(List.of("Docker"));
        assertThat(((List<?>) result.get("plentiful")).stream().map(row -> ((Map<?, ?>) row).get("name").toString()).toList())
                .containsExactly("Excel", "Java");
        assertThat(result.get("fewStudents")).isEqualTo(false);
    }

    @Test void noPostsOrNoSkillsGiveNoShortagesAndAFewStudentsFlag() {
        Map<String, Object> result = SkillGapService.compare(0, List.of(), 3, 0, List.of());
        assertThat((List<?>) result.get("shortages")).isEmpty();
        assertThat(result.get("fewStudents")).isEqualTo(true);
    }
}
