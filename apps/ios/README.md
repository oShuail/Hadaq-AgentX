# Hadaq surveyor app (الماسح الميداني)

The iPhone app of tasks S1 (capture) and S2 (offline queue and sync) in the Phase 2 plan. The surveyor picks a wall,
takes a guided photo (level, steady, light, scale reference), the phone hides faces, the surveyor drags the wall's four
corners, and the photo waits in an offline queue until Spring (`services/core`, port 8080) is reachable.

SwiftUI, iOS 17+, AVFoundation, CoreMotion, CoreLocation, Vision, Core Image, SwiftData. No third-party packages.

## Open and run (needs a Mac with Xcode 16 or newer)

1. `open apps/ios/Hadaq.xcodeproj`
2. Target Hadaq > Signing & Capabilities: pick your team (a free Apple ID works). Change the bundle id
   `sa.hadaq.surveyor` if Xcode says it is taken.
3. Plug in the iPhone, choose it as the run destination, Run. On the phone: Settings > Privacy & Security >
   Developer Mode on (first time only), and trust the developer under Settings > General > VPN & Device Management.

If the project does not open in your Xcode: `brew install xcodegen && cd apps/ios && xcodegen` makes it from `project.yml`.

The simulator has no camera: there you can test Import from Photos, corners, the queue and sync, not the camera chips.

## Point it at Spring

- Laptop and phone on one personal hotspot, never the venue Wi-Fi.
- Laptop IP: Windows `ipconfig` (Windows Mobile Hotspot is usually `192.168.137.1`), Mac `ipconfig getifaddr en0`.
- Start Spring on the laptop (`make core`, or `services/core/mvnw spring-boot:run`). Windows Firewall must allow
  Java on port 8080 for private networks.
- Phone Safari: `http://<laptop-ip>:8080/health` must answer.
- App > الإعدادات: server URL `http://<laptop-ip>:8080`, then "فحص الاتصال". iOS asks for local network access the first
  time: allow it.

## What is where

| Path | What |
| --- | --- |
| `Hadaq/Core/` | Foundation only, unit-tested: contract models (`Models.swift`), snake_case JSON with microsecond times (`HadaqJSON.swift`), requests and multipart (`HadaqAPI.swift`), quality warnings, corner order, queue states, wall progress, EXIF dates (`CaptureRules.swift`) |
| `Hadaq/Capture/` | Camera, level and GPS, face hiding and blur score (`ImageChecks.swift`), capture screen, corners screen, import metadata |
| `Hadaq/Queue/` | SwiftData record (`QueuedCapture`), saving and reset (`CaptureStore`), upload, retries and polling (`Uploader`), queue screen |
| `Hadaq/Tasks/` | Registry and survey cache (`TaskStore`), task list, wall screen with Import from Photos |
| `Hadaq/Settings/` | Server URL, user picker, connection check, Reset |
| `Hadaq/Assets.xcassets/` | App icon (`AppIcon`, one 1024 px PNG): "حَدَق" in Reem Kufi (SIL Open Font License, the web's brand font) over the four photo groups, on the web's dark earth; build setting `ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon` |
| `Hadaq/Resources/` | Copies of `contracts/v2/examples/registry.json` and `survey.json`, used until the phone has reached Spring once |
| `Support/Info.plist` | Camera, location, photo library and local network texts; http to the laptop (ATS, hackathon only); Files app sharing |
| `Tests/HadaqCoreTests/` | `swift test`: the models against `contracts/v2/`, multipart bytes, queue rules |

## How it behaves

- **Quality never blocks a shot.** Tilt over 5°, movement, bad light and no scale reference go into `quality.warnings`.
  The camera names only what is wrong right now ("مائل 8°", "يتحرك", "الإضاءة: معتمة"); when all three pass it is one quiet
  "جاهز", so the preview stays clear while aiming. The مقياس toggle is an input, not a status, and is always there.
  `quality.warnings` keeps the full English list either way. Under the shutter is "2 / 4", the shot you are on.
  **Tap the group guide to fold it** to its one-line title (and tap again to open it); the choice is remembered
  between shots and sessions. While it is open the dashed frame drops its own label, which the guide repeats.
- **Privacy:** every photo is drawn upright, Vision finds faces, they are pixelated, and only that version is written
  to disk and uploaded. `faces_hidden` is the count after a real check, so Spring does not hide faces a second time.
  If Vision cannot run, it is sent as `null` (the corners screen says so in orange) and Spring checks the photo itself.
  If faces were found but could not be pixelated, the photo is refused. A face Vision simply misses still goes up as
  `0` and Spring does not recheck it: check step S1.3 on real faces.
- **Main page (Tasks):** one Hadaq header ("مهام اليوم", site and due time, chips for offline and demo data), a
  progress card (shots done, the server's survey title small, "تابِع" straight to the next shot's camera), a card per
  building with a still of the 3D facade, Arabic wall names made from the facing direction and main facade
  (`WallNames` in `Core/WallShots.swift`; W01 azimuth 270 → "الواجهة الغربية الرئيسية") with the codes small, and
  one "before you leave" line. Shots read "اللقطة 2 من 4 · وسط يسار الجدار"; the C codes stay small.
- **Agent tab (المساعد):** the same Orchestrator chat as the web's Agent tab: `POST {agents}/agents/chat` with
  `message`, `building_id`, `session_id` (one per chat, "محادثة جديدة" starts another). The agents address is
  Settings > عنوان المساعد; empty = the website's agent, the hosted backend on Railway
  `https://hadaq-api-production.up.railway.app` (the address Vercel uses; it can take a while to answer after an
  idle spell, and runs the mock plan unless an LLM key is set there). On site, enter the laptop's `http://<ip>:8100` after `make agents`. Answers keep the web format (bold, bullets, Arabic right to left,
  English left to right); evidence ids open the record from Spring (`GET /evidence/{id}`); "بانتظار موافقة الخبير"
  and unverified numbers are shown as the agent returns them. Code: `Agent/AgentView.swift`, `Core/AgentAPI.swift`.
