package com.example.hadaq.DTOOut;

import com.example.hadaq.Entity.ApprovalRequest;
import com.example.hadaq.Entity.Notification;
import com.example.hadaq.Enum.ApprovalStatus;
import com.example.hadaq.Enum.Escalation;
import com.example.hadaq.Model.ApprovalDecision;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

// contracts v2 ApprovalRequest and Notification (packages/hadaq_schemas/hadaq_schemas/inspection.py)
public final class ApprovalDTOOut {

    private ApprovalDTOOut() {
    }

    public record Approval(String approvalId, String actionId, ApprovalStatus status, String buildingId, String wallId,
                           List<String> zoneIds, Escalation escalation, String titleEn, String titleAr, String detailEn,
                           String detailAr, List<String> approvers, int step, String nextApprover,
                           List<ApprovalDecision> decisions, String link, String inspectionId, String captureId,
                           List<String> findingIds, String eventId, String runId, Instant createdAt, Instant decidedAt) {
    }

    public record Note(String notificationId, String role, String approvalId, String level, String titleEn, String titleAr,
                       String bodyEn, String bodyAr, String link, Instant createdAt, Instant readAt) {
    }

    private static <T> List<T> list(List<T> values) {
        return values == null ? List.of() : new ArrayList<>(values);
    }

    public static Approval toDTO(ApprovalRequest a) {
        return new Approval(a.getApprovalId(), a.getActionId(), a.getStatus(), a.getBuildingId(), a.getWallId(),
                list(a.getZoneIds()), a.getEscalation(), a.getTitleEn(),
                a.getTitleAr(), a.getDetailEn(), a.getDetailAr(),
                list(a.getApprovers()), a.getStep(), a.nextApprover(),
                list(a.getDecisions()), a.getLink(), a.getInspectionId(),
                a.getCaptureId(), list(a.getFindingIds()), a.getEventId(),
                a.getRunId(), a.getCreatedAt(), a.getDecidedAt());
    }

    public static Note toDTO(Notification n) {
        return new Note(n.getNotificationId(), n.getRole(), n.getApprovalId(), n.getLevel(), n.getTitleEn(), n.getTitleAr(),
                n.getBodyEn(), n.getBodyAr(), n.getLink(), n.getCreatedAt(), n.getReadAt());
    }
}
