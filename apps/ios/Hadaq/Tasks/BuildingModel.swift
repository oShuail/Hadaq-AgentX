import SceneKit
import UIKit

/// The focus building's 3D model, the same file the web twin shows (apps/web/public/models/b01_v3.glb, copied into
/// Resources). Read with a small GLB reader below, so no converter or package is needed.
///
/// Model axes (see apps/web/src/twin3d/focus.ts): origin = the middle of the main facade's base on the ground,
/// +Y up, +X straight out of the facade, +Z along the facade towards base_line.start (the C1 end). Metres.
/// The model is AI-generated at a placeholder spot (HANDOVER): a guide for where to shoot, not a survey.
enum BuildingModel {
    /// Only B01 has a model, and the zone grid sits on its main facade.
    static func resource(for buildingId: String) -> String? { buildingId == "B01" ? "b01_v3" : nil }

    static func isBundled(_ buildingId: String) -> Bool {
        resource(for: buildingId).flatMap { Bundle.main.url(forResource: $0, withExtension: "glb") } != nil
    }

    @MainActor private static var cache: [String: SCNNode] = [:]
    @MainActor private static var loading: [String: Task<SCNNode?, Never>] = [:]

    /// Loaded once off the main thread (13 MB), then cloned for each view (clones share the geometry).
    @MainActor static func node(for buildingId: String) async -> SCNNode? {
        guard let name = resource(for: buildingId) else { return nil }
        if let node = cache[name] { return node.clone() }
        let task = loading[name] ?? Task.detached(priority: .userInitiated) { load(name) }
        loading[name] = task
        guard let node = await task.value else { return nil }
        cache[name] = node
        return node.clone()
    }

    nonisolated private static func load(_ name: String) -> SCNNode? {
        guard let url = Bundle.main.url(forResource: name, withExtension: "glb"),
              let data = try? Data(contentsOf: url, options: .mappedIfSafe) else { return nil }
        do {
            return try GLBReader(data).sceneNode()
        } catch {
            print("Hadaq: could not read \(name).glb: \(error)")
            return nil
        }
    }
}

/// Just enough glTF 2.0 binary for our model: triangle meshes with POSITION, NORMAL, TEXCOORD_0, float vertices,
/// 16/32-bit indices, embedded JPEG/PNG textures, node translation/rotation/scale. No Draco, skins or animation.
struct GLBReader {
    struct Failure: Error, CustomStringConvertible { let description: String }

    private let json: [String: Any]
    private let bin: Data

    init(_ data: Data) throws {
        let bytes = Data(data) // start index 0
        guard bytes.count >= 20, bytes.u32(at: 0) == 0x4654_6C67 else { throw Failure(description: "not a GLB file") }
        var offset = 12
        var json: [String: Any]?
        var bin: Data?
        while offset + 8 <= bytes.count {
            let length = Int(bytes.u32(at: offset))
            let type = bytes.u32(at: offset + 4)
            let start = offset + 8
            guard start + length <= bytes.count else { throw Failure(description: "chunk past the end of the file") }
            let chunk = bytes.subdata(in: start..<(start + length))
            if type == 0x4E4F_534A { json = try JSONSerialization.jsonObject(with: chunk) as? [String: Any] }
            if type == 0x004E_4942 { bin = chunk }
            offset = start + length
        }
        guard let json, let bin else { throw Failure(description: "missing JSON or BIN chunk") }
        if let required = json["extensionsRequired"] as? [String], !required.isEmpty {
            throw Failure(description: "needs glTF extensions \(required)")
        }
        self.json = json
        self.bin = bin
    }

    func sceneNode() throws -> SCNNode {
        let root = SCNNode()
        let scenes = list("scenes")
        let sceneIndex = json["scene"] as? Int ?? 0
        let roots = (scenes.indices.contains(sceneIndex) ? scenes[sceneIndex]["nodes"] as? [Int] : nil) ?? []
        let materials = try list("materials").map(material)
        for index in roots { root.addChildNode(try node(index, materials: materials)) }
        return root
    }

    // MARK: - Nodes and meshes

    private func node(_ index: Int, materials: [SCNMaterial]) throws -> SCNNode {
        let nodes = list("nodes")
        guard nodes.indices.contains(index) else { throw Failure(description: "node \(index) missing") }
        let n = nodes[index]
        let result = SCNNode()
        result.name = n["name"] as? String
        if let t = n["translation"] as? [Double], t.count == 3 { result.position = SCNVector3(t[0], t[1], t[2]) }
        if let r = n["rotation"] as? [Double], r.count == 4 { result.orientation = SCNQuaternion(r[0], r[1], r[2], r[3]) }
        if let s = n["scale"] as? [Double], s.count == 3 { result.scale = SCNVector3(s[0], s[1], s[2]) }
        if let mesh = n["mesh"] as? Int {
            for geometry in try geometries(mesh, materials: materials) { result.addChildNode(SCNNode(geometry: geometry)) }
        }
        for child in n["children"] as? [Int] ?? [] { result.addChildNode(try node(child, materials: materials)) }
        return result
    }

