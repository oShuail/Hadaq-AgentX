import SwiftData
import SwiftUI

/// The surveyor's main page: today's progress with a button straight to the next shot, then each building as a
/// card (a still of the 3D facade, Arabic wall names, shots done), and a one-line check before leaving the site.
struct TaskListView: View {
    @ObservedObject private var store = TaskStore.shared
    @ObservedObject private var uploader = Uploader.shared
    @Query private var items: [QueuedCapture]
    @State private var continueTarget: ContinueTarget?

    /// One wall to shoot next, opened straight in the camera by "تابِع".
    struct ContinueTarget: Identifiable {
        let building: Building
        let wall: Wall
        let shot: String
        var id: String { "\(building.id)/\(wall.id)/\(shot)" }
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                progressCard
                ForEach(store.buildingsToSurvey) { entry in
                    BuildingCard(entry: entry, store: store, taken: { taken(entry.building.id, $0.id) },
                                 progress: { progress(entry.building.id, $0.id) },
                                 photo: { wall, shot in newestPhoto(entry.building.id, wall.id, shot) },
                                 shoot: { wall, shot in
                                     continueTarget = ContinueTarget(building: entry.building, wall: wall, shot: shot)
                                 })
                }
                leaveSiteLine
            }
            .padding(14)
        }
        .background(HadaqTheme.background.ignoresSafeArea())
        .safeAreaInset(edge: .top, spacing: 0) { HadaqHeader(title: "مهام اليوم", subtitle: subtitle, chips: chips) }
        .navigationTitle("المهام")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.hidden, for: .navigationBar) // the Hadaq header is the only title
        .refreshable { await store.refresh() }
        .fullScreenCover(item: $continueTarget) { target in
            CaptureView(buildingId: target.building.id, wallId: target.wall.id, wall: target.wall,
                        plan: store.shotPlan(buildingId: target.building.id, wallId: target.wall.id),
                        taken: taken(target.building.id, target.wall.id), segment: target.shot,
                        surveyId: store.surveyId(buildingId: target.building.id, wallId: target.wall.id),
                        show3D: (target.wall.mainFacade ?? false) && BuildingModel.isBundled(target.building.id))
        }
    }

    // MARK: Header

    /// "الطريف · قبل الأحد 12:00 م"
    private var subtitle: String {
        guard let due = store.currentSurvey?.due else { return "الطريف" }
        return "الطريف · قبل \(Self.dueFormatter.string(from: due))"
    }

    private static let dueFormatter: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "ar@numbers=latn")
        f.timeZone = HadaqJSON.riyadh
        f.dateFormat = "EEEE h:mm a"
        return f
    }()

    private var chips: [HadaqChip] {
        var list: [HadaqChip] = []
        if !uploader.online { list.append(HadaqChip(text: "بدون اتصال", systemImage: "wifi.slash")) }
        if !store.surveysFromServer { list.append(HadaqChip(text: "نسخة تجريبية", color: HadaqTheme.soft)) }
        return list
    }

    // MARK: Progress and "continue"

    private var allWalls: [(building: Building, wall: Wall)] {
        store.buildingsToSurvey.flatMap { entry in entry.walls.map { (entry.building, $0) } }
    }

    private var totals: (done: Int, all: Int) {
        allWalls.reduce((0, 0)) { sum, pair in
            let plan = store.shotPlan(buildingId: pair.building.id, wallId: pair.wall.id)
            return (sum.0 + plan.doneCount(taken: taken(pair.building.id, pair.wall.id)), sum.1 + plan.shots.count)
        }
    }

    /// The first wall, in survey order, that still misses a shot, and that shot.
    private var next: ContinueTarget? {
        for pair in allWalls {
            let plan = store.shotPlan(buildingId: pair.building.id, wallId: pair.wall.id)
            if let shot = plan.next(taken: taken(pair.building.id, pair.wall.id)) {
                return ContinueTarget(building: pair.building, wall: pair.wall, shot: shot)
            }
        }
        return nil
    }

    /// How many walls still miss at least one shot.
    private var wallsWithPendingShots: Int {
        allWalls.filter { pair in
            store.shotPlan(buildingId: pair.building.id, wallId: pair.wall.id)
                .next(taken: taken(pair.building.id, pair.wall.id)) != nil
        }.count
    }

    private var progressCard: some View {
        let t = totals
        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                Text("التقدّم").font(.headline).foregroundStyle(HadaqTheme.text)
                Spacer()
                Text("\(t.done) من \(t.all) لقطات").font(.subheadline.bold()).foregroundStyle(HadaqTheme.goldText)
            }
            if let title = store.currentSurvey?.title {
                // the server writes this name, so it is shown as it comes (often English) and labelled
                Text("المسح: \(title)").font(.caption2).foregroundStyle(HadaqTheme.soft).lineLimit(1)
            }
            SegmentBar(done: t.done, all: t.all)
            if next == nil, t.all > 0 {
                Label("كل اللقطات مصوّرة", systemImage: "checkmark.seal.fill").foregroundStyle(HadaqTheme.sage)
            } else if let next, wallsWithPendingShots > 1 {
                let plan = store.shotPlan(buildingId: next.building.id, wallId: next.wall.id)
                Button { continueTarget = next } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "camera.fill")
                        VStack(alignment: .leading, spacing: 2) {
                            Text("تابِع: " + plan.titleAr(next.shot, cols: next.wall.cols ?? 8)).font(.subheadline.bold())
                            Text("\(next.building.nameAr) · \(next.wall.displayNameAr)").font(.caption)
                        }
                        Spacer(minLength: 0)
                        Image(systemName: "chevron.left").font(.caption.bold())
                    }
                    .foregroundStyle(HadaqTheme.background)
                    .padding(12)
                    .frame(maxWidth: .infinity)
                    .background(HadaqTheme.gold, in: RoundedRectangle(cornerRadius: 10))
                }
                .buttonStyle(.plain)
            }
        }
        .padding(14)
        .background(HadaqTheme.panel, in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(HadaqTheme.line))
    }

    /// "Did I shoot everything before I leave?" as one calm line.
    private var leaveSiteLine: some View {
        let missing = totals.all - totals.done
        return Label(missing == 0 ? "قبل المغادرة: كل اللقطات مصوّرة" : "قبل المغادرة: باقي \(missing) لقطات",
                     systemImage: missing == 0 ? "checkmark.circle" : "exclamationmark.circle")
            .font(.caption)
            .foregroundStyle(missing == 0 ? HadaqTheme.sage : HadaqTheme.soft)
            .padding(.top, 4)
    }

    // MARK: Data

    private func local(_ buildingId: String, _ wallId: String) -> [QueuedCapture] {
        items.filter { $0.buildingId == buildingId && $0.wallId == wallId }
    }

    /// Shots with a photo on the phone (not refused by Spring) or already counted by the server.
    private func taken(_ buildingId: String, _ wallId: String) -> Set<String> {
        Set(local(buildingId, wallId).filter { $0.queueStatus != .rejected }.map(\.segment))
            .union(store.task(buildingId: buildingId, wallId: wallId)?.doneShots ?? [])
    }

    /// The newest photo on the phone for one shot, for the row's thumbnail (a refused one still shows: it is
    /// what the camera saw, and the row stays open for a retake).
    private func newestPhoto(_ buildingId: String, _ wallId: String, _ shot: String) -> QueuedCapture? {
        local(buildingId, wallId).filter { $0.segment == shot }.max { $0.createdAt < $1.createdAt }
    }

    private func progress(_ buildingId: String, _ wallId: String) -> WallProgress {
        let task = store.task(buildingId: buildingId, wallId: wallId)
        return WallProgress.of(required: store.shotPlan(buildingId: buildingId, wallId: wallId).shots,
                               serverDone: task?.doneShots ?? [],
                               local: local(buildingId, wallId).map { (segment: $0.segment, status: $0.queueStatus) })
    }
}