- **Wall groups, in order:** a wall is too wide for one sharp photo (W01: 32.8 m), so it is shot as groups of two
  columns, full height: `C1-C2`, `C3-C4`, `C5-C6`, `C7-C8` (about 8.2 x 7.2 m each, close to a 4:3 photo). The group
  is the capture's `segment` (the contract allows "full" or a column range). The wall screen draws the 4 x 8 zone grid
  (R1 at the bottom, C1 on the left) with the groups: done (sage, ✓), next (gold), waiting (dim). Only done groups
  and the next one can be shot, so the order holds. The camera shows the grid with the current group, where it is in
  metres, and a dashed frame with its proportions; after each save it moves to the next group. Column ranges from
  the survey are used when Spring sends them; while it asks for `["full"]`, the groups are the app's guide and Spring
  keeps the task "partial" (`WallShotPlan` in `Hadaq/Core/WallShots.swift`).
- **3D guide (B01 only):** the wall screen shows Qasr Salwa in 3D (SceneKit) with the 4 x 8 zone panels floating
  40 cm in front of the main facade, as on the web twin: the current group gold with a pulsing frame, done groups
  sage. Drag to turn, pinch to zoom, tap a panel to shoot its group, ↺ to reset the view. The camera banner shows the
  same scene framed on the current group. The model is `Hadaq/Resources/b01_v3.glb`, a copy of
  `apps/web/public/models/b01_v3.glb` (13 MB, AI-generated, placeholder location: labelled on screen), read by
  `Tasks/BuildingModel.swift` (a small GLB reader, no converter or package). Other walls fall back to the flat grid.
- **Corners:** for a group shot the handles start where the camera's dashed frame fell on the photo
  (`FrameGuideMath`, portrait shots), and a 3x magnifier shows what is under the finger while dragging. Handles 1 to 4 (top-left = the C1 end, then clockwise). They are re-sorted into contract order on save, so
  crossed handles still give a valid wall. "كامل الصورة" sends `corners_px: null` (Spring then uses relative scale).
