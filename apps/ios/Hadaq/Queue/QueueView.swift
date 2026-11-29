import SwiftData
import SwiftUI

/// The photos on the phone: offline banner, status per item, findings count and the urgent badge.
struct QueueView: View {
    @Query(sort: \QueuedCapture.createdAt, order: .reverse) private var items: [QueuedCapture]
    @ObservedObject private var uploader = Uploader.shared

    var body: some View {
        List {
            if !uploader.online {
                Label("بدون اتصال: الصور محفوظة وسترفع تلقائياً", systemImage: "wifi.slash")
                    .foregroundStyle(HadaqTheme.goldText).hadaqPanel()
            }
            if items.isEmpty {
                ContentUnavailableView("لا توجد صور", systemImage: "camera",
                                       description: Text("صوّر جداراً من تبويب المهام"))
                    .hadaqPanel()
            }
            ForEach(items) { item in
                NavigationLink { CaptureDetailView(item: item) } label: { QueueRow(item: item) }
                    .hadaqPanel()
            }
            .onDelete { offsets in offsets.map { items[$0] }.forEach { CaptureStore.shared.delete($0) } }
            if let last = uploader.lastSync {
                Text("آخر مزامنة \(last.formatted(date: .omitted, time: .standard))")
                    .font(.caption2).foregroundStyle(HadaqTheme.muted).hadaqPanel()
            }
        }
        .hadaqList()
        .safeAreaInset(edge: .top, spacing: 0) { HadaqHeader(title: "الصور", subtitle: "محفوظة على الهاتف · تُرفع عند الاتصال") }
        .navigationTitle("الصور")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.hidden, for: .navigationBar) // the Hadaq header is the only title
        .refreshable {
            await Uploader.shared.drain(force: true)
            await TaskStore.shared.refresh()
        }
    }
}

struct QueueRow: View {
    let item: QueuedCapture

    var body: some View {
        HStack(spacing: 12) {
            Thumbnail(url: item.imageURL).frame(width: 56, height: 56).clipShape(RoundedRectangle(cornerRadius: 8))
                .overlay(RoundedRectangle(cornerRadius: 8).stroke(HadaqTheme.line))
            VStack(alignment: .leading, spacing: 2) {
                Text(item.placeNameAr).bold().foregroundStyle(HadaqTheme.text).lineLimit(1)
                Text(item.shotNameAr).font(.caption).foregroundStyle(HadaqTheme.soft).lineLimit(1)
                Text(item.queueStatus.labelAr).font(.caption.bold()).foregroundStyle(color)
                if let error = item.lastError {
                    // A refusal or a failed analysis needs the surveyor; a network wait does not.
                    Text(error).font(.caption2).lineLimit(2)
                        .foregroundStyle(item.queueStatus == .failed || item.queueStatus == .rejected ? HadaqTheme.rose : HadaqTheme.soft)
                }
            }
            Spacer(minLength: 8)
            if item.urgent {
                Text("عاجل").font(.caption2.bold()).padding(.horizontal, 8).padding(.vertical, 4)
                    .background(HadaqTheme.rose).foregroundStyle(HadaqTheme.background).clipShape(Capsule())
            }
            if item.queueStatus == .analyzed {
                Text("\(item.findingsCount) تلف").font(.caption2.bold())
                    .padding(.horizontal, 8).padding(.vertical, 4)
                    .foregroundStyle(HadaqTheme.sage)
                    .background(HadaqTheme.sage.opacity(0.15), in: Capsule())
            }
            if item.queueStatus == .uploading || item.queueStatus.needsPolling {
                ProgressView()
            }
            if item.queueStatus == .failed || item.queueStatus == .rejected {
                Button { Task { await Uploader.shared.retry(item) } } label: {
                    Label("إعادة", systemImage: "arrow.clockwise").font(.caption.bold())
                }
                .buttonStyle(.bordered)
                .tint(HadaqTheme.rose)
            }
        }
    }

    private var color: Color {
        switch item.queueStatus {
        case .analyzed: return HadaqTheme.sage
        case .failed, .rejected: return HadaqTheme.rose
        case .queued: return HadaqTheme.goldText
        default: return HadaqTheme.soft
        }
    }
}

/// Small image from disk, decoded off the main thread.
struct Thumbnail: View {
    let url: URL
    @State private var image: UIImage?

    var body: some View {
        ZStack {
            HadaqTheme.faint
            if let image { Image(uiImage: image).resizable().scaledToFill() }
        }
        .task(id: url) {
            image = await Task.detached(priority: .utility) { () -> UIImage? in
                guard let data = try? Data(contentsOf: url), let full = UIImage(data: data) else { return nil }
                return full.preparingThumbnail(of: CGSize(width: 160, height: 160))
            }.value
        }
    }
}

