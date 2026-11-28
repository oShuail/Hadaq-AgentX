package com.example.hadaq.Model;

import java.time.Instant;

// one person's decision on an approval request: role conservator | site_manager, decision approved | rejected
public record ApprovalDecision(String role, String decision, String note, Instant at) {
}
