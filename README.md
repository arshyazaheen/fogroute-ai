# FogRoute AI

**AI-Powered Fog-Aware Navigation & Road Safety Companion for Indian Highways**

Built for **Winter Hacks (AWS Track)**, FogRoute AI combines a simple, map-first navigation experience with live weather/fog risk analysis, community-verified road hazard reporting, dynamic risk-based rerouting, and a multilingual press-to-talk voice assistant (**English, Hindi, and Telugu**).

> **Data Honesty Commitment:** FogRoute AI never fabricates live traffic, observed visibility measurements, CCTV camera feeds, or verified hazards. Every reading and overlay explicitly labels its source (`LIVE / OBSERVED`, `FORECAST`, `ESTIMATED`, `COMMUNITY REPORTED`, `SIMULATED DEMO DATA`, or `UNAVAILABLE`).

---

## Problem Statement

Every winter across Indian highways (such as NH 65, NH 163, and northern expressways), dense morning fog, sudden visibility drops, potholes, waterlogging, and unlit roadblocks cause severe accidents and delays. Existing turn-by-turn navigation apps optimize primarily for travel time — leaving ordinary travellers, elderly drivers, and regional-language users without plain-language fog warnings, verified hazard credibility checks, or safer route comparisons.

---

## Solution & Key Features

- **Map-First, Driver-Friendly Navigation (`/` & `/navigate`)**
  - Full-bleed interactive Indian road map (CARTO Dark Matter GL / OSM Streets / Esri Satellite) with Day/Night theme toggle.
  - Floating search pill with origin/destination autocomplete (Nominatim), live GPS origin button, endpoint swap, vehicle selector (`Car`, `2W`, `Bus`, `Truck`), and quick stop chips (`Petrol`, `Hospital`, `Safe Stop`, `Fog Demo`, `Report`, `Easy`).
  - Side-by-side route comparison for **3 real highway corridors** (e.g., Vijayawada → Hyderabad via `NH 65`, `SH 2 / NH 167`, and `NH 365B / NH 163`), using honest badges (`FASTEST`, `SHORTEST`, `LOW FOG RISK`, `LOWER RISK`, `WEATHER N/A`) — never blindly labeling any route `SAFE`.
  - Active turn-by-turn guidance with step-by-step banner, spoken announcements, fatigue reminders, and **collapsible 3-state bottom sheet** for mobile & tablet (`360px`–`1920px`).
- **Live Weather & Fog-Risk Intelligence (`/weather`)**
  - Powered by **Open-Meteo** hourly forecasts (temperature, dew point, humidity, wind speed, visibility, and rain probability).
  - Plain-language driver warnings (`Clear conditions`, `Light fog possible`, `Moderate fog risk`, `Dense fog warning`, `Poor visibility reported`).
  - Segment-by-segment risk chart and **Smart Departure Window Advisor**.
  - Toggleable **Winter Fog Demo Simulation** clearly marked **`SIMULATED DEMO DATA ACTIVE — NOT live weather`**.
- **Press-to-Talk Multilingual Voice Assistant (Floating Sheet & `/voice`)**
  - Reliable press-to-talk **Web Speech API** + **SpeechSynthesis** in **English (`en-IN`), Hindi (`hi-IN`), and Telugu (`te-IN`)** with interim transcripts, speech interruption, friendly permission/error handling, and text fallback (no fake always-listening wake word).
  - Executes **real application actions**: search & start navigation to a city, locate nearest petrol station / hospital / safe stop, report fog/visibility/hazards/ETA/next turn, switch to lower-risk route, or trigger rerouting.
- **Road Hazard Reporting, Credibility Engine & Dynamic Rerouting (`/hazards`, `/admin`)**
  - Submit hazards with GPS coordinates, severity, voice dictation (`Speak`), and optional photo evidence (JPEG/PNG/WebP).
  - New reports start as **`UNVERIFIED`** (never auto-verified) and are scored by age, independent confirmations, proximity, evidence, and admin review.
  - **Dynamic rerouting** recommends alternatives only when credible hazards or meaningful fog risk differences justify switching — never based solely on one unverified report.
