package vn.edu.uit.careerhub.ml;

import java.util.List;

/**
 * Features of one student's search for ml/train_forecast.py, in the same order. Stages: 0 none, 1 sent, 2 forwarded
 * by UIT, 3 interview, 4 offer, 5 placed (already-placed students are counted, not predicted).
 */
public final class PlacementForecastFeatures {
    public static final List<String> NAMES = List.of("applications", "active_applications", "forwarded", "interviews", "offers",
            "rejections", "best_stage", "weeks_since_first", "weeks_left", "gpa", "skills", "has_verified_cv");
    /** GPA used when a profile has none: about the simulated average. */
    public static final double DEFAULT_GPA = 2.8;
    public static final int SEASON_WEEKS = 16;

    /** One application: the furthest stage reached (0 sent .. 3 offer) and whether it ended without a placement. */
    public record Application(int reached, boolean ended, boolean placed, double weeksAgo) {}

    private PlacementForecastFeatures() {}

    public static double[] compute(List<Application> applications, double weeksLeft, Double gpa, int skills, boolean verifiedCv) {
        int active = 0, forwarded = 0, interviews = 0, offers = 0, rejections = 0, best = 0;
        double first = 0;
        for (Application a : applications) {
            if (!a.ended() && !a.placed()) active++;
            if (a.reached() >= 1) forwarded++;
            if (a.reached() >= 2) interviews++;
            if (a.reached() >= 3) offers++;
            if (a.ended()) rejections++;
            best = Math.max(best, a.reached() + 1);
            first = Math.max(first, a.weeksAgo());
        }
        return new double[] {applications.size(), active, forwarded, interviews, offers, rejections, best, first,
                Math.max(0, Math.min(SEASON_WEEKS, weeksLeft)), gpa == null ? DEFAULT_GPA : gpa, skills, verifiedCv ? 1 : 0};
    }
}
