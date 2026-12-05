package vn.edu.uit.careerhub.ml;

import java.util.List;

/**
 * Features of one application waiting on the company, for ml/train_stalled.py, in the same order. Company history
 * covers applications forwarded in the last 180 days; with fewer than 3 of them the training defaults are used.
 */
public final class StalledApplicationFeatures {
    public static final List<String> NAMES = List.of("days_waiting", "opened", "company_waiting", "company_answers",
            "company_median_days", "company_slow_share", "days_since_company_action", "days_to_deadline", "positions");
    public static final double DEFAULT_MEDIAN = 7.0;
    public static final double DEFAULT_SLOW = 0.3;
    public static final double NO_ACTION_DAYS = 90.0;
    static final int MIN_HISTORY = 3;

    /**
     * @param past        company's earlier forwarded applications whose outcome is known (answered, or waited 14+ days)
     * @param answered    how many of them got a decision; medianDays is over those
     * @param slow        how many waited more than 14 days for a decision or never got one
     */
    public record Waiting(double daysWaiting, boolean opened, int companyWaiting, int past, int answered, Double medianDays, int slow,
            Double daysSinceCompanyAction, double daysToDeadline, int positions) {}

    private StalledApplicationFeatures() {}

    public static double[] compute(Waiting w) {
        double median = w.answered() >= MIN_HISTORY && w.medianDays() != null ? w.medianDays() : DEFAULT_MEDIAN;
        double slowShare = w.past() >= MIN_HISTORY ? (double) w.slow() / w.past() : DEFAULT_SLOW;
        double lastAction = w.daysSinceCompanyAction() == null ? NO_ACTION_DAYS : Math.min(NO_ACTION_DAYS, w.daysSinceCompanyAction());
        return new double[] {Math.max(0, w.daysWaiting()), w.opened() ? 1 : 0, Math.max(1, w.companyWaiting()), w.past(), median, slowShare,
                lastAction, Math.max(-30, Math.min(90, w.daysToDeadline())), Math.max(1, Math.min(10, w.positions()))};
    }
}
