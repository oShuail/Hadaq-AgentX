import Foundation

/// A group of whole wall columns, full height: one photo. On the wire it is the capture's `segment`
/// ("C3-C4"; contracts/README.md v2 and CaptureMeta.segment: "full" or a column range).
struct ColumnRange: Equatable {
    /// 1-based, C1 = the left end when you face the wall.
    let first: Int
    let last: Int

    init(first: Int, last: Int) {
        self.first = min(first, last)
        self.last = max(first, last)
    }

    /// "C3-C4" or "C5". Anything else (for example "full") is not a column range.
    init?(segment: String) {
        let parts = segment.uppercased().split(separator: "-", omittingEmptySubsequences: false)
        guard (1...2).contains(parts.count) else { return nil }
        let numbers = parts.compactMap { part -> Int? in
            guard part.first == "C", let n = Int(part.dropFirst()), n > 0 else { return nil }
            return n
        }
        guard numbers.count == parts.count else { return nil }
        self.init(first: numbers[0], last: numbers.last!)
    }

    var segment: String { first == last ? "C\(first)" : "C\(first)-C\(last)" }
    var count: Int { last - first + 1 }

    /// Where the group is along the wall, in metres from the C1 end.
    func metres(wallWidthM: Double, cols: Int) -> (from: Double, to: Double) {
        let column = wallWidthM / Double(max(cols, 1))
        return (Double(first - 1) * column, Double(last) * column)
    }

    /// Width / height of the group in reality, for the camera's frame guide.
    func aspect(wallWidthM: Double, wallHeightM: Double, cols: Int) -> Double {
        let m = metres(wallWidthM: wallWidthM, cols: cols)
        return (m.to - m.from) / max(wallHeightM, 0.1)
    }
}

/// A wall is too wide for one sharp photo (W01: 32.8 m), so it is shot as groups of columns, in order from C1.
struct WallShotPlan: Equatable {
    /// The shots in the order the surveyor takes them.
    let shots: [String]
    /// true when the survey asks for one "full" photo and the groups are the app's own guide. Spring then still
    /// shows the task as partial (it marks the group names done, not "full").
    let guided: Bool

    /// Two columns of W01 are 8.2 m x 7.2 m: close to a 4:3 photo, so the blocks stay large in the picture.
    static let columnsPerShot = 2

    /// required: the survey task's required_shots. cols: the wall's columns from the registry.
    /// - Column ranges from the server are used as they are, sorted from C1.
    /// - "full" (or nothing) on a wall with columns becomes the app's groups.
    /// - Any other shot names are kept unchanged (no grid then).
    static func make(required: [String], cols: Int?) -> WallShotPlan {
        let ranges = required.compactMap { ColumnRange(segment: $0) }
        if !required.isEmpty, ranges.count == required.count {
            return WallShotPlan(shots: ranges.sorted { $0.first < $1.first }.map(\.segment), guided: false)
        }
        if required.isEmpty || required == ["full"], let cols, cols > 0 {
            return WallShotPlan(shots: groups(cols: cols), guided: true)
        }
        return WallShotPlan(shots: required.isEmpty ? ["full"] : required, guided: false)
    }

    /// C1-C2, C3-C4, ... (a last single column on an odd wall).
    static func groups(cols: Int, per: Int = columnsPerShot) -> [String] {
        stride(from: 1, through: cols, by: max(per, 1)).map { ColumnRange(first: $0, last: min($0 + per - 1, cols)).segment }
    }

    /// True when every shot is a column range, so the wall grid can be drawn.
    var hasGrid: Bool { !shots.isEmpty && shots.allSatisfy { ColumnRange(segment: $0) != nil } }

    /// The first shot in order with no photo yet; nil when all are taken.
    func next(taken: Set<String>) -> String? { shots.first { !taken.contains($0) } }

    /// 1-based position of a shot in the order.
    func position(of shot: String) -> Int? { shots.firstIndex(of: shot).map { $0 + 1 } }

    /// In order: a taken shot can be shot again, the next one can be shot, the ones after it wait.
    func isAllowed(_ shot: String, taken: Set<String>) -> Bool {
        taken.contains(shot) || shot == next(taken: taken)
    }
}

// MARK: - Names the surveyor reads (Arabic), instead of B01 / W01 / C3-C4