/// One building: the 3D still of its main facade (when there is a model), its name, and a row per wall.
struct BuildingCard: View {
    let entry: BuildingEntry
    let store: TaskStore
    let taken: (Wall) -> Set<String>
    let progress: (Wall) -> WallProgress
    /// The newest photo on the phone for one shot of one wall, for its thumbnail.
    let photo: (Wall, String) -> QueuedCapture?
    /// Open the camera on this shot of this wall.
    let shoot: (Wall, String) -> Void

    private var facadeWall: Wall? {
        guard BuildingModel.isBundled(entry.building.id) else { return nil }
        return entry.walls.first { $0.mainFacade == true }
    }

    /// "C1-C2 · من 0.0 م إلى 8.2 م"; just the code when the wall has no measured width.
    private func shotDetail(_ shot: String, wall: Wall) -> String {
        guard let range = ColumnRange(segment: shot) else { return shot }
        guard let width = wall.widthM else { return range.segment }
        let m = range.metres(wallWidthM: width, cols: wall.cols ?? 8)
        return String(format: "%@ · من %.1f م إلى %.1f م", range.segment, m.from, m.to)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let wall = facadeWall {
                let plan = store.shotPlan(buildingId: entry.building.id, wallId: wall.id)
                NavigationLink { WallView(building: entry.building, wall: wall) } label: {
                    ZStack(alignment: .bottomLeading) {
                        FacadeSnapshot(buildingId: entry.building.id, wall: wall, plan: plan,
                                       taken: taken(wall), current: plan.next(taken: taken(wall)))
                            .frame(height: 164)
                            .frame(maxWidth: .infinity)
                        // the picture melts into the panel, so there is no hard line across the card
                        LinearGradient(colors: [.clear, HadaqTheme.panel.opacity(0.75), HadaqTheme.panel],
                                       startPoint: .top, endPoint: .bottom)
                            .frame(height: 86)
                            .frame(maxHeight: .infinity, alignment: .bottom)
                            .allowsHitTesting(false)
                        Text(entry.building.nameAr)
                            .font(.title3.bold()).foregroundStyle(HadaqTheme.text)
                            .padding(.horizontal, 14).padding(.bottom, 8)
                    }
                    .frame(height: 164)
                    .clipped()
                }
                .buttonStyle(.plain)
            }
            VStack(alignment: .leading, spacing: 0) {
                if facadeWall == nil {
                    Text(entry.building.nameAr).font(.title3.bold()).foregroundStyle(HadaqTheme.text)
                        .padding(.bottom, 4)
                }
                ForEach(Array(entry.walls.enumerated()), id: \.element.id) { index, wall in
                    if index > 0 || facadeWall == nil { Divider().overlay(HadaqTheme.faint) }
                    let plan = store.shotPlan(buildingId: entry.building.id, wallId: wall.id)
                    NavigationLink { WallView(building: entry.building, wall: wall) } label: {
                        WallRow(building: entry.building, wall: wall, plan: plan,
                                taken: taken(wall), progress: progress(wall))
                    }
                    .buttonStyle(.plain)
                    if plan.hasGrid {
                        VStack(spacing: 6) {
                            ForEach(plan.shots, id: \.self) { shot in
                                ShotRow(number: plan.position(of: shot) ?? 1,
                                        title: WallShotPlan.placeAr(shot, cols: wall.cols ?? 8) ?? shot,
                                        detail: shotDetail(shot, wall: wall),
                                        done: taken(wall).contains(shot),
                                        isNext: plan.next(taken: taken(wall)) == shot,
                                        allowed: plan.isAllowed(shot, taken: taken(wall)),
                                        photo: photo(wall, shot)) { shoot(wall, shot) }
                            }
                        }
                        .padding(.bottom, 10)
                    }
                }
            }
            .padding(.horizontal, 14)
            .padding(.top, facadeWall == nil ? 14 : 2)
            .padding(.bottom, 6)
        }
        .background(HadaqTheme.panel)
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(HadaqTheme.line))
    }
}

