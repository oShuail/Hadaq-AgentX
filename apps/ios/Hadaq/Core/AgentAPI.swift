// The agents service (services/agents, FastAPI, port 8100): the same chat the web's Agent tab uses
// (apps/web/src/api/client.ts `chat`, apps/web/src/chat/AnswerText.tsx). Foundation only, unit-tested.

import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// POST /agents/chat body (packages/hadaq_schemas ChatRequest).
struct AgentChatRequest: Codable, Equatable {
    let message: String
    let buildingId: String
    let sessionId: String
}

/// ChatResponse. Only the tool name is read from tool_calls (their args can be any JSON).
struct AgentChatResponse: Codable, Equatable {
    struct ToolCall: Codable, Equatable { let name: String }

    let answer: String
    var evidenceIds: [String]?
    var toolCalls: [ToolCall]?
    var needsApproval: Bool?
    var unverifiedNumbers: [String]?
}

/// GET /health of the agents service: {"status", "llm" ("mock" or a model), "llm_ready"}.
struct AgentHealth: Codable, Equatable {
    let status: String
    var llm: String?
    var llmReady: Bool?
}

struct AgentAPI {
    /// e.g. http://192.168.43.10:8100
    var agentsURL: String

    /// The agent may think for a while with a real model (its LLM timeout is 90 s).
    static let chatTimeout: TimeInterval = 100

    /// The agents run on the same laptop as Spring, on port 8100: http://host:8080 -> http://host:8100.
    static func defaultURL(fromServer server: String) -> String {
        guard var parts = URLComponents(string: server.trimmingCharacters(in: .whitespacesAndNewlines)),
              parts.host != nil else { return "http://localhost:8100" }
        parts.port = 8100
        parts.path = ""
        parts.query = nil
        return parts.string ?? "http://localhost:8100"
    }

    func chat(_ body: AgentChatRequest) throws -> URLRequest {
        var req = URLRequest(url: try HadaqAPI(serverURL: agentsURL, user: "").url("/agents/chat"))
        req.httpMethod = "POST"
        req.timeoutInterval = Self.chatTimeout
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        req.httpBody = try HadaqJSON.encoder.encode(body)
        return req
    }

    func health() throws -> URLRequest {
        var req = URLRequest(url: try HadaqAPI(serverURL: agentsURL, user: "").url("/health"))
        req.timeoutInterval = 70 // a sleeping hosted server takes about a minute to wake
        return req
    }
}

// MARK: - Answer text (the same rules as AnswerText.tsx)

/// An agent answer split into blocks: blank lines end a paragraph, "- " or "• " lines make a list.
/// Inline **bold** and evidence ids in [brackets] are found by `AnswerText.spans`.
enum AnswerText {
    enum Block: Equatable {
        case paragraph([String])
        case list([String])
    }

    enum Span: Equatable {
        case text(String)
        case bold(String)
        case evidence(String)
    }

    static func blocks(_ text: String) -> [Block] {
        var out: [Block] = []
        var para: [String] = []
        var list: [String] = []
        func flush() {
            if !para.isEmpty { out.append(.paragraph(para)); para = [] }
            if !list.isEmpty { out.append(.list(list)); list = [] }
        }
        for raw in text.components(separatedBy: "\n") {
            let line = raw.trimmingCharacters(in: .whitespaces)
            if line.isEmpty {
                flush()
            } else if line.hasPrefix("- ") || line.hasPrefix("• ") {
                if !para.isEmpty { out.append(.paragraph(para)); para = [] }
                list.append(String(line.dropFirst(2)).trimmingCharacters(in: .whitespaces))
            } else {
                if !list.isEmpty { out.append(.list(list)); list = [] }
                para.append(line)
            }
        }
        flush()
        return out
    }

    /// Evidence ids the web makes clickable: sim_, det_, evt_, ph_, risk_ + 12 hex, or rd_ + digits.
    static let evidencePattern = #"\[((?:sim|det|evt|ph|risk)_[0-9a-f]{12}|rd_\d+)\]"#

    static func spans(_ line: String) -> [Span] {
        var out: [Span] = []
        // bold first: **...**
        let boldParts = line.components(separatedBy: "**")
        for (i, part) in boldParts.enumerated() where !part.isEmpty {
            if i % 2 == 1 && i < boldParts.count - 1 {
                out.append(.bold(part))
            } else {
                out.append(contentsOf: evidenceSpans(i % 2 == 1 ? "**" + part : part))
            }
        }
        return out
    }

    private static func evidenceSpans(_ text: String) -> [Span] {
        guard let regex = try? NSRegularExpression(pattern: evidencePattern) else { return [.text(text)] }
        let ns = text as NSString
        var out: [Span] = []
        var last = 0
        for m in regex.matches(in: text, range: NSRange(location: 0, length: ns.length)) {
            if m.range.location > last { out.append(.text(ns.substring(with: NSRange(location: last, length: m.range.location - last)))) }
            out.append(.evidence(ns.substring(with: m.range(at: 1))))
            last = m.range.location + m.range.length
        }
        if last < ns.length { out.append(.text(ns.substring(from: last))) }
        return out
    }

    /// true when the first letter is Arabic: an English answer is then laid out left to right.
    static func isRightToLeft(_ text: String) -> Bool {
        for scalar in text.unicodeScalars where CharacterSet.letters.contains(scalar) {
            return (0x0600...0x06FF).contains(scalar.value) || (0x0750...0x077F).contains(scalar.value)
                || (0xFB50...0xFDFF).contains(scalar.value) || (0xFE70...0xFEFF).contains(scalar.value)
        }
        return true
    }
}

// MARK: - Quality warnings on screen

enum QualityText {
    /// The warnings stay in English in quality.warnings (the AI worker reads them); the phone shows them in Arabic.
    static func arabic(_ warning: String) -> String {
        switch warning {
        case "not level": return "الهاتف مائل"
        case "moving": return "الهاتف يتحرك"
        case "light: dark": return "الإضاءة معتمة"
        case "light: bright": return "الإضاءة ساطعة"
        case "no scale reference": return "بدون مقياس"
        default: return warning
        }
    }
}
