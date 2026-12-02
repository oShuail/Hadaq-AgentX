# Hadaq handover

Read this first when you start a session (human or AI). Update it before you end one.

**Challenge requirements, gaps and plan:** [docs/challenge-plan.md](docs/challenge-plan.md) (Arabic). **Agents reference:** [services/agents/README.md](services/agents/README.md).

**How to update:** rewrite "Current state", "Known issues" and "Next steps" so they stay true (do not just append), then add one entry at the top of "Session log". Keep it short: what changed, why, what is left.

---

## Current state (2026-11-29: UI round 3: camera view, damage map on a picture, PDF report, rain / sand / heat simulation)

| Area | State | Owner |
| --- | --- | --- |
| Web app (`apps/web`) | Working. Budots-style 3D twin of Diriyah in three.js with the **Courtyard HUD** (design 3): the map is full screen and four corner towers sit over it (brand and tabs top left, status and the Layers menu top right, views and About bottom left, the panel bottom right), a sun-arc clock bottom centre, and sensor readings pinned to the B01 facade. Clicking a twin building opens its own page at `/building/<id>` (not a popup); Qasr Salwa takes two clicks, the first shows its reading cards on the map. Activity's two-minute B01 run (Saleh) controls the sensor simulator through the API; the map, twin panel and building page show the live WebSocket readings | Omar (twin), Turki (shell), Saleh (sensor run) |
| Building pages (`src/building/`, list in `src/twins.ts`) | **B01 Qasr Salwa (قصر سلوى)**: our model with the wall zone grid, wall condition, sensors, camera, activity, agent. **B02 AL Turaif House**: opened from "palace of Nasr" on the map, shows the Sketchfab scan with placeholders (no registry, sensors or camera yet). New on B01: the **Damage map** section (`DamageMap.tsx`: the agent's latest report drawn on its photo, numbered marks, colour key by damage family, treatment card, zone grid toggle) and a **Damage** layer next to Moisture and Risk that colours the grid and the 3D wall the same way (also in the layer pill above the sun clock on the map, where Damage is the default). The camera shows how many faces were hidden. The Activity feed shows damage reports as cards; the chat suggestions cover damage (one in Arabic) | Omar |
| 3D map data (`apps/web/public/site/`) | Baked and committed (about 9 MB): OSM + Microsoft footprints, Esri imagery, AWS terrain, 76k palms. No keys needed | Omar |
| Focus building model | B01 is named Qasr Salwa (قصر سلوى). Model `apps/web/public/models/b01_v3.glb` (decimated Meshy citadel from `assets/turaif/`), placed by `contracts/building_b01.json` `base_line` and `azimuth_deg` | Omar |
| Real scan | AL Turaif House (Sketchfab embed, by ATS) is the 3D view of the B02 page. Our own photogrammetry scan is not done | Omar |
| Agents (`services/agents/`) | Three LangGraph agents: Orchestrator, **Damage and Treatment** (new) and Simulation and Advisory. The damage agent maps the latest photo's detections onto the team's treatment table (`hadaq_agents/treatments.json`: 11 damage types in Arabic and English) and, on its own when a photo with new or grown damage is analysed, sends a damage report (type, zone, severity, treatment, materials, tools, source) for expert review. Mock mode answers in Arabic and English. LLM settings fixed for the current models (no `temperature`, which they reject; `max_tokens` 16000; effort `medium`; server-side fallback; cached system prompt; 90 s timeout) and a labelled fixed-plan answer if the LLM fails. The real LLM path is checked by a contract test against a stand-in Messages API, not yet with a real key. **v2 look-alike table (O1):** `hadaq_agents/lookalikes.json` holds DGDA's 7 look-alike pairs (Q8) with the evidence that tells them apart; `lookalikes.lookalike_for(finding)` turns a v2 Finding into the contract's `Lookalike` or `None` (the dark-stain pair only on row R1). **v2 chain (O2):** `hadaq_agents/chain.py` turns a capture's findings into `CaptureResults`: change, suspected referral, look-alike, priority (`priority.py`, B2: DGDA Q4 criteria, Q14 levels, a 7-day forecast crossing makes a zone at least high; weights ASSUMED), cited work order drafts from the treatment library v2 (`treatment_library.json`, B1: three severities per type, category citations, every row `team_proposal` until a conservator confirms it), a work order verifier and an Arabic/English summary ending "القرار النهائي للمختص" (LLM rewording optional, checked). Chat tool `get_latest_inspection` reads the core API (`CORE_URL`). See `services/agents/README.md` | Omar (agents task owner) |
| AI worker (`services/ai`, A3) | **On `main` (Turki's, PR #14).** `make ai` serves `/agents/*` and `/ai/*` on :8100. `POST /ai/process`: 202, then fetch the photo, hide faces again (YuNet), rectify with the 4 corners to wall metres (`hadaq_vision/rectify.py`), detect, build v2 findings (`hadaq_vision/findings.py`, ASSUMED severity thresholds, boxes outside the wall dropped), run the agent chain (`hadaq_agents.chain.process`: change, look-alike, priority, cited work orders, summary; with `SIM_URL` set it asks the simulation service for the 7-day forecast crossings, only a real or cached forecast counts) and post the multipart callback. Mock detector by default (labelled synthetic); the real model with `HADAQ_DETECTOR=rfdetr HADAQ_CHECKPOINT=...` (A2) | Turki (built), Abdurhmn (model) |
| Photo privacy (`services/api/hadaq_api/privacy.py`) | Faces are hidden (pixelated and blurred) before an uploaded photo is stored; YuNet face detector from the OpenCV Zoo (`models/`, MIT licence alongside). The count goes into the `new_photo` event payload (`privacy`). `PRIVACY_BLUR=false` turns it off. Needs `opencv-python-headless` (run `make setup` again) | agents task owner (review: Turki) |
| Challenge fit (`docs/challenge-plan.md`, Arabic) | Organisers' requirements and scoring, what we have, gaps, prioritised plan. Built: damage types, treatments, materials and tools, damage map with a colour key, face hiding. Not built: real photos, expert review screen, accuracy check against an expert, a run with the real LLM key | abooda7m |
| Simulation service (`services/simulation`, B3, :8200) | **On `main`.** `make simsvc`. `POST /sim/run` answers what the core forwards with `SIM_URL`: a `SimulationResult` plus `first_critical_hour`, `coupling` (approved findings change their zone: eroded base soaks up more, plaster loss and cracks absorb more, grooves concentrate runoff, voids dry slower; all ASSUMED) and `weather_provenance`. WeatherSpec mode `forecast`: the 7-day Open-Meteo forecast, then the cached forecast, the real 2023-01-05 storm, a synthetic storm. Any row count, per-zone factors | Basma (built by Omar) |
| Vision tools (A1, A2, A4) | **On `main`, not run on photos yet.** `tools/split_by_wall.py`, `tools/prelabel_sam3.py`, `services/vision/LABELING.md`, `hadaq_vision.train` (six glossary classes), `hadaq_vision.thresholds` (recall >= 0.8 per class), `hadaq_vision.evaluate` (report.json, confusion.png). `RfdetrDetector` takes the glossary ids and `services/vision/thresholds.json`. Tested on made-up data only | Abdurhmn (tools by Omar) |
| Whole-loop test (`.github/workflows/e2e.yml`, `tools/e2e_check.py`, `make e2e`) | **Runs on every PR and push to main.** MariaDB, the core from source with `AI_MODE=remote` and `SIM_URL`, the AI worker and the simulation service; it plays the phone, the conservator and the site manager (35 checks: upload, dedupe, findings in wall metres, priority, look-alikes, cited work orders, the agent's summary, 403/409, review, approve, site priority, simulations through :8200 with coupling, the forecast, a second photo coming back unchanged). Mock detector: plumbing, not accuracy | Omar |
| Simulation, vision, devices | Scaffolded and tested (see each team guide in `docs/team/`). Saleh: the camera simulator generates a fixed synthetic wall series locally when no photos are present; API and vision recognise the growing R2C5 crack with synthetic provenance | Basma, Abdurhmn, Saleh |
| Sensors (B01) | **Working end to end, together with Saleh's two-minute run.** 9 sensors (S01 to S09: base, mid and upper moisture, temperature, humidity, crack gauge, tilt) from `devices/sensor-sim/` over MQTT, or HTTP when there is no broker. The API gives each sensor a health status (ok, suspect, fault, stale, no_data) and a trend (`GET /buildings/B01/sensors`, `/sensors/{id}`, `/zones/{zone_id}`, `/devices`); the agents read them through `get_sensor_overview`, `get_sensor_history`, `get_zone_detail`; the web shows a trend line and the status per sensor. The brick node (S01 to S03) is still simulated with `--include-real` | Saleh, Turki |
| Core API (`services/core`, Spring Boot, :8080) | **On `main` (PR #12, #13, #14).** The whole v1 contract in Java 21 / Spring Boot on MySQL/MariaDB (`hadaq_db`): same paths, JSON, MQTT topics and `/ws/live` as `services/api`, checked against every team client (sensor simulator, camera, vision worker, agents in mock mode, web app). Built-in demo like the hosted site (live sensors, camera, mock detections, a startup storm simulation; `DEMO_*=false` turns parts off). **v2 (inspections) built**: every route of `contracts/README.md` "v2" under `/api/v2` (registry, surveys with a seeded one, captures with dedupe and face hiding, AI worker dispatch and callback, review, approve, site priority, evidence, the five new live channels). `AI_MODE=mock` (default) analyses captures with a built-in synthetic stand-in; `AI_MODE=remote` calls `AI_URL` (the AI worker, `make ai`). 35 tests, including the v2 examples in `contracts/v2/examples/`. See `services/core/README.md` | Turki |
| Surveyor app (`apps/ios`, S1 + S2) | **On `main` and `saleh/ios-capture`. Xcode 26.2 built and launched it on Saleh's iPhone 17 Pro Max. Its task, wall, queue, settings, camera and corner screens now use the web Courtyard HUD palette (merged into `main`). Spring is not running on the Mac, so the phone's registry, survey and upload requests timed out. The S1 and S2 phone checklist is not yet fully verified.** SwiftUI, iOS 17: task list from `GET /api/v2/surveys` and `/registry` (cached on disk, bundled contract examples before the first sync), guided camera (level within 5°, steady, light, scale toggle; warnings never block), faces pixelated on the phone before anything is saved, four corner handles (`corners_px`), Import from Photos with the EXIF date, SwiftData offline queue, upload to `POST /api/v2/captures` with the same `client_uuid` on every retry, polling `GET /captures/{id}` for status, findings count and urgent, Reset in Settings. See `apps/ios/README.md` | Saleh (written by Omar) |
| Inspection review page (`apps/web/src/inspection/`, O4) | **On `main`.** `/inspection/<id>`: the rectified photo with numbered marks placed by `box_wall_m` (or a drawn wall when there is no photo), the urgent banner with DGDA's Q14 action text, one row per finding with Accept, Correct (type and severity, with a note) and Reject, Approve (disabled while anything is pending), Print (an Arabic A4 report: map, priority table with every correction, cited work order drafts, "القرار النهائي للمختص"). Reloads on the core's `finding`, `review`, `inspection`, `work_order`, `capture` messages. Linked from the building page and the Activity tab ("Field inspections"). `api/core.ts` has `registry`, `inspection`, `buildingInspections`, `review`, `approve`. Shows the agent's Arabic summary (`Capture.summary_ar`, since #22) under the urgent banner and in the print. The whole flow runs against Spring in the e2e job; **not yet clicked through by a person against Spring** | Omar |
| Map: next 7 days (O6) and survey photos on the 3D wall (O5) | **On `main`.** Moisture layer: a card above the sun clock runs the 7-day forecast through the core twice (as it is, drainage fixed), with the weather line, a play bar driving the zone colours, and the what-if for the zone that crosses first (or the selected one). Survey photos: the newest rectified photo over Qasr Salwa's facade with numbered marks by escalation; a click opens the review page; "Survey photos" in Layers. Checked in Chrome against a stand-in core | Omar |
| Phones (30 Nov) | **On branch `omar/mobile-hud-2` (stacked on `omar/problems-risk-reveal`).** One `@media (max-width: 640px)` block at the end of `styles.css`, no component changes. The map: one top bar (brand at one end; layers count, live dot, language and bell at the other), the tabs in one row you swipe sideways (before, they wrapped and the layers bar covered Simulation and Approvals), every panel a bottom sheet with a handle, the bell list full width under the bar, the HUD back at full size (the desktop `zoom: 0.8` made finger targets about 29 px), safe areas for the notch and home bar. The building page: a shorter 3D view (44vh) so the wall condition shows sooner. Checked at 390 x 844 in Arabic and English, every tab | Omar |
| Building page: problems always, risk after the agent (30 Nov) | **On branch `omar/problems-risk-reveal`.** Qasr Salwa's 3D model always shows pins for what is wrong with the wall (`twin/problems.ts`): **رطوبة** (moisture), **تشقق** (crack) and **تآكل** (erosion), one pin per zone with an icon and a pulsing dot. They come from the latest damage report, the camera's detections, moisture alerts and wet zones in the simulation, plus a fixed B01 set (moisture R1C3, R1C6; cracks R2C5, R3C2; erosion R1C4, R1C8) so the wall is never clean. The Damage layer of the side grid paints the same zones and its legend shows the three kinds. **Risk is hidden** (the "الخطورة" badge, the Risk tab, the red boxes on the model, "مناطق تحتاج متابعة", the zone's risk) **until the agent answers a question in the chat on that page**: then the boxes fade in on the 3D wall, the grid switches to Risk and a note says "حدّد الوكيل N مناطق خطرة على الجدار". Opening the page again hides it again. On this page the risk labels hang under the wall so they never cover the pins; neighbouring labels no longer overlap (the "LC5" bug, also on the map) | Omar |
| UI round 3 (29 Nov, evening) | **Camera** (`panel/CameraFeed.tsx`): a security-camera view (REC, running clock, grain, scan lines, vignette), detections drawn on the wall through its corners, a wall-grid toggle and full screen (button or double click). **Damage map**: the straight-on picture of the wall with the zone grid on by default and the marks mapped through the wall; the legend, list, treatment card and "before any repair" sit behind "تفاصيل N نتائج". Both pictures and where the wall sits in them are in `camera/wallPhoto.ts` (`quad` = TL, TR, BR, BL of the wall face in picture pixels). **Zones to watch** (`building/WatchBoard.tsx`): tiles with a small facade drawing, the zone, its level and why. **Field inspections**: when the core (:8080) is unreachable, `api/core.ts` answers inspections, reviews, approval and the registry from `inspection/sample.ts` (three inspections built from the contract example; changes live for the session). **Activity** (`panel/EventFeed.tsx`): one line per event, details on a click, four by default. **Report PDF**: "أرسل تقرير التلف للمختص" also saves `hadaq-damage-report-B01-<date>.pdf` (`chat/reportPdf.ts`: HTML pages turned into images, so Arabic stays right; 3D zone pictures when the map is open). **Simulation tab**: next week's real forecast at the top (Open-Meteo, fetched by the browser, last answer kept in localStorage), three hazards (rain, sand storm, heat) at three strengths, and a box that reads a typed request in Arabic or English (`sim/hazards.ts` `parseRequest`). Rain goes through the core when it is up; sand and heat, and rain with the core down, run in the browser (`sim/hazards.ts` `runHazard`, ASSUMED parameters). The map's 7-day card also falls back to the browser model. No "HADAQ" or "بيانات محاكاة" on the building page either | Omar |
| UI round 2 (29 Nov, afternoon) | **Agent chat:** when an answer cites damage findings (`det_*`), the agents service adds `ChatResponse.damage` (optional, see `contracts/README.md`) and the chat draws one card per finding instead of the long text: a 3D picture of the zone taken from the real Qasr Salwa model on the map (`twin3d/zoneShots.ts`, `Twin.snapshotZone`: the building alone, the zone filled and framed in its priority colour, the rest of the grid faint; a flat facade drawing while it loads or when the map is hidden), the type, priority, detector confidence, flags (moisture first, growing, expert to confirm, structural engineer, test a small area), the treatment as numbered steps, materials, tools and what to avoid as chips. A click on the picture flies the map to the zone; one button sends the damage report; the full text stays under "النص الكامل للإجابة". **HUD:** brand is "حَدَق" + "التوأم الرقمي لحي الطريف" + version (no "HADAQ"); no "Simulated data" chip; the sun clock is smaller (330 px, speed is one cycling button); the Damage / Moisture / Risk pill (what the wall grid colours mean) and the 7-day card show only while Qasr Salwa's grid is on the map; Views, About and attribution sit behind a "المناظر" button (bottom corner, click to show, click to hide); an unreachable core now says so in words instead of "Failed to fetch" | Omar |
| UI round (PR #27 to #30, on `main`) | **#27 version**: the release tag shows small next to the brand (`v0.2.0`, `v0.2.0+2` past it); `.github/workflows/release.yml` tags every merge to `main`. **#28 Arabic and English**: Arabic by default (RTL, the HUD mirrors), a switch top right and on the pages, `?lang=en`; every panel, page, print and the 3D tooltips. **#29 Simulation tab (المحاكاة)**: six weather disasters (real 7-day forecast, the real 2023 storm, severe storm, flash flood, five days of rain, wind-driven rain) plus the drainage what-if; zones ranked by hours above critical (24 h+ = critical, ASSUMED); the 3D wall follows the run. **#30 Human in the loop**: `contracts/approval_policy.json` (from DGDA Q4, Q7, Q11, Q14) says what runs on its own and what waits for the conservation engineer (`conservator`) and/or the site manager (`site_manager`); the core files approvals and notifications (`/api/v2/approvals`, `/api/v2/notifications`, live `approval` and `notification`, optional `NOTIFY_WEBHOOK_URL`); the web has an Approvals tab, a bell, a role switch and toasts. `tools/send_test_photo.py` sends one generated photo to try it without the phone | Omar |
| Simulation site data (`contracts/building_b01.json` `site.*`) | Set from Open-Meteo ERA5 by Basma (PR #3): `heavy_rain_days_per_year` 1.91 (2015 to 2025, ASSUMED 10 mm/day threshold), `demo_storm_date` 2023-01-05. Only used by `mode: "replay"` runs, which nothing sends yet (see Known issues) | Basma |

### Run it

```bash
make up && make api      # API on :8000
make agents              # agents on :8100 (HADAQ_LLM=mock works without a key)
make web                 # http://localhost:5173
make sensors             # sensor simulator (MQTT, or HTTP by itself when there is no broker)
make camera && make vision   # camera frames and the mock detector (damage reports)
```

On Windows without Docker or make, one PowerShell terminal per part, from the repo root (start the API first; `make setup` once, or `py -3 -m venv .venv` and the `pip install -e ...` line from the Makefile):

```powershell
$env:MQTT_ENABLED="false"; .venv\Scripts\python.exe -m uvicorn hadaq_api.main:app --port 8000
.venv\Scripts\python.exe -m uvicorn hadaq_agents.server:app --port 8100
.venv\Scripts\python.exe devices\sensor-sim\sensor_sim.py --include-real --transport http
.venv\Scripts\python.exe -m hadaq_vision.camera_sim --folder assets/camera/B01-CAM01 --interval 10
.venv\Scripts\python.exe -m hadaq_vision.worker --backend mock
cd apps\web; npm run dev
```

After pulling the 3D map change, run `cd apps/web && npm install` once (Cesium was replaced by three.js).

### Where things are in the web app

| Path | What |
| --- | --- |
| `apps/web/src/twin3d/Twin.ts` | The scene: loading, views, sun and lighting, layers, hover and click |
| `apps/web/src/twin3d/buildings.ts` | Extruded buildings (Najdi parapets and crenellations, night floodlights) |
| `apps/web/src/twin3d/infill.ts` | Illustrative courtyard ruins inside At-Turaif |
| `apps/web/src/twin3d/focus.ts` | B01 model placement, wall zone grid, attention boxes |
| `apps/web/src/twin3d/{terrain,palms,infra,lights,labels,walkers,sun,siteData}.ts` | Terrain, palms, roads and water, glow lights, place names, visitors, sun position, data loading |
| `apps/web/src/bake/bake.ts` + `apps/web/bake.html` | Re-bakes the site data (dev server only), see `tools/site_data/README.md` |
| `apps/web/src/App.tsx` | Map screen layout and state (tabs, selection, simulation hour) |
| `apps/web/src/hud/` | The HUD towers: `BrandTower` (brand + tabs), `LayersMenu` (status + Layers button and menu), `ViewsTower` (views, About and sources, attribution), `callouts.ts` (which sensor cards get pinned to which zone) |
| `apps/web/src/inspection/` | The review page (O4): `InspectionPage.tsx` (page, urgent banner, approve, print report), `FindingRow.tsx` (Accept, Correct, Reject), `WallPhoto.tsx` (photo and marks), `InspectionLinks.tsx` (links from the building page and Activity), `model.ts`, `review.css` (screen and print) |
| `apps/web/src/TimeBar.tsx` | Sun-arc clock (drag the sun, play, date, speed, Now) and the Damage / Moisture / Risk pill above it (only while the wall grid shows) |
| `apps/web/src/chat/DamageCards.tsx` | The agent's damage answer as cards (`ChatResponse.damage`), 3D zone pictures from `twin3d/zoneShots.ts` |

## Known issues and honesty notes

- **Say it in the presentation, not in the UI (Omar's decision for the POC):** with the core down, the field inspections, approvals, notifications, site priority and surveys are the sample set in `api/coreSample.ts` and `inspection/sample.ts` (hadaq.vercel.app has no `VITE_CORE_URL` yet, so it always shows them); the camera and damage-map pictures are renders of our own AI-generated model (`public/camera/*.jpg`), not photos; sand-storm and heat results come from simple in-browser models with ASSUMED parameters; with no network and nothing kept, the week's forecast is a typical week for the month (no source pill is shown then).
- To use a real photo for the camera or the damage map: put it in `apps/web/public/camera/`, read the wall's four corners in pixels (top-left = column 1 top, then top-right, bottom-right, bottom-left) and change the entry in `apps/web/src/camera/wallPhoto.ts`. A Wikimedia Commons photo of Salwa Palace ("قصر سلوى.jpg") was the plan; this session's workspace could not download it.

- The B01-CAM01 photo folders are empty in git by design. Without an actual wall photo, `make camera` generates illustrative synthetic artwork at 1600 x 1200 with wall bounds `[80, 80, 1520, 1120]`. Replace both folders and remeasure the bounds when the real fixed-camera series is available; no photos have been shared to Drive.
- Activity's sensor run needs the API and `make sensors` (MQTT or HTTP; the API checks that `sim-01` is online in `GET /buildings/B01/devices`). It is unavailable on a static web preview. The API times the scenario events, the simulator sends the nine readings, and the site renders the persisted WebSocket feed.
- In the two-minute run the agent investigates once at the start (`storm_started`, when the wall is still dry); the `moisture_anomaly` about 30 s later falls inside the moisture track's cooldown, so it does not start a second investigation. Ask the agent in the chat after the anomaly for a wet-wall answer. Camera frames and crack detection additionally require `make camera` and `make vision`.
- This Windows/WSL host stops its Docker MQTT broker when WSL becomes idle. Keeping WSL alive enabled two fresh end-to-end sensor cycles and a complete timed sensor scenario including fault recovery. Camera upload, worker comparison and the synthetic provenance event passed twice through the API. The web shows sensor values, the photo detection boxes and the R2C5 attention box on the 3D wall; two mock agent drainage answers returned. This is an illustrative demo, not real photos or a calibrated model.
- Map layers switched off for now (built but hidden, kept in code): car parks and cars, lanterns, street lights, visitors, helipads. Turn one back on by removing it from `DISABLED_LAYERS` in `apps/web/src/twin3d/Twin.ts`.
- B01 is called Qasr Salwa but stands at a placeholder spot west of the real Salwa Palace; the real palace is not a separate outline in our OSM data. Say "placeholder location" if asked, or move it with `base_line`.
- B02 ("AL Turaif House", the OSM "palace of Nasr") has no registry in `contracts/`, so its page has placeholders and the agent does not answer for it.
- Building heights are estimates unless OSM has them. The ruins filling At-Turaif are illustrative, not surveyed. Visitors and cars are simulated. Say this on the slide.
- B01 is an AI-generated model at a placeholder spot, not a survey of a real building.
- Esri imagery is fine for a non-commercial demo with the attribution kept (Explore, About).
- Chrome slows the 3D view to about 1 fps when its window is hidden or covered. That is the browser, not the app. Measured on Omar's laptop (AMD integrated GPU): about 27 ms per frame, roughly 35 fps.
- The real storm (`demo_storm_date`) is not used in the demo yet: the web client (`apps/web/src/api/client.ts` `runSimulation`) and the agent tools (`run_rain_simulation`, `compare_scenarios`) all send `mode: "synthetic_storm"`. The API only fills `demo_storm_date` for `mode: "replay"` with no date.
- The mock agent's answers no longer start with a "[mock agent ...]" label (Omar's decision: say it in the presentation). `GET /agents/health` still reports `"llm": "mock"`; when a real LLM call fails, the fallback answer still says so.
- A replay run needs the internet or a filled weather cache (`data/weather_cache/`). Offline with no cache, the simulation job fails; there is no fallback to the synthetic storm yet.
- Sensor readings carry real timestamps, but the simulator compresses a day into two minutes (`--speed 720`). Rates "per minute" therefore look fast, and the anomaly rate rule (it needs 15 real minutes of history) never fires in a short demo; the absolute 60 %rel rule does.
- A stuck sensor is only caught while another sensor of the same kind is moving, so press **Stuck sensor** during a storm. A wall that is calm everywhere is never flagged (on purpose: the real brick node can sit at one value for minutes).
- `contracts/building_b01.json` gained S07 (base moisture R1C1), S08 (mid-wall moisture R2C3) and S09 (tilt R4C5, unit `deg`). The building page and the facade cards show them; when the panel is open only the zones that need attention get a card.
- `tools/turaif_model/` (the old Cesium district builder) is superseded and kept only for reference.
- Clean-up suggestions (Turki, 2026-11-28; nothing removed, owners decide): `assets/turaif/` is 38 MB of the 62 MB repo (the source Meshy model and textures `b01_v3.glb` was made from; only `tools/turaif_model/` uses it), so it could move to Drive; `apps/web/src/panel/ScanViewer.tsx` is imported nowhere; 12 old merged branches could be deleted. Removing files does not shrink a clone (they stay in git history).
- Two APIs exist for now: `services/api` (Python, :8000) and `services/core` (Spring, :8080, same v1 contract). The hosted demo (Render) still runs the Python one. Retire `services/api` once Render runs `services/core`; until then, run one of them, not both, against the same simulators.
- `apps/web/.env.local` files from the Cesium version still have `VITE_CESIUM_ION_TOKEN`, `VITE_DISTRICT_URL`, `VITE_GOOGLE_3D`. They are unused and can be deleted.
- The demo story (`docs/demo-script.md`) still centres on the storm. The challenge makes sensors optional and scores damage types, treatments, materials and tools from real photos, a clear damage map, expert correction and face blurring. Proposed new story: `docs/challenge-plan.md` section 9.
- Damage agent: the crack-width thresholds (2 mm, 10 mm) and the priority rule are ours (`assumed`). The treatment table was transcribed from a screenshot and its source document ("الهيئة") is not named yet. Incompatible repairs, timber decay and structural deformation cannot be found by the current detector classes.
- Start new branches from `main` (`omar/turaif-district` is merged into it).
- Without Docker (no MQTT) the camera simulator now reads the scenario events from the API before each frame, so **New crack** still switches it to the damage series (up to one camera interval, 10 s, later than over MQTT).
- After pulling: run `make setup` (or `pip install -e services/api`) once. The API now needs OpenCV for face hiding; without it the API still starts but stores photos unchecked and logs an error.
- After pulling the demo-variety change: delete `assets/camera/B01-CAM01/baseline` and `damage` once if they were generated before 21 Nov (no `.demo_frames_version` file), then restart the camera and the vision worker.
- The zone value weights (`value_weight_overrides`) are our assumption for the demo, not a heritage assessment. Say so if the risk grid comes up.
- Face hiding is checked in tests with a fixed face box and on wall texture (no false faces), but not yet on real photos with visitors. An upload that is not a decodable image is stored as is with `privacy.checked = false`.
- Damage map colours are per damage family (4), not per type (11): only three hues stay distinguishable for every pair on a map, colour-blind readers included (checked with a palette validator). The type name and number are always next to the mark.
- If two vision batches are posted for the same photo (worker restart), `/detections/latest` returns both; the agent keeps one finding per zone and class.

- The iOS app (`apps/ios`) builds in CI and locally on Saleh's Mac (Xcode 26.2) and launches on the paired iPhone `sasassss`. Xcode logged timeouts for `/api/v2/registry`, `/surveys` and `/captures` at the app's configured `192.168.43.10:8080`; Spring is not running locally and this Mac has no Java runtime or MariaDB/MySQL set up. Camera chips, face hiding, metadata, EXIF, and airplane-mode sync still need the README's phone checks. `Hadaq.xcodeproj` opens in Xcode 26.2; if another Xcode cannot open it, `xcodegen` in `apps/ios` rebuilds it from `project.yml`.
- The phone now sends `faces_hidden: null` when its face check fails (Vision or Core Image error), so Spring hides faces on the server; a 0 still means Vision ran and found no face, which can be a miss, so inspect a real face test photo before using it as evidence. Test shots of a printed wall should not be presented as measured heritage-wall evidence: the app labels every camera/import capture `measured`.
- The forecast needs the internet on the demo laptop; offline the card and the worker say which fallback ran (cached forecast, the real 2023 storm, synthetic). The worker never raises a priority from a replayed or synthetic storm. The core's Java fallback has no forecast.
- Every treatment step is `team_proposal` until a conservator confirms the row (`confirmed_by` in `treatment_library.json`); citations name a Crosby category from DGDA Q7 only.
- The detector is still the mock (labelled synthetic) until A2 has a checkpoint; no accuracy number exists yet.
- `main`'s history keeps `f1b8056`, authored as an AI address before the rule was enforced (rewriting `main` would break every clone two days before the deadline). The CI author check now covers only a new branch's own commits, so pushing a new branch no longer fails on it.
- The phone sends `survey_id` only after it has fetched the surveys from Spring once; photos taken before that go up without a survey (Spring files them under the wall's open inspection with no survey).

## Next steps

- **Everyone (Sun 29 Nov):** `git pull` on `main`; restart the agents service (`make agents` or `make ai`) so the chat gets the damage cards. No new dependencies. The core needs a restart once after #30: it creates two tables (`approval_requests`, `notifications`).
- **Omar:** look at the damage cards on the demo laptop with the real model loaded (the 3D zone pictures need the map open; they wait for Qasr Salwa to load). If the facade grid does not sit on the model's wall in a picture, adjust `base_line` in `contracts/building_b01.json`.
- **Basma (deck):** the approvals slide: what runs on its own and what waits for whom, straight from `contracts/approval_policy.json` (the Approvals tab shows the same table with the DGDA question numbers).
- **Omar:** decide whether a real outside channel is wanted for the notifications (a Slack/Teams webhook on `NOTIFY_WEBHOOK_URL`; mail or SMS would need an in-Kingdom provider). Until then they live in the dashboard.

- **Omar:** name the source document of the "الهيئة" rows in `treatments.json` (`sources.heritage_authority.document`) so work orders can say `approved_library`. O7: `make simsvc` once B3 exists, then run E1.
- **Omar:** click the review page through once against Spring (`make core` + `make ai` + `make simsvc`, a capture, correct one, accept the rest, approve, print). O3: on the demo laptop `ollama pull <model>` and `HADAQ_LLM=ollama:<model> python tools/time_llm.py`, then decide the slide line.
- **Abdurhmn:** everything left is yours and needs the photos: label (A1, `services/vision/LABELING.md`, `tools/prelabel_sam3.py`), split (`tools/split_by_wall.py`, post the counts), train tonight (`python -m hadaq_vision.train --data data/datasets/turaif_v1`), thresholds on valid, `hadaq_vision.evaluate` on test (A4), then `HADAQ_DETECTOR=rfdetr HADAQ_CHECKPOINT=...` in `.env`. Prints for A5.
- **Basma:** B1, B2 and B3 are on `main` (built by Omar so the loop could run; please review them: weights, coupling numbers, the library steps). Your work now: a conservator's eye on `treatment_library.json`, the deck (B5) with numbers from the code, and the submission before Mon 12:00.
- **Everyone:** read `docs/challenge-plan.md` and answer its open questions (section 12). Pull `main` once the integration PR (`omar/integration`) is merged, then `make setup` and `npm install` in `apps/web` once. Your old branches are all inside it; start new work from `main`.
- **Omar:** decide the new demo story and the contract changes for expert review and face blurring (`docs/challenge-plan.md` sections 9 and 10); fill the building pages (wall condition details, camera per wall, per-building agent context); register B02 in `contracts/` when it gets sensors; check the wall zones line up with the B01 facade in the Focus building view; full demo run twice.
- **Agents task owner:** put the LLM key in `.env` (`HADAQ_LLM=anthropic:claude-sonnet-5-5`) and run the chat suggestions in Arabic and English with the real model (no verifier warnings, damage report on a new photo); then build the approval step (approve, then a work order) with the expert review screen once Omar approves the contract changes.
- **Turki:** T5 is done in CI (e2e job: `AI_MODE=remote`, `SIM_URL`); B3 was built, so no `/sim/run` work is left. Next: the same run on the demo laptop with MariaDB, and the demo reset before each rehearsal.
- **AI worker (A3, on `main`, `make ai`):** the core API sends `ProcessRequest` to `AI_URL/ai/process` and expects 202, then the multipart callback on `callback_url`. Finding and work order ids must be new (the core refuses an id that belongs to another capture with 409). `previous_findings` = the non-rejected findings of the wall's last approved inspection. The worker calls `hadaq_agents.chain.process(...)` (it used to import `inspect_capture`, which does not exist, and silently sent findings only; `services/ai/tests` now catches that). The real model: `HADAQ_DETECTOR=rfdetr HADAQ_CHECKPOINT=...` (A2).
- **Omar (contract):** the core made a few choices the v2 spec leaves open (listed in `services/core/README.md`, "Our choices"): what approval does to work orders, what counts as an open finding in `/site/priority`, `faces_hidden_server`. Say if any should change.
- **Saleh (iOS, S1 and S2):** your branch is merged into `main`: pull `main` (keep your local `DEVELOPMENT_TEAM` change). Faces now go up as `null` when the phone's check fails. Install the refreshed Courtyard HUD look on the phone and review readability in camera light and dark conditions. Run through the README's "Test on the phone" list (the plan's Done-when lines), set up Spring Java 21 plus MariaDB/MySQL for S2 and point the app at the Mac's reachable address, calibrate the blur score on the demo phone, then E1 with Omar at Sun 12:00. Distinguish printed-wall test shots from measured heritage-wall evidence.
- **Saleh:** your old `World` class in `sensor_sim.py` was replaced by `wall_model.py` during the integration; your two-minute timing is kept as `devices/sensor-sim/tests/test_demo_run.py`, your fault values (3, 96, 8, 91) and the 3 mm crack cap are in the model. With `make api` and `make sensors` running, use Activity → Play sensor run (Replay restarts, Reset demo restores the baseline). Left: build the brick node and run the simulator without `--include-real` once it streams; film the water-pour shot; tune `K_RAIN` if the run looks too fast or slow on the demo laptop (keep `test_demo_run.py` passing).
- **Whoever does the agents:** the sensor tools are in `tools.py` and both agents have them; with a real LLM, check it skips sensors that are not `ok` and cites the `rd_` evidence IDs from the trends.
- **Basma:** share the `hadaq_sim.cli storms` row for 2023-01-05 (total mm and peak mm/h) for the slide; run a replay once on the demo laptop to fill `data/weather_cache/`. The simulation player is hidden from the map for phase 1; the simulation still runs in the background (risk scores, the agent's drainage question) and the Moisture layer shows each zone's peak in the latest run.
- **Abdurhmn:** try face hiding on real At-Turaif photos with visitors (far and side views) and report any missed face. Demo video shots changed again (HUD layout, views bottom left, readings pinned on the facade in the Qasr Salwa view), see `docs/demo-script.md`.
- **Saleh and Abdurhmn:** rehearse the complete two-minute shot sequence on the demo laptop with all services running, and share the photo series to the team Drive if needed. Replace the illustrative series with a real straight-on source photo and remeasure `wall_bbox_px` when available.

---

## Hosted demo (Vercel + Render)

- Web app: Vercel project `hadaq` (https://hadaq.vercel.app), built from `apps/web`. It reads `VITE_API_URL` and `VITE_AGENTS_URL` (Vercel project settings, Environment Variables); without them it looks for `localhost` and shows Offline.
- Backend: Render web service `hadaq-api` from `render.yaml` (Docker, `infra/render/`): the API with the agents' routes on one port, plus the sensor simulator, camera simulator and mock vision worker in one helper process, all over HTTP (no MQTT). About 380 MB, under the free plan's 512 MB.
- Free plan: the service sleeps after about 15 minutes without visitors and takes about a minute to wake; its disk is wiped on every restart (fresh database, new photos). Open the site a minute before showing it.
- Real LLM answers: add `HADAQ_LLM` and `ANTHROPIC_API_KEY` in the Render dashboard (Environment). Without them the agent runs the mock plan.

## Session log

### 2026-12-02 (Turki): README redesign and brand files

- New `README.md` layout: the logo (light and dark versions), live demo and tech badges, the pitch, how it works, features, architecture, the photo-to-work-order sequence, repo map, getting started, team cards, rules, honesty. Same facts as before plus `services/ai`, `apps/ios`, `make ai` and `make simsvc`.
- `docs/brand/logo.png` (transparent) and `docs/brand/logo-dark-mode.png` (the word in light sand for GitHub dark mode), cut from the team logo.
- `docs/screenshots/`: the map, the live, agent, approvals and simulation panels, the building page and a phone view, taken from hadaq.vercel.app on 3 Dec (Arabic UI). Retake them when the UI changes.
- Hadaq won 1st place at the AgentX Hackathon: added to the README header, the team section and the footer.
- Team photos for Omar and Saleh (`docs/team/omar.png`, `docs/team/saleh.png`) replace their GitHub avatars in the README.
- No code changes.

### 2026-11-30, morning (Omar, with an AI assistant): usable on a phone

- Map screen on phones (<= 640 px): one top bar, tabs in one swipeable row, panels as bottom sheets, full-size touch targets, notch and home-bar safe areas. CSS only (`styles.css`, last block). Left: the inspection review page and `/dashboard` (PR #32, not on `main`) were not checked on a phone.

### 2026-11-30, morning (Omar, with an AI assistant): problems always on the building, risk after the agent

- For the demo: moisture, crack and erosion pins always on Qasr Salwa's 3D wall (`twin/problems.ts`, `WallOverlay.setProblems` in `twin3d/focus.ts`); the side grid's Damage layer and legend match them.
- Risk (badge, Risk tab, red boxes, zones to watch) shows only after the agent answers in the chat on the building page (`AgentChat` `onAnswer`), with a short note over the model. Chat damage cards now select the zone on the page (`onZone`).
- Fixed: two neighbouring risk labels drawn on top of each other ("R1C4" + "R1C5" read as "LC5"). Left: the Damage map section still says "لا تلف في آخر تحليل" when there is no live damage report, even though the pins show problems; the B01 fixed set is demo data (say so in the presentation).

### 2026-11-29, late night (Omar, with an AI assistant): simulation you can read at a glance

- Weather over the whole screen while a simulation plays (`hud/WeatherFx.tsx`, one canvas under the HUD): slanted rain with a grey wash, a sand storm of drifting grains in an ochre haze, or heat glare with rising haze. Strength follows the event; it goes lighter once the result is up so the wall colours read, and calmer with "reduce motion". A forecast run draws the week's real sky (nothing on a calm week).
- Runs are no longer instant: three steps with a progress bar (`STAGES` in `state/useDisasterSim.ts`, about 3 s), the camera flies to Qasr Salwa as the run starts.
- The result is now one card (`RunView` in `hud/SimulationPanel.tsx`): a big "16/32 zones at risk", a mini wall (8 x 4, coloured per hour, click a zone to fly to it), one sentence (worst part of the wall, worst zone and hours), a legend with counts, "if we fix the drainage" as two bars and a percent, a play bar that plays the event once by itself, and the 3 zones to check first (show all on demand). "New simulation" goes back to the inputs.
- Every menu reads smaller so it fits a laptop screen: `zoom: 0.85` on the map HUD (towers, top bar, sun clock, toasts), the side panel's body a step smaller again, and `zoom: 0.88` on the building page's top bar and side panel (end of `styles.css`). The map, 3D labels and weather layer keep their size. During a run the wall shows only the 3 worst zone labels, with short text.

### 2026-11-29, late night (Omar, with an AI assistant): building names back on the map

- Why they were gone: in Arabic (RTL) the CSS2D label layer was pushed off the right edge, so place names, the Qasr Salwa card, the sensor cards on the facade and the zone boxes' labels only showed in English. Fixed with `direction: ltr` on `.twin-labels` (text keeps its own direction).
- Only the places that matter get a label now (`PLACE_NAMES` in `twin3d/Twin.ts`, with Arabic names; cafes, shops and the like are gone), and the names switch with the language (`labels.ts`).
- AL Turaif House (B02, the real Sketchfab scan) has its own card like Qasr Salwa's; a click opens its page.

### 2026-11-29, late night (Omar, with an AI assistant): no "Failed to fetch", locally or hosted

- `api/errors.ts` (`friendlyError`): any request that cannot reach a server shows one readable sentence (client, approvals, surveys, review page, scenarios, sensor run, simulation, forecast); a non-OK answer too, with the status in the console.
- `chat/localAgent.ts`: with the agents service (:8100) down, the chat answers from the treatment table and the six latest W01 findings (cards, report, PDF); sensor and drainage questions get a short answer. The service, when up, always wins.
- `config.ts` `reachable()`: a localhost or LAN backend is skipped when the page is not opened locally, so hadaq.vercel.app (no `VITE_CORE_URL`) never calls `localhost:8080` or opens `ws://localhost` (no failed request, no local-network prompt); live sockets are guarded.
- Checked on hadaq.vercel.app after the deploy: building page, chat (6 cards from the Railway agents), Approvals, Priority, Activity, Simulation (real Open-Meteo week, a rain run): no "Failed to fetch", no localhost request.

### 2026-11-29, night (Omar, with an AI assistant): Railway check, core fallbacks

- Railway (project `thorough-elegance`): `hadaq-api` (Python API + agents + simulators, `infra/render/Dockerfile`) is online and redeploys from `main`; Vercel's `VITE_API_URL` and `VITE_AGENTS_URL` point at it. The Spring core is **not deployed** yet, and Vercel has no `VITE_CORE_URL`.
- Merged Turki's `Turki` branch (core Dockerfile, `railway.json`, `docs/deploy-railway.md`). The core already reads everything from the environment (`PORT`, `DB_*`, `CORS_ORIGINS`, `API_PUBLIC_URL`), so no code change was needed for Railway.
- `api/coreSample.ts`: with the core unreachable, the Approvals tab, the bell, the Priority tab and the survey planner work on a sample set (decisions, reads and new surveys change it for the session).
- Left (Omar or Turki): in Railway add MySQL and a `core` service per `docs/deploy-railway.md` (Root Directory `services/core`, branch `main`), plus `API_PUBLIC_URL=https://<core domain>` and `AGENTS_URL=https://hadaq-api-production.up.railway.app`, then set `VITE_CORE_URL` on Vercel. Once set, the real core replaces the samples.

### 2026-11-29, evening (Omar, with an AI assistant): camera, damage map, PDF, rain / sand / heat

- Why: the camera and the damage map looked like drawings; the risk list, the damage details and the activity feed were walls of text; the field inspections said "core offline"; the report needed a file to send; the simulation tab only knew rain and needed the core.
- Changed: `camera/wallPhoto.ts`, `public/camera/`, `panel/CameraFeed.tsx`, `building/DamageMap.tsx`, `building/WatchBoard.tsx`, `building/BuildingPage.tsx`, `inspection/sample.ts` + `api/core.ts` fallback, `panel/EventFeed.tsx`, `chat/reportPdf.ts` (new deps `html-to-image`, `jspdf`: run `npm install` in `apps/web`), `sim/weather.ts`, `sim/hazards.ts`, `state/useDisasterSim.ts`, `hud/SimulationPanel.tsx`, `state/useForecast.ts`, `Brand.tsx`, sensor values under their labels.
- Checked: `make test` 179 passed, `npm run build`, headless Chrome with the Python API, mock agents, camera and detector: camera full screen, damage map, zones to watch, sample inspections and their review page, PDF download (2 pages, Arabic), the three hazards and a typed request.

### 2026-11-29, afternoon (Omar, with an AI assistant): damage answer as cards, cleaner HUD

- Why: the agent's damage answer was a wall of text; the clock was big; the wall colour pill meant nothing until Qasr Salwa was selected; Moisture showed a raw "Failed to fetch" when the core was off; "HADAQ", "بيانات محاكاة" and the always-open Views box cluttered the map.
- Changed: `ChatResponse.damage` (optional, agents service; `models.py`, `contracts.ts`, `contracts/README.md`), `chat/DamageCards.tsx`, `Twin.snapshotZone` + `twin3d/zoneShots.ts`, `focus.ts` (`framing`, `styleForShot`), `TimeBar.tsx`, `ViewsTower.tsx`, `BrandTower.tsx`, `LayersMenu.tsx`, `api/core.ts` (unreachable core message), `styles.css`. New test: `test_chat_returns_the_cited_findings_as_cards`.
- Checked: `make test` 179 passed, `npm run build`, headless Chrome against the Python API and the mock agents with six seeded findings: cards, 3D zone pictures, fly-to-zone, report button, the core-off message, Arabic and English.

### 2026-11-29 (Turki): the core API on Railway

- `services/core/Dockerfile` (Java 21, two stages, photos under `/data`), `.dockerignore`, `railway.json` (Dockerfile build, health check `/health`) and `docs/deploy-railway.md`: one shared core + MySQL on Railway, so the team sees the same data without a local MySQL. Teammates set `VITE_CORE_URL` to the Railway URL.

### 2026-11-29 (Omar, with an AI assistant): version, Arabic/English, disaster simulation, human in the loop

- #27 version badge and release workflow; #28 Arabic (default) and English with RTL; #29 the Simulation tab (disaster scenarios, which zones need attention first, drainage what-if); #30 approvals and notifications for the conservation engineer and the site manager, from DGDA's answers, in the core (Spring), the contracts and the web.
- Checked: `make test` 178 passed, `npm run build`, core CI (40 tests, 5 new for approvals), the whole-loop job with the approval checks, headless Chrome screenshots of every new screen in both languages (against the simulation service and a stand-in API for the approvals).
- Not merged: the PRs wait for a person. Not done: an outside notification channel (only the webhook hook exists); earthquakes and heat in the simulation (only weather the moisture model can answer).

### 2026-11-28, night (Omar, with an AI assistant): every Phase 2 code task on `main`

- B2 `priority.py` (#17), B1 treatment library v2 (#18), B3 simulation service with forecast and coupling (#19, contract: WeatherSpec mode `forecast`), the whole-loop CI job and the demo runbook (#20), vision tools for A1, A2, A4 (#21), the agent's summary on the review page (#22, contract: `Capture.summary_ar` / `summary_en`), O6 next 7 days (#23), O5 survey photos on the 3D wall (#25), O3 local model option (#24).
- Checked: `make test` (173 passed), `npm run build`, the e2e job against Spring (35 checks, photo to findings in about 2.4 s on CI), O5 and O6 in Chrome against a stand-in core. B3 numbers for W01 with an approved severe base erosion at R1C4, 96 h synthetic storm: 62 h above critical (53 h without the finding, 36 h with drainage fixed), ASSUMED parameters.
- Not done (needs people, photos or the phone): A1 labels, A2 training, A4 numbers, A5 prints, S1/S2 phone checks, B5 deck, E1 on the demo laptop, E2 rehearsals, E3.

### 2026-11-28, evening (Omar, with an AI assistant): Phase 2 integration

- A3 was built twice, by Turki (PR #14, 2nd commit) and Basma (PR #15). Compared on the same photo (example `ProcessRequest`, W01): Turki's merges cleanly, sizes the mock detector to the orthophoto (in #15 two of six mock findings had zero height) and drops boxes outside the wall; it was chosen. Basma's findings unit tests are kept.
- Branch `omar/phase2-integration`: merged PR #14 (survey planner + A3), `omar/lookalikes` (O1), `omar/agent-chain` (O2), `omar/review-page` (O4) and `saleh/ios-capture`. Conflicts: `HANDOVER.md` (both sides kept) and `apps/web/src/api/core.ts` (Omar's `call()`/`CoreError`, plus Turki's `surveys()` and `createSurvey()`).
- Fixed: the worker imported `hadaq_agents.chain.inspect_capture`, which does not exist, so it always sent findings only; it now calls `chain.process` (new test: a photo through the worker comes back with priority, cited work orders and the Arabic summary). `MockAiWorker` look-alike is DGDA's `white_spots`. The iOS app sends `faces_hidden: null` when its face check fails. The CI author check covers only a new branch's own commits.
- Checked: `make test` 136 passed, `npm run build` passes, CI on the PR. Not checked here: Spring and the iOS app (CI only).

### 2026-11-29 (Turki): the AI worker (A3)

- `services/vision/hadaq_vision/rectify.py` (+ `tests/test_rectify.py`, from the task plan): the 4 corners and the wall size give a flat orthophoto at a known px/m (max 8000 px a side), or the whole photo at a relative scale without corners.
- `services/vision/hadaq_vision/findings.py`: detections to v2 findings in wall metres, zone id, severity (ASSUMED thresholds, one place), and new / grown / unchanged against `previous_findings`. The mock's old classes map to glossary ids; `missing_material` in the top row becomes `parapet_loss`. Boxes outside the wall are dropped. Vision now depends on `opencv-python-headless`.
- `services/ai` (`hadaq_ai.server`): adds `GET /ai/health` and `POST /ai/process` to the agents app, so `make ai` serves `/agents/*` and `/ai/*` on :8100. It fetches the photo, hides faces again (`hadaq_api.privacy`), rectifies, detects, builds findings, runs the agent chain when `hadaq_agents.chain` exists, and posts the multipart callback (`results` + `rectified`); any error goes back as `ok: false`. The mock detector is built per photo so its boxes fit the orthophoto, and its findings say `synthetic`.
- `make ai`, `-e services/ai` in `make setup` and CI, `services/ai/tests` in `make test` and CI (2 tests: a photo over HTTP to a fake callback, and a broken photo that reports an error).
- Checked live: core with `AI_MODE=remote` + `make ai`; a 4000x3000 upload with corners came back `analyzed`, `scale: absolute`, 243.9 px/m, 6 findings in the expected zones (crack R2C5 72 cm, base erosion R1C4, parapet loss R4C7 ...), and `/api/v2/captures/{id}/rectified` served the JPEG. After the conservator accepted every finding and approved, the next photo labeled all 6 `unchanged`. `make test`: 90 passed.

### 2026-11-29 (Turki): the site manager plans surveys

- A **المسوحات · Surveys** section in the Priority tab (`hud/SurveyPlanner.tsx`): every survey with each wall's status (لم يبدأ / جزئي / مكتمل), done and missing shots and the due date, reloaded when a capture arrives or after a demo reset; and a **مسح جديد** form (title, surveyor, due date, walls from `/api/v2/registry`, each whole or in 2 or 4 parts) that calls `POST /api/v2/surveys` as `site_manager` and shows the API's own error text. `api/core.ts` gained `registry()`, `surveys()`, `createSurvey()`.
- Checked in Chrome on core alone: an empty title is refused in Arabic; a survey for W01 in two parts is created (C1-C4, C5-C8) and appears at once, also in `GET /api/v2/surveys?assignee=surveyor` for the app; after a capture with `segment: C1-C4` it turned «جزئي» 1/2, missing C5-C8, without a reload; no console errors. `npm run build` passes.

### 2026-11-28, Saleh iOS visual alignment

- Matched the iOS screens to the live web Courtyard HUD's dark earth, gold, pale text and copper line palette, with a compact Hadaq header and mobile camera controls. Kept the capture, privacy, queue and API behavior unchanged. The iPhone target built in Xcode 26.2 and all 20 core tests passed; visual review on the phone and the S1/S2 checks remain open.

### 2026-11-28, Saleh iOS Mac and phone preparation

- Cloned `saleh/ios-capture` on Saleh's Mac. Xcode 26.2 opened the project, selected Saleh's Personal Team and generated its development certificate; the simulator build succeeded. Local `swift test --disable-sandbox` passed all 20 core tests. The only app project change is the two `DEVELOPMENT_TEAM` values, kept uncommitted for review.
- Paired `sasassss` (iPhone 17 Pro Max, iOS 27.0), built and launched Hadaq on it. The app attempted registry, survey and capture requests, but its configured Spring address timed out because no server is running there. The phone checklist and E1 remain open; Java 21 and MariaDB/MySQL are absent on the Mac. Privacy and provenance checks are listed above; no app code or contracts/core changed.

### 2026-11-28, evening (Omar): O4 inspection and review page

- New `apps/web/src/inspection/`: `/inspection/<id>` route in `App.tsx`, review rows with Accept, Correct, Reject, Approve, Print, live reload from the core's v2 channels; "Field inspections" links on the building page and in the Activity tab; `api/core.ts` extended (the plan's "do not make a second client").
- Arabic first (`dir="rtl"`), English in small print where it helps. The urgent action text is DGDA's Q14 row for "عاجل", copied as written. Mark colours reuse the damage families of the building page.
- Checked in Chrome (Playwright) against a stand-in for the core's review routes (403 without the conservator role, 409 after approval, 409 on approve while pending) serving findings from the O2 chain and a labelled synthetic photo: correct one, accept the rest, approve, a second tab updates live, the A4 print shows the correction; the Activity link opens the page and Back returns to the map. Spring itself could not run in that session (Maven Central blocked). `npm run build` and `make test` (129) pass.

### 2026-11-28, evening (Omar): O2 agent chain

- B1 and B2 are not on GitHub, so the chain uses `treatments.json` and a new `priority_fallback.py` (DGDA Q4 criteria and Q14 levels; scores, weights and rules ASSUMED). `chain.py`: change against previous findings, suspected referral, look-alike, priority, work order drafts, `verifier.check_work_order`, template summary with optional checked LLM rewording; `process(request, findings, ...)` for A3. Chat: `get_latest_inspection` on the orchestrator (core API) plus a mock route for "what did the last survey find?". Evidence ids `ins_`, `fnd_`, `wo_`, `cap_` now count as citations in the chat verifier.
- Work order citations say `team_proposal` until the "الهيئة" source document is named in `treatments.json`. No contract change.
- Tests: `tests/test_chain.py` (19); `make test` 129 passed.

### 2026-11-28, evening (Omar): O1 look-alike table

- `services/agents/hadaq_agents/lookalikes.json`: DGDA's 7 pairs from Q8 ("حالات تتشابه في الصورة ويختلف علاجها"), Arabic copied as written, English ours; each pair has its trigger damage types, a row rule, both options with DGDA's treatment, the evidence ids and a short `note_ar`. Evidence catalog: DGDA's 8 items from the Q8 table plus 2 from the Q1 checklist (pest signs, comparison with the previous inspection) for the hole pair, which none of the 8 covers.
- `lookalikes.py`: loader, `match`, `to_lookalike`, `lookalike_for(finding, lang)` returning the contract `Lookalike` or `None`, and `python -m hadaq_agents.lookalikes` for a markdown table. Tests in `tests/test_lookalikes.py` (24); `make test` 110 passed.
- Our assumptions (in the JSON per pair): every crack gets the vertical-crack pair (a finding has no direction); the dark stain is `base_erosion` on R1 only; the smooth-surface pair hangs on the suspected `incompatible_repair`. No contract change.

### 2026-11-28, late night (Turki): T5, the core side

- Neither `/ai/process` (A3) nor `/sim/run` (B3) exists on any branch yet, so T5 is the core side plus a rehearsal.  (2026-11-29: A3 now exists on `Turki`.)
- Simulations: with `SIM_URL` set, `POST /simulations` (v1 and v2) goes to `SIM_URL/sim/run` and keeps the answer as it is (extras included); on any failure the Java model runs and says so in `assumptions`; `simulation_done` has `engine_source`. Body documented in `services/core/README.md`. Tested against a stand-in service (good answer, 500, broken answer).
- AI worker rehearsal: core with the real demo settings (`AI_MODE=remote DEMO_CAMERA=false DEMO_VISION=false`) against a stand-in worker in Python that uses our `hadaq_schemas` models like the plan's worker. Two captures: the `ProcessRequest` validates in Pydantic (also with an approved previous finding), the photo downloads, the multipart callback is accepted, `change: unchanged` points at the approved finding, the rectified image is served.
- Found and fixed on the way: Spring sent the JSON bodies chunked (no `Content-Length`), which a plain Python server refused; the core now sends the length. The Java test stand-ins answer 411 to a chunked body so it cannot come back. 35 Java tests.

### 2026-11-28, night (Turki): T4 demo reset and T3 site manager ranking

- T4: `tools/demo_reset.sql` + `tools/demo_reset.sh` (`make demo-reset`, API stopped; finds XAMPP's mysql client on Windows and macOS) and `POST /api/v2/demo/reset` (API running, only with `DEMO_ENABLED=true`). Checked as the plan asks on the real `hadaq_db`: stop core, run the script twice, start core: no open findings, survey back with no shots.
- T3: a **Priority · الأولويات** tab in `hud/BrandTower.tsx` with `hud/PriorityPanel.tsx` (header counts, ranked rows with the Arabic escalation badge, reason, days since the last survey; a click flies to the building) and a ground tint under each twin building by its worst escalation (`Twin.setEscalations`, the plan's colours). Data from `state/useSitePriority.ts` (core API, reloaded on the v2 live channels). New `api/core.ts`, `CORE_URL` / `CORE_WS` in `config.ts`, `VITE_CORE_URL`.
- The tint is a patch on the ground, not the plan's emissive change: the focus model's emissive is already the night glow (`setTime`), so changing it would break the night look. Other twins are flown to by their footprint (`flyTo("twin:<id>")`); Qasr Salwa keeps its own view.
- Checked in Chrome with the web app on core alone (:8080): clean state "0 مبنى تم مسحه · 0 عاجل"; one upload, and without a reload Qasr Salwa became first with «عاجل» and the R1C4 reason; the click flew to it with the rose tint; a demo reset cleared the tint and the list live; no console errors. 33 Java tests, `npm run build`.

### 2026-11-28, evening (Turki): create surveys (contract change, please review)

- v2 had no way to create a survey (only `GET /surveys`). Added `POST /api/v2/surveys` for the site manager (`X-Hadaq-User: site_manager`): body `SurveyRequest` (title, assignee, due, tasks with `required_shots`), answer 201 `Survey` with empty `done_shots` and status `not_started`.
- Changed together, as "Changing v2" asks: `contracts/README.md` (one row), `inspection.py` (`SurveyRequest`, `SurveyTaskRequest`, exported), `contracts.ts` (`TaskStatus`, `SurveyTask`, `Survey`, `SurveyRequest`; `Survey` was missing there), a new example `contracts/v2/examples/survey_request.json`, the regenerated schemas (only `SurveyRequest.json` is new; the other 13 came out identical), and the example in `test_inspection.py`. Nothing existing changed shape.
- `services/core`: the route, with checks (wall exists, column range inside the wall, no wall twice). The seeded survey stays for the demo.
- Checked: 26 Python schema tests, 31 Java tests (the new example validates against the Java DTO; create, list, a partial shot, 403 and 400 cases), web `npm run build`.

### 2026-11-28, surveyor app (Omar, with an AI assistant): S1 and S2

- New `apps/ios/` on branch `saleh/ios-capture`: the capture app (S1) and the offline queue and sync (S2) from the Phase 2 plan, checked against `services/core` (multipart `file` + `meta`, dedupe on `client_uuid`, `findings_count` and `urgent` on `GET /captures/{id}`, 20 MB limit, `{"message"}` errors).
- Changes from the plan's sample code: photos are drawn upright before face detection (the sample pixelated the wrong place on portrait photos), times are decoded with microseconds (Spring writes them; Swift's `.iso8601` rejects them), landscape shots keep their orientation, a capture Spring marked `failed` is retried with `POST /captures/{id}/retry` instead of re-uploading forever, 4xx answers stop the retries, `NSLocalNetworkUsageDescription` added, `survey_id` only for surveys that came from Spring.
- Pushed to `main`. CI on macOS: Xcode 16.4 build succeeded, 20 core tests pass. Not run on an iPhone yet, and Spring was not run against it (Maven Central blocked here). Left: the phone checks in `apps/ios/README.md`, then E1.

### 2026-11-28, review (Omar, with an AI assistant): PR #12 merged

- Reviewed and merged Turki's PR #12 (`bf8dbbe`): `services/core` (Spring Boot 4.2, MariaDB) with v1 and v2. CI green (core job: 30 tests on MariaDB 10.11).
- Open issues: `AI_URL` and `AGENTS_URL` both default to :8100, so the AI worker (A3) must add `/ai/process` to the existing agents app instead of starting a second server on 8100. Run only one backend (`services/core` on :8080, not `services/api` on :8000). For the real demo turn off `DEMO_CAMERA`, `DEMO_VISION` and set `AI_MODE=remote`.
- Task plan doc updated: T1, T2 and the T3 backend marked done; left for Turki: T3 web (priority tab, building tint), T4 demo reset (MariaDB SQL), T5 wiring the real AI worker and forwarding `/api/v2/simulations` to the sim service on :8200.
- Not checked locally: Maven Central is blocked from the review machine, so the build was verified through the GitHub Actions run only.

### 2026-11-28, later (Turki): v2 core API

- Built contracts v2 in `services/core` under `/api/v2`: registry (from `contracts/building_b01.json`), surveys (one seeded: "Qasr Salwa, winter cycle"), captures (202, `client_uuid` dedupe with a unique index, faces hidden when the phone did not check, one open inspection per wall per survey, survey shot marked done), dispatch to the AI worker and the results callback (findings + work orders, replaces a re-analysis), retry, conservator review and approval (`X-Hadaq-User`, 403 / 409 rules), site priority, v2 evidence and live channels.
- No AI worker yet: `AI_MODE=mock` (default) analyses with a built-in stand-in labelled synthetic (the demo wall's six damages, DGDA priority with ASSUMED weights, work orders from `treatments.json`). `AI_MODE=remote` + `AI_URL` for the real one.
- Found: Jackson's snake_case writes `severity_xarea`, not the contract's `severity_x_area` (fixed with an explicit name); Hibernate cannot make unique constraints on MariaDB 10.4 (`SchemaFixes` makes the index with plain SQL).
- Checked: 30 Java tests pass, including Omar's v2 examples validated against the Java DTOs and the remote worker path against a stand-in server; a live upload against `hadaq_db` (202, analysed in under 3 s, site priority urgent with the Arabic reason). Not checked: the real AI worker and surveyor app (neither exists yet), the web review screen (not built).

### 2026-11-28 (Turki)

- Added `services/core`: the core API in Spring Boot (port 8080, as in contracts v2) serving the v1 contract like `services/api`, with the MQTT bridge, `/ws/live`, face hiding (YuNet via OpenCV), sensor health, the moisture rule, Basma's simulation and ABC risk ported to Java, and a built-in demo (ports of the sensor simulator, camera simulator and mock vision worker). It reads `contracts/building_b01.json` and the YuNet model from where they are, no copies.
- `make core`, `make core-test`; a `core` job in CI (MariaDB service). Web app against it: `VITE_API_URL=http://localhost:8080`.
- Checked: 23 Java tests pass (parity with `hadaq_sim` on golden outputs, every v1 route, websocket, sensor health, demo). Earlier on the same code: the sensor simulator over MQTT, camera, mock vision, agents in mock mode (English and Arabic) and the web app all worked against it. Not checked: v2 (not built), a real LLM key, face hiding on real photos of people.
- Found: XAMPP is MariaDB 10.4, where the MySQL JDBC driver drops fractions of seconds; `services/core` uses the MariaDB driver.
- Deleted the merged branch `turki/fix-name`; my work goes to the branch `Turki`.

### 2026-11-28 (Omar, Round 2 day 1)

- Froze contracts v2 for field inspections (surveys, captures, findings, reviews, work orders): `packages/hadaq_schemas/hadaq_schemas/inspection.py`, TypeScript mirror in `apps/web/src/types/contracts.ts`, spec in `contracts/README.md` section "v2", examples in `contracts/v2/examples/`, JSON Schemas for Java and Swift in `contracts/v2/schemas/`.
- The core API (Spring Boot, `services/core`, :8080) is the front door for the surveyor app and the web; Python services post results back to it.
- Damage type ids now follow the DGDA glossary: `rain_gullies` is `rain_grooves`, `holes_burrows` is `voids_burrows` (treatments, agents, web); Arabic names of plaster loss and salts match the glossary.
- `contracts/building_b01.json` W01 gained `width_m` (32.8, derived from base_line), `main_facade`, `visitor_route`, `original_fabric`.
- Checked: 85 Python tests pass, `npm run build` passes.

### 2026-11-27 (Turki)

- Fixed the spelling of my name: Turky is now Turki everywhere (docs, code comments, Makefile, `docs/team/turky.md` renamed to `docs/team/turki.md`). No code or contract change.

### 2026-11-22 (Omar, with an AI assistant)

- The Vercel site showed Offline and "no data": it had no API to talk to. Added a Render backend (`render.yaml`, `infra/render/`), see "Hosted demo". `sensor_sim`, `camera_sim` and the vision worker now take `main(argv)` so the hosted helper can run them in threads.
- Fixed the two-minute run test to a fixed start time (it failed at night in CI).

### 2026-11-21, later (Omar, with an AI assistant)

- Removed the Windows start and stop scripts (`tools/windows/`): the team runs each part in its own terminal. The PowerShell commands are under "Run it".
- Phase 1 focus on damage: hid the simulation player (play, scenario, hour slider) from the map; the Damage / Moisture / Risk buttons stay in a small pill with Damage as the default; the sun clock no longer jumps to the simulated hour; Moisture shows each zone's peak in the latest run. Simulation backend and the agent's drainage question untouched.
- Removed the "[mock agent ...]" label from the start of mock answers.
- Demo variety: the generated camera wall now shows older damage in every frame (holes R3C2 low, rain gullies R3C6, salt R1C7, broken parapet R4C7 and eroded base R1C4, all medium) besides the fine crack R2C5 (low, high once it grows), and the mock detector reports it. The risk grid now mixes low, medium, high and very high: `contracts/building_b01.json` `zones.value_weight_*` (ABC C, the heritage value of each zone) is set, ASSUMED for the demo and labelled so in the file. The mock agent lists damage most urgent first with a priority line, says when every sensor is healthy, and the chat suggestions cover each capability (damage by priority, Arabic treatment, one damage type, the expert report, sensor trust, drainage what-if).
- Agent answers are easier to read: the mock plan writes a bold title per finding or section and "- **Label:** value" bullets (zones as R2C5, sensors with their names, the drainage comparison with a one-line takeaway, moisture as % full), and the web renders them (`chat/AnswerText.tsx`: bold, bullets, evidence IDs as small chips that open the record). The LLM prompt asks for the same format.
- Map: the wall zone grid, the risk labels ("R1C1 · risk high") and the reading cards on the Qasr Salwa facade show only once the building (or one of its wall zones) is clicked; clicking elsewhere hides them again. The building page still shows everything. The first click on Qasr Salwa selects it and shows the cards; a second click opens its page. Other twin buildings still open their page on the first click. The Qasr Salwa view button only flies there; it no longer selects the building or turns the grid on.

### 2026-11-21, integration (Omar, with an AI assistant)

- Put all open work together on `omar/integration`: `abooda7m/agents` (damage and treatment agent, face hiding, damage map), `saleh/data-feeds` (two-minute sensor run, synthetic camera frames, synthetic provenance for mock detections) and `omar/sensors` (sensor health, wall model, sensor tools). Basma's and the older `omar/*` branches were already in `main`.
- Decisions while merging: Saleh's simulator tuning moved into `wall_model.py` (fault values, crack cap) and his timing test became `test_demo_run.py`; `K_RAIN` 0.38 to 0.5 and the run's storm 12 to 25 mm/h so the base passes 60 %rel at about 30 s as in his run; the run works over HTTP too (available when `sim-01` is online by MQTT status or fresh readings); the damage agent uses the crack gauge only when its status is `ok`; the mock agent's sensor lines exist in Arabic too; the run's drying label now says the base stays wet (it does: ponding); the camera simulator follows scenario events over HTTP when there is no broker.
- Checked: 63 Python tests pass (`make test` paths), `npm run build` passes; live runs in the container: MQTT run (storm, anomalies on S07 and S04 at 27 s and 35 s, S04 fault 60 to 105 s and back to `ok`, crack 1.20 to 1.55 mm), HTTP run with `--include-real` (nine sensors, devices online), the mock chat in English (fastest rising sensor, faulty S04 left out) and Arabic, and camera + vision + damage report citing the crack gauge reading. Not checked: the real LLM, the web app in a browser on the merged branch (checked on Omar's laptop after the pull).

### 2026-11-21 (Omar, with an AI assistant)

- Built the sensor part end to end so the agents can read it. New `devices/sensor-sim/wall_model.py`: rain wets the base most, water ponds at the wall foot and keeps the base wet after the rain, base dries slower, daily temperature and humidity, crack and tilt; fault modes spike, stuck and dropout. `sensor_sim.py` now talks MQTT or falls back to HTTP (no Docker needed).
- Added S07, S08, S09 to the registry (base north corner, mid-wall, tilt).
- API: `services/api/hadaq_api/sensors.py` (health and trend per sensor), new routes `/buildings/{b}/sensors`, `/sensors/{id}`, `/zones/{zone_id}`, `/devices`; device online/offline from the MQTT last will; the live `reading` message now carries `status` and `reasons`; faulty, implausible or stuck sensors no longer raise moisture anomalies.
- Agents: `get_sensor_overview`, `get_sensor_history`, `get_zone_detail`; `get_building_status` includes each sensor's status; the mock plan reports the fastest rising sensor and lists the sensors it did not use. One prompt line added.
- Web: trend line and status (fault, check, stale) per sensor in the Building twin panel and the building page (`panel/SensorList.tsx`); facade cards update in place instead of being rebuilt on every reading (they used to flicker and could miss clicks); a **Stuck sensor** button in the demo controls.
- Checked: all tests pass (28, with new ones for the wall model, sensor health and the sensor tools); `npm run build` passes; ran Mosquitto + API + agents (mock) + simulator together: storm, anomaly, automatic investigation citing the sensor trend, spike, stuck, dropout, reset, and the HTTP fallback with no broker.

### 2026-11-21, site run uses live feed (Saleh data feeds)

- Replaced the browser-generated sensor overlay with API-timed scenario events. Play resets and starts the storm, stops it at 35 seconds, faults S04 at 60 seconds and steps S06 at 75 seconds. The device simulator publishes readings over MQTT, the API persists and broadcasts them, and the site plots those actual readings. Replay and reset control the same simulator. Added broker/device availability checks and a scheduler test; web build and 20 Python tests passed.

### 2026-11-21, site sensor playback (Saleh data feeds)

- Added a browser-only two-minute B01 playback in Activity with storm, slow wall drying, S04 fault and recovery, and an S06 crack step. Its synthetic readings update the map callouts, Building twin panel and B01 building page; the latter now uses the registry sensor list when the API is offline. Existing live controls remain available when connected and playback is cleared. Web build and 19 Python tests passed.

### 2026-11-21, full B01 sensor run (Saleh data feeds)

- Ran `demo_reset` → `storm_started` (30 s) → `storm_ended` (24 s) → `sensor_fault` (through recovery) → `new_crack` → `demo_reset` against the live MQTT broker and API. All six sensor timestamps advanced. S01/S04 reached 64.3 %rel; S05 reached 29.8 %rel; humidity rose 28.3 to 77.7 %RH and temperature fell 28.7 to 25.3 degC. S04 reported `fault` at 8.0 %rel, recovered to `ok` after 45 s, S06 rose to 1.602 mm, and reset returned S04 to 18.2 %rel and S06 to 1.196 mm. No code changes.

### 2026-11-21 (Saleh data feeds)

- Tuned the sensor simulator's storm, drying, humidity, temperature, fault and crack curves for the two-minute demo without changing IDs, topics or provenance; added a 30-second scenario timing test to `make test`.
- With no wall photo available, added deterministic locally generated baseline/damage frames as a camera fallback and aligned the mock detector to the measured generated wall bounds. The API now marks mock `detection_ready` events synthetic.
- Python suite: 19 passed with pytest plugin autoload disabled because this host's application control blocks the `xxhash` DLL. Web build passed. Two fresh MQTT/API sensor cycles reached 62–63 %rel at the base within 27 seconds, showed fault quality and a stepped crack. Two camera/API/vision cycles labeled the R2C5 crack grown. The web displayed the photo, live readings and 3D attention box; made narrow crack outlines easier to see. Two mock agent drainage queries succeeded; Drive sharing and an on-laptop rehearsal remain pending.

### 2026-11-21 (abooda7m)

- Read the challenge page (requirements and scoring) and wrote `docs/challenge-plan.md` (Arabic): the idea, what exists, the gaps, the team's treatment table, a prioritised plan, a proposed demo story and open questions.
- Built the Damage and Treatment agent in `services/agents/`: `hadaq_agents/treatments.json` (the team's table: 11 damage types in Arabic and English, detector rules, crack-width thresholds), `knowledge.py` (the rules), four tools (`get_damage_findings`, `get_treatment`, `list_damage_types`, `propose_damage_report`), and `ask_damage_advisor` for the Orchestrator. A photo with new or grown damage now produces a damage report on its own. Trigger cooldowns are per track (damage, moisture). Mock mode answers damage questions in Arabic and English. Reference: `services/agents/README.md`.
- Web: damage reports show as cards in the Activity feed, "Vision finished" lines with no change are hidden, chat suggestions cover damage (one in Arabic), chat text and suggestions use `dir="auto"`.
- Later the same day: the **Damage map** on the building page and the **Damage** layer (grid and 3D); **face hiding** before photos are stored (`privacy.py`, YuNet model with its MIT licence in `services/api/hadaq_api/models/`, `opencv-python-headless` added to the API); LLM settings fixed for the current models (the old `temperature=0` is rejected by them with a 400), fallback to the labelled fixed plan when the LLM fails, `llm_ready` in `/health`; one finding per zone and class when a photo was analysed twice.
- No change to `contracts/` (new details only inside event payloads).
- Checked: `make test` 47 passed (30 new, including a contract test of the real LLM client against a stand-in Messages API); `npm run build` passes; live runs of the API, agents (mock), vision worker and web app: a damage report about half a second after a photo, a second high-priority report when the crack grew, a storm investigation on its own track; Chrome screenshots of the damage map, the Damage layer on the grid and the 3D wall, the privacy badge and an Arabic chat answer. Not checked: the real LLM (no key on this machine), face hiding on real photos of people.
- Merged the latest `main` (PR #4 and #6) into `abooda7m/agents`.

### 2026-11-20, evening (Omar, with an AI assistant)

- Reviewed and merged Basma's PR #3 (`basma/storm-data`): `contracts/building_b01.json` now has `heavy_rain_days_per_year` 1.91 and `demo_storm_date` 2023-01-05 from Open-Meteo ERA5. JSON valid, merged clean; the change in the A score is small.
- Found that nothing runs a replay yet, so the real storm is not used in the demo; added it to Known issues and Next steps. The numbers were not re-checked independently (Open-Meteo was not reachable from the review session).

### 2026-11-20, later (Omar, with an AI assistant)

- Picked UI direction 3 (Courtyard HUD) from five mockups, with the Layers menu from direction 2. Brief and mockups: the "Hadaq UI redesign brief" doc and the "Hadaq UI: five Diriyah directions" canvas on claude.ai.
- Built it: top tabs and the floating panel are gone. Explore = map only; Building twin, Agent and Activity open the bottom-right panel (click the tab again or X to close). Layers is a button top right that opens a menu (click outside or Escape closes it). Views moved bottom left with "About and sources" (model facts, honesty notes, sources). The clock is a sun arc you can drag.
- Sensor readings are pinned to their wall zones with leader lines when the camera is close to Qasr Salwa and the wall zones are on (`setCallouts` in `twin3d/Twin.ts`, built in `twin3d/focus.ts`). Click a card to open that zone. With the panel open they all move to the left so the panel does not hide them.
- The Qasr Salwa view also selects B01, so the Building twin tab shows it straight away. Offline, the sensor list comes from the registry file ("no data").
- Removed `panel/ExplorePanel.tsx` (its parts moved to `hud/`).
- Checked: `npm run build` passes; screenshots at 1440 x 900, 1366 x 768 and 390 x 844.
- `omar/turaif-district` was force-pushed once to fix the committer name on the last two commits (no code change). If you pulled it before, run `git pull --rebase` once.
- Handed out two tasks: the agents (real LLM, autonomy, more tools) and the sensor and camera data feeds for B01 (sensor simulator tuning, camera photo series, vision worker). See `docs/team/omar.md`, `saleh.md` and `abdurhmn.md`.

### 2026-11-20 (Omar, with an AI assistant)

- Switched off five map layers (car parks and cars, lanterns, street lights, visitors, helipads): hidden from the Explore panel and the scene, code kept (`DISABLED_LAYERS` in `twin3d/Twin.ts`).
- Renamed B01 to Qasr Salwa (قصر سلوى) on the map, the panels and `contracts/building_b01.json` (`building.name` only; id stays B01).
- Added full building pages at `/building/<id>` (`src/building/BuildingPage.tsx`, `ModelViewer.tsx`, list in `src/twins.ts`): 3D view, wall condition grid with Moisture / Risk, attention list, sensors, cameras, activity, agent. The map stays loaded and paused behind them; browser back works.
- Clicking Qasr Salwa opens its page with our model. Clicking "palace of Nasr" opens the AL Turaif House page with the Sketchfab scan. The scan popup is no longer used (`ScanViewer.tsx` kept).
- Removed the ornament from the floating panel header.
- Toned down the daytime look: bloom only at golden hour and night, exposure and fill light drop as the sun climbs (`setTime` in `twin3d/Twin.ts`), so noon no longer washes out white.
- Checked: `npm run build` passes; both pages and the back button checked in the browser.

### 2026-11-19 to 2026-11-20 (Omar, with an AI assistant)

- Replaced the Cesium + Google 3D map with a three.js twin modelled on the Budots Media Diriyah twin: imagery-draped terrain, about 10k low-detail buildings, palms, roads, water, car parks, lanterns, simulated visitors, real sun for any date and time, bloom at night.
- Added the open-data bake (`bake.html`, `src/bake/bake.ts`, `tools/site_data/README.md`) and committed the baked pack in `apps/web/public/site/`.
- Placed the Turaif citadel model (`b01_v3.glb`) at B01 with flattened ground, wall zones and attention boxes; clicking it still opens the AL Turaif House scan.
- New UI in the Budots style: top tabs (Explore, Building twin, Agent, Activity), floating panel with views, layers and sources, bottom day clock with a simulation row.
- Removed Cesium (`cesium`, `vite-plugin-static-copy`, `src/twin/district.ts`, `geo.ts`, `focusModel.ts`); added `three`, `three-mesh-bvh`, `@types/three`, `@types/node`.
- Updated README, AGENTS.md, CLAUDE.md rule for this file, `docs/demo-script.md`, `docs/scan-guide.md`, and the Omar, Turki and Saleh team guides.
- Checked: `npm run build` (typecheck + build) passes; views, hover, click, scan popup and night lighting checked in the browser.