    private func geometries(_ meshIndex: Int, materials: [SCNMaterial]) throws -> [SCNGeometry] {
        let meshes = list("meshes")
        guard meshes.indices.contains(meshIndex) else { throw Failure(description: "mesh \(meshIndex) missing") }
        return try (meshes[meshIndex]["primitives"] as? [[String: Any]] ?? []).map { p in
            guard (p["mode"] as? Int ?? 4) == 4 else { throw Failure(description: "only triangle meshes are supported") }
            guard let attributes = p["attributes"] as? [String: Int], let position = attributes["POSITION"] else {
                throw Failure(description: "primitive without POSITION")
            }
            var sources = [try source(position, .vertex)]
            if let normal = attributes["NORMAL"] { sources.append(try source(normal, .normal)) }
            if let uv = attributes["TEXCOORD_0"] { sources.append(try source(uv, .texcoord)) }
            guard let indices = p["indices"] as? Int else { throw Failure(description: "primitive without indices") }
            let geometry = SCNGeometry(sources: sources, elements: [try element(indices)])
            if let m = p["material"] as? Int, materials.indices.contains(m) { geometry.materials = [materials[m]] }
            return geometry
        }
    }

    // MARK: - Accessors

    private func source(_ accessorIndex: Int, _ semantic: SCNGeometrySource.Semantic) throws -> SCNGeometrySource {
        let a = try accessor(accessorIndex)
        guard a["componentType"] as? Int == 5126 else { throw Failure(description: "vertex data must be float") }
        let components = ["SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4][a["type"] as? String ?? ""] ?? 0
        guard components > 0, let count = a["count"] as? Int else { throw Failure(description: "bad accessor \(accessorIndex)") }
        let (view, data) = try bufferView(a["bufferView"] as? Int)
        return SCNGeometrySource(data: data, semantic: semantic, vectorCount: count, usesFloatComponents: true,
                                 componentsPerVector: components, bytesPerComponent: 4,
                                 dataOffset: a["byteOffset"] as? Int ?? 0,
                                 dataStride: view["byteStride"] as? Int ?? components * 4)
    }

    private func element(_ accessorIndex: Int) throws -> SCNGeometryElement {
        let a = try accessor(accessorIndex)
        let size: Int
        switch a["componentType"] as? Int {
        case 5125: size = 4
        case 5123: size = 2
        default: throw Failure(description: "indices must be 16 or 32 bit")
        }
        guard let count = a["count"] as? Int else { throw Failure(description: "bad index accessor") }
        let (_, data) = try bufferView(a["bufferView"] as? Int)
        let start = a["byteOffset"] as? Int ?? 0
        guard start + count * size <= data.count else { throw Failure(description: "indices past their buffer view") }
        return SCNGeometryElement(data: data.subdata(in: start..<(start + count * size)), primitiveType: .triangles,
                                  primitiveCount: count / 3, bytesPerIndex: size)
    }

    private func accessor(_ index: Int) throws -> [String: Any] {
        let accessors = list("accessors")
        guard accessors.indices.contains(index) else { throw Failure(description: "accessor \(index) missing") }
        return accessors[index]
    }

    private func bufferView(_ index: Int?) throws -> ([String: Any], Data) {
        let views = list("bufferViews")
        guard let index, views.indices.contains(index) else { throw Failure(description: "buffer view missing") }
        let v = views[index]
        let start = v["byteOffset"] as? Int ?? 0
        guard let length = v["byteLength"] as? Int, start + length <= bin.count else {
            throw Failure(description: "buffer view \(index) past the end")
        }
        return (v, bin.subdata(in: start..<(start + length)))
    }

    // MARK: - Materials

    /// Mud, not metal: like the web (focus.ts), metalness 0 and a high roughness whatever the AI model ships.
    private func material(_ m: [String: Any]) throws -> SCNMaterial {
        let material = SCNMaterial()
        material.lightingModel = .physicallyBased
        material.isDoubleSided = m["doubleSided"] as? Bool ?? false
        let pbr = m["pbrMetallicRoughness"] as? [String: Any] ?? [:]
        if let tex = (pbr["baseColorTexture"] as? [String: Any])?["index"] as? Int, let image = try texture(tex) {
            material.diffuse.contents = image
        } else if let factor = pbr["baseColorFactor"] as? [Double], factor.count == 4 {
            material.diffuse.contents = UIColor(red: factor[0], green: factor[1], blue: factor[2], alpha: factor[3])
        }
        if let tex = (m["normalTexture"] as? [String: Any])?["index"] as? Int, let image = try texture(tex) {
            material.normal.contents = image
        }
        material.metalness.contents = 0.0
        material.roughness.contents = 0.9
        for property in [material.diffuse, material.normal] {
            property.wrapS = .repeat
            property.wrapT = .repeat
            property.mipFilter = .linear
        }
        return material
    }

    private func texture(_ index: Int) throws -> UIImage? {
        let textures = list("textures")
        guard textures.indices.contains(index), let source = textures[index]["source"] as? Int else { return nil }
        let images = list("images")
        guard images.indices.contains(source) else { return nil }
        let (_, data) = try bufferView(images[source]["bufferView"] as? Int)
        return UIImage(data: data)
    }

    private func list(_ key: String) -> [[String: Any]] { json[key] as? [[String: Any]] ?? [] }
}

private extension Data {
    func u32(at offset: Int) -> UInt32 {
        withUnsafeBytes { UInt32(littleEndian: $0.loadUnaligned(fromByteOffset: offset, as: UInt32.self)) }
    }
}
