package vn.edu.uit.careerhub.service;

import java.time.DayOfWeek;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Free interview times: weekday office hours, at least a day ahead, away from the student's other interviews (any
 * company) and from the company's own interviews. Pure function of the busy times, so every rule is unit tested.
 */
final class InterviewSlots {
    static final ZoneId VIETNAM = ZoneId.of("Asia/Ho_Chi_Minh");
    /** Start times in preference order: mid-morning and mid-afternoon first, then the rest of office hours. */
    static final List<LocalTime> STARTS = List.of(LocalTime.of(9, 30), LocalTime.of(14, 30), LocalTime.of(10, 30),
            LocalTime.of(15, 30), LocalTime.of(8, 30), LocalTime.of(13, 30), LocalTime.of(16, 30));
    static final Duration STUDENT_GAP = Duration.ofMinutes(120);
    static final Duration COMPANY_GAP = Duration.ofMinutes(60);
    static final Duration LEAD_TIME = Duration.ofHours(20);
    static final int WORKING_DAYS = 10;
    static final int PER_DAY = 2;
    static final int MAX_SLOTS = 6;

    /** An interview already booked: the student's (any company) or the company's (any student). */
    record Busy(OffsetDateTime at, boolean student) {}

    private InterviewSlots() {}

    static List<Map<String, Object>> suggest(OffsetDateTime now, List<Busy> busy) {
        List<Map<String, Object>> slots = new ArrayList<>();
        Map<LocalDate, Integer> perDay = new HashMap<>();
        LocalDate day = now.atZoneSameInstant(VIETNAM).toLocalDate().plusDays(1);
        int workingDays = 0;
        while (workingDays < WORKING_DAYS && slots.size() < MAX_SLOTS) {
            if (day.getDayOfWeek() != DayOfWeek.SATURDAY && day.getDayOfWeek() != DayOfWeek.SUNDAY) {
                workingDays++;
                for (LocalTime start : STARTS) {
                    if (perDay.getOrDefault(day, 0) >= PER_DAY || slots.size() >= MAX_SLOTS) break;
                    ZonedDateTime at = ZonedDateTime.of(day, start, VIETNAM);
                    if (Duration.between(now.toInstant(), at.toInstant()).compareTo(LEAD_TIME) < 0) continue;
                    if (clashes(at.toOffsetDateTime(), busy)) continue;
                    Map<String, Object> slot = new LinkedHashMap<>();
                    slot.put("scheduledAt", at.toOffsetDateTime().toString());
                    slot.put("date", day.toString());
                    slot.put("time", start.toString());
                    slots.add(slot);
                    perDay.merge(day, 1, Integer::sum);
                }
            }
            day = day.plusDays(1);
        }
        slots.sort((a, b) -> a.get("scheduledAt").toString().compareTo(b.get("scheduledAt").toString()));
        return slots;
    }

    static boolean clashes(OffsetDateTime at, List<Busy> busy) {
        for (Busy other : busy) {
            Duration gap = Duration.between(other.at(), at).abs();
            if (gap.compareTo(other.student() ? STUDENT_GAP : COMPANY_GAP) < 0) return true;
        }
        return false;
    }
}
