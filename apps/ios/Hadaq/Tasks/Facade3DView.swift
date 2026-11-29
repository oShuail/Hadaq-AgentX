import Metal
import SceneKit
import SwiftUI

/// The building in 3D with the main facade's zone grid floating in front of it, like the web twin: each group of
/// columns coloured by its turn (taken sage, current gold and pulsing, waiting pale). Tap a panel to pick its group
/// (only taken groups and the next one), drag to turn, pinch to zoom.
struct Facade3DView: UIViewRepresentable {
    let buildingId: String
    let wall: Wall
    let plan: WallShotPlan
    let taken: Set<String>
    let current: String?
    /// false in the camera banner: no gestures, the camera follows the current group.
    var interactive = true
    /// Drag to turn and pinch to zoom. Off inside a scrolling page, where it would fight the scroll.
    var cameraControl = true
    /// true = frame the current group closely; false = the whole facade.
    var focusCurrent = false
    /// Change it to fly back to the starting view.
    var resetToken = 0
    var onSelect: ((String) -> Void)?

    func makeCoordinator() -> Coordinator { Coordinator(scene: FacadeScene(wall: wall)) }

    func makeUIView(context: Context) -> SCNView {
        let view = SCNView()
        let facade = context.coordinator.facade
        view.scene = facade.scene
        view.pointOfView = facade.cameraNode
        view.backgroundColor = UIColor(HadaqTheme.background)
        view.antialiasingMode = .multisampling4X
        view.preferredFramesPerSecond = interactive ? 60 : 30
        view.allowsCameraControl = interactive && cameraControl
        view.isUserInteractionEnabled = interactive
        if interactive {
            view.addGestureRecognizer(UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.tap(_:))))
        }
        context.coordinator.view = view
        context.coordinator.sync(self, animated: false)
        Task { @MainActor in
            if let model = await BuildingModel.node(for: buildingId) { facade.attach(model: model) }
        }
        return view
    }

    func updateUIView(_ view: SCNView, context: Context) {
        context.coordinator.sync(self, animated: true)
    }

    @MainActor
    final class Coordinator: NSObject {
        let facade: FacadeScene
        weak var view: SCNView?
        private var parent: Facade3DView?
        private var framed: String??
        private var resetToken: Int?

        init(scene: FacadeScene) { facade = scene }

        func sync(_ parent: Facade3DView, animated: Bool) {
            self.parent = parent
            facade.update(plan: parent.plan, taken: parent.taken, current: parent.current)
            let target: String? = parent.focusCurrent ? parent.current : nil
            if framed != .some(target) || resetToken != parent.resetToken {
                framed = .some(target)
                resetToken = parent.resetToken
                if let view { view.pointOfView = facade.cameraNode }
                facade.frame(segment: target, animated: animated)
            }
        }

        @objc func tap(_ gesture: UITapGestureRecognizer) {
            guard let view, let parent else { return }
            let hits = view.hitTest(gesture.location(in: view), options: [.searchMode: SCNHitTestSearchMode.all.rawValue])
            guard let column = hits.lazy.compactMap({ FacadeScene.column(of: $0.node) }).first,
                  let shot = parent.plan.shots.first(where: { s in
                      ColumnRange(segment: s).map { ($0.first...$0.last).contains(column) } ?? false
                  }),
                  parent.plan.isAllowed(shot, taken: parent.taken) else { return }
            parent.onSelect?(shot)
        }
    }
}

/// The SceneKit scene: model, ground, light, zone panels (as in apps/web/src/twin3d/focus.ts WallOverlay).
@MainActor
final class FacadeScene {
    let scene = SCNScene()
    let cameraNode = SCNNode()
    private let wall: Wall
    private let rows: Int
    private let cols: Int
    private let width: Double
    private let height: Double
    private var panels: [Int: [SCNNode]] = [:] // column -> its panels, R1 first
    private let outline = SCNNode()

    /// The web floats the panels 40 cm in front of the wall.
    private static let offset = 0.4

