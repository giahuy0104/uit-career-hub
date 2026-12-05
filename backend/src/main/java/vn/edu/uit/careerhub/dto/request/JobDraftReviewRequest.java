package vn.edu.uit.careerhub.dto.request;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

/** The job post as it stands in the company's form; nothing is saved. {@code jobId} is set when editing an existing post. */
public record JobDraftReviewRequest(UUID jobId, @Size(max = 180) String title, @Size(max = 30) String opportunityType,
        @Size(max = 30) String workMode, @Size(max = 255) String location, @Min(0) @Max(100_000) Integer positions, LocalDate deadline,
        @Size(max = 20_000) String description, @Size(max = 20_000) String requirements, @Size(max = 10_000) String benefits,
        @Size(max = 50) List<UUID> skillIds, @Size(max = 20) List<UUID> categoryIds, boolean withAi) {}
