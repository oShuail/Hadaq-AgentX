package com.example.hadaq.Repository;

import com.example.hadaq.Entity.ApprovalRequest;
import com.example.hadaq.Enum.ApprovalStatus;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ApprovalRequestRepository extends JpaRepository<ApprovalRequest, String> {

    List<ApprovalRequest> findAllByOrderByCreatedAtDesc(Limit limit);

    List<ApprovalRequest> findByStatusOrderByCreatedAtDesc(ApprovalStatus status, Limit limit);

    Optional<ApprovalRequest> findFirstByActionIdAndInspectionIdAndStatusOrderByCreatedAtDesc(String actionId, String inspectionId, ApprovalStatus status);

    Optional<ApprovalRequest> findFirstByActionIdAndCaptureIdOrderByCreatedAtDesc(String actionId, String captureId);

    Optional<ApprovalRequest> findFirstByActionIdAndBuildingIdAndStatusOrderByCreatedAtDesc(String actionId, String buildingId, ApprovalStatus status);

    Optional<ApprovalRequest> findFirstByEventId(String eventId);

    List<ApprovalRequest> findByCaptureIdAndStatus(String captureId, ApprovalStatus status);
}
