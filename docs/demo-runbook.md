# Demo runbook (E1 and E2)

One laptop runs everything; the iPhone talks to it over a personal hotspot. Follow it top to bottom. Someone who did
not write it should be able to start the demo from it.

## 0. The night before (online)

- `git checkout main && git pull`, then `make setup` and `cd apps/web && npm install`.
- `.env` (copy `.env.example`): `SIM_URL=http://localhost:8200`, `HADAQ_LLM=mock` (or the local model, see O3 in the plan).
- `apps/web/.env.local`: `VITE_API_URL=http://localhost:8080`, `VITE_CORE_URL=http://localhost:8080`, `VITE_AGENTS_URL=http://localhost:8100`.
- Fill the caches while online, then check with Wi-Fi off:
  - forecast: start `make simsvc` and run once `curl -s -X POST localhost:8200/sim/run -H 'Content-Type: application/json' -d '{"building_id":"B01","wall":{"id":"W01","azimuth_deg":270},"scenario":"baseline","weather":{"mode":"forecast","hours":168}}' | head -c 300` (`weather_provenance` must say `forecast`)
  - the 2023-01-05 storm: `make sim` (it caches `data/weather_cache/`)
- Real model (when A2 is done): `HADAQ_DETECTOR=rfdetr HADAQ_CHECKPOINT=data/models/turaif_v1/checkpoint_best_total.pth` in `.env`.

## 1. Network

- Phone and laptop on the **personal hotspot**, never the venue Wi-Fi.
- Laptop IP: `ipconfig getifaddr en0` (macOS) or `ipconfig` (Windows). Write it here: `______________`.

## 2. Start order (one terminal each)

| # | Command | Check |
| --- | --- | --- |
| 1 | MariaDB (XAMPP: Start MySQL) | XAMPP shows it green |
| 2 | `make simsvc` | `curl localhost:8200/sim/health` |
| 3 | `make ai` | `curl localhost:8100/ai/health` (`detector` says which model) |
| 4 | `AI_MODE=remote AI_URL=http://localhost:8100 SIM_URL=http://localhost:8200 DEMO_CAMERA=false DEMO_VISION=false API_PUBLIC_URL=http://<laptop-ip>:8080 make core` | `curl localhost:8080/health` |
| 5 | `make web` | http://localhost:5173 |

Do not run `services/api` (:8000) at the same time.

Windows without make (one `cmd` window each, from the repo folder; `.venv` made once with `py -3 -m venv .venv` and the `pip install -e ...` line of the Makefile):

```bat
:: 2  simulation service
.venv\Scripts\python -m uvicorn hadaq_sim.server:app --port 8200
:: 3  AI worker
set HADAQ_LLM=mock
.venv\Scripts\python -m uvicorn hadaq_ai.server:app --port 8100
:: 4  core (Java 21; XAMPP MySQL running)
cd services\core
set AI_MODE=remote& set AI_URL=http://localhost:8100& set SIM_URL=http://localhost:8200& set DEMO_CAMERA=false& set DEMO_VISION=false
mvnw.cmd spring-boot:run
:: 5  web
cd apps\web & npm run dev
```

Quick UI check with no AI worker: XAMPP, then `cd services\core & mvnw.cmd spring-boot:run` (built-in mock analysis, Java simulation), then the web, then `.venv\Scripts\python tools\send_test_photo.py` for one photo with findings, approvals and notifications.

## 3. Health checks (2 minutes)

- `make e2e`: the whole loop with a generated photo (about 20 checks). It writes test data, so **run `make demo-reset` after it**.
- Phone Safari: `http://<laptop-ip>:8080/health` opens.
- App > الإعدادات: server `http://<laptop-ip>:8080`, "فحص الاتصال" is green.

## 4. Reset before every run

- Core running: `curl -X POST localhost:8080/api/v2/demo/reset` (needs `DEMO_ENABLED=true`, the default).
- Core stopped: `make demo-reset`, then start core again (it reseeds the survey).
- Phone: Settings > Reset (clears the queue).

## 5. Tabs to open

1. The map, Priority tab (site manager)
2. The inspection page `/inspection/<id>` (opens from Activity or from a mark on the 3D wall)
3. Moisture layer, "Next 7 days" and the what-if card
4. The accuracy slide (A4)

## 6. The demo (about 4.5 minutes)

| # | Step | Seconds | Who |
| --- | --- | --- | --- |
| 1 | Site manager: map ranked by risk | 30 | Turki |
| 2 | Surveyor: capture, level, face hidden, airplane mode, sync | 60 | Saleh |
| 3 | Live: dashboard and 3D wall update by themselves | 30 | Omar |
| 4 | Agent: urgent banner, look-alike evidence request, cited work order | 45 | Omar |
| 5 | Conservator: correct one, accept, approve, print | 45 | Basma |
| 6 | Simulation: 7-day forecast, what-if drainage, re-rank | 30 | Basma |
| 7 | Proof: accuracy slide; everything ran on this laptop | 20 | Abdurhmn |

## 7. If something breaks on stage

| Broken | Do this |
| --- | --- |
| AI worker | Restart core with `AI_MODE=mock`: the flow keeps working, results labelled synthetic |
| Simulation service | Nothing: the core runs its Java model and says so |
| Forecast offline | Nothing: the cached forecast, then the real 2023 storm, then a synthetic storm; the card says which |
| iPhone app | Import the photo from Photos, or play the backup clip |
| Real detector | Best checkpoint with honest numbers; the mock only in the labelled backup clip |

## 8. Honesty lines

- Mock detections, synthetic storms and generated photos are labelled `synthetic` on screen. Never call them measured.
- Priority weights, severity thresholds, coupling and moisture parameters are ASSUMED; say so if asked.
- Work orders are drafts that need a field check, and every treatment step is a team proposal until a conservator confirms it.
