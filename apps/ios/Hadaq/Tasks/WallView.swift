import PhotosUI
import SwiftData
import SwiftUI

/// One wall: what to shoot, the camera, import from Photos, and the photos already taken of it.
struct WallView: View {
    let building: Building
    let wall: Wall

    @AppStorage(AppSettings.userKey) private var user = AppSettings.defaultUser
    @ObservedObject private var store = TaskStore.shared
    @Query(sort: \QueuedCapture.createdAt, order: .reverse) private var allItems: [QueuedCapture]
    @State private var segment = "full"
    @State private var resetView = 0
    @State private var show3DFull = false
    @State private var showCamera = false
    @State private var picked: PhotosPickerItem?
    @State private var imported: Shot?
    @State private var importing = false
    @State private var importError: String?

    private var task: SurveyTask? { store.task(buildingId: building.id, wallId: wall.id) }
    /// The photos this wall needs, in order (C1-C2, C3-C4, ... for W01).
    private var plan: WallShotPlan { store.shotPlan(buildingId: building.id, wallId: wall.id) }
    private var items: [QueuedCapture] { allItems.filter { $0.buildingId == building.id && $0.wallId == wall.id } }
    /// Shots with a photo on the phone (not refused by Spring) or already counted by the server.
    private var taken: Set<String> {
        Set(items.filter { $0.queueStatus != .rejected }.map(\.segment)).union(task?.doneShots ?? [])
    }
    private var nextShot: String? { plan.next(taken: taken) }

    var body: some View {
        List {
            Section {
                if plan.hasGrid && show3D {
                    ZStack(alignment: .topTrailing) {
                        // Fixed here (tap a group still works); drag and zoom live in the full-screen view.
                        Facade3DView(buildingId: building.id, wall: wall, plan: plan, taken: taken, current: nextShot,
                                     cameraControl: false) { shot in
                            segment = shot
                            showCamera = true
                        }
                        .frame(height: 260)
                        .clipShape(RoundedRectangle(cornerRadius: 10))
                        Button { show3DFull = true } label: {
                            Image(systemName: "arrow.up.left.and.arrow.down.right").padding(8)
                                .background(HadaqTheme.panel.opacity(0.85), in: Circle())
                        }
                        .buttonStyle(.plain)
                        .foregroundStyle(HadaqTheme.goldText)
                        .padding(8)
                        .accessibilityLabel("عرض ثلاثي الأبعاد بملء الشاشة")
                    }
                    .listRowInsets(EdgeInsets(top: 8, leading: 8, bottom: 4, trailing: 8))
                    Text("نموذج مولّد بالذكاء الاصطناعي في موقع تقريبي، للإرشاد فقط وليس مسحاً للمبنى")
                        .font(.caption2).foregroundStyle(HadaqTheme.muted)
                }
                if plan.hasGrid {
                    WallGrid(rows: wall.rows ?? 4, cols: wall.cols ?? 8, aspect: wallAspect, plan: plan,
                             taken: taken, current: nextShot) { shot in
                        segment = shot
                        showCamera = true
                    }
                    .padding(.vertical, 4)
                    if let next = nextShot {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("التالية: " + plan.titleAr(next, cols: wall.cols ?? 8))
                                .font(.subheadline.bold()).foregroundStyle(HadaqTheme.goldText)
                            if let place = placeText(next) {
                                Text(place).font(.caption).foregroundStyle(HadaqTheme.muted)
                            }
                        }
                    } else {
                        Label("صُوّرت كل اللقطات", systemImage: "checkmark.seal.fill").foregroundStyle(HadaqTheme.sage)
                    }
                } else {
                    ForEach(plan.shots, id: \.self) { shot in
                        let done = taken.contains(shot)
                        Label(shot, systemImage: done ? "checkmark.circle.fill" : "circle")
                            .foregroundStyle(done ? HadaqTheme.sage : HadaqTheme.rose)
                    }
                }
            } header: {
                Text("اللقطات بالترتيب")
            } footer: {
                if plan.hasGrid {
                    Text(plan.guided
                         ? "صوّر اللقطات بالترتيب من الطرف الأيسر. اضغط لقطة مصوّرة لإعادة تصويرها. الخادم ما زال يطلب لقطة كاملة (full) لهذا الجدار، فسيبقى ناقصاً عنده."
                         : "صوّر اللقطات بالترتيب من الطرف الأيسر. اضغط لقطة مصوّرة لإعادة تصويرها.")
                }
            }
            .hadaqPanel()

            Section {
                Button {
                    segment = nextShot ?? plan.shots.last ?? "full"
                    showCamera = true
                } label: {
                    Label(nextShot.map { "التقط " + plan.titleAr($0, cols: wall.cols ?? 8) } ?? "التقط صورة", systemImage: "camera.fill")
                        .font(.headline)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 8)
                }
                .buttonStyle(.borderedProminent)
                .tint(HadaqTheme.gold)
                PhotosPicker(selection: $picked, matching: .images) {
                    Label(importing ? "جاري الاستيراد..." : "استيراد من الصور", systemImage: "photo.on.rectangle")
                }
                .disabled(importing)
                if let importError { Text(importError).font(.caption).foregroundStyle(HadaqTheme.rose) }
            } footer: {
                Text("صوّر عمودياً على الواجهة، بإضاءة متساوية بلا ظل الظهيرة الحاد، ومع مقياس غير ملصق على الجدار إن أمكن.")
            }
            .hadaqPanel()

