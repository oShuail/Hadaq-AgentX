package com.example.hadaq.Service;

import com.example.hadaq.Api.ApiException;
import com.example.hadaq.DTOIn.DecisionRequestDTOIn;
import com.example.hadaq.DTOOut.ApprovalDTOOut;
import com.example.hadaq.DTOOut.EventDTOOut;
import com.example.hadaq.Entity.ApprovalRequest;
import com.example.hadaq.Entity.Capture;
import com.example.hadaq.Entity.Finding;
import com.example.hadaq.Entity.Inspection;
import com.example.hadaq.Entity.Notification;
import com.example.hadaq.Enum.ApprovalStatus;
import com.example.hadaq.Enum.Escalation;
import com.example.hadaq.Enum.EventType;
import com.example.hadaq.Enum.Role;
import com.example.hadaq.Events.HadaqEventStored;
import com.example.hadaq.Model.ApprovalDecision;
import com.example.hadaq.Repository.ApprovalRequestRepository;
import com.example.hadaq.Repository.NotificationRepository;
import com.example.hadaq.Util.Ids;
import com.example.hadaq.Util.Numbers;
import com.example.hadaq.Util.Roles;
import com.example.hadaq.Util.Times;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.event.EventListener;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/*
 * Human in the loop. Every action of the agent becomes an ApprovalRequest, following contracts/approval_policy.json:
 * the agent's own work (detect, hide faces, rank, draft, simulate, low/medium) is logged as auto_done; what DGDA keeps
 * for people waits for them: the damage map and work orders (the conservation engineer, on the review page), urgent
 * cases (the engineer assesses on site, then the site manager decides), high and forecast cases (the site manager),
 * suspected cases and the chat agent's recommendations (the engineer). Both roles get notifications in the dashboard
 * (live channel "notification") and, when NOTIFY_WEBHOOK_URL is set, on a webhook (a Slack/Teams/n8n inbox).
 */
@Slf4j
@Service
public class ApprovalService {

    private static final Set<String> REAL_FORECAST = Set.of("forecast", "forecast_cache");

    private final ApprovalRequestRepository approvals;
    private final NotificationRepository notifications;
    private final ApprovalPolicy policy;
    private final LiveService liveService;
    private final JsonMapper jsonMapper;
    private final String webhookUrl;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();

    // what the core needs from an action to file it
    public record Draft(String actionId, String buildingId, String wallId, List<String> zoneIds, Escalation escalation,
                        String titleEn, String titleAr, String detailEn, String detailAr, String link,
                        String inspectionId, String captureId, List<String> findingIds, String eventId, String runId) {
    }

    public ApprovalService(ApprovalRequestRepository approvals, NotificationRepository notifications, ApprovalPolicy policy,
                           LiveService liveService, JsonMapper jsonMapper,
                           @Value("${hadaq.notify-webhook-url:}") String webhookUrl) {
        this.approvals = approvals;
        this.notifications = notifications;
        this.policy = policy;
        this.liveService = liveService;
        this.jsonMapper = jsonMapper;
        this.webhookUrl = webhookUrl == null ? "" : webhookUrl.trim();
    }

    // ---------------------------------------------------------------- reads

    public List<ApprovalDTOOut.Approval> list(String status, int limit) {
        Limit max = Limit.of(Numbers.clamp(limit, 1, 500));
        List<ApprovalRequest> rows = status == null || status.isBlank() || status.equals("all")
                ? approvals.findAllByOrderByCreatedAtDesc(max)
                : approvals.findByStatusOrderByCreatedAtDesc(ApprovalStatus.fromValue(status), max);
        return rows.stream().map(ApprovalDTOOut::toDTO).toList();
    }

    public ApprovalDTOOut.Approval get(String approvalId) {
        return ApprovalDTOOut.toDTO(find(approvalId));
    }

    private ApprovalRequest find(String approvalId) {
        return approvals.findById(approvalId).orElseThrow(() -> ApiException.notFound("Unknown approval " + approvalId));
    }

    public List<ApprovalDTOOut.Note> notifications(String role, boolean unreadOnly, int limit) {
        String r = checkRole(role);
        Limit max = Limit.of(Numbers.clamp(limit, 1, 200));
        List<Notification> rows = unreadOnly ? notifications.findByRoleAndReadAtIsNullOrderByCreatedAtDesc(r, max)
                : notifications.findByRoleOrderByCreatedAtDesc(r, max);
        return rows.stream().map(ApprovalDTOOut::toDTO).toList();
    }

