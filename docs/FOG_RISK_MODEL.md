# FogRoute AI — Transparent Fog-Risk Scoring Model

FogRoute AI computes a **0–100 fog-risk score** for every sampled coordinate along a route using documented meteorological heuristics. It never fabricates sensor readings or claims guaranteed fog prediction accuracy.

## Data Provenance Classifications

Every weather reading, segment, and route carries an explicit provenance label:

| Label | Meaning |
| --- | --- |
| `OBSERVED_VISIBILITY` | Visibility directly supplied by a physical weather observation station (e.g. supplementary station API when configured). |
| `FORECAST_FOG_RISK` | Derived from gridded meteorological model forecast data (Open-Meteo `visibility`, `temperature_2m`, `dew_point_2m`, `relative_humidity_2m`, `wind_speed_10m`, `weather_code`). |
| `ESTIMATED_FOG_RISK` | Computed solely from temperature/humidity/dew-point estimates when direct visibility forecast is unavailable. |
| `DEMO_SIMULATION` | Explicitly toggled **Demo Winter Fog Mode** synthetic highway fog profile for visual & workflow demonstration — **not live weather**. |
| `UNAVAILABLE` | External weather API failed or timed out; no fabricated fallback is shown. |

## Scoring Formula (`backend/src/engines/fogRiskEngine.ts`)

| Factor | Maximum Points | Thresholds |
| --- | --- | --- |
| **Visibility** | `45` | `≤200 m`: +45 · `≤500 m`: +38 · `≤1000 m`: +30 · `≤2000 m`: +22 · `≤4000 m`: +12 · `≤7000 m`: +5 |
| **Dew-Point Spread (`T − Td`)** | `25` | `≤1.0°C`: +25 · `≤2.0°C`: +18 · `≤3.5°C`: +11 · `≤5.0°C`: +5 |
| **Relative Humidity (`RH`)** | `15` | `≥95%`: +15 · `≥90%`: +11 · `≥85%`: +7 · `≥78%`: +3 |
| **Wind Dispersion** *(when RH ≥ 75%)* | `+8` / `-4` | `≤6 km/h`: +8 (stagnant) · `≤12 km/h`: +5 · `≥24 km/h`: -4 (disperses mist) |
| **WMO Weather Code** | `15` | `45`/`48` (fog / rime fog): +15 · `80–82`/`95–96`: +8 · `51–65` (drizzle/rain): +6 |
| **Pre-Dawn Cooling (IST)** *(when RH ≥ 75%)* | `4` | `02:00–08:30 IST` radiative cooling window |

### Critical Visibility Floors
- If visibility `≤ 500 m`, score floor is lifted to **72 (`SEVERE`)**.
- If visibility `≤ 1000 m`, score floor is lifted to **50 (`HIGH`)**.

### Risk Tiers
- **0–24**: `LOW`
- **25–47**: `MODERATE`
- **48–71**: `HIGH`
- **72–100**: `SEVERE`

### Composite Route Risk (`routeRiskEngine.ts`)
- **Route Fog Risk**: `0.60 × avgSegmentFog + 0.40 × peakSegmentFog` (surfaces localized dense fog belts instead of hiding them behind long clear stretches).
- **Overall Route Risk**: `0.62 × fogRiskScore + 0.38 × hazardRiskScore` (clamped `0–100`).
- **Hazard Weighting**: Weighted by severity, category multiplier (`ACCIDENT`/`ROADBLOCK` 1.4×, `FLOODING`/`POOR_VISIBILITY` 1.25×), credibility confidence score, and vehicle exposure (`TWO_WHEELER` 1.28×).

## Known Limitations
- Gridded weather forecasts cannot resolve localized micro-fog pockets (riverbeds, bridge approaches, agricultural burns, industrial smoke) down to 50–100 m.
- Always pair FogRoute AI advisories with official **India Meteorological Department (IMD)** alerts and physical highway signage.