/// "الواجهة الغربية الرئيسية", its size and visitor route, shots done, and the codes in small grey.
struct WallRow: View {
    let building: Building
    let wall: Wall
    let plan: WallShotPlan
    let taken: Set<String>
    let progress: WallProgress

    var body: some View {
        HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 3) {
                Text(wall.displayNameAr).font(.body.bold()).foregroundStyle(HadaqTheme.text)
                if !details.isEmpty {
                    Text(details).font(.caption).foregroundStyle(HadaqTheme.soft)
                }
                Text("\(building.id) · \(wall.id)").font(.caption2).foregroundStyle(HadaqTheme.soft.opacity(0.7))
                    .environment(\.layoutDirection, .leftToRight)
            }
            Spacer(minLength: 8)
            Text(status.text).font(.caption2.bold()).foregroundStyle(status.color)
                .lineLimit(1).fixedSize(horizontal: true, vertical: false)
                .padding(.horizontal, 8).padding(.vertical, 4)
                .background(status.color.opacity(0.15), in: Capsule())
            Image(systemName: "chevron.left").font(.caption).foregroundStyle(HadaqTheme.soft)
        }
        .padding(.vertical, 10)
        .contentShape(Rectangle())
    }

    /// "32.8 × 7.2 م · على مسار الزوار"
    private var details: String {
        var parts: [String] = []
        if let w = wall.widthM, let h = wall.heightM { parts.append(String(format: "%.1f × %.1f م", w, h)) }
        if wall.visitorRoute == true { parts.append("على مسار الزوار") }
        return parts.joined(separator: " · ")
    }

    private var status: (text: String, color: Color) {
        let done = plan.doneCount(taken: taken)
        switch progress {
        case .notStarted: return ("لم يبدأ", HadaqTheme.soft)
        case .partial: return ("\(done) من \(plan.shots.count)", HadaqTheme.goldText)
        case .captured: return ("بانتظار الرفع", HadaqTheme.goldText)
        case .synced: return ("مكتمل", HadaqTheme.sage)
        }
    }
}