    public ApprovalDTOOut.Note markRead(String notificationId) {
        Notification n = notifications.findById(notificationId)
                .orElseThrow(() -> ApiException.notFound("Unknown notification " + notificationId));
        if (n.getReadAt() == null) {
            n.setReadAt(Times.now());
            notifications.save(n);
        }
        return ApprovalDTOOut.toDTO(n);
    }

    public Map<String, Object> markAllRead(String role) {
        String r = checkRole(role);
        Instant now = Times.now();
        List<Notification> unread = notifications.findByRoleAndReadAtIsNull(r);
        unread.forEach(n -> n.setReadAt(now));
        notifications.saveAll(unread);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("role", r);
        out.put("marked", unread.size());
        return out;
    }

    // only the two people who approve get notifications
    private static String checkRole(String role) {
        if (!"conservator".equals(role) && !"site_manager".equals(role)) {
            throw new ApiException("role must be conservator or site_manager");
        }
        return role;
    }

    // ---------------------------------------------------------------- deciding

    // POST /api/v2/approvals/{id}/decision: only the role whose turn it is
    public ApprovalDTOOut.Approval decide(String approvalId, DecisionRequestDTOIn request, String user) {
        ApprovalRequest a = find(approvalId);
        if (a.getStatus() != ApprovalStatus.PENDING) {
            throw new ApiException(409, a.getStatus() == ApprovalStatus.AUTO_DONE
                    ? "This action needs no approval (it ran on its own)" : "This request is already " + a.getStatus().value());
        }
        ApprovalPolicy.Action action = policy.action(a.getActionId());
        if ("review_page".equals(action.decideOn())) {
            throw new ApiException(409, "Approve this on the inspection's review page: " + a.getLink());
        }
        String next = a.nextApprover();
        Role role = Roles.require(user, Role.fromValue(next));
        Instant now = Times.now();
        boolean approved = "approved".equals(request.decision());
        List<ApprovalDecision> decisions = new ArrayList<>(a.getDecisions() == null ? List.of() : a.getDecisions());
        decisions.add(new ApprovalDecision(role.value(), request.decision(), blankToNull(request.note()), now));
        a.setDecisions(decisions);

        String whoEn = policy.roleName(role.value(), false);
        String whoAr = policy.roleName(role.value(), true);
        if (!approved) {
            a.setStatus(ApprovalStatus.REJECTED);
            a.setDecidedAt(now);
            approvals.save(a);
            tellEveryone(a, action, role.value(), "info",
                    "Rejected by the " + whoEn.toLowerCase() + ": " + a.getTitleEn(), "رفضه " + whoAr + ": " + a.getTitleAr(), request.note());
        } else if (a.getStep() + 1 < a.getApprovers().size()) {
            a.setStep(a.getStep() + 1);
            approvals.save(a);
            String nextRole = a.nextApprover();
            notify(a, nextRole, levelFor(a, true), "Your decision (" + whoEn.toLowerCase() + " agreed): " + a.getTitleEn(),
                    "قرارك مطلوب (وافق " + whoAr + "): " + a.getTitleAr(), request.note());
            tellOthers(a, action, List.of(role.value(), nextRole), "info",
                    "The " + whoEn.toLowerCase() + " agreed; waiting for the " + policy.roleName(nextRole, false).toLowerCase() + ": " + a.getTitleEn(),
                    "وافق " + whoAr + "، بانتظار " + policy.roleName(nextRole, true) + ": " + a.getTitleAr(), request.note());
        } else {
            a.setStatus(ApprovalStatus.APPROVED);
            a.setDecidedAt(now);
            approvals.save(a);
            tellEveryone(a, action, role.value(), "info",
                    "Approved by the " + whoEn.toLowerCase() + ": " + a.getTitleEn(), "اعتمده " + whoAr + ": " + a.getTitleAr(), request.note());
        }
        broadcast(a);
        return ApprovalDTOOut.toDTO(a);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    // ---------------------------------------------------------------- filing actions

    // a new action: auto_done when the policy names no approvers, else pending for the first one; tells the policy's roles
    public ApprovalRequest file(Draft d) {
        ApprovalPolicy.Action action = policy.action(d.actionId());
        ApprovalRequest a = new ApprovalRequest();
        a.setApprovalId(Ids.newId("apr"));
        a.setActionId(d.actionId());
        a.setApprovers(new ArrayList<>(action.approvers()));
        a.setStep(0);
        a.setStatus(action.approvers().isEmpty() ? ApprovalStatus.AUTO_DONE : ApprovalStatus.PENDING);
        a.setCreatedAt(Times.now());
        if (a.getStatus() == ApprovalStatus.AUTO_DONE) {
            a.setDecidedAt(a.getCreatedAt());
        }
        fill(a, d);
        approvals.save(a);
        broadcast(a);

        String first = a.nextApprover();
        Set<String> roles = new LinkedHashSet<>(action.notifyRoles());
        if (first != null) {
            roles.add(first);
        }
        for (String role : roles) {
            if (role.equals(first)) {
                notify(a, role, levelFor(a, true), "Your decision: " + a.getTitleEn(), "قرارك مطلوب: " + a.getTitleAr(), null);
            } else {
                notify(a, role, levelFor(a, false), a.getTitleEn(), a.getTitleAr(), null);
            }
        }
        return a;
    }

    // the same action again (a re-analysed photo, a new forecast): update the open request instead of a second one,
    // and tell nobody again. A request someone already started deciding is left alone.
    private void fileOrUpdate(Optional<ApprovalRequest> existing, Draft d) {
        if (existing.isPresent()) {
            ApprovalRequest a = existing.get();
            boolean untouched = a.getStatus() == ApprovalStatus.AUTO_DONE
                    || (a.getStatus() == ApprovalStatus.PENDING && (a.getDecisions() == null || a.getDecisions().isEmpty()));
            if (untouched) {
                fill(a, d);
                approvals.save(a);
                broadcast(a);
            }
            return;
        }
        file(d);
    }

    private static void fill(ApprovalRequest a, Draft d) {
        a.setBuildingId(d.buildingId());
        a.setWallId(d.wallId());
        a.setZoneIds(new ArrayList<>(d.zoneIds() == null ? List.of() : d.zoneIds()));
        a.setEscalation(d.escalation());
        a.setTitleEn(d.titleEn());
        a.setTitleAr(d.titleAr());
        a.setDetailEn(d.detailEn());
        a.setDetailAr(d.detailAr());
        a.setLink(d.link());
        a.setInspectionId(d.inspectionId());
        a.setCaptureId(d.captureId());
        a.setFindingIds(new ArrayList<>(d.findingIds() == null ? List.of() : d.findingIds()));
        a.setEventId(d.eventId());
        a.setRunId(d.runId());
    }

    private static String levelFor(ApprovalRequest a, boolean theirTurn) {
        if (a.getEscalation() == Escalation.URGENT) {
            return "urgent";
        }
        return theirTurn ? "action" : "info";
    }

    // ---------------------------------------------------------------- hooks: a photo was analysed

    // CaptureService.applyResults: the agent chain's findings for one photo
    public void onCaptureResults(Capture capture, List<Finding> findings, int workOrders) {
        try {
            captureResults(capture, findings, workOrders);
        } catch (Exception exception) {
            // approvals must never break the results
            log.error("Approvals for capture {} failed", capture.getCaptureId(), exception);
        }
    }

    private void captureResults(Capture capture, List<Finding> findings, int workOrders) {
        String captureId = capture.getCaptureId();
        String building = capture.getBuildingId();
        String wall = capture.getWallId();
        String inspection = capture.getInspectionId();
        String link = inspection == null ? null : "/inspection/" + inspection;
        Set<String> produced = new LinkedHashSet<>();

        // the agent's own work, logged
        int faces = (capture.getFacesHiddenServer() == null ? 0 : capture.getFacesHiddenServer())
                + (capture.getFacesHidden() == null ? 0 : capture.getFacesHidden());
        auto("detect_damage", capture, link, findings,
                findings.size() + " finding(s) on " + wall + " (" + (capture.getDetector() == null ? "detector" : capture.getDetector()) + ")",
                "رصد " + findings.size() + " نتيجة في " + wall);
        if (!findings.isEmpty()) {
            auto("set_priority", capture, link, findings, "Ranked: " + counts(findings, false), "التصنيف: " + counts(findings, true));
        }
        if (faces > 0) {
            auto("hide_faces", capture, link, List.of(), faces + " face(s) hidden before storing", "أُخفي " + faces + " وجه قبل الحفظ");
        }
        if (workOrders > 0) {
            auto("draft_work_order", capture, link, findings, workOrders + " work-order draft(s), each needs a field check",
                    workOrders + " مسودة أمر عمل، كل منها يحتاج فحصاً ميدانياً");
        }
        List<Finding> low = by(findings, Escalation.LOW);
        if (!low.isEmpty()) {
            auto("log_low", capture, link, low, "Low, watch at the next survey: " + zones(low), "منخفض، مراقبة في المسح القادم: " + zones(low));
        }
        List<Finding> medium = by(findings, Escalation.MEDIUM);
        if (!medium.isEmpty()) {
            auto("plan_medium", capture, link, medium, "Medium, into the routine maintenance plan: " + zones(medium),
                    "متوسط، يُدرج في خطة الصيانة الدورية: " + zones(medium));
        }

        // what people decide
        if (inspection != null && !findings.isEmpty()) {
            fileOrUpdate(approvals.findFirstByActionIdAndInspectionIdAndStatusOrderByCreatedAtDesc("approve_inspection", inspection, ApprovalStatus.PENDING),
                    new Draft("approve_inspection", building, wall, zoneList(findings), worst(findings),
                            "Review and approve the damage map and work orders of " + wall + " (" + findings.size() + " findings)",
                            "مراجعة واعتماد خريطة التلف وأوامر العمل للجدار " + wall + " (" + findings.size() + " نتيجة)",
                            "Accept, correct or reject each finding, then approve. Work orders stay drafts until the field check.",
                            "اقبل أو صحح أو ارفض كل نتيجة ثم اعتمد. أوامر العمل تبقى مسودات حتى الفحص الميداني.",
                            link, inspection, captureId, ids(findings), null, null));
        }
        List<Finding> urgent = findings.stream().filter(f -> f.getEscalation() == Escalation.URGENT && !f.isSuspected()).toList();
        if (!urgent.isEmpty()) {
            produced.add("urgent_escalation");
            fileOrUpdate(approvals.findFirstByActionIdAndCaptureIdOrderByCreatedAtDesc("urgent_escalation", captureId),
                    new Draft("urgent_escalation", building, wall, zoneList(urgent), Escalation.URGENT,
                            "Urgent: " + describe(urgent, false), "عاجل: " + describe(urgent, true),
                            "Notify at once, close the area to visitors, temporary shoring, site inspection within 24 to 48 hours (DGDA Q14). "
                                    + "The conservation engineer assesses on site, then the site manager decides.",
                            "إبلاغ فوري، وعزل المنطقة عن الزوار، وتدعيم مؤقت، ومعاينة خلال 24–48 ساعة (الهيئة، س14). "
                                    + "يقيّم مهندس الترميم ميدانياً ثم يقرر مدير الموقع.",
                            link, inspection, captureId, ids(urgent), null, null));
        }
        List<Finding> high = by(findings, Escalation.HIGH);
        if (!high.isEmpty()) {
            produced.add("high_before_rain");
            fileOrUpdate(approvals.findFirstByActionIdAndCaptureIdOrderByCreatedAtDesc("high_before_rain", captureId),
                    new Draft("high_before_rain", building, wall, zoneList(high), Escalation.HIGH,
                            "High, treat before the rain season: " + describe(high, false),
                            "مرتفع، يعالج قبل موسم الأمطار: " + describe(high, true),
                            "Active damage or an active water source (DGDA Q14). Schedule it before the rain; the treatment itself waits for the engineer's approved work order.",
                            "تلف نشط أو مصدر ماء نشط (الهيئة، س14). جدوله قبل المطر، والمعالجة نفسها تنتظر أمر العمل المعتمد من مهندس الترميم.",
                            link, inspection, captureId, ids(high), null, null));
        }
        List<Finding> suspected = findings.stream().filter(Finding::isSuspected).toList();
        if (!suspected.isEmpty()) {
            produced.add("suspected_referral");
            fileOrUpdate(approvals.findFirstByActionIdAndCaptureIdOrderByCreatedAtDesc("suspected_referral", captureId),
                    new Draft("suspected_referral", building, wall, zoneList(suspected), worst(suspected),
                            "Suspected, refer to a specialist: " + describe(suspected, false),
                            "اشتباه، يحال للمختص: " + describe(suspected, true),
                            "Cannot be confirmed from one photo (DGDA Q11): no treatment is proposed.",
                            "لا يمكن الجزم به من صورة واحدة (الهيئة، س11): لا تُقترح معالجة.",
                            link, inspection, captureId, ids(suspected), null, null));
        }
        // a re-analysed photo that no longer has a case: its untouched request goes
        for (ApprovalRequest old : approvals.findByCaptureIdAndStatus(captureId, ApprovalStatus.PENDING)) {
            boolean stale = Set.of("urgent_escalation", "high_before_rain", "suspected_referral").contains(old.getActionId())
                    && !produced.contains(old.getActionId()) && (old.getDecisions() == null || old.getDecisions().isEmpty());
            if (stale) {
                approvals.delete(old);
                Map<String, Object> gone = new LinkedHashMap<>();
                gone.put("approval_id", old.getApprovalId());
                gone.put("deleted", true);
                liveService.broadcast(LiveService.APPROVAL, gone);
            }
        }
    }

    private void auto(String actionId, Capture capture, String link, List<Finding> findings, String en, String ar) {
        fileOrUpdate(approvals.findFirstByActionIdAndCaptureIdOrderByCreatedAtDesc(actionId, capture.getCaptureId()),
                new Draft(actionId, capture.getBuildingId(), capture.getWallId(), zoneList(findings), worst(findings), en, ar,
                        null, null, link, capture.getInspectionId(), capture.getCaptureId(), ids(findings), null, null));
    }

    // ---------------------------------------------------------------- hooks: the conservator approved an inspection

    public void onInspectionApproved(Inspection inspection, int approvedWorkOrders) {
        try {
            approvals.findFirstByActionIdAndInspectionIdAndStatusOrderByCreatedAtDesc("approve_inspection", inspection.getInspectionId(), ApprovalStatus.PENDING)
                    .ifPresent(a -> {
                        List<ApprovalDecision> decisions = new ArrayList<>(a.getDecisions() == null ? List.of() : a.getDecisions());
                        decisions.add(new ApprovalDecision(Role.CONSERVATOR.value(), "approved", "Approved on the review page", Times.now()));
                        a.setDecisions(decisions);
                        a.setStep(a.getApprovers().size());
                        a.setStatus(ApprovalStatus.APPROVED);
                        a.setDecidedAt(Times.now());
                        approvals.save(a);
                        broadcast(a);
                    });
            if (approvedWorkOrders > 0) {
                file(new Draft("work_orders_approved", inspection.getBuildingId(), inspection.getWallId(), List.of(), null,
                        approvedWorkOrders + " approved work order(s) on " + inspection.getWallId() + ", ready to schedule",
                        approvedWorkOrders + " أمر عمل معتمد في الجدار " + inspection.getWallId() + "، جاهز للجدولة",
                        "Approved by the conservation engineer after the review.", "اعتمدها مهندس الترميم بعد المراجعة.",
                        "/inspection/" + inspection.getInspectionId(), inspection.getInspectionId(), null, List.of(), null, null));
            }
        } catch (Exception exception) {
            log.error("Approvals for inspection {} failed", inspection.getInspectionId(), exception);
        }
    }

    // ---------------------------------------------------------------- hooks: events (the chat agent, simulations)

    @EventListener
    public void onEvent(HadaqEventStored stored) {
        try {
            EventDTOOut e = stored.event();
            if (e.type() == EventType.RECOMMENDATION_READY) {
                recommendation(e);
            } else if (e.type() == EventType.SIMULATION_DONE) {
                simulation(e);
            }
        } catch (Exception exception) {
            log.error("Approvals for event {} failed", stored.event().eventId(), exception);
        }
    }

    private void recommendation(EventDTOOut e) {
        Map<String, Object> p = e.payload() == null ? Map.of() : e.payload();
        if (!"pending_expert_approval".equals(String.valueOf(p.get("status"))) || approvals.findFirstByEventId(e.eventId()).isPresent()) {
            return;
        }
        String action = text(p.get("action"), "A recommendation from the agent");
        String actionAr = text(p.get("action_ar"), action);
        String priority = text(p.get("priority"), "medium");
        Escalation escalation = "high".equals(priority) ? Escalation.HIGH : "low".equals(priority) ? Escalation.LOW : Escalation.MEDIUM;
        file(new Draft("agent_recommendation", e.buildingId(), null, strings(p.get("zone_ids")), escalation,
                action, actionAr, text(p.get("rationale"), null), null, "/building/" + e.buildingId(),
                null, null, List.of(), e.eventId(), null));
    }

    private void simulation(EventDTOOut e) {
        Map<String, Object> p = e.payload() == null ? Map.of() : e.payload();
        String requestedBy = text(p.get("requested_by"), "");
        String provenance = text(p.get("weather_provenance"), "");
        List<String> critical = strings(p.get("critical_zones"));
        String runId = text(p.get("run_id"), null);
        if (requestedBy.startsWith("web:disaster") || requestedBy.contains("agent")) {
            file(new Draft("run_simulation", e.buildingId(), null, critical, null,
                    "Simulation " + text(p.get("scenario"), "") + " (" + (provenance.isEmpty() ? "model" : provenance) + "): "
                            + critical.size() + " zone(s) cross the critical moisture",
                    "محاكاة " + text(p.get("scenario"), "") + ": " + critical.size() + " منطقة تتجاوز حد الرطوبة الحرج",
                    null, null, null, null, null, List.of(), e.eventId(), runId));
        }
        // only a real (or cached real) forecast raises a prevention request; a made-up storm never does
        // only the run of the wall as it is (not the drainage what-if)
        if (REAL_FORECAST.contains(provenance) && !critical.isEmpty() && "baseline".equals(text(p.get("scenario"), "baseline"))) {
            fileOrUpdate(approvals.findFirstByActionIdAndBuildingIdAndStatusOrderByCreatedAtDesc("forecast_crossing", e.buildingId(), ApprovalStatus.PENDING),
                    new Draft("forecast_crossing", e.buildingId(), null, critical, Escalation.HIGH,
                            "The 7-day forecast puts " + critical.size() + " zone(s) above the critical moisture: " + shortZones(critical),
                            "توقعات الأيام السبعة تضع " + critical.size() + " منطقة فوق حد الرطوبة الحرج: " + shortZones(critical),
                            "Clear the scuppers and drains and protect the wall base before the rain (DGDA Q4: water sources first).",
                            "تنظيف المرازيم والتصريف وحماية قاعدة الجدار قبل المطر (الهيئة، س4: مصادر الماء أولاً).",
                            "/", null, null, List.of(), e.eventId(), runId));
        }
    }

    // ---------------------------------------------------------------- telling people

    private void tellEveryone(ApprovalRequest a, ApprovalPolicy.Action action, String exceptRole, String level, String en, String ar, String note) {
        tellOthers(a, action, List.of(exceptRole), level, en, ar, note);
    }

    private void tellOthers(ApprovalRequest a, ApprovalPolicy.Action action, Collection<String> except, String level, String en, String ar, String note) {
        Set<String> roles = new LinkedHashSet<>(action.notifyRoles());
        roles.addAll(action.approvers());
        roles.removeAll(except);
        for (String role : roles) {
            notify(a, role, level, en, ar, note);
        }
    }

    private void notify(ApprovalRequest a, String role, String level, String titleEn, String titleAr, String note) {
        Notification n = new Notification();
        n.setNotificationId(Ids.newId("ntf"));
        n.setRole(role);
        n.setApprovalId(a.getApprovalId());
        n.setLevel(level);
        n.setTitleEn(titleEn);
        n.setTitleAr(titleAr);
        String noteText = blankToNull(note);
        n.setBodyEn(noteText != null ? "Note: " + noteText : a.getDetailEn());
        n.setBodyAr(noteText != null ? "ملاحظة: " + noteText : a.getDetailAr());
        n.setLink(a.getLink());
        n.setCreatedAt(Times.now());
        notifications.save(n);
        ApprovalDTOOut.Note dto = ApprovalDTOOut.toDTO(n);
        liveService.broadcast(LiveService.NOTIFICATION, dto);
        webhook(dto);
    }

    // optional outside channel: POST {text, role, title_en, ...} (Slack and Teams read "text")
    private void webhook(ApprovalDTOOut.Note n) {
        if (webhookUrl.isEmpty()) {
            return;
        }
        try {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("text", "[" + policy.roleName(n.role(), true) + " / " + policy.roleName(n.role(), false) + "] "
                    + n.titleAr() + " | " + n.titleEn());
            body.put("role", n.role());
            body.put("level", n.level());
            body.put("title_en", n.titleEn());
            body.put("title_ar", n.titleAr());
            body.put("body_en", n.bodyEn());
            body.put("body_ar", n.bodyAr());
            body.put("link", n.link());
            body.put("approval_id", n.approvalId());
            byte[] json = jsonMapper.writeValueAsBytes(body);
            HttpRequest request = HttpRequest.newBuilder(URI.create(webhookUrl)).timeout(Duration.ofSeconds(5))
                    .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofByteArray(json)).build();
            http.sendAsync(request, HttpResponse.BodyHandlers.discarding()).whenComplete((response, error) -> {
                if (error != null) {
                    log.warn("Notification webhook failed: {}", error.getMessage());
                } else if (response.statusCode() >= 300) {
                    log.warn("Notification webhook answered {}", response.statusCode());
                }
            });
        } catch (Exception exception) {
            log.warn("Notification webhook not sent: {}", exception.getMessage());
        }
    }