- **Accessibility & Safety Modules**
  - **Easy Mode (`/easy-mode`)**: High-contrast giant controls, plain-language fog headline, provenance badge, spoken readout, and one-tap `112 SOS`.
  - **Family Journey Sharing (`/share`)**, **Emergency SOS & Safe Stops (`/emergency`)**, **Trip History & Offline Cache (`/history`)**, **AI Road Photo Check (`/image-analysis`)**, and **Fleet & Road Authority Dashboard (`/fleet`)**.

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, TypeScript, Vite 6, Tailwind CSS v4, MapLibre GL JS, Recharts, Lucide Icons, Web Speech API |
| **Backend** | Node.js 20, TypeScript, Express (local dev), AWS Lambda HTTP API v2 adapter, Zod validation, JWT auth |
| **Data & Maps** | Open-Meteo (weather forecast), OSRM (highway routing), OpenStreetMap / Nominatim / Overpass, CARTO & Esri tiles |
| **Optional AI** | Google Gemini API (`GEMINI_API_KEY`) for LLM route explanations, multimodal photo vision, and conversational NLU (runs cleanly on deterministic fallbacks without a key) |
| **Cloud / IaC** | AWS SAM (`infrastructure/template.yaml`), Lambda (ARM64), API Gateway HTTP API, DynamoDB, S3 (presigned uploads), CloudWatch, IAM |

---

## Architecture

```mermaid
flowchart LR
  User["Browser / Mobile App (React + MapLibre GL)"]
  OSM["OpenStreetMap / OSRM / Nominatim / Overpass"]
  API["Backend Router (Express local OR AWS API Gateway + Lambda)"]
  Meteo["Open-Meteo Weather API"]
  Gemini["Google Gemini API (Optional)"]
  Store["Local JSON Dev Store (local) OR Amazon DynamoDB (AWS)"]
  Uploads["Local Uploads (local) OR Amazon S3 Presigned PUT (AWS)"]
  Logs["Structured JSON Logs (Amazon CloudWatch in AWS)"]

  User -->|Map tiles, routing, geocoding| OSM
  User -->|REST API /api/*| API
  API --> Meteo
  API -. optional .-> Gemini
  API --> Store
  API --> Uploads
  API --> Logs
```

```text
fogroute-ai/
├── frontend/          React + TypeScript + Vite + Tailwind v4 + MapLibre GL
├── backend/           Shared handlers, risk/credibility/reroute engines, local & DynamoDB repos
├── infrastructure/    AWS SAM template.yaml, DynamoDB schemas, S3 CORS, CloudWatch dashboard
├── docs/              API.md, FOG_RISK_MODEL.md, AWS_DEPLOYMENT.md, ARCHITECTURE_SCALE.md, screenshots/
├── scripts/           dev.mjs concurrent runner & bundle-lambda.mjs esbuild packager
├── .env.example       Environment variable template (no secrets)
└── package.json       npm workspaces root
```

---

## AWS Integration & Deployment Status

> **Honest Status: NOT YET DEPLOYED TO AWS.** No live AWS cloud resources have been created and no AWS charges have been incurred.

- **Ready in Code & Packaging:**
  - `infrastructure/template.yaml` defines API Gateway HTTP API v2, Lambda (Node.js 20, ARM64), 4 DynamoDB tables (`hazards`, `users`, `journeys`, `shares` with TTL & GSIs), encrypted S3 uploads bucket with presigned PUT URLs, least-privilege IAM role, and CloudWatch log group/alarm (`infrastructure/cloudwatch-dashboard.json`).
  - `npm run package:lambda` produces a self-contained ESM bundle at `backend/lambda-bundle/index.mjs` (git-ignored) and passed local Lambda handler cold-start smoke testing (`HTTP 200`, `mode: "local"`).
- **Current Runtime Mode:** Local development uses `LocalJsonRepository` (`backend/.data/fogroute-store.json`, git-ignored) and local upload storage (`backend/uploads/`, git-ignored).
- **External Credentials Still Optional / Pending:**
  - AWS CLI v2 + SAM CLI + `ap-south-1` credentials/SSO for live deployment (see [docs/AWS_DEPLOYMENT.md](docs/AWS_DEPLOYMENT.md)).
  - `GEMINI_API_KEY` for live Gemini explanations, road photo vision, and conversational NLU.
  - `OPENWEATHER_API_KEY` for supplementary station observations.
  - `VITE_MAPTILER_KEY` for MapTiler vector dark/satellite styles.
  - Live traffic congestion and highway CCTV feeds remain explicitly marked **Unavailable**.

---

## Installation & Local Setup

### Prerequisites
- **Node.js 20+** and **npm 10+**

### 1. Clone & Install
```bash
git clone https://github.com/<your-username>/fogroute-ai.git
cd fogroute-ai
npm install
```

### 2. Configure Environment (Optional)
Copy the template file and adjust values locally — **never commit `.env` files or real keys**:

```bash
cp .env.example .env
# Windows PowerShell:
# Copy-Item .env.example .env
```