/// One shot of a wall on the main page: its number, where it is on the wall, and its photo once taken.
/// Done and the next one can be opened; the ones after it wait, so the order holds (WallShotPlan.isAllowed).
struct ShotRow: View {
    let number: Int
    let title: String
    let detail: String
    let done: Bool
    let isNext: Bool
    let allowed: Bool
    let photo: QueuedCapture?
    let shoot: () -> Void

    var body: some View {
        Button(action: shoot) {
            HStack(spacing: 10) {
                ZStack {
                    if let photo {
                        Thumbnail(url: photo.imageURL)
                    } else {
                        Text("\(number)").font(.caption.bold()).foregroundStyle(isNext ? HadaqTheme.background : HadaqTheme.soft)
                    }
                }
                .frame(width: 44, height: 44)
                .background(isNext && photo == nil ? HadaqTheme.gold : HadaqTheme.background)
                .clipShape(RoundedRectangle(cornerRadius: 8))
                .overlay(RoundedRectangle(cornerRadius: 8).stroke(border, style: StrokeStyle(lineWidth: isNext ? 1.5 : 1, dash: isNext && photo == nil ? [4, 3] : [])))

                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(.subheadline.bold()).foregroundStyle(HadaqTheme.text)
                    Text(detail).font(.caption2).foregroundStyle(HadaqTheme.soft)
                        .environment(\.layoutDirection, .leftToRight)
                        .frame(maxWidth: .infinity, alignment: .trailing)
                }
                Spacer(minLength: 6)
                if done {
                    Image(systemName: "checkmark.circle.fill").foregroundStyle(HadaqTheme.sage)
                } else if isNext {
                    Image(systemName: "camera.fill").foregroundStyle(HadaqTheme.gold)
                } else {
                    Image(systemName: "lock").font(.caption).foregroundStyle(HadaqTheme.soft.opacity(0.6))
                }
            }
            .padding(8)
            .background(isNext ? HadaqTheme.gold.opacity(0.10) : Color.clear, in: RoundedRectangle(cornerRadius: 10))
            .overlay(RoundedRectangle(cornerRadius: 10).stroke(isNext ? HadaqTheme.gold : HadaqTheme.faint, lineWidth: isNext ? 1.5 : 1))
            .opacity(allowed ? 1 : 0.5)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(!allowed)
        .accessibilityLabel("اللقطة \(number)، \(title)")
        .accessibilityValue(done ? "مصوّرة" : (isNext ? "التالية" : "تنتظر دورها"))
    }

    private var border: Color {
        if done { return HadaqTheme.sage }
        return isNext ? HadaqTheme.gold : HadaqTheme.faint
    }
}

/// Shots as segments: done (sage), the rest (faint).
struct SegmentBar: View {
    let done: Int
    let all: Int

    var body: some View {
        HStack(spacing: 4) {
            ForEach(0..<all, id: \.self) { i in
                Capsule().fill(i < done ? HadaqTheme.sage : (i == done ? HadaqTheme.gold : HadaqTheme.faint))
                    .frame(height: 6)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(done) من \(all) لقطات")
    }
}