    private void broadcast(ApprovalRequest a) {
        liveService.broadcast(LiveService.APPROVAL, ApprovalDTOOut.toDTO(a));
    }

    // ---------------------------------------------------------------- small helpers

    private static List<Finding> by(List<Finding> findings, Escalation escalation) {
        return findings.stream().filter(f -> f.getEscalation() == escalation && !f.isSuspected()).toList();
    }

    private static Escalation worst(List<Finding> findings) {
        return findings.stream().map(Finding::getEscalation).filter(e -> e != null)
                .min((x, y) -> Integer.compare(x.ordinal(), y.ordinal())).orElse(null);
    }

    private static List<String> ids(List<Finding> findings) {
        return findings.stream().map(Finding::getFindingId).toList();
    }

    private static List<String> zoneList(List<Finding> findings) {
        return findings.stream().map(Finding::getZoneId).distinct().toList();
    }

    private static String shortZones(List<String> zoneIds) {
        return zoneIds.stream().map(z -> z.substring(z.lastIndexOf('-') + 1)).distinct().limit(8).collect(Collectors.joining(", "));
    }

    private static String zones(List<Finding> findings) {
        return shortZones(zoneList(findings));
    }

    // "severe base erosion at R1C4, crack at R2C5"
    private String describe(List<Finding> findings, boolean arabic) {
        return findings.stream().limit(4).map(f -> {
            String zone = f.getZoneId().substring(f.getZoneId().lastIndexOf('-') + 1);
            String type = f.getDamageType() == null ? "damage" : f.getDamageType().value();
            if (f.getPriority() != null) {
                String reason = arabic ? f.getPriority().reasonAr() : f.getPriority().reasonEn();
                if (reason != null && !reason.isBlank()) {
                    return reason;
                }
            }
            return (arabic ? type + " في " : type.replace('_', ' ') + " at ") + zone;
        }).collect(Collectors.joining(arabic ? "، " : ", ")) + (findings.size() > 4 ? (arabic ? "، وغيرها" : ", and more") : "");
    }

    private static String counts(List<Finding> findings, boolean arabic) {
        Map<Escalation, Long> byLevel = findings.stream().filter(f -> f.getEscalation() != null)
                .collect(Collectors.groupingBy(Finding::getEscalation, LinkedHashMap::new, Collectors.counting()));
        List<String> parts = new ArrayList<>();
        for (Escalation level : Escalation.values()) {
            Long n = byLevel.get(level);
            if (n != null) {
                parts.add(n + " " + (arabic ? arabicLevel(level) : level.value()));
            }
        }
        return String.join(arabic ? "، " : ", ", parts);
    }

    private static String arabicLevel(Escalation level) {
        return switch (level) {
            case URGENT -> "عاجل";
            case HIGH -> "مرتفع";
            case MEDIUM -> "متوسط";
            case LOW -> "منخفض";
        };
    }

    private static String text(Object value, String fallback) {
        return value == null || String.valueOf(value).isBlank() ? fallback : String.valueOf(value);
    }

    private static List<String> strings(Object value) {
        List<String> out = new ArrayList<>();
        if (value instanceof Collection<?> c) {
            for (Object o : c) {
                if (o != null) {
                    out.add(String.valueOf(o));
                }
            }
        }
        return out;
    }
}
