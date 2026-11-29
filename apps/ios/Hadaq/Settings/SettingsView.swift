import SwiftData
import SwiftUI

struct SettingsView: View {
    @AppStorage(AppSettings.serverURLKey) private var serverURL = AppSettings.defaultServerURL
    @AppStorage(AppSettings.userKey) private var user = AppSettings.defaultUser
    @AppStorage(AppSettings.agentsURLKey) private var agentsURL = ""
    @State private var agentHealth: String?
    @State private var agentOK = false
    @State private var checkingAgent = false
    @Query private var items: [QueuedCapture]
    @State private var health: String?
    @State private var healthOK = false
    @State private var checking = false
    @State private var confirmReset = false

    var body: some View {
        Form {
            Section {
                TextField("http://192.168.43.10:8080", text: $serverURL)
                    .keyboardType(.URL)
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
                    .environment(\.layoutDirection, .leftToRight)
                Button { Task { await check() } } label: {
                    Label(checking ? "جاري الفحص…" : "فحص الاتصال", systemImage: "antenna.radiowaves.left.and.right")
                }
                .disabled(checking)
                if let health {
                    Label(health, systemImage: healthOK ? "checkmark.circle.fill" : "xmark.octagon.fill")
                        .font(.caption).foregroundStyle(healthOK ? HadaqTheme.sage : HadaqTheme.rose)
                }
            } header: {
                Text("عنوان الخادم")
            } footer: {
                Text("عنوان اللابتوب على نفس نقطة الاتصال الشخصية، مثل http://192.168.43.10:8080. افتح http://<ip>:8080/health في سفاري أولاً.")
            }
            .hadaqPanel()

            Section {
                TextField(AppSettings.hostedAgentsURL, text: $agentsURL)
                    .keyboardType(.URL)
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
                    .environment(\.layoutDirection, .leftToRight)
                Button { Task { await checkAgent() } } label: {
                    Label(checkingAgent ? "جاري الفحص…" : "فحص المساعد", systemImage: "bubble.left.and.text.bubble.right")
                }
                .disabled(checkingAgent)
                if let agentHealth {
                    Label(agentHealth, systemImage: agentOK ? "checkmark.circle.fill" : "xmark.octagon.fill")
                        .font(.caption).foregroundStyle(agentOK ? HadaqTheme.sage : HadaqTheme.rose)
                }
            } header: {
                Text("عنوان المساعد")
            } footer: {
                Text("فارغ = مساعد الموقع (نفس مساعد hadaq.vercel.app، وقد يحتاج دقيقة ليستيقظ). في الموقع الميداني ضع عنوان اللابتوب على المنفذ 8100 بعد make agents، مثل \(AgentAPI.defaultURL(fromServer: serverURL)).")
            }
            .hadaqPanel()

            Section("المستخدم") {
                Picker("المستخدم", selection: $user) {
                    ForEach(AppSettings.roles, id: \.id) { role in Text(role.nameAr).tag(role.id) }
                }
            }
            .hadaqPanel()

            Section {
                Button("إعادة ضبط الصور (\(items.count))", role: .destructive) { confirmReset = true }
            } footer: {
                Text("يحذف كل الصور من قائمة الهاتف وملفاتها، للعرض التجريبي. لا يحذف شيئاً من الخادم.")
            }
            .hadaqPanel()
        }
        .hadaqList()
        .safeAreaInset(edge: .top, spacing: 0) { HadaqHeader(title: "الإعدادات", subtitle: "CONNECTION · SURVEYOR") }
        .navigationTitle("الإعدادات")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.hidden, for: .navigationBar) // the Hadaq header is the only title
        .onChange(of: serverURL) { _, _ in health = nil; agentHealth = nil }
        .onChange(of: agentsURL) { _, _ in agentHealth = nil }
        .confirmationDialog("حذف كل الصور من الهاتف؟", isPresented: $confirmReset, titleVisibility: .visible) {
            Button("حذف \(items.count) صورة", role: .destructive) { CaptureStore.shared.reset() }
        } message: {
            if unsent > 0 {
                Text("\(unsent) صورة لم تصل إلى الخادم بعد وستُفقد نهائياً.")
            } else {
                Text("كل الصور وصلت إلى الخادم، ولن يُحذف منه شيء.")
            }
        }
    }

    private func checkAgent() async {
        checkingAgent = true
        defer { checkingAgent = false }
        do {
            let (data, response) = try await URLSession.shared.data(for: try AppSettings.agents.health())
            try HadaqAPI.check(data, response)
            let health = try HadaqJSON.decoder.decode(AgentHealth.self, from: data)
            agentHealth = health.llm == "mock" ? "متصل (وضع تجريبي بدون نموذج لغوي)" : "متصل"
            agentOK = true
        } catch {
            agentHealth = "غير متصل: \(error.localizedDescription)"
            agentOK = false
        }
    }

    /// Photos Spring has not stored yet (no capture id): a reset loses them for good.
    private var unsent: Int { items.filter { $0.captureId == nil }.count }

    private func check() async {
        checking = true
        defer { checking = false }
        do {
            let (data, response) = try await URLSession.shared.data(for: try AppSettings.api.health())
            try HadaqAPI.check(data, response)
            health = "متصل بالخادم"
            healthOK = true
            await TaskStore.shared.refresh()
            await Uploader.shared.drain(force: true)
        } catch {
            health = "غير متصل: \(error.localizedDescription)"
            healthOK = false
        }
    }
}