- **Offline queue:** a photo is saved as `Documents/captures/<client_uuid>.jpg` plus `<client_uuid>.json` (the exact meta
  that is sent), visible in the Files app under On My iPhone > حدق.
- **Sync:** the queue drains when the network comes back, right after a capture, and every 15 s. Each retry sends the same
  `client_uuid` and the same meta bytes; Spring answers a repeat with `duplicate: true`, so a photo is stored once.
- **Errors:** no network or a 5xx keeps the photo queued. A 4xx (Spring refused the meta) marks it "رفضها الخادم" and waits
  for the retry button. If Spring's analysis failed, retry calls `POST /captures/{id}/retry`. An upload cut off by closing
  the app goes back to the queue on the next launch.
- **Status:** while a capture is uploaded or processing, the app polls `GET /api/v2/captures/{id}` every 3 s and shows
  the findings count and an urgent badge when it is analysed.
- **survey_id** is sent only when the survey came from Spring. The bundled example survey's id is not real, so photos
  taken before the first sync go up without one (Spring still files them under the wall).

## Test on the phone (the plan's "Done when" lines)

S1:
1. Tasks tab ("مهام اليوم"): the progress card says "0 من 4 لقطات" and "تابِع: اللقطة 1 من 4 · الطرف الأيسر الجدار";
   the قصر سلوى card shows the 3D still and the row "الواجهة الغربية الرئيسية" (B01 · W01 small) with "لم يبدأ".
   "تابِع" opens the camera on shot 1. After saving, the camera says "اللقطة 2 من 4 · وسط يسار الجدار" and the
   wall screen's grid shows C1-C2 with a ✓ (dim groups cannot be tapped).
2. Hold the phone upright: within 5° the chips show only "جاهز"; tilt it and "مائل n°" appears in copper.
3. Photograph someone's face (or a face on a screen): on the corners screen the face is pixelated and the line
   "أُخفي 1 وجه" shows.
4. Drag the four corners onto the group's corners (the screen names the group), "حفظ".
5. Photos tab > the photo > the meta: every field of `contracts/v2/examples/capture_meta.json` is there. In the Files app
   the `.jpg` (face hidden) and `.json` are in `captures/`.
6. Wall screen > "استيراد من الصور": a site-visit photo keeps its original date (check `captured_at` in the meta).

S2 (with Spring running, `AI_MODE=mock` is fine):
1. Airplane mode on. Take 3 photos of the printed At-Turaif wall, one with a face. The Photos tab shows the offline
   banner and "بانتظار الاتصال" three times.
2. Airplane mode off (rejoin the hotspot). Within 15 s: "جاري الرفع", "قيد التحليل", then "تم التحليل" with the findings
   count, and "عاجل" when a finding is urgent.
3. On the laptop: exactly 3 new captures (`GET http://localhost:8080/api/v2/buildings/B01/inspections`, or the database
   table `captures`), faces hidden in `/api/v2/captures/<id>/file`, `corners_px` and `quality` filled.
4. Pull to refresh on the Photos tab and toggle airplane mode again: still 3 captures on the server. A repeat upload
   (for example when the answer was lost on the way back) carries the same client_uuid, and Spring answers it with
   `duplicate: true` instead of storing a second copy.
5. Settings > Reset clears the phone for the next run.

Blur score calibration (no cut-off exists yet; `quality.blur_score` is only recorded):
1. One wall, same light and distance: 5 sharp shots (no "يتحرك" warning), then 5 blurry ones (move the phone during the
   shutter). Sharp first, so the order tells them apart.
2. Files app > On My iPhone > حدق > `captures`: AirDrop the `.json` files to the Mac, then in that folder:
   `for f in *.json; do jq -r '[.captured_at, .quality.blur_score, .device] | @tsv' "$f"; done | sort`
3. Add a cut-off (as a warning, never a block) only if every sharp score is clearly above every blurry one, and
   write down the device code and the wall. The score covers the whole photo, faces pixelated, so texture and
   framing move it too: repeat on a second wall before trusting one number.
