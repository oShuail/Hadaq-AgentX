package com.example.hadaq.DTOIn;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

// POST /api/v2/approvals/{id}/decision, by the role whose turn it is (X-Hadaq-User)
public record DecisionRequestDTOIn(
        @NotBlank(message = "decision is required")
        @Pattern(regexp = "approved|rejected", message = "decision must be approved or rejected")
        String decision,
        @Size(max = 2000, message = "note is too long")
        String note
) {
}
