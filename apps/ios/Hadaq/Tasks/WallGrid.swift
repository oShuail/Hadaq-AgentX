import SwiftUI

/// The wall as the contract's zone grid (rows x cols; R1 = the base row at the bottom, C1 = the left end), with the
/// photo groups outlined: taken (sage, ✓), the next one (gold), the ones after it (dim, waiting for their turn).
/// Drawn left to right like the real wall, whatever the UI language.
struct WallGrid: View {
    let rows: Int
    let cols: Int
    /// Real width / height of the wall, so the drawing has the wall's shape.
    let aspect: Double
    let plan: WallShotPlan
    let taken: Set<String>
    /// The group being shot now (highlighted).
    let current: String?
    var compact = false
    /// Called for a group the surveyor may shoot now (taken ones or the next one).
    var onSelect: ((String) -> Void)?

    private enum GroupState { case taken, current, waiting }

    var body: some View {
        VStack(spacing: 4) {
            GeometryReader { geo in
                let cw = geo.size.width / CGFloat(max(cols, 1))
                let rh = geo.size.height / CGFloat(max(rows, 1))
                ZStack(alignment: .topLeading) {
                    Rectangle().fill(HadaqTheme.background.opacity(compact ? 0.6 : 1))
                    Path { p in
                        for c in 0...cols {
                            p.move(to: CGPoint(x: CGFloat(c) * cw, y: 0))
                            p.addLine(to: CGPoint(x: CGFloat(c) * cw, y: geo.size.height))
                        }
                        for r in 0...rows {
                            p.move(to: CGPoint(x: 0, y: CGFloat(r) * rh))
                            p.addLine(to: CGPoint(x: geo.size.width, y: CGFloat(r) * rh))
                        }
                    }
                    .stroke(HadaqTheme.line, lineWidth: 0.5)

                    ForEach(plan.shots, id: \.self) { shot in
                        if let range = ColumnRange(segment: shot) {
                            let rect = CGRect(x: CGFloat(range.first - 1) * cw, y: 0,
                                              width: CGFloat(range.count) * cw, height: geo.size.height)
                            group(shot, state: state(of: shot))
                                .frame(width: max(rect.width - 4, 1), height: max(rect.height - 4, 1))
                                .position(x: rect.midX, y: rect.midY)
                        }
                    }
                }
            }
            .aspectRatio(CGFloat(max(aspect, 0.5)), contentMode: .fit)

            if !compact {
                HStack(spacing: 0) {
                    ForEach(1...max(cols, 1), id: \.self) { c in
                        Text("C\(c)").font(.caption2).foregroundStyle(HadaqTheme.muted).frame(maxWidth: .infinity)
                    }
                }
            }
        }
        .environment(\.layoutDirection, .leftToRight)
    }

    private func state(of shot: String) -> GroupState {
        if shot == current { return .current }
        return taken.contains(shot) ? .taken : .waiting
    }

    private func color(for state: GroupState) -> Color {
        switch state {
        case .taken: return HadaqTheme.sage
        case .current: return HadaqTheme.gold
        case .waiting: return HadaqTheme.line
        }
    }

    @ViewBuilder
    private func group(_ shot: String, state: GroupState) -> some View {
        let tint = color(for: state)
        let shape = RoundedRectangle(cornerRadius: 4)
        ZStack {
            shape.fill(tint.opacity(state == .waiting ? 0.08 : 0.3))
            shape.stroke(state == .current ? HadaqTheme.goldText : tint, lineWidth: state == .current ? 3 : 1.5)
            if !compact {
                VStack(spacing: 2) {
                    if state == .taken { Image(systemName: "checkmark").font(.caption.bold()) }
                    else if let n = plan.position(of: shot) { Text("\(n)").font(.headline) }
                    Text(shot).font(.caption2)
                }
                .foregroundStyle(state == .waiting ? HadaqTheme.muted.opacity(0.6) : HadaqTheme.text)
            }
        }
        .contentShape(shape)
        .onTapGesture {
            if plan.isAllowed(shot, taken: taken) { onSelect?(shot) }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("المجموعة \(plan.position(of: shot) ?? 0)، \(shot)")
        .accessibilityValue(state == .taken ? "مصوّرة" : state == .current ? "الحالية" : "بانتظار دورها")
        .accessibilityAddTraits(plan.isAllowed(shot, taken: taken) ? .isButton : [])
    }
}
