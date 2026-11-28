package com.example.hadaq.Controller;

import com.example.hadaq.Repository.ApprovalRequestRepository;
import com.example.hadaq.Repository.CaptureRepository;
import com.example.hadaq.Repository.FindingRepository;
import com.example.hadaq.Repository.InspectionRepository;
import com.example.hadaq.Repository.NotificationRepository;
import com.example.hadaq.Repository.SurveyRepository;
import com.example.hadaq.Repository.WorkOrderRepository;
import com.example.hadaq.Service.SurveyService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// human in the loop (contracts/approval_policy.json) with the built-in mock AI worker: what runs on its own, what waits
// for the conservation engineer and the site manager, and who is told
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ApprovalApiTest {

    static final Path EXAMPLES = Path.of("../../contracts/v2/examples");

    @Autowired
    MockMvc mvc;
    @Autowired
    JsonMapper jsonMapper;
    @Autowired
    SurveyService surveyService;
    @Autowired
    SurveyRepository surveys;
    @Autowired
    InspectionRepository inspections;
    @Autowired
    CaptureRepository captures;
    @Autowired
    FindingRepository findings;
    @Autowired
    WorkOrderRepository workOrders;
    @Autowired
    ApprovalRequestRepository approvals;
    @Autowired
    NotificationRepository notifications;

    @BeforeEach
    void clean() {
        approvals.deleteAll();
        notifications.deleteAll();
        workOrders.deleteAll();
        findings.deleteAll();
        captures.deleteAll();
        inspections.deleteAll();
        surveys.deleteAll();
        surveyService.seed();
    }

    JsonNode json(MvcResult result) throws Exception {
        return jsonMapper.readTree(result.getResponse().getContentAsString());
    }

    static byte[] wallPhoto() throws Exception {
        BufferedImage image = new BufferedImage(320, 240, BufferedImage.TYPE_INT_RGB);
        for (int x = 0; x < 320; x++) {
            for (int y = 0; y < 240; y++) {
                image.setRGB(x, y, 0xB18B63);
            }
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "jpg", out);
        return out.toByteArray();
    }

    // one capture through the mock AI worker, analysed
    JsonNode analysedCapture() throws Exception {
        ObjectNode meta = (ObjectNode) jsonMapper.readTree(Files.readString(EXAMPLES.resolve("capture_meta.json")));
        meta.put("client_uuid", UUID.randomUUID().toString());
        meta.put("survey_id", surveys.findAll().get(0).getSurveyId());
        JsonNode accepted = json(mvc.perform(multipart("/api/v2/captures")
                        .file(new MockMultipartFile("file", "wall.jpg", "image/jpeg", wallPhoto()))
                        .file(new MockMultipartFile("meta", "", "application/json", jsonMapper.writeValueAsBytes(meta))))
                .andExpect(status().isAccepted()).andReturn());
        String captureId = accepted.path("capture_id").asString();
        for (int i = 0; i < 100; i++) {
            JsonNode capture = json(mvc.perform(get("/api/v2/captures/" + captureId)).andReturn());
            if (capture.path("status").asString().equals("analyzed")) {
                return capture;
            }
            Thread.sleep(50);
        }
        throw new AssertionError("capture never analysed");
    }

    // the approvals are filed right after the capture turns "analyzed" (same worker thread): wait for them briefly
    JsonNode approvalsWith(String actionId) throws Exception {
        List<JsonNode> out = new ArrayList<>();
        for (int attempt = 0; attempt < 60 && out.isEmpty(); attempt++) {
            if (attempt > 0) {
                Thread.sleep(50);
            }
            for (JsonNode a : json(mvc.perform(get("/api/v2/approvals?status=all")).andExpect(status().isOk()).andReturn())) {
                if (a.path("action_id").asString().equals(actionId)) {
                    out.add(a);
                }
            }
        }
        assertEquals(1, out.size(), "one " + actionId + " expected");
        return out.get(0);
    }

    List<JsonNode> notes(String role) throws Exception {
        List<JsonNode> out = new ArrayList<>();
        json(mvc.perform(get("/api/v2/notifications?role=" + role)).andExpect(status().isOk()).andReturn()).forEach(out::add);
        return out;
    }

    MvcResult decide(String approvalId, String role, String decision) throws Exception {
        return mvc.perform(post("/api/v2/approvals/" + approvalId + "/decision").header("X-Hadaq-User", role)
                .contentType(MediaType.APPLICATION_JSON).content("{\"decision\":\"" + decision + "\",\"note\":\"checked on site\"}")).andReturn();
    }

    @Test
    void policyIsServed() throws Exception {
        JsonNode policy = json(mvc.perform(get("/api/v2/approvals/policy")).andExpect(status().isOk()).andReturn());
        assertEquals("مهندس الترميم", policy.path("roles").path("conservator").path("ar").asString());
        assertTrue(policy.path("actions").size() >= 10);
    }

    @Test
    void theAgentsOwnWorkRunsOnItsOwnAndThePeopleAreAsked() throws Exception {
        JsonNode capture = analysedCapture();
        String inspectionId = capture.path("inspection_id").asString();

        // logged, no approval
        assertEquals("auto_done", approvalsWith("detect_damage").path("status").asString());
        assertEquals("auto_done", approvalsWith("set_priority").path("status").asString());

        // the damage map: the conservator, on the review page (not through /decision)
        JsonNode map = approvalsWith("approve_inspection");
        assertEquals("pending", map.path("status").asString());
        assertEquals("conservator", map.path("next_approver").asString());
        assertEquals("/inspection/" + inspectionId, map.path("link").asString());
        assertEquals(409, decide(map.path("approval_id").asString(), "conservator", "approved").getResponse().getStatus());

        // urgent (severe base erosion on the visitor route): the engineer first, then the site manager
        JsonNode urgent = approvalsWith("urgent_escalation");
        String urgentId = urgent.path("approval_id").asString();
        assertEquals("pending", urgent.path("status").asString());
        assertEquals("conservator", urgent.path("next_approver").asString());
        assertTrue(notes("site_manager").stream().anyMatch(n -> urgentId.equals(n.path("approval_id").asString())
                && n.path("level").asString().equals("urgent")), "the site manager is told about an urgent case at once");

        assertEquals(403, decide(urgentId, "site_manager", "approved").getResponse().getStatus(), "not the site manager's turn yet");
        JsonNode afterEngineer = json(decide(urgentId, "conservator", "approved"));
        assertEquals("pending", afterEngineer.path("status").asString());
        assertEquals("site_manager", afterEngineer.path("next_approver").asString());
        JsonNode done = json(decide(urgentId, "site_manager", "approved"));
        assertEquals("approved", done.path("status").asString());
        assertEquals(2, done.path("decisions").size());
        assertNotNull(done.path("decided_at").asString(null));
        assertEquals(409, decide(urgentId, "site_manager", "approved").getResponse().getStatus(), "decided once");
    }

    @Test
    void approvingTheInspectionClosesItsRequestAndTellsTheSiteManager() throws Exception {
        JsonNode capture = analysedCapture();
        String inspectionId = capture.path("inspection_id").asString();
        JsonNode inspection = json(mvc.perform(get("/api/v2/inspections/" + inspectionId)).andReturn());
        for (JsonNode f : inspection.path("findings")) {
            mvc.perform(patch("/api/v2/findings/" + f.path("finding_id").asString() + "/review").header("X-Hadaq-User", "conservator")
                    .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"accepted\"}")).andExpect(status().isOk());
        }
        mvc.perform(post("/api/v2/inspections/" + inspectionId + "/approve").header("X-Hadaq-User", "conservator"))
                .andExpect(status().isOk());

        assertEquals("approved", approvalsWith("approve_inspection").path("status").asString());
        assertEquals("auto_done", approvalsWith("work_orders_approved").path("status").asString());
        assertTrue(notes("site_manager").stream().anyMatch(n -> n.path("title_en").asString().contains("ready to schedule")));
    }

    @Test
    void aRejectionEndsTheRequestAndNotificationsCanBeRead() throws Exception {
        analysedCapture();
        String highId = approvalsWith("high_before_rain").path("approval_id").asString();
        JsonNode rejected = json(decide(highId, "site_manager", "rejected"));
        assertEquals("rejected", rejected.path("status").asString());

        List<JsonNode> unread = new ArrayList<>();
        json(mvc.perform(get("/api/v2/notifications?role=conservator&unread=true")).andReturn()).forEach(unread::add);
        assertFalse(unread.isEmpty());
        mvc.perform(post("/api/v2/notifications/" + unread.get(0).path("notification_id").asString() + "/read")).andExpect(status().isOk());
        mvc.perform(post("/api/v2/notifications/read-all?role=conservator")).andExpect(status().isOk());
        assertEquals(0, json(mvc.perform(get("/api/v2/notifications?role=conservator&unread=true")).andReturn()).size());
        mvc.perform(get("/api/v2/notifications?role=surveyor")).andExpect(status().isBadRequest());
    }

    @Test
    void theChatAgentsRecommendationWaitsForTheEngineer() throws Exception {
        String body = "{\"type\":\"recommendation_ready\",\"building_id\":\"B01\",\"source\":\"agent\",\"provenance\":\"model_output\","
                + "\"payload\":{\"action\":\"Inspect the base render at R1C3\",\"zone_ids\":[\"B01-W01-R1C3\"],\"priority\":\"high\","
                + "\"evidence_ids\":[],\"rationale\":\"moisture rising\",\"status\":\"pending_expert_approval\"}}";
        mvc.perform(post("/events").contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().is2xxSuccessful());
        JsonNode rec = approvalsWith("agent_recommendation");
        assertEquals("pending", rec.path("status").asString());
        assertEquals("conservator", rec.path("next_approver").asString());
        assertEquals("high", rec.path("escalation").asString());
    }
}
