import SwiftUI

/// The agent tab: the same Orchestrator chat as the web's Agent tab (POST {agents}/agents/chat on port 8100),
/// about the building being surveyed. Answers keep the web's format: bold titles, "- " bullets, and evidence ids
/// that open the record behind a number (GET {server}/evidence/{id}).
struct AgentView: View {
    @ObservedObject private var store = TaskStore.shared
    @ObservedObject private var uploader = Uploader.shared
    @State private var messages: [ChatMessage] = []
    @State private var input = ""
    @State private var busy = false
    @State private var sessionId = AgentView.newSession()
    @State private var health: AgentHealth?
    @State private var healthFailed = false
    @State private var checkingHealth = false
    /// The hosted server sleeps when idle and takes about a minute to wake: say so while the first answer waits.
    @State private var slowAnswer = false
    @State private var evidence: EvidenceItem?
    @FocusState private var inputFocused: Bool

    struct ChatMessage: Identifiable, Equatable {
        enum Role { case user, agent, error }
        let id = UUID()
        let role: Role
        let text: String
        var response: AgentChatResponse?
        /// For an error: the question to send again.
        var retry: String?
    }

    struct EvidenceItem: Identifiable {
        let id: String
        var body: String?
    }

    /// Surveyor-first questions (Arabic), one per capability of the agent, plus one in English.
    private let suggestions = [
        "وش التلف في هذا الجدار؟ ووش نصلّح أول؟",
        "وش أخطر تلف؟ ووش علاجه والمواد والأدوات؟",
        "كيف نعالج الأملاح في أسفل الجدار؟",
        "جهّز تقرير التلف لمراجعة الخبير",
        "أي الحساسات نقدر نثق فيها الآن؟",
        "What damage is on this wall, and what should we fix first?",
    ]

