package vn.edu.uit.careerhub.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

/** The weekly log fields currently in the student's form; they do not have to be saved first. */
public record AiLogFeedbackRequest(
        @Min(1) @Max(60) int weekNumber,
        @Size(max = 4_000) String workSummary,
        @Size(max = 4_000) String outcomes,
        @Size(max = 4_000) String difficulties,
        @Size(max = 4_000) String nextPlan) {}
