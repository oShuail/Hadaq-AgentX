package com.example.hadaq.Service;

import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/*
 * contracts/approval_policy.json (packed into the jar at build time): which agent actions run on their own and which
 * wait for the conservation engineer and/or the site manager, built from DGDA's answers (Q4, Q7, Q11, Q14).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ApprovalPolicy {

    public record Action(String id, String en, String ar, List<String> approvers, List<String> notifyRoles, String decideOn,
                         String whyEn, String whyAr, String source) {
    }

    private final JsonMapper jsonMapper;
    private JsonNode raw;
    private final Map<String, Action> actions = new LinkedHashMap<>();

    @PostConstruct
    void load() {
        try (InputStream in = new ClassPathResource("contracts/approval_policy.json").getInputStream()) {
            raw = jsonMapper.readTree(in);
        } catch (Exception exception) {
            throw new IllegalStateException("contracts/approval_policy.json not found in the jar: " + exception.getMessage(), exception);
        }
        for (JsonNode a : raw.path("actions")) {
            String id = a.path("id").asString();
            actions.put(id, new Action(id, a.path("en").asString(), a.path("ar").asString(), strings(a.path("approvers")),
                    strings(a.path("notify")), a.path("decide_on").asString(""), a.path("why_en").asString(),
                    a.path("why_ar").asString(), a.path("source").asString()));
        }
        log.info("Approval policy: {} actions", actions.size());
    }

    private static List<String> strings(JsonNode array) {
        List<String> out = new ArrayList<>();
        for (JsonNode n : array) {
            out.add(n.asString());
        }
        return out;
    }

    // the file as it is (GET /api/v2/approvals/policy)
    public JsonNode raw() {
        return raw;
    }

    public Action action(String id) {
        Action action = actions.get(id);
        if (action == null) {
            throw new IllegalStateException("No action " + id + " in contracts/approval_policy.json");
        }
        return action;
    }

    // "مهندس الترميم" / "Conservation engineer"
    public String roleName(String role, boolean arabic) {
        return raw.path("roles").path(role).path(arabic ? "ar" : "en").asString(role);
    }
}