            if !items.isEmpty {
                Section("صور هذا الجدار") {
                    ForEach(items) { item in
                        NavigationLink { CaptureDetailView(item: item) } label: { QueueRow(item: item) }
                    }
                }
                .hadaqPanel()
            }
            Section("عن الجدار") {
                LabeledContent("المبنى", value: building.nameAr)
                LabeledContent("الجدار", value: wall.displayNameAr)
                if let w = wall.widthM, let h = wall.heightM {
                    LabeledContent("المقاس", value: String(format: "%.1f × %.1f م", w, h))
                }
                if wall.visitorRoute == true { LabeledContent("مسار الزوار", value: "نعم") }
                LabeledContent("الرمز", value: "\(building.id) · \(wall.id)")
            }
            .hadaqPanel()
        }
        .hadaqList()
        .navigationTitle(wall.displayNameAr)
        .onAppear { segment = nextShot ?? plan.shots.first ?? "full" }
        .fullScreenCover(isPresented: $showCamera) {
            CaptureView(buildingId: building.id, wallId: wall.id, wall: wall, plan: plan, taken: taken, segment: segment,
                        surveyId: store.surveyId(buildingId: building.id, wallId: wall.id), show3D: show3D)
        }
        .fullScreenCover(isPresented: $show3DFull) {
            ZStack(alignment: .top) {
                Facade3DView(buildingId: building.id, wall: wall, plan: plan, taken: taken, current: nextShot,
                             resetToken: resetView) { shot in
                    // close the 3D view, then open the camera on the tapped group
                    segment = shot
                    show3DFull = false
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { showCamera = true }
                }
                .ignoresSafeArea()
                VStack(spacing: 8) {
                    HStack {
                        Button { show3DFull = false } label: {
                            Image(systemName: "xmark").font(.headline).padding(10)
                                .background(HadaqTheme.panel.opacity(0.9), in: Circle())
                        }
                        .accessibilityLabel("إغلاق")
                        Spacer()
                        Button { resetView += 1 } label: {
                            Image(systemName: "arrow.counterclockwise").font(.headline).padding(10)
                                .background(HadaqTheme.panel.opacity(0.9), in: Circle())
                        }
                        .accessibilityLabel("إعادة العرض")
                    }
                    .foregroundStyle(HadaqTheme.goldText)
                    Text("اسحب للتدوير، قرّب بإصبعين، اضغط لقطة لتصويرها")
                        .font(.caption).foregroundStyle(HadaqTheme.text)
                        .padding(.horizontal, 10).padding(.vertical, 6)
                        .background(HadaqTheme.panel.opacity(0.85), in: Capsule())
                }
                .padding()
            }
            .background(HadaqTheme.background.ignoresSafeArea())
        }
        .sheet(item: $imported) { shot in CornersView(image: shot.image, meta: shot.meta, cols: wall.cols) }
        .onChange(of: picked) { _, item in
            guard let item else { return }
            Task { await importPhoto(item) }
        }
    }

    /// The 3D guide needs the building's model (only B01) and the zone grid lives on the main facade.
    private var show3D: Bool { (wall.mainFacade ?? false) && BuildingModel.isBundled(building.id) }

    private var wallAspect: Double {
        guard let w = wall.widthM, let h = wall.heightM, h > 0 else { return 4.5 }
        return w / h
    }

    /// "من 8.2 م إلى 16.4 م من الطرف الأيسر (C1)" for a column range, when the wall's width is known.
    private func placeText(_ shot: String) -> String? {
        guard let range = ColumnRange(segment: shot), let width = wall.widthM else { return nil }
        let m = range.metres(wallWidthM: width, cols: wall.cols ?? 8)
        return String(format: "%@ · من %.1f م إلى %.1f م من الطرف الأيسر، بكامل الارتفاع", range.segment, m.from, m.to)
    }

    /// S1 step 9: keep the EXIF date (and GPS when the photo has it), hide faces, then the corners screen.
    private func importPhoto(_ item: PhotosPickerItem) async {
        importing = true
        importError = nil
        defer { importing = false; picked = nil }
        guard let data = try? await item.loadTransferable(type: Data.self) else {
            importError = "تعذر قراءة الصورة"
            return
        }
        var meta = CaptureMeta(surveyId: store.surveyId(buildingId: building.id, wallId: wall.id),
                               buildingId: building.id, wallId: wall.id, segment: nextShot ?? segment,
                               surveyor: user, device: DeviceInfo.description, source: "import")
        let info = ImageImport.metadata(of: data)
        if let date = info.capturedAt { meta.capturedAt = date }
        meta.gps = info.gps
        guard let prepared = await ImageChecks.prepare(data: data) else {
            importError = "تعذر فتح الصورة"
            return
        }
        meta.facesHidden = prepared.facesHidden
        meta.imageWidthPx = prepared.widthPx
        meta.imageHeightPx = prepared.heightPx
        meta.quality = QualityRules.quality(tiltDeg: nil, steady: nil, exposure: nil,
                                            blurScore: prepared.blurScore, scaleRef: false)
        imported = Shot(image: prepared.image, meta: meta)
    }
}

/// A photo with its faces hidden and its meta, on its way to the corners screen.
struct Shot: Identifiable {
    let id = UUID()
    let image: UIImage
    let meta: CaptureMeta
    /// Where the corner handles start (normalised TL, TR, BR, BL); nil = the default inset rectangle.
    var start: [CGPoint]? = nil
}