extension QueuedCapture {
    /// "قصر سلوى · الواجهة الغربية الرئيسية" (codes only when the registry does not know the wall).
    @MainActor var placeNameAr: String {
        let registry = TaskStore.shared.registry
        let building = registry?.building(buildingId)?.nameAr ?? buildingId
        let wall = registry?.wall(buildingId, wallId)?.displayNameAr ?? wallId
        return "\(building) · \(wall)"
    }

    /// "اللقطة 2 من 4 · وسط يسار الجدار", or the raw segment for a shot outside the wall's plan.
    @MainActor var shotNameAr: String {
        let plan = TaskStore.shared.shotPlan(buildingId: buildingId, wallId: wallId)
        guard plan.shots.contains(segment) else { return segment }
        let cols = TaskStore.shared.registry?.wall(buildingId, wallId)?.cols ?? 8
        return plan.titleAr(segment, cols: cols)
    }
}

/// The photo exactly as stored (faces already hidden), a readable summary, and the meta JSON that is sent with
/// it folded under "تفاصيل تقنية".
struct CaptureDetailView: View {
    let item: QueuedCapture
    @State private var image: UIImage?

    private static let timeFormatter: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "ar@numbers=latn")
        f.timeZone = HadaqJSON.riyadh
        f.dateFormat = "EEEE d MMMM، h:mm a"
        return f
    }()

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if let image {
                    Image(uiImage: image).resizable().scaledToFit().clipShape(RoundedRectangle(cornerRadius: 10))
                        .accessibilityLabel("الصورة المحفوظة، الوجوه مخفية")
                }
                VStack(alignment: .leading, spacing: 10) {
                    Text(item.placeNameAr).font(.headline).foregroundStyle(HadaqTheme.text)
                    Text(item.shotNameAr).font(.subheadline).foregroundStyle(HadaqTheme.goldText)
                    Divider().overlay(HadaqTheme.faint)
                    row("الحالة", item.queueStatus.labelAr)
                    if let meta = item.meta {
                        row("وقت التصوير", Self.timeFormatter.string(from: meta.capturedAt))
                        row("المصدر", meta.source == "import" ? "من ألبوم الصور" : "الكاميرا")
                        row("الوجوه المخفية", meta.facesHidden.map { String($0) } ?? "لم تُفحص على الهاتف (يفحصها الخادم)")
                        row("ملاحظات الجودة", meta.quality.warnings.isEmpty ? "لا توجد"
                            : meta.quality.warnings.map(QualityText.arabic).joined(separator: "، "))
                        row("الزوايا", meta.cornersPx == nil ? "كامل الصورة" : "محددة")
                    }
                    if item.queueStatus == .analyzed {
                        row("التلف المكتشف", "\(item.findingsCount)" + (item.urgent ? " · عاجل" : ""))
                    }
                    row("محاولات الرفع", "\(item.attempts)")
                    if let error = item.lastError {
                        Label(error, systemImage: "exclamationmark.triangle.fill").font(.caption)
                            .foregroundStyle(item.queueStatus == .failed || item.queueStatus == .rejected ? HadaqTheme.rose : HadaqTheme.soft)
                    }
                }
                .padding(14)
                .background(HadaqTheme.panel, in: RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(HadaqTheme.line))

                DisclosureGroup {
                    VStack(alignment: .leading, spacing: 6) {
                        if let id = item.captureId { Text("capture_id: \(id)").font(.caption2.monospaced()) }
                        Text("client_uuid: \(item.clientUuid)").font(.caption2.monospaced())
                        Text(prettyMeta).font(.system(.caption2, design: .monospaced)).textSelection(.enabled)
                    }
                    .foregroundStyle(HadaqTheme.soft)
                    .environment(\.layoutDirection, .leftToRight)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.top, 6)
                } label: {
                    Text("تفاصيل تقنية (المرسلة إلى الخادم)").font(.subheadline).foregroundStyle(HadaqTheme.text)
                }
                .tint(HadaqTheme.goldText)
            }
            .padding()
        }
        .background(HadaqTheme.background.ignoresSafeArea())
        .navigationTitle("الصورة")
        .navigationBarTitleDisplayMode(.inline)
        .task { image = UIImage(contentsOfFile: item.imageURL.path) }
    }

    private func row(_ label: String, _ value: String) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Text(label).font(.caption).foregroundStyle(HadaqTheme.soft)
            Spacer(minLength: 12)
            Text(value).font(.caption.bold()).foregroundStyle(HadaqTheme.text).multilineTextAlignment(.trailing)
        }
    }

    private var prettyMeta: String {
        guard let object = try? JSONSerialization.jsonObject(with: item.metaJSON),
              let data = try? JSONSerialization.data(withJSONObject: object, options: [.prettyPrinted, .sortedKeys]) else {
            return String(data: item.metaJSON, encoding: .utf8) ?? ""
        }
        return String(data: data, encoding: .utf8) ?? ""
    }
}