enum WallNames {
    /// "الواجهة الغربية الرئيسية" from the direction the facade faces (registry azimuth_deg, compass degrees) and
    /// main_facade. nil when neither is known (then the registry's own name is shown).
    static func arabic(azimuthDeg: Double?, mainFacade: Bool?) -> String? {
        let main = mainFacade == true ? " الرئيسية" : ""
        guard let azimuthDeg else { return main.isEmpty ? nil : "الواجهة الرئيسية" }
        let names = ["الشمالية", "الشمالية الشرقية", "الشرقية", "الجنوبية الشرقية",
                     "الجنوبية", "الجنوبية الغربية", "الغربية", "الشمالية الغربية"]
        let normalised = (azimuthDeg.truncatingRemainder(dividingBy: 360) + 360).truncatingRemainder(dividingBy: 360)
        let index = Int((normalised / 45).rounded()) % 8
        return "الواجهة \(names[index])\(main)"
    }
}

extension WallShotPlan {
    /// Where a group sits along the wall, as the surveyor faces it: "الطرف الأيسر", "وسط يسار", "الوسط",
    /// "وسط يمين", "الطرف الأيمن", or "كامل الجدار" for a group that covers it all.
    static func placeAr(_ shot: String, cols: Int) -> String? {
        guard let range = ColumnRange(segment: shot), cols > 0 else { return nil }
        if range.first == 1 && range.last >= cols { return "كامل الجدار" }
        let centre = (Double(range.first - 1) + Double(range.count) / 2) / Double(cols)
        switch centre {
        case ..<0.2: return "الطرف الأيسر"
        case ..<0.45: return "وسط يسار"
        case ...0.55: return "الوسط"
        case ...0.8: return "وسط يمين"
        default: return "الطرف الأيمن"
        }
    }

    /// "اللقطة 2 من 4 · وسط يسار الجدار" (the C code stays out; screens show it small when needed).
    func titleAr(_ shot: String, cols: Int) -> String {
        let number = "اللقطة \(position(of: shot) ?? 1) من \(shots.count)"
        guard let place = Self.placeAr(shot, cols: cols) else { return number }
        return place == "كامل الجدار" ? "\(number) · \(place)" : "\(number) · \(place) الجدار"
    }

    /// How many shots have a photo.
    func doneCount(taken: Set<String>) -> Int { shots.filter { taken.contains($0) }.count }
}

extension Wall {
    /// The name the surveyor reads: Arabic from the facing direction, else the registry's name.
    var displayNameAr: String { WallNames.arabic(azimuthDeg: azimuthDeg, mainFacade: mainFacade) ?? name }
}

// MARK: - Where the camera's frame guide falls on the photo

enum FrameGuideMath {
    struct Rect: Equatable { let x0, y0, x1, y1: Double }

    /// The camera's dashed frame (CaptureView FrameGuide: centred in the safe area under its label, 92 % of the
    /// width, at most 55 % of the height, with the group's real proportions) mapped onto the photo, which the
    /// preview shows aspect-fill over the whole screen. Normalised 0...1 over the photo; nil for bad sizes.
    static func photoRect(screenW: Double, screenH: Double,
                          safeX: Double, safeY: Double, safeW: Double, safeH: Double,
                          imageW: Double, imageH: Double, groupAspect: Double,
                          widthFraction: Double = 0.92, maxHeightFraction: Double = 0.55,
                          labelShift: Double = 16) -> Rect? {
        guard screenW > 0, screenH > 0, safeW > 0, safeH > 0, imageW > 0, imageH > 0, groupAspect > 0 else { return nil }
        let w = min(safeW * widthFraction, safeH * maxHeightFraction * groupAspect)
        let h = w / groupAspect
        let cx = safeX + safeW / 2
        let cy = safeY + safeH / 2 + labelShift
        let scale = max(screenW / imageW, screenH / imageH)
        let shownW = imageW * scale, shownH = imageH * scale
        let offX = (shownW - screenW) / 2, offY = (shownH - screenH) / 2
        func nx(_ x: Double) -> Double { min(0.98, max(0.02, (x + offX) / shownW)) }
        func ny(_ y: Double) -> Double { min(0.98, max(0.02, (y + offY) / shownH)) }
        return Rect(x0: nx(cx - w / 2), y0: ny(cy - h / 2), x1: nx(cx + w / 2), y1: ny(cy + h / 2))
    }
}