    private var building: Building? { store.buildingsToSurvey.first?.building ?? store.registry?.buildings.first }
    private var buildingId: String { building?.id ?? "B01" }

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 12) {
                    if messages.isEmpty { welcome }
                    ForEach(messages) { message in
                        bubble(message).id(message.id)
                    }
                    if busy {
                        Label(slowAnswer ? "الخادم يستيقظ، قد يستغرق دقيقة…" : "يتحقق المساعد من البيانات…", systemImage: "ellipsis.bubble")
                            .font(.caption).foregroundStyle(HadaqTheme.soft)
                            .symbolEffect(.pulse)
                            .id("busy")
                    }
                }
                .padding(14)
            }
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: messages.count) { _, _ in
                withAnimation { proxy.scrollTo(messages.last?.id, anchor: .bottom) }
            }
            .onChange(of: busy) { _, now in
                if now { withAnimation { proxy.scrollTo("busy", anchor: .bottom) } }
            }
        }
        .background(HadaqTheme.background.ignoresSafeArea())
        .safeAreaInset(edge: .top, spacing: 0) {
            HadaqHeader(title: "المساعد", subtitle: "عن \(building?.nameAr ?? buildingId) · بالعربي أو الإنجليزي", chips: chips)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) { inputBar }
        .navigationTitle("المساعد")
        .toolbar(.hidden, for: .navigationBar)
        .task { await checkHealth() }
        .sheet(item: $evidence) { item in evidenceSheet(item) }
    }

    // MARK: Header and welcome

    private var chips: [HadaqChip] {
        if !uploader.online { return [HadaqChip(text: "بدون اتصال", systemImage: "wifi.slash")] }
        if checkingHealth { return [HadaqChip(text: "جاري الاتصال…", color: HadaqTheme.soft)] }
        if healthFailed { return [HadaqChip(text: "المساعد غير متاح", systemImage: "exclamationmark.triangle", color: HadaqTheme.rose)] }
        // honest about the fixed-plan answers when no LLM key is set on the server
        if health?.llm == "mock" { return [HadaqChip(text: "وضع تجريبي", color: HadaqTheme.soft)] }
        return []
    }

    private var welcome: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("اسأل عن التلف وعلاجه ومواده، أو عن الحساسات، وسيجيب من بيانات \(building?.nameAr ?? buildingId) مع مصدر كل رقم.")
                .font(.subheadline).foregroundStyle(HadaqTheme.text)
            ForEach(suggestions, id: \.self) { s in
                Button { send(s) } label: {
                    Text(s).font(.subheadline).multilineTextAlignment(.leading)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(12)
                        .foregroundStyle(HadaqTheme.goldText)
                        .background(HadaqTheme.panel, in: RoundedRectangle(cornerRadius: 10))
                        .overlay(RoundedRectangle(cornerRadius: 10).stroke(HadaqTheme.line))
                        .environment(\.layoutDirection, AnswerText.isRightToLeft(s) ? .rightToLeft : .leftToRight)
                }
                .buttonStyle(.plain)
                .disabled(busy)
            }
        }
    }

    // MARK: Messages

    @ViewBuilder
    private func bubble(_ m: ChatMessage) -> some View {
        switch m.role {
        case .user:
            HStack {
                Spacer(minLength: 40)
                Text(m.text).font(.body).foregroundStyle(HadaqTheme.background)
                    .padding(.horizontal, 12).padding(.vertical, 8)
                    .background(HadaqTheme.gold, in: RoundedRectangle(cornerRadius: 14))
                    .textSelection(.enabled)
            }
        case .agent:
            VStack(alignment: .leading, spacing: 8) {
                AnswerView(text: m.text)
                if let r = m.response { meta(r) }
            }
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(HadaqTheme.panel, in: RoundedRectangle(cornerRadius: 14))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(HadaqTheme.line))
            .contextMenu { Button("نسخ الإجابة", systemImage: "doc.on.doc") { UIPasteboard.general.string = m.text } }
        case .error:
            VStack(alignment: .leading, spacing: 6) {
                Label(m.text, systemImage: "exclamationmark.triangle.fill").font(.caption).foregroundStyle(HadaqTheme.rose)
                if let q = m.retry {
                    Button { send(q) } label: { Label("إعادة المحاولة", systemImage: "arrow.clockwise").font(.caption.bold()) }
                        .buttonStyle(.bordered).tint(HadaqTheme.rose).disabled(busy)
                }
            }
        }
    }

    @ViewBuilder
    private func meta(_ r: AgentChatResponse) -> some View {
        if r.needsApproval == true {
            Label("بانتظار موافقة الخبير", systemImage: "person.badge.clock").font(.caption.bold()).foregroundStyle(HadaqTheme.warn)
        }
        if let numbers = r.unverifiedNumbers, !numbers.isEmpty {
            Label("أرقام لم يتحقق منها: " + numbers.joined(separator: "، "), systemImage: "questionmark.circle")
                .font(.caption2).foregroundStyle(HadaqTheme.warn)
        }
        if let ids = r.evidenceIds, !ids.isEmpty {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(ids, id: \.self) { id in
                        Button { openEvidence(id) } label: {
                            Text(id).font(.caption2.monospaced()).padding(.horizontal, 8).padding(.vertical, 4)
                                .foregroundStyle(HadaqTheme.goldText)
                                .overlay(Capsule().stroke(HadaqTheme.line))
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("المصدر \(id)")
                    }
                }
            }
            .environment(\.layoutDirection, .leftToRight)
        }
        if let calls = r.toolCalls, !calls.isEmpty {
            DisclosureGroup {
                ForEach(Array(calls.enumerated()), id: \.offset) { _, call in
                    Text(call.name).font(.caption2.monospaced()).foregroundStyle(HadaqTheme.soft)
                }
            } label: {
                Text("استخدم \(calls.count) أداة").font(.caption2).foregroundStyle(HadaqTheme.soft)
            }
            .tint(HadaqTheme.soft)
        }
    }

    // MARK: Input

    private var inputBar: some View {
        HStack(alignment: .bottom, spacing: 8) {
            TextField("اسأل عن الجدار أو التلف…", text: $input, axis: .vertical)
                .lineLimit(1...4)
                .focused($inputFocused)
                .padding(.horizontal, 12).padding(.vertical, 9)
                .background(HadaqTheme.background, in: RoundedRectangle(cornerRadius: 18))
                .overlay(RoundedRectangle(cornerRadius: 18).stroke(HadaqTheme.line))
                .foregroundStyle(HadaqTheme.text)
                .submitLabel(.send)
                .onSubmit { send(input) }
            Button { send(input) } label: {
                Image(systemName: "arrow.up.circle.fill").font(.system(size: 32))
                    .foregroundStyle(canSend ? HadaqTheme.gold : HadaqTheme.faint)
            }
            .disabled(!canSend)
            .accessibilityLabel("إرسال")
            if !messages.isEmpty {
                Menu {
                    Button("محادثة جديدة", systemImage: "square.and.pencil") { newChat() }
                } label: {
                    Image(systemName: "ellipsis.circle").font(.system(size: 26)).foregroundStyle(HadaqTheme.soft)
                }
                .accessibilityLabel("خيارات المحادثة")
            }
        }
        .padding(.horizontal, 12).padding(.vertical, 8)
        .background(HadaqTheme.panel)
        .overlay(alignment: .top) { HadaqTheme.line.frame(height: 1) }
    }

    private var canSend: Bool { !busy && !input.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    // MARK: Actions

    private static func newSession() -> String { "ios-" + UUID().uuidString.prefix(8).lowercased() }

    private func newChat() {
        messages = []
        sessionId = Self.newSession()
    }

    private func send(_ raw: String) {
        let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, !busy else { return }
        input = ""
        messages.removeAll { $0.role == .error && $0.retry == text }
        messages.append(ChatMessage(role: .user, text: text))
        busy = true
        slowAnswer = false
        let slowTimer = Task { @MainActor in
            try? await Task.sleep(for: .seconds(8))
            if !Task.isCancelled { slowAnswer = true }
        }
        Task { @MainActor in
            defer { busy = false; slowAnswer = false; slowTimer.cancel() }
            do {
                let request = try AppSettings.agents.chat(AgentChatRequest(message: text, buildingId: buildingId, sessionId: sessionId))
                let (data, response) = try await URLSession.shared.data(for: request)
                try HadaqAPI.check(data, response)
                let answer = try HadaqJSON.decoder.decode(AgentChatResponse.self, from: data)
                messages.append(ChatMessage(role: .agent, text: answer.answer, response: answer))
                healthFailed = false
            } catch {
                messages.append(ChatMessage(role: .error, text: "تعذر الوصول للمساعد: \(error.localizedDescription)", retry: text))
            }
        }
    }

    private func checkHealth() async {
        checkingHealth = true
        defer { checkingHealth = false }
        do {
            let (data, response) = try await URLSession.shared.data(for: try AppSettings.agents.health())
            try HadaqAPI.check(data, response)
            health = try HadaqJSON.decoder.decode(AgentHealth.self, from: data)
            healthFailed = false
        } catch {
            healthFailed = true
        }
    }

    private func openEvidence(_ id: String) {
        evidence = EvidenceItem(id: id)
        Task { @MainActor in
            do {
                // evidence lives with the API the agent read from
                let (data, response) = try await URLSession.shared.data(for: try AppSettings.evidenceAPI.get("/evidence/\(id)"))
                try HadaqAPI.check(data, response)
                let pretty = (try? JSONSerialization.jsonObject(with: data))
                    .flatMap { try? JSONSerialization.data(withJSONObject: $0, options: [.prettyPrinted, .sortedKeys]) }
                    .flatMap { String(data: $0, encoding: .utf8) }
                if evidence?.id == id { evidence?.body = pretty ?? String(decoding: data, as: UTF8.self) }
            } catch {
                if evidence?.id == id { evidence?.body = "تعذر فتح المصدر: \(error.localizedDescription)" }
            }
        }
    }

    private func evidenceSheet(_ item: EvidenceItem) -> some View {
        NavigationStack {
            ScrollView {
                if let body = item.body {
                    Text(body).font(.system(.caption, design: .monospaced)).foregroundStyle(HadaqTheme.text)
                        .textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding()
                        .environment(\.layoutDirection, .leftToRight)
                } else {
                    ProgressView().tint(HadaqTheme.goldText).padding(40)
                }
            }
            .background(HadaqTheme.background.ignoresSafeArea())
            .navigationTitle("المصدر \(item.id)")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("تم") { evidence = nil } } }
        }
        .presentationDetents([.medium, .large])
    }
}

