package vn.edu.uit.careerhub.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

class InterviewSlotsTest {
    private static final ZoneOffset VN = ZoneOffset.ofHours(7);
    /** Friday 4 Dec 2026, 14:00 in Vietnam. */
    private static final OffsetDateTime NOW = OffsetDateTime.of(2026, 12, 4, 14, 0, 0, 0, VN);

    private static List<String> times(List<Map<String, Object>> slots) {
        return slots.stream().map(slot -> slot.get("date") + " " + slot.get("time")).toList();
    }

    @Test void weekdaysOnlyTwoPerDayAtLeastADayAhead() {
        List<Map<String, Object>> slots = InterviewSlots.suggest(NOW, List.of());
        assertThat(times(slots)).containsExactly("2026-12-07 09:30", "2026-12-07 14:30", "2026-12-08 09:30", "2026-12-08 14:30",
                "2026-12-09 09:30", "2026-12-09 14:30");
        assertThat(slots.get(0).get("scheduledAt")).isEqualTo("2026-12-07T09:30+07:00");
    }

    @Test void theStudentsOtherInterviewsKeepTwoHoursClear() {
        var busy = List.of(new InterviewSlots.Busy(OffsetDateTime.of(2026, 12, 7, 10, 0, 0, 0, VN), true));
        List<String> slots = times(InterviewSlots.suggest(NOW, busy));
        assertThat(slots).doesNotContain("2026-12-07 09:30").contains("2026-12-07 14:30");
        assertThat(slots.stream().filter(s -> s.startsWith("2026-12-07")).toList()).hasSize(2).contains("2026-12-07 15:30");
    }

    @Test void theCompanysOwnInterviewsKeepAnHourClear() {
        var busy = List.of(new InterviewSlots.Busy(OffsetDateTime.of(2026, 12, 7, 10, 30, 0, 0, VN), false));
        List<String> slots = times(InterviewSlots.suggest(NOW, busy));
        assertThat(slots).contains("2026-12-07 09:30");   // exactly an hour before is free
        assertThat(InterviewSlots.clashes(OffsetDateTime.of(2026, 12, 7, 10, 0, 0, 0, VN), busy)).isTrue();
    }

    @Test void aFullDayIsSkipped() {
        var busy = List.of(9, 11, 13, 15, 17).stream()
                .map(h -> new InterviewSlots.Busy(OffsetDateTime.of(2026, 12, 7, h, 0, 0, 0, VN), true)).toList();
        assertThat(times(InterviewSlots.suggest(NOW, busy))).noneMatch(s -> s.startsWith("2026-12-07")).hasSize(6);
    }
}
