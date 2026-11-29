import XCTest
@testable import HadaqCore

final class WallShotsTests: XCTestCase {
    func testColumnRangeParsesContractSegments() {
        XCTAssertEqual(ColumnRange(segment: "C3-C4"), ColumnRange(first: 3, last: 4))
        XCTAssertEqual(ColumnRange(segment: "c7"), ColumnRange(first: 7, last: 7))
        XCTAssertEqual(ColumnRange(segment: "C4-C3")?.segment, "C3-C4")
        XCTAssertNil(ColumnRange(segment: "full"))
        XCTAssertNil(ColumnRange(segment: "C0-C2"))
        XCTAssertNil(ColumnRange(segment: "C1-"))
        XCTAssertNil(ColumnRange(segment: "R1C1"))
    }

    func testW01SplitsIntoFourGroupsInOrder() {
        // contracts/building_b01.json W01: 8 columns, 32.8 m x 7.2 m; the survey asks for "full".
        let plan = WallShotPlan.make(required: ["full"], cols: 8)
        XCTAssertEqual(plan.shots, ["C1-C2", "C3-C4", "C5-C6", "C7-C8"])
        XCTAssertTrue(plan.guided)
        XCTAssertTrue(plan.hasGrid)
        let m = ColumnRange(segment: "C3-C4")!.metres(wallWidthM: 32.8, cols: 8)
        XCTAssertEqual(m.from, 8.2, accuracy: 0.001)
        XCTAssertEqual(m.to, 16.4, accuracy: 0.001)
        XCTAssertEqual(ColumnRange(segment: "C1-C2")!.aspect(wallWidthM: 32.8, wallHeightM: 7.2, cols: 8), 8.2 / 7.2, accuracy: 0.001)
        XCTAssertEqual(WallShotPlan.groups(cols: 7), ["C1-C2", "C3-C4", "C5-C6", "C7"])
    }

    func testServerRangesWinAndAreSortedFromC1() {
        let plan = WallShotPlan.make(required: ["C5-C8", "C1-C4"], cols: 8)
        XCTAssertEqual(plan.shots, ["C1-C4", "C5-C8"])
        XCTAssertFalse(plan.guided)
    }

    func testOtherShotNamesAndUnknownWallsAreKept() {
        XCTAssertEqual(WallShotPlan.make(required: ["full"], cols: nil), WallShotPlan(shots: ["full"], guided: false))
        XCTAssertEqual(WallShotPlan.make(required: ["left", "right"], cols: 8).shots, ["left", "right"])
        XCTAssertFalse(WallShotPlan.make(required: ["left"], cols: 8).hasGrid)
    }

    func testShotsAreTakenInOrder() {
        let plan = WallShotPlan.make(required: ["full"], cols: 8)
        XCTAssertEqual(plan.next(taken: []), "C1-C2")
        XCTAssertEqual(plan.next(taken: ["C1-C2"]), "C3-C4")
        XCTAssertTrue(plan.isAllowed("C1-C2", taken: ["C1-C2"]))   // retake
        XCTAssertTrue(plan.isAllowed("C3-C4", taken: ["C1-C2"]))   // the next one
        XCTAssertFalse(plan.isAllowed("C5-C6", taken: ["C1-C2"]))  // waits
        XCTAssertNil(plan.next(taken: Set(plan.shots)))
        XCTAssertEqual(plan.position(of: "C5-C6"), 3)
    }

    func testProgressCountsTheGroups() {
        let plan = WallShotPlan.make(required: ["full"], cols: 8)
        let p = WallProgress.of(required: plan.shots, serverDone: [], local: [(segment: "C1-C2", status: .queued)])
        XCTAssertEqual(p, .partial(missing: ["C3-C4", "C5-C6", "C7-C8"]))
    }
}

final class WallNamesTests: XCTestCase {
    func testWallNameFromAzimuth() {
        // W01: azimuth_deg 270 (faces west), main_facade true
        XCTAssertEqual(WallNames.arabic(azimuthDeg: 270, mainFacade: true), "الواجهة الغربية الرئيسية")
        XCTAssertEqual(WallNames.arabic(azimuthDeg: 0, mainFacade: false), "الواجهة الشمالية")
        XCTAssertEqual(WallNames.arabic(azimuthDeg: 359, mainFacade: nil), "الواجهة الشمالية")
        XCTAssertEqual(WallNames.arabic(azimuthDeg: 135, mainFacade: false), "الواجهة الجنوبية الشرقية")
        XCTAssertEqual(WallNames.arabic(azimuthDeg: -90, mainFacade: false), "الواجهة الغربية")
        XCTAssertEqual(WallNames.arabic(azimuthDeg: nil, mainFacade: true), "الواجهة الرئيسية")
        XCTAssertNil(WallNames.arabic(azimuthDeg: nil, mainFacade: nil))
    }

    func testGroupTitles() {
        let plan = WallShotPlan.make(required: ["full"], cols: 8)
        XCTAssertEqual(plan.shots.map { WallShotPlan.placeAr($0, cols: 8) }, ["الطرف الأيسر", "وسط يسار", "وسط يمين", "الطرف الأيمن"])
        XCTAssertEqual(plan.titleAr("C3-C4", cols: 8), "اللقطة 2 من 4 · وسط يسار الجدار")
        XCTAssertEqual(WallShotPlan.placeAr("C1-C8", cols: 8), "كامل الجدار")
        XCTAssertEqual(WallShotPlan.placeAr("C4-C5", cols: 8), "الوسط")
        XCTAssertEqual(WallShotPlan(shots: ["full"], guided: false).titleAr("full", cols: 8), "اللقطة 1 من 1")
        XCTAssertEqual(plan.doneCount(taken: ["C1-C2", "full"]), 1)
    }
}

extension WallNamesTests {
    func testWallDisplayNameFallsBackToRegistryName() {
        XCTAssertEqual(Wall(id: "W01", buildingId: "B01", name: "Main facade", azimuthDeg: 270, mainFacade: true).displayNameAr,
                       "الواجهة الغربية الرئيسية")
        XCTAssertEqual(Wall(id: "W02", buildingId: "B01", name: "Side wall").displayNameAr, "Side wall")
    }
}

final class FrameGuideMathTests: XCTestCase {
    func testGuideOnAPortraitPhoto() throws {
        // iPhone 17 Pro Max-like screen (430 x 932 pt, safe area from y 59, 839 tall), a 3024 x 4032 portrait
        // photo, group C1-C2 of W01 (8.2 m x 7.2 m).
        let r = try XCTUnwrap(FrameGuideMath.photoRect(screenW: 430, screenH: 932, safeX: 0, safeY: 59, safeW: 430, safeH: 839,
                                                       imageW: 3024, imageH: 4032, groupAspect: 8.2 / 7.2))
        XCTAssertEqual(r.x0, 0.217, accuracy: 0.005)
        XCTAssertEqual(r.x1, 0.783, accuracy: 0.005)
        XCTAssertEqual(r.y0, 0.344, accuracy: 0.005)
        XCTAssertEqual(r.y1, 0.717, accuracy: 0.005)
        XCTAssertEqual((r.x0 + r.x1) / 2, 0.5, accuracy: 0.001) // centred across
    }

    func testBadSizesGiveNil() {
        XCTAssertNil(FrameGuideMath.photoRect(screenW: 0, screenH: 932, safeX: 0, safeY: 0, safeW: 1, safeH: 1,
                                              imageW: 1, imageH: 1, groupAspect: 1))
    }
}
