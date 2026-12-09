package vn.edu.uit.careerhub.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Stage of the "not suitable" decision and, optionally, the company's own short reason to build the note around. */
public record RejectionNoteRequest(
        @NotBlank @Pattern(regexp = "SCREENING|INTERVIEW") String stage,
        @Size(max = 300) String hint) {}
