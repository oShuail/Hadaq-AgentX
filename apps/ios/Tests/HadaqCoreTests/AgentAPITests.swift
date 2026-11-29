import Foundation
import XCTest
@testable import HadaqCore

final class AgentAPITests: XCTestCase {
    func testDefaultAgentsURLIsTheServerHostOnPort8100() {
        XCTAssertEqual(AgentAPI.defaultURL(fromServer: "http://192.168.43.10:8080"), "http://192.168.43.10:8100")
        XCTAssertEqual(AgentAPI.defaultURL(fromServer: "http://192.168.137.1:8080/"), "http://192.168.137.1:8100")
        XCTAssertEqual(AgentAPI.defaultURL(fromServer: "not a url"), "http://localhost:8100")
    }

    func testChatRequestMatchesTheWebClient() throws {
        // apps/web/src/api/client.ts: POST {AGENTS_URL}/agents/chat {message, building_id, session_id}
        let req = try AgentAPI(agentsURL: "http://10.0.0.2:8100/").chat(
            AgentChatRequest(message: "وش أخطر تلف؟", buildingId: "B01", sessionId: "ios-1"))
        XCTAssertEqual(req.url?.absoluteString, "http://10.0.0.2:8100/agents/chat")
        XCTAssertEqual(req.httpMethod, "POST")
        XCTAssertEqual(req.value(forHTTPHeaderField: "Content-Type"), "application/json")
        let body = try JSONSerialization.jsonObject(with: req.httpBody ?? Data()) as? [String: String]
        XCTAssertEqual(body, ["message": "وش أخطر تلف؟", "building_id": "B01", "session_id": "ios-1"])
        XCTAssertEqual(req.timeoutInterval, AgentAPI.chatTimeout)
    }

    func testChatResponseDecodesAndIgnoresToolArgs() throws {
        let json = #"{"answer":"**R2C5** crack [det_0123456789ab]","evidence_ids":["det_0123456789ab"],"tool_calls":[{"name":"get_damage_findings","args":{"building_id":"B01","limit":3}}],"needs_approval":true,"unverified_numbers":["2 mm"]}"#
        let r = try HadaqJSON.decoder.decode(AgentChatResponse.self, from: Data(json.utf8))
        XCTAssertEqual(r.evidenceIds, ["det_0123456789ab"])
        XCTAssertEqual(r.toolCalls?.map(\.name), ["get_damage_findings"])
        XCTAssertEqual(r.needsApproval, true)
        XCTAssertEqual(r.unverifiedNumbers, ["2 mm"])
        XCTAssertEqual(try HadaqJSON.decoder.decode(AgentChatResponse.self, from: Data(#"{"answer":"ok"}"#.utf8)).answer, "ok")
    }

    func testAnswerBlocksAndSpans() {
        let text = "**Title**\nfirst line\n\n- **Zone:** R2C5 [det_0123456789ab]\n• salt [rd_42]\nafter"
        XCTAssertEqual(AnswerText.blocks(text), [
            .paragraph(["**Title**", "first line"]),
            .list(["**Zone:** R2C5 [det_0123456789ab]", "salt [rd_42]"]),
            .paragraph(["after"]),
        ])
        XCTAssertEqual(AnswerText.spans("- see **Zone:** R2C5 [det_0123456789ab]."), [
            .text("- see "), .bold("Zone:"), .text(" R2C5 "), .evidence("det_0123456789ab"), .text("."),
        ])
        XCTAssertEqual(AnswerText.spans("2 ** 3"), [.text("2 "), .text("** 3")])
        XCTAssertEqual(AnswerText.spans("[det_short]"), [.text("[det_short]")])
    }

    func testDirectionFollowsTheFirstLetter() {
        XCTAssertTrue(AnswerText.isRightToLeft("**أخطر تلف** R2C5"))
        XCTAssertFalse(AnswerText.isRightToLeft("**Most urgent** R2C5"))
        XCTAssertTrue(AnswerText.isRightToLeft("123"))
    }

    func testWarningsInArabic() {
        XCTAssertEqual(QualityText.arabic("no scale reference"), "بدون مقياس")
        XCTAssertEqual(QualityText.arabic("light: dark"), "الإضاءة معتمة")
        XCTAssertEqual(QualityText.arabic("other"), "other")
    }
}