    init(wall: Wall) {
        self.wall = wall
        rows = wall.rows ?? 4
        cols = wall.cols ?? 8
        width = wall.widthM ?? 32.8
        height = wall.heightM ?? 7.2

        let camera = SCNCamera()
        camera.fieldOfView = 40
        camera.zNear = 0.5
        camera.zFar = 600
        camera.wantsHDR = false
        cameraNode.camera = camera
        scene.rootNode.addChildNode(cameraNode)

        // A plain plane, not SCNFloor: SCNFloor adds a reflection pass that logs
        // "Pass FloorPass is not linked to the rendering graph" every frame on iOS 27.
        let groundPlane = SCNPlane(width: 600, height: 600)
        let ground = SCNMaterial()
        ground.diffuse.contents = UIColor(red: 0.47, green: 0.33, blue: 0.2, alpha: 1)
        ground.lightingModel = .lambert
        groundPlane.materials = [ground]
        let groundNode = SCNNode(geometry: groundPlane)
        groundNode.eulerAngles = SCNVector3(-Double.pi / 2, 0, 0) // lie flat, facing up
        groundNode.position = SCNVector3(0, -0.02, 0)
        scene.rootNode.addChildNode(groundNode)

        let sun = SCNLight()
        sun.type = .directional
        sun.intensity = 1100
        sun.color = UIColor(red: 1, green: 0.93, blue: 0.82, alpha: 1)
        let sunNode = SCNNode()
        sunNode.light = sun
        sunNode.eulerAngles = SCNVector3(-0.8, 1.2, 0) // shines down onto the facade (-X), a little from the side
        scene.rootNode.addChildNode(sunNode)
        let ambient = SCNLight()
        ambient.type = .ambient
        ambient.intensity = 450
        let ambientNode = SCNNode()
        ambientNode.light = ambient
        scene.rootNode.addChildNode(ambientNode)

        buildPanels()
        scene.rootNode.addChildNode(outline)
        frame(segment: nil, animated: false)
    }

    func attach(model: SCNNode) {
        SCNTransaction.begin()
        SCNTransaction.animationDuration = 0
        scene.rootNode.addChildNode(model)
        SCNTransaction.commit()
    }

    /// Column of a zone panel, from its name "zone:R1C3".
    nonisolated static func column(of node: SCNNode) -> Int? {
        guard let name = node.name, name.hasPrefix("zone:"), let c = name.split(separator: "C").last else { return nil }
        return Int(c)
    }

    private func buildPanels() {
        let rowH = height / Double(rows)
        let colW = width / Double(cols)
        for c in 1...cols {
            for r in 1...rows {
                let plane = SCNPlane(width: colW - 0.12, height: rowH - 0.12)
                let material = SCNMaterial()
                material.lightingModel = .constant
                material.isDoubleSided = true
                material.writesToDepthBuffer = false
                plane.materials = [material]
                let node = SCNNode(geometry: plane)
                node.name = "zone:R\(r)C\(c)"
                // Column 1 at +Z (base_line.start, the left end facing the facade); planes face +X (out of the wall).
                node.position = SCNVector3(Self.offset, (Double(r) - 0.5) * rowH, width / 2 - (Double(c) - 0.5) * colW)
                node.eulerAngles = SCNVector3(0, Double.pi / 2, 0)
                node.renderingOrder = 10
                scene.rootNode.addChildNode(node)
                panels[c, default: []].append(node)
            }
        }
    }

    /// Colours every column by its group's turn and outlines the current group.
    func update(plan: WallShotPlan, taken: Set<String>, current: String?) {
        for (column, nodes) in panels {
            let shot = plan.shots.first { s in ColumnRange(segment: s).map { ($0.first...$0.last).contains(column) } ?? false }
            let color: UIColor
            let alpha: CGFloat
            if let shot, shot == current {
                color = UIColor(HadaqTheme.gold); alpha = 0.7
            } else if let shot, taken.contains(shot) {
                color = UIColor(HadaqTheme.sage); alpha = 0.6
            } else {
                color = UIColor(red: 0.85, green: 0.76, blue: 0.63, alpha: 1); alpha = 0.35
            }
            for node in nodes {
                node.geometry?.firstMaterial?.diffuse.contents = color
                node.geometry?.firstMaterial?.transparency = alpha
            }
        }
        drawOutline(current.flatMap { ColumnRange(segment: $0) })
    }

