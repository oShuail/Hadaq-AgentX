import SwiftUI

/// The camera screen: live chips for level, steady, light and the scale reference toggle.
/// Warnings never block the shot; they go into quality.warnings.
struct CaptureView: View {
    let buildingId: String
    let wallId: String
    let wall: Wall
    let plan: WallShotPlan
    let surveyId: String?

    /// The group being shot now. After each save it moves on to the next group in order.
    @State private var segment: String
    /// Shots with a photo, including the ones saved on this screen.
    @State private var taken: Set<String>

    /// Show the current group on the 3D building (B01) instead of the flat grid.
    let show3D: Bool

    init(buildingId: String, wallId: String, wall: Wall, plan: WallShotPlan, taken: Set<String>, segment: String,
         surveyId: String?, show3D: Bool = false) {
        self.show3D = show3D
        self.buildingId = buildingId
        self.wallId = wallId
        self.wall = wall
        self.plan = plan
        self.surveyId = surveyId
        _segment = State(initialValue: segment)
        _taken = State(initialValue: taken)
    }

    @AppStorage(AppSettings.userKey) private var user = AppSettings.defaultUser
    @Environment(\.dismiss) private var dismiss
    @StateObject private var camera = Camera()
    @StateObject private var level = LevelMonitor()
    @StateObject private var location = LocationMonitor()
    @State private var scaleRef = false
    @State private var shot: Shot?
    @State private var processing = false
    @State private var error: String?
    @State private var savedCount = 0
    /// "حُفظت اللقطة 1 ✓" for two seconds after a save.
    @State private var toast: String?

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            if camera.authorized == false {
                VStack(spacing: 12) {
                    Text("لا يوجد إذن للكاميرا").font(.headline).foregroundStyle(.white)
                    Text("اسمح بالكاميرا من الإعدادات، أو استخدم «استيراد من الصور».").foregroundStyle(.white.opacity(0.8))
                    Button("فتح الإعدادات") {
                        if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
                    }
                }.padding()
            } else {
                CameraPreview(session: camera.session).ignoresSafeArea()
                if let range = currentRange { FrameGuide(aspect: groupAspect(range), label: "ضع اللقطة \(plan.position(of: segment) ?? 1) كاملة داخل الإطار") }
            }

            VStack {
                HStack {
                    Button { dismiss() } label: {
                        Image(systemName: "xmark").font(.title2.bold()).padding(10).background(.black.opacity(0.5)).clipShape(Circle())
                    }
                    .accessibilityLabel("إغلاق الكاميرا")
                    Spacer()
                    Text(wall.displayNameAr).font(.caption.bold()).padding(8)
                        .background(HadaqTheme.panel.opacity(0.92)).clipShape(Capsule())
                    if savedCount > 0 {
                        Text("حُفظت \(savedCount)").font(.caption.bold()).padding(8).background(HadaqTheme.sage).clipShape(Capsule())
                    }
                }
                .foregroundStyle(.white)
                .padding()

                if plan.hasGrid { groupBanner }

                if let toast {
                    Label(toast, systemImage: "checkmark.circle.fill")
                        .font(.subheadline.bold())
                        .padding(.horizontal, 14).padding(.vertical, 8)
                        .background(HadaqTheme.sage, in: Capsule())
                        .foregroundStyle(.white)
                        .padding(.top, 8)
                        .transition(.move(edge: .top).combined(with: .opacity))
                }

                Spacer()

                if let error { Text(error).font(.caption).padding(8).background(.red.opacity(0.85)).foregroundStyle(.white).clipShape(Capsule()) }

                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                    chip(level.available ? (level.ok ? "مستوي \(Int(level.tiltDeg.rounded()))°" : "مائل \(Int(level.tiltDeg.rounded()))°")
                                         : "جاري قراءة الميل", ok: level.ok)
                    chip(level.steady ? "ثابت" : "يتحرك", ok: level.steady)
                    chip(lightLabel, ok: camera.exposure == "ok")
                    Toggle(isOn: $scaleRef) { Text("مقياس").font(.caption.bold()) }
                        .toggleStyle(.button)
                        .tint(scaleRef ? HadaqTheme.sage : HadaqTheme.gold)
                }
                .foregroundStyle(.white)
                .padding(10)
                .frame(maxWidth: 360)
                .background(HadaqTheme.panel.opacity(0.92), in: RoundedRectangle(cornerRadius: 14))

