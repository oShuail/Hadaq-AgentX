import Foundation

/// The two settings the task names, kept in UserDefaults so @AppStorage and the uploader read the same values.
enum AppSettings {
    static let serverURLKey = "serverURL"
    static let userKey = "user"

    /// The laptop on the personal hotspot. Change it in Settings on the day (Windows: `ipconfig`, Mac: `ipconfig getifaddr en0`).
    static let defaultServerURL = "http://192.168.43.10:8080"
    static let defaultUser = "surveyor"

    static var serverURL: String { UserDefaults.standard.string(forKey: serverURLKey) ?? defaultServerURL }
    static var user: String { UserDefaults.standard.string(forKey: userKey) ?? defaultUser }

    static var api: HadaqAPI { HadaqAPI(serverURL: serverURL, user: user) }

    /// The agents service. Empty = the agent the website uses: the hosted demo backend on Railway (the API with
    /// /agents/chat on one port, infra/render/; Vercel's VITE_AGENTS_URL, HANDOVER "Railway"). On site, set the
    /// laptop: http://<ip>:8100.
    static let agentsURLKey = "agentsURL"
    static let hostedAgentsURL = "https://hadaq-api-production.up.railway.app"
    static var agentsURL: String {
        let saved = UserDefaults.standard.string(forKey: agentsURLKey)?.trimmingCharacters(in: .whitespaces) ?? ""
        return saved.isEmpty ? hostedAgentsURL : saved
    }

    /// Where an evidence id opens: the hosted backend serves the API too; a local agents service (port 8100) does
    /// not, so its evidence comes from the laptop's Spring.
    static var evidenceAPI: HadaqAPI {
        let agents = agentsURL
        if URLComponents(string: agents)?.port == 8100 { return api }
        return HadaqAPI(serverURL: agents, user: user)
    }
    static var agents: AgentAPI { AgentAPI(agentsURL: agentsURL) }

    static let roles: [(id: String, nameAr: String)] = [
        ("surveyor", "المساح الميداني"),
        ("conservator", "مهندس الترميم"),
        ("site_manager", "مدير الموقع"),
    ]
}