FogRoute AI works immediately **with zero API keys** using free Open-Meteo forecasts, CARTO/OSM/Esri map tiles, Nominatim geocoding, public OSRM routing, and local JSON dev persistence.

### 3. Run Locally
```bash
npm run dev
```
- **Frontend:** `http://localhost:5173`
- **Backend API Health:** `http://localhost:4000/api/health`

### 4. Local Dev Demo Accounts *(active only when `STORAGE_MODE=local` and `SEED_LOCAL_DATA=true`)*
- **Driver:** `driver@fogroute.demo` / `FogRoute#2026`
- **Admin Reviewer:** `admin@fogroute.demo` / `AdminFog#2026`

*(Before deploying publicly in production, gate demo quick-fill buttons in `frontend/src/pages/AuthPage.tsx` behind dev mode and supply a strong random `JWT_SECRET`.)*

### 5. Build, Typecheck, Test & Lambda Packaging
```bash
npm run typecheck
npm test
npm run build
npm run package:lambda
```

---

## Environment Variables Example (No Real Secrets)

```env
# Server & Storage ("auto" uses DynamoDB in AWS, else local JSON dev store)
PORT=4000
NODE_ENV=development
ALLOWED_ORIGIN=http://localhost:5173
STORAGE_MODE=auto
SEED_LOCAL_DATA=true

# Security (generate >=32 random bytes in production: openssl rand -hex 32)
JWT_SECRET=replace-with-a-long-random-secret-in-production

# AWS (Server-side only; prefer IAM roles / SSO profiles in production)
AWS_REGION=ap-south-1
DYNAMODB_HAZARDS_TABLE=fogroute-hazards
DYNAMODB_USERS_TABLE=fogroute-users
DYNAMODB_JOURNEYS_TABLE=fogroute-journeys
DYNAMODB_SHARES_TABLE=fogroute-shares
S3_UPLOADS_BUCKET=fogroute-road-uploads
CLOUDWATCH_LOG_GROUP=/aws/lambda/fogroute-ai

# Weather & Optional AI (Server-side only)
OPEN_METEO_BASE_URL=https://api.open-meteo.com/v1/forecast
OPENWEATHER_API_KEY=
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.0-flash

# Frontend (VITE_ prefix only)
VITE_API_BASE_URL=http://localhost:4000/api
VITE_MAPTILER_KEY=
VITE_OSRM_BASE_URL=https://router.project-osrm.org
VITE_NOMINATIM_BASE_URL=https://nominatim.openstreetmap.org
```

See `.env.example` for the complete list.

---

## Screenshots

| Map-First Desktop Navigation (Dark) | Day / Light Theme (OSM Streets) |
| --- | --- |
| ![Map-First Desktop Navigation](docs/screenshots/desktop-map-home.png) | ![Light Theme Map View](docs/screenshots/desktop-light-theme.png) |

| Winter Fog Demo Simulation (`SIMULATED DEMO DATA`) | Active Turn-by-Turn Navigation |
| --- | --- |
| ![Winter Fog Demo Overlay](docs/screenshots/fog-demo-overlay.png) | ![Active Turn-by-Turn Navigation](docs/screenshots/active-navigation.png) |

| Multilingual Voice Assistant (Hindi & Telugu) | Responsive Tablet View (`768px`) |
| --- | --- |
| ![Multilingual Voice Assistant](docs/screenshots/voice-assistant-multilingual.png) | ![Tablet Responsive View](docs/screenshots/tablet-responsive.png) |

| Mobile Easy Mode (`390px`) |
| --- |
| ![Mobile Easy Mode](docs/screenshots/mobile-easy-mode.png) |

---

## Additional Documentation

- [Fog-Risk Scoring Model](docs/FOG_RISK_MODEL.md)
- [REST API Reference](docs/API.md)
- [AWS SAM Deployment Guide](docs/AWS_DEPLOYMENT.md)
- [Security & Production Scalability](docs/ARCHITECTURE_SCALE.md)

---

## Known Limitations

- Live traffic congestion and highway CCTV feeds are not connected and are marked **Unavailable**.
- Public `overpass-api.de` can intermittently return HTTP `502`/`429`; the app gracefully falls back to 8 labelled NH-65 reference stops.
- Physical microphone capture and audible Hindi/Telugu TTS depend on browser permissions and OS voice packs (tested via Web Speech synthesis hooks in automated Chrome CDP; manual mic check recommended on device).
- AWS cloud resources are prepared via SAM templates and a tested local Lambda bundle, awaiting live AWS deployment approval.