/// An agent answer: paragraphs and bullet lists, **bold**, evidence ids in gold monospace (they are tappable as
/// chips under the answer). Laid out right to left for Arabic, left to right for English.
struct AnswerView: View {
    let text: String

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(Array(AnswerText.blocks(text).enumerated()), id: \.offset) { _, block in
                switch block {
                case let .paragraph(lines):
                    Text(attributed(lines.joined(separator: "\n")))
                case let .list(items):
                    VStack(alignment: .leading, spacing: 4) {
                        ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                            HStack(alignment: .firstTextBaseline, spacing: 6) {
                                Text("•").foregroundStyle(HadaqTheme.goldText)
                                Text(attributed(item))
                            }
                        }
                    }
                }
            }
        }
        .font(.subheadline)
        .foregroundStyle(HadaqTheme.text)
        .multilineTextAlignment(.leading)
        .textSelection(.enabled)
        .environment(\.layoutDirection, AnswerText.isRightToLeft(text) ? .rightToLeft : .leftToRight)
    }

    private func attributed(_ line: String) -> AttributedString {
        var out = AttributedString()
        for span in AnswerText.spans(line) {
            switch span {
            case let .text(t):
                out += AttributedString(t)
            case let .bold(t):
                var a = AttributedString(t)
                a.font = .subheadline.bold()
                a.foregroundColor = HadaqTheme.goldText
                out += a
            case let .evidence(id):
                var a = AttributedString(id)
                a.font = .caption.monospaced()
                a.foregroundColor = HadaqTheme.soft
                out += a
            }
        }
        return out
    }
}
