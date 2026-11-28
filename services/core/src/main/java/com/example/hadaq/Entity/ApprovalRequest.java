package com.example.hadaq.Entity;

import com.example.hadaq.Entity.Converter.ApprovalConverters;
import com.example.hadaq.Entity.Converter.V2Converters;
import com.example.hadaq.Enum.ApprovalStatus;
import com.example.hadaq.Enum.Escalation;
import com.example.hadaq.Model.ApprovalDecision;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/*
 * Human in the loop (apr_ + 12 hex): one action of the agent and who has to agree to it, from
 * contracts/approval_policy.json. auto_done = it ran on its own (kept as a log); pending = waiting for
 * approvers[step]; approved / rejected = decided. Every decision is kept in decisions.
 */
@Entity
@Table(name = "approval_requests", indexes = {
        @Index(name = "idx_approval_status", columnList = "status"),
        @Index(name = "idx_approval_capture", columnList = "capture_id"),
        @Index(name = "idx_approval_inspection", columnList = "inspection_id")
})
@Getter
@Setter
@NoArgsConstructor
public class ApprovalRequest {

    @Id
    @Column(name = "approval_id", length = 40)
    private String approvalId;

    @Column(name = "action_id", nullable = false, length = 40)
    private String actionId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private ApprovalStatus status;

    @Column(name = "building_id", nullable = false, length = 20)
    private String buildingId;

    @Column(name = "wall_id", length = 10)
    private String wallId;

    @Convert(converter = V2Converters.StringList.class)
    @Column(name = "zone_ids", columnDefinition = "TEXT")
    private List<String> zoneIds = new ArrayList<>();

    @Enumerated(EnumType.STRING)
    @Column(length = 10)
    private Escalation escalation;

    @Column(name = "title_en", columnDefinition = "TEXT")
    private String titleEn;

    @Column(name = "title_ar", columnDefinition = "TEXT")
    private String titleAr;

    @Column(name = "detail_en", columnDefinition = "TEXT")
    private String detailEn;

    @Column(name = "detail_ar", columnDefinition = "TEXT")
    private String detailAr;

    // in order: conservator, then site_manager (urgent); empty = no approval needed
    @Convert(converter = V2Converters.StringList.class)
    @Column(columnDefinition = "TEXT")
    private List<String> approvers = new ArrayList<>();

    // index of the next approver in approvers
    @Column(name = "step_index", nullable = false)
    private int step;

    @Convert(converter = ApprovalConverters.Decisions.class)
    @Column(columnDefinition = "TEXT")
    private List<ApprovalDecision> decisions = new ArrayList<>();

    // where to act in the web app, e.g. /inspection/ins_...
    @Column(length = 200)
    private String link;

    @Column(name = "inspection_id", length = 40)
    private String inspectionId;

    @Column(name = "capture_id", length = 40)
    private String captureId;

    @Convert(converter = V2Converters.StringList.class)
    @Column(name = "finding_ids", columnDefinition = "TEXT")
    private List<String> findingIds = new ArrayList<>();

    @Column(name = "event_id", length = 40)
    private String eventId;

    @Column(name = "run_id", length = 40)
    private String runId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "decided_at")
    private Instant decidedAt;

    // the role whose turn it is, or null when nothing is waiting
    public String nextApprover() {
        return status == ApprovalStatus.PENDING && step < approvers.size() ? approvers.get(step) : null;
    }
}