    /// A pulsing gold frame around the current group.
    private func drawOutline(_ range: ColumnRange?) {
        outline.childNodes.forEach { $0.removeFromParentNode() }
        outline.removeAllActions()
        guard let range else { return }
        let colW = width / Double(cols)
        let zLeft = width / 2 - Double(range.first - 1) * colW
        let zRight = width / 2 - Double(range.last) * colW
        let x = Self.offset + 0.05
        let t = 0.18
        let material = SCNMaterial()
        material.lightingModel = .constant
        material.diffuse.contents = UIColor(HadaqTheme.goldText)
        func bar(_ w: Double, _ h: Double, _ y: Double, _ z: Double) {
            let box = SCNBox(width: t, height: h, length: w, chamferRadius: 0)
            box.materials = [material]
            let node = SCNNode(geometry: box)
            node.position = SCNVector3(x, y, z)
            node.renderingOrder = 11
            outline.addChildNode(node)
        }
        let span = zLeft - zRight
        bar(span + t, t, 0, (zLeft + zRight) / 2)
        bar(span + t, t, height, (zLeft + zRight) / 2)
        bar(t, height, height / 2, zLeft)
        bar(t, height, height / 2, zRight)
        let pulse = SCNAction.sequence([.fadeOpacity(to: 0.35, duration: 0.7), .fadeOpacity(to: 1, duration: 0.7)])
        outline.runAction(.repeatForever(pulse))
    }

    /// The whole facade (segment nil) or one group, seen from in front and slightly above.
    func frame(segment: String?, animated: Bool, pad: Double = 6, elevation: Double = 0.18) {
        let colW = width / Double(cols)
        var centerZ = 0.0
        var span = width + pad
        if let segment, let range = ColumnRange(segment: segment) {
            centerZ = width / 2 - (Double(range.first - 1) + Double(range.count) / 2) * colW
            span = Double(range.count) * colW + 5
        }
        // Fit the span across a ~4:3 view with a 40 degree vertical field of view (about 52 degrees across).
        let distance = max(span / 2 / tan(26 * Double.pi / 180), height * 1.6)
        let target = SCNVector3(0, height * 0.55, centerZ)
        let position = SCNVector3(distance, height * 0.55 + distance * elevation, centerZ - distance * 0.12)
        SCNTransaction.begin()
        SCNTransaction.animationDuration = animated ? 0.6 : 0
        cameraNode.position = position
        cameraNode.look(at: target, up: SCNVector3(0, 1, 0), localFront: SCNVector3(0, 0, -1))
        SCNTransaction.commit()
    }
}

/// A still picture of the 3D facade (option B on the task list): rendered once off screen, again only when the
/// groups change, so a scrolling list never runs a live 3D view.
struct FacadeSnapshot: View {
    let buildingId: String
    let wall: Wall
    let plan: WallShotPlan
    let taken: Set<String>
    let current: String?

    @State private var image: UIImage?

    private var key: String { "\(buildingId)/\(wall.id)/\(taken.sorted().joined(separator: ","))/\(current ?? "-")" }

    var body: some View {
        ZStack {
            HadaqTheme.background
            if let image {
                Image(uiImage: image).resizable().scaledToFill()
            } else {
                ProgressView().tint(HadaqTheme.goldText)
            }
        }
        .clipped()
        .accessibilityLabel("صورة المبنى ثلاثي الأبعاد مع اللقطات")
        .task(id: key) {
            image = await FacadeSnapshot.render(buildingId: buildingId, wall: wall, plan: plan, taken: taken,
                                                current: current, key: key)
        }
    }

    @MainActor private static var cache: [String: UIImage] = [:]

    @MainActor static func render(buildingId: String, wall: Wall, plan: WallShotPlan, taken: Set<String>,
                                  current: String?, key: String) async -> UIImage? {
        if let hit = cache[key] { return hit }
        guard let model = await BuildingModel.node(for: buildingId) else { return nil }
        let facade = FacadeScene(wall: wall)
        facade.attach(model: model)
        facade.update(plan: plan, taken: taken, current: current)
        facade.frame(segment: nil, animated: false, pad: 1.5, elevation: 0.10)
        facade.scene.background.contents = UIColor(HadaqTheme.background)
        let renderer = SCNRenderer(device: MTLCreateSystemDefaultDevice(), options: nil)
        renderer.scene = facade.scene
        renderer.pointOfView = facade.cameraNode
        let image = renderer.snapshot(atTime: 0, with: CGSize(width: 1040, height: 400), antialiasingMode: .multisampling4X)
        cache[key] = image
        return image
    }
}