                Button(action: shoot) {
                    ZStack {
                        Circle().stroke(HadaqTheme.goldText, lineWidth: 4).frame(width: 80, height: 80)
                        Circle().fill(level.ok ? Color.white : HadaqTheme.gold).frame(width: 66, height: 66)
                        if processing || camera.busy { ProgressView().tint(.black) }
                    }
                }
                .disabled(processing || camera.busy || camera.authorized != true)
                .accessibilityLabel("التقاط الصورة")
                .padding(.vertical, 24)
            }
        }
        .onAppear {
            camera.start()
            level.start()
            location.start()
        }
        .onDisappear {
            camera.stop()
            level.stop()
            location.stop()
        }
        .sheet(item: $shot) { s in
            CornersView(image: s.image, meta: s.meta, cols: wall.cols, start: s.start) {
                savedCount += 1
                taken.insert(s.meta.segment)
                UINotificationFeedbackGenerator().notificationOccurred(.success)
                let saved = "حُفظت اللقطة \(plan.position(of: s.meta.segment) ?? savedCount)"
                withAnimation { toast = saved }
                Task { @MainActor in
                    try? await Task.sleep(for: .seconds(2))
                    if toast == saved { withAnimation { toast = nil } }
                }
                // in order: on to the next group with no photo; stay on the last one when all are done
                if let next = plan.next(taken: taken) { segment = next }
            }
        }
    }

    /// The corner handles start on the frame guide as it fell on this photo (portrait shots only: the preview is
    /// portrait, so a landscape photo would not match it).
    private func guideStart(imageW: Int, imageH: Int) -> [CGPoint]? {
        guard let range = currentRange, imageH > imageW,
              let window = (UIApplication.shared.connectedScenes.first as? UIWindowScene)?.windows.first else { return nil }
        let full = window.bounds.size, inset = window.safeAreaInsets
        guard let r = FrameGuideMath.photoRect(screenW: full.width, screenH: full.height,
                                               safeX: inset.left, safeY: inset.top,
                                               safeW: full.width - inset.left - inset.right,
                                               safeH: full.height - inset.top - inset.bottom,
                                               imageW: Double(imageW), imageH: Double(imageH),
                                               groupAspect: groupAspect(range)) else { return nil }
        return [CGPoint(x: r.x0, y: r.y0), CGPoint(x: r.x1, y: r.y0), CGPoint(x: r.x1, y: r.y1), CGPoint(x: r.x0, y: r.y1)]
    }

    private var currentRange: ColumnRange? { plan.hasGrid ? ColumnRange(segment: segment) : nil }

    private func groupAspect(_ range: ColumnRange) -> Double {
        guard let w = wall.widthM, let h = wall.heightM else { return 4.0 / 3.0 }
        return range.aspect(wallWidthM: w, wallHeightM: h, cols: wall.cols ?? 8)
    }

    /// Which group to shoot: the wall grid with it highlighted, its number and where it is on the wall.
    private var groupBanner: some View {
        VStack(spacing: 6) {
            if show3D {
                Facade3DView(buildingId: buildingId, wall: wall, plan: plan, taken: taken, current: segment,
                             interactive: false, focusCurrent: true)
                    .frame(maxWidth: 320)
                    .frame(height: 150)
                    .clipShape(RoundedRectangle(cornerRadius: 8))
            } else {
                WallGrid(rows: wall.rows ?? 4, cols: wall.cols ?? 8,
                         aspect: (wall.widthM ?? 4.5) / (wall.heightM ?? 1),
                         plan: plan, taken: taken, current: segment, compact: true)
                    .frame(maxWidth: 300)
            }
            if plan.next(taken: taken) == nil && taken.contains(segment) {
                Text("صُوّرت كل اللقطات · يمكنك إعادة هذه اللقطة").font(.caption.bold())
            } else {
                Text(plan.titleAr(segment, cols: wall.cols ?? 8)).font(.caption.bold())
            }
            if let range = currentRange, let w = wall.widthM {
                let m = range.metres(wallWidthM: w, cols: wall.cols ?? 8)
                Text(String(format: "%@ · من %.1f م إلى %.1f م من الطرف الأيسر", range.segment, m.from, m.to)).font(.caption2)
            }
        }
        .foregroundStyle(HadaqTheme.text)
        .padding(10)
        .background(HadaqTheme.panel.opacity(0.92), in: RoundedRectangle(cornerRadius: 12))
        .padding(.horizontal)
    }

    private var lightLabel: String {
        switch camera.exposure {
        case "dark": return "الإضاءة: معتمة"
        case "bright": return "الإضاءة: ساطعة"
        default: return "إضاءة جيدة"
        }
    }

    /// ✓ on sage when the check passes, ⚠ in copper when not: icon and colour both, readable in sun.
    private func chip(_ title: String, ok: Bool) -> some View {
        Label(title, systemImage: ok ? "checkmark" : "exclamationmark.triangle.fill")
            .font(.caption.bold()).padding(8).frame(maxWidth: .infinity)
            .foregroundStyle(ok ? Color.white : HadaqTheme.warn)
            .background(ok ? HadaqTheme.sage : HadaqTheme.background.opacity(0.85))
            .overlay(Capsule().stroke(ok ? Color.clear : HadaqTheme.warn, lineWidth: 1.5))
            .clipShape(Capsule())
    }

    private func shoot() {
        error = nil
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        // the readings at the moment of the shutter, not after processing
        let tilt = (level.tiltDeg * 10).rounded() / 10
        let steady = level.steady
        let exposure = camera.exposure
        let scale = scaleRef
        let gps = location.fix
        let heading = location.headingDeg
        let motionAvailable = level.available
        let shutterAt = Date()
        camera.shoot { data in
            guard let data else { error = "تعذر التقاط الصورة"; return }
            processing = true
            Task {
                defer { processing = false }
                guard let prepared = await ImageChecks.prepare(data: data) else { error = "تعذر معالجة الصورة"; return }
                var meta = CaptureMeta(surveyId: surveyId, buildingId: buildingId, wallId: wallId, segment: segment,
                                       surveyor: user, device: DeviceInfo.description, source: "camera")
                meta.capturedAt = shutterAt
                meta.tiltDeg = motionAvailable ? tilt : nil
                meta.gps = gps
                meta.headingDeg = heading
                meta.quality = QualityRules.quality(tiltDeg: motionAvailable ? tilt : nil, steady: motionAvailable ? steady : nil,
                                                    exposure: exposure, blurScore: prepared.blurScore, scaleRef: scale)
                meta.facesHidden = prepared.facesHidden
                meta.imageWidthPx = prepared.widthPx
                meta.imageHeightPx = prepared.heightPx
                shot = Shot(image: prepared.image, meta: meta,
                            start: guideStart(imageW: prepared.widthPx, imageH: prepared.heightPx))
            }
        }
    }
}

/// A dashed frame with the group's real proportions over the preview. Fit the group's edges inside it. The preview
/// fills the screen (aspect fill), so the frame is a guide, not an exact crop.
struct FrameGuide: View {
    let aspect: Double
    let label: String

    var body: some View {
        GeometryReader { geo in
            let maxW = geo.size.width * 0.92
            let maxH = geo.size.height * 0.55
            let w = min(maxW, maxH * CGFloat(aspect))
            let h = w / CGFloat(max(aspect, 0.1))
            VStack(spacing: 6) {
                Text(label).font(.caption.bold()).padding(.horizontal, 8).padding(.vertical, 4)
                    .background(HadaqTheme.panel.opacity(0.85), in: Capsule())
                    .foregroundStyle(HadaqTheme.goldText)
                RoundedRectangle(cornerRadius: 6)
                    .stroke(HadaqTheme.goldText, style: StrokeStyle(lineWidth: 2, dash: [10, 6]))
                    .frame(width: w, height: h)
            }
            .position(x: geo.size.width / 2, y: geo.size.height / 2)
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}
