package com.example.hadaq.Controller;

import com.example.hadaq.DTOIn.DecisionRequestDTOIn;
import com.example.hadaq.Service.ApprovalPolicy;
import com.example.hadaq.Service.ApprovalService;
import com.example.hadaq.Util.Roles;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

// v2 human in the loop: the agent's actions, who has to agree to them, and what each person is told
@RestController
@RequestMapping("/api/v2")
@RequiredArgsConstructor
public class ApprovalController {

    private final ApprovalService approvalService;
    private final ApprovalPolicy approvalPolicy;

    // contracts/approval_policy.json: which actions run on their own and which wait for whom (DGDA Q4, Q7, Q11, Q14)
    @GetMapping("/approvals/policy")
    public ResponseEntity<?> policy() {
        return ResponseEntity.ok(approvalPolicy.raw());
    }

    // newest first; status = pending | auto_done | approved | rejected | all
    @GetMapping("/approvals")
    public ResponseEntity<?> list(@RequestParam(required = false) String status, @RequestParam(defaultValue = "200") int limit) {
        return ResponseEntity.ok(approvalService.list(status, limit));
    }

    @GetMapping("/approvals/{approvalId}")
    public ResponseEntity<?> get(@PathVariable String approvalId) {
        return ResponseEntity.ok(approvalService.get(approvalId));
    }

    // the role whose turn it is (X-Hadaq-User); 409 when decided, automatic, or decided on the review page
    @PostMapping("/approvals/{approvalId}/decision")
    public ResponseEntity<?> decide(@PathVariable String approvalId, @RequestBody @Valid DecisionRequestDTOIn request,
                                    @RequestHeader(value = Roles.HEADER, required = false) String user) {
        return ResponseEntity.ok(approvalService.decide(approvalId, request, user));
    }

    // role = conservator (the conservation engineer) | site_manager; newest first
    @GetMapping("/notifications")
    public ResponseEntity<?> notifications(@RequestParam String role, @RequestParam(defaultValue = "false") boolean unread,
                                           @RequestParam(defaultValue = "50") int limit) {
        return ResponseEntity.ok(approvalService.notifications(role, unread, limit));
    }

    @PostMapping("/notifications/{notificationId}/read")
    public ResponseEntity<?> read(@PathVariable String notificationId) {
        return ResponseEntity.ok(approvalService.markRead(notificationId));
    }

    @PostMapping("/notifications/read-all")
    public ResponseEntity<?> readAll(@RequestParam String role) {
        return ResponseEntity.ok(approvalService.markAllRead(role));
    }
}
