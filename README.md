<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark-mode.png">
  <img src="docs/brand/logo.png" width="340" alt="Hadaq logo">
</picture>

# حَدَق · Hadaq

**A digital eye that detects the finest details.**

### عين رقمية تكتشف أدق التفاصيل

توأم رقمي ذكي بوكلاء متعددين يحرس تراث الطين في حي الطريف بالدرعية

<br>

<a href="https://hadaq.vercel.app"><img src="https://img.shields.io/badge/🌐_Live_demo-hadaq.vercel.app-E8792B?style=for-the-badge" alt="Live demo"></a>
<a href="HANDOVER.md"><img src="https://img.shields.io/badge/📋_Start_here-HANDOVER-7A4A1E?style=for-the-badge" alt="Handover"></a>
<a href="docs/challenge-plan.md"><img src="https://img.shields.io/badge/🎯_Challenge_plan-Arabic-C9A57A?style=for-the-badge" alt="Challenge plan"></a>

<br><br>

![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![LangGraph](https://img.shields.io/badge/LangGraph-Agents-1C3C3C?logo=langchain&logoColor=white)
![Claude](https://img.shields.io/badge/Claude-LLM-D97757?logo=anthropic&logoColor=white)
![Pydantic](https://img.shields.io/badge/Pydantic-v2-E92063?logo=pydantic&logoColor=white)
![RF-DETR](https://img.shields.io/badge/RF--DETR-Seg-6E40C9)
![OpenCV](https://img.shields.io/badge/OpenCV-5C3EE8?logo=opencv&logoColor=white)
<br>
![Java](https://img.shields.io/badge/Java-21-ED8B00?logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-4.2-6DB33F?logo=springboot&logoColor=white)
![MariaDB](https://img.shields.io/badge/MySQL_/_MariaDB-003545?logo=mariadb&logoColor=white)
![MQTT](https://img.shields.io/badge/MQTT-Mosquitto-660066?logo=mqtt&logoColor=white)
![WebSocket](https://img.shields.io/badge/WebSocket-Live-010101?logo=socketdotio&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)
<br>
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![three.js](https://img.shields.io/badge/three.js-3D_twin-000000?logo=threedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![SwiftUI](https://img.shields.io/badge/SwiftUI-iOS_17-F05138?logo=swift&logoColor=white)
![ESP32](https://img.shields.io/badge/ESP32-Brick_node-E7352C?logo=espressif&logoColor=white)
<br>
![Vercel](https://img.shields.io/badge/Vercel-Web-000000?logo=vercel&logoColor=white)
![Railway](https://img.shields.io/badge/Railway-Agents-0B0D0E?logo=railway&logoColor=white)
![OpenStreetMap](https://img.shields.io/badge/OpenStreetMap-Map_data-7EBC6F?logo=openstreetmap&logoColor=white)
![Open-Meteo](https://img.shields.io/badge/Open--Meteo-Weather-FF8800)

<br>

<img src="https://img.shields.io/badge/🥇_1st_place-AgentX_Hackathon-D4A017?style=for-the-badge" alt="1st place, AgentX Hackathon">

🥇 **1st place at the AgentX Hackathon**<br>
<sub>Culture and Heritage track · challenge by the Diriyah Gate Development Authority (DGDA)</sub>

<br>

**3 AI agents · 11 damage types · 7 look-alike pairs · 6 weather scenarios · 5 builders**

</div>

---

> The mud-brick walls of At-Turaif have stood for centuries, and every rain still takes a little of them.
> Inspectors walk the site, photograph the walls and write reports by hand, often after the damage has grown.
>
> **Hadaq** watches the walls with them. It shows Diriyah as a **3D digital twin**: click the focus building and you get its
> **live sensors**, its **camera feed**, the **simulated rain impact** on each wall zone and its **risk scores**.
> Behind it, **AI agents investigate on their own**: they map the damage seen in photos to a treatment with its materials
> and tools, and **propose actions for a conservation expert to approve**. The final decision is always the expert's.

> [!NOTE]
> Round 1 runs on simulated sensors, edited photos and an uncalibrated moisture model, all labeled as such.
> One sensor node, in a mud brick we made ourselves, is real. See [Honesty](#-honesty).

## 📸 Screenshots

<p align="center">
  <img src="docs/screenshots/map.jpg" width="900" alt="The 3D twin of Diriyah"><br>
  <sub><b>The digital twin</b> · At-Turaif in 3D, Qasr Salwa with a live twin, the HUD and the sun clock</sub>
</p>

<table>
  <tr>
    <td align="center" width="25%" valign="top"><img src="docs/screenshots/panel-live.jpg" width="200" alt="Live sensors and camera"><br><sub><b>Live</b><br>sensors with their trend and the camera feed</sub></td>
    <td align="center" width="25%" valign="top"><img src="docs/screenshots/panel-agent.jpg" width="200" alt="The agent's answer"><br><sub><b>Ask the agent</b><br>one card per damage: zone, treatment, materials, tools</sub></td>
    <td align="center" width="25%" valign="top"><img src="docs/screenshots/panel-approvals.jpg" width="200" alt="Approvals"><br><sub><b>Approvals</b><br>what waits for the conservation engineer or the site manager</sub></td>
    <td align="center" width="25%" valign="top"><img src="docs/screenshots/panel-simulation.jpg" width="200" alt="Simulation"><br><sub><b>Simulation</b><br>the real week's forecast, rain, sand storm, heat wave</sub></td>
  </tr>
</table>

<table>
  <tr>
    <td align="center" width="72%" valign="top"><img src="docs/screenshots/building.jpg" width="640" alt="Qasr Salwa building page"><br><sub><b>The building page</b> · the wall grid, field inspections, the damage map and the sensors on the 3D model</sub></td>
    <td align="center" width="28%" valign="top"><img src="docs/screenshots/phone.jpg" width="200" alt="On a phone"><br><sub><b>On a phone</b><br>one top bar, swipeable tabs</sub></td>
  </tr>
</table>

<sub>Screenshots from <a href="https://hadaq.vercel.app">hadaq.vercel.app</a>. Round 1 data is simulated and labeled as such.</sub>

## 📑 Table of Contents

- [Screenshots](#-screenshots)
- [How It Works](#-how-it-works)
- [Features](#-features)
- [Architecture](#%EF%B8%8F-architecture)
- [From a Photo to a Work Order](#-from-a-photo-to-a-work-order)
- [Repo Map](#%EF%B8%8F-repo-map)
- [Getting Started](#-getting-started)
- [Team](#-team)
- [Rules](#-rules)
- [Honesty](#-honesty)

## 🔁 How It Works

```mermaid
flowchart LR
    W[🧱 Mud-brick wall<br/>At-Turaif] --> S[📡 Sensors<br/>moisture · temperature]
    W --> P[📷 Photos<br/>camera · surveyor app]
    S --> T[🗺️ Digital twin<br/>3D Diriyah]
    P --> V[👁️ Vision<br/>finds the damage]
    V --> A[🤖 AI agents<br/>damage → treatment]
    R[🌧️ Weather<br/>forecast · storms] --> M[💧 Moisture model<br/>risk per zone]
    M --> T
    A --> T
    A --> E{👷 Conservation expert}
    E -- approves --> O[📝 Work order]
    E -- rejects --> X[Back to the agents]
```

## ✨ Features

### 🗺️ The digital twin (web)
- **Diriyah in 3D** (three.js), baked from open data: OpenStreetMap, Microsoft footprints, Esri imagery, AWS terrain. No keys needed.
- **Courtyard HUD**: the map fills the screen; four corner towers hold the tabs, status, layers and views, with a sun-arc clock.
- **Wall grid** on Qasr Salwa: every zone coloured by damage, moisture or risk. Click a building for its own page.
- **Arabic first**, full RTL, with an English switch. On phones every panel becomes a bottom sheet.

### 📡 Live sensors
- An **ESP32 node inside a real mud brick**, plus a sensor simulator for the rest of the site.
- Readings flow over **MQTT** into the API and out to the map through a **live WebSocket**, pinned to the facade.

### 👁️ Vision
- **RF-DETR-Seg** finds and outlines damage in wall photos (a mock detector stands in until the model is trained).
- A camera simulator and a **surveyor iPhone app**: guided camera, faces pixelated on the phone, offline queue, retry-safe uploads.

### 🤖 AI agents
- **Orchestrator**, **Damage and Treatment**, and **Simulation and Advisory** (LangGraph).
- Maps each finding to the team's **treatment table** (11 damage types, Arabic and English): steps, materials, tools, what to avoid.
- Tells apart DGDA's **7 look-alike pairs**, ranks zones by priority, drafts cited work orders and checks them with a verifier.
- **Chat** answers with a card per finding: a 3D picture of the zone, its priority, the treatment as numbered steps.

### 🌧️ Simulation and risk
- Six weather scenarios: the **real 7-day forecast**, the **real 2023 storm**, severe storm, flash flood, five days of rain, wind-driven rain.
- A transparent moisture model per wall zone and an adapted **ABC risk method**, plus a drainage what-if.

### 👷 Human in the loop
- An **approval policy** built from DGDA's answers says what runs on its own and what waits for the conservation engineer or the site manager.
- Approvals tab, notification bell, role switch and live toasts.

## 🏗️ Architecture

```mermaid
flowchart LR
  subgraph Sources
    ESP[📡 ESP32 brick node<br/>Saleh]
    SIM[Sensor simulator<br/>Saleh]
    CAM[📷 Camera simulator<br/>Abdurhmn]
    IOS[📱 Surveyor app<br/>Saleh]
    PANEL[Scenario panel<br/>Saleh]
  end
  MQTT[(Mosquitto MQTT)]
  API[API + DB + live socket<br/>FastAPI · Spring Boot core<br/>Turki]
  SIMENG[🌧️ Simulation, risk, monitoring<br/>Basma]
  VIS[👁️ Vision worker RF-DETR-Seg<br/>Abdurhmn]
  AG[🤖 Agents: Orchestrator +<br/>Damage and Treatment +<br/>Simulation and Advisory<br/>Omar]
  WEB[🗺️ Web: 3D twin of Diriyah,<br/>panel, chat<br/>Turki + Omar]

  ESP --> MQTT
  SIM --> MQTT
  PANEL --> API
  CAM --> API
  IOS --> API
  MQTT --> API
  API <--> SIMENG
  VIS <--> API
  API -- events --> AG
  AG -- tools --> API
  WEB <--> API
  WEB <--> AG
```

## 🔍 From a Photo to a Work Order

```mermaid
sequenceDiagram
    participant S as 📱 Surveyor / camera
    participant C as Core API
    participant V as 👁️ Vision
    participant A as 🤖 Agents
    participant E as 👷 Expert
    S->>C: Upload a wall photo (faces already hidden)
    C->>V: Analyse the capture
    V-->>C: Findings: type, zone, outline, confidence
    C->>A: New or grown damage
    A->>A: Look-alike check · priority · treatment
    A->>A: Draft a cited work order · verifier
    A-->>C: Damage report for review
    C-)E: 🔔 Notification "waiting for you"
    E->>C: ✅ Approve or ⛔ Reject
    C-)S: Live update on the twin
    Note over E: The final decision is the expert's
```

## 🗂️ Repo Map

| Path | What | Owner | Guide |
| --- | --- | --- | --- |
| `contracts/` | Formats, topics, IDs everyone codes against | All (Omar approves changes) | [contracts/README.md](contracts/README.md) |
| `packages/hadaq_schemas/` | Shared Pydantic models | Turki | |
| `services/api/` | FastAPI gateway, MQTT bridge, SQLite/Postgres, websocket | Turki | [docs/team/turki.md](docs/team/turki.md) |
| `services/core/` | Spring Boot core API (port 8080): v2 inspections (`/api/v2`), the v1 API in Java, a built-in demo | Turki | [services/core/README.md](services/core/README.md) |
| `services/ai/` | AI worker for v2 captures: hide faces, rectify, detect, run the agent chain | Turki (built), Abdurhmn (model) | |
| `services/simulation/` | Weather, moisture model, ABC risk, monitoring rule | Basma | [docs/team/basma.md](docs/team/basma.md) |
| `services/vision/` | RF-DETR-Seg, camera simulator, vision worker | Abdurhmn | [docs/team/abdurhmn.md](docs/team/abdurhmn.md) |
| `services/agents/` | LangGraph agents (damage and treatment, simulation), treatment table, verifier, chat API | Omar | [services/agents/README.md](services/agents/README.md) |
| `devices/` | ESP32 brick node, sensor simulator | Saleh | [docs/team/saleh.md](docs/team/saleh.md) |
| `apps/web/` | React + three.js app (3D twin of Diriyah) | Turki (shell), Omar (twin, chat), Saleh (scenario panel) | |
| `apps/ios/` | Surveyor app (SwiftUI) | Saleh | [apps/ios/README.md](apps/ios/README.md) |
| `docs/` | Team guides, 3D scan guide, demo script, runbook, deploy guide | All | |

## 🚀 Getting Started

**Requirements:** Python 3.11+, Node 20+, Docker, Git. Java 21 and MySQL/MariaDB for the core API.
Windows users: use WSL, or run the commands inside the `Makefile` by hand.

```bash
git clone https://github.com/oShuail/Hadaq-AgentX.git && cd Hadaq-AgentX
make setup        # venv + all Python packages, npm install, git hooks, .env files
make up           # MQTT broker in Docker
```

Then one terminal each:

```bash
make api          # http://localhost:8000/docs
make core         # http://localhost:8080 (Spring Boot core API, Java 21 + MySQL/MariaDB)
make ai           # http://localhost:8100/docs  AI worker + agents (or make agents for the agents only)
make simsvc       # http://localhost:8200/docs  simulation service
make web          # http://localhost:5173
make sensors      # simulated sensors
make vision       # vision worker (mock detector until the model is trained)
make camera       # camera simulator (needs photos in assets/camera/B01-CAM01/)
```

`HADAQ_LLM=mock` runs the agents without a key.

> [!TIP]
> The 3D map needs no keys. It is baked from open data into `apps/web/public/site/`, which is in the repo.
> To refresh it, see [tools/site_data/README.md](tools/site_data/README.md).

**Check everything:** `make test`, `make core-test` and `cd apps/web && npm run build`.

📘 **The full start order for the demo: [docs/demo-runbook.md](docs/demo-runbook.md) · Deploying: [docs/deploy-railway.md](docs/deploy-railway.md)**

## 👥 Team

🥇 **1st place at the AgentX Hackathon** (Culture and Heritage track), built by a team of five.

<table>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://github.com/oShuail"><img src="https://github.com/oShuail.png" width="100" alt="Omar"><br><b>Omar Alshuail</b></a><br>
      <sub>🤖 AI · Digital Twin · NLP</sub><br><br>
      <sub>Agents, the twin view, chat. Integration lead</sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://github.com/Basmaalmuntaser"><img src="https://github.com/Basmaalmuntaser.png" width="100" alt="Basma"><br><b>Basma Almuntaser</b></a><br>
      <sub>🌧️ AI · Simulation</sub><br><br>
      <sub>Rain simulation, weather data, risk scoring, the final PDF</sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://github.com/abooda7m"><img src="https://github.com/abooda7m.png" width="100" alt="Abdurhmn"><br><b>Abdurhmn</b></a><br>
      <sub>👁️ AI · Vision</sub><br><br>
      <sub>Defect detection, the camera feed, the demo video</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://github.com/salehalbatti"><img src="https://github.com/salehalbatti.png" width="100" alt="Saleh"><br><b>Saleh Albatti</b></a><br>
      <sub>📡 IoT · Microcontrollers · iOS</sub><br><br>
      <sub>The brick sensor node, the sensor simulator, the scenario panel, the surveyor app</sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://github.com/gTurki"><img src="https://github.com/gTurki.png" width="100" alt="Turki"><br><b>Turki Alghamdi</b></a><br>
      <sub>🛠️ Backend</sub><br><br>
      <sub>The API, the Spring Boot core, the database, MQTT, shared formats, the map shell</sub>
    </td>
    <td width="33%"></td>
  </tr>
</table>

## 📏 Rules

- Read [CONTRIBUTING.md](CONTRIBUTING.md). Branch per task, PR to `main`, `make test` before pushing.
- Update [HANDOVER.md](HANDOVER.md) at the end of every session: current state, known issues and next steps for each of us.
- **No AI tool is ever a contributor**: no AI authors, no `Co-Authored-By` AI trailers, no "Generated with" lines. A git hook and a CI job enforce it.
- 🧱 **Never attach anything to the real heritage walls.** Drones and on-site sensors need DGDA permission.

## 🔎 Honesty

Every value carries a provenance label:

| Label | Means |
| --- | --- |
| `measured` | Read by a real sensor |
| `derived` | Calculated from measured values |
| `model_output` | Produced by a model |
| `assumed` | A parameter we chose, not yet validated |
| `synthetic` | Simulated data for the demo |

The moisture model (`bucket_v0`) is a transparent demo model with assumed parameters, not a validated hygrothermal simulation.
Risk uses an adapted ABC method with our own level bands. The architecture document explains the Round 2 path to calibrated physics.

---

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark-mode.png">
  <img src="docs/brand/logo.png" width="90" alt="Hadaq">
</picture>

<sub><b>حَدَق Hadaq</b> · عين رقمية تكتشف أدق التفاصيل</sub><br>
<sub>🥇 1st place, AgentX Hackathon</sub><br>
<sub>Made with ❤️ for Diriyah by Omar, Basma, Abdurhmn, Saleh and Turki</sub>

</div>
