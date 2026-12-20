import type { DataProvenance, FogRiskLevel } from '../types/domain.js';

export interface FogRiskInput {
  temperatureC: number | null;
  dewPointC: number | null;
  humidityPct: number | null;
  visibilityMeters: number | null;
  windSpeedKmh: number | null;
  weatherCode: number | null;
  timestampIso?: string;
  isObservation?: boolean;
  isDemoSimulation?: boolean;
}

export interface FogRiskCalculation {
  score: number; // 0..100
  level: FogRiskLevel;
  provenance: DataProvenance;
  weatherDescription: string;
  breakdown: Array<{ factor: string; contribution: number; detail: string }>;
}

const WMO_DESCRIPTIONS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  71: 'Slight snow',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with hail',
};

export function describeWmoCode(code: number | null): string {
  if (code === null || code === undefined) return 'Condition unavailable';
  return WMO_DESCRIPTIONS[code] ?? `Weather code ${code}`;
}

export function scoreToRiskLevel(score: number): FogRiskLevel {
  if (score >= 72) return 'SEVERE';
  if (score >= 48) return 'HIGH';
  if (score >= 25) return 'MODERATE';
  return 'LOW';
}

/**
 * Transparent meteorological fog-risk scoring engine (0–100).
 *
 * Factors (documented in docs/FOG_RISK_MODEL.md):
 * 1. Direct Visibility (max 45 pts): <200m severe (+45), <500m (+38), <1000m (+30),
 *    <2000m (+22), <4000m (+12), <7000m (+5).
 * 2. Dew-Point Depression T − Td (max 25 pts): ≤1°C (+25), ≤2°C (+18), ≤3.5°C (+11), ≤5°C (+5).
 *    Near-zero spread means air is saturated and radiation fog can condense rapidly.
 * 3. Relative Humidity (max 15 pts): ≥95% (+15), ≥90% (+11), ≥85% (+7), ≥78% (+3).
 * 4. Calm Wind Persistence (max 8 pts): light winds (<10 km/h) allow fog to linger;
 *    strong winds (>20 km/h) disperse shallow fog.
 * 5. WMO Weather Code (max 15 pts): 45/48 fog (+15), drizzle/rain mist (+6–8).
 * 6. Pre-dawn / late-night radiative cooling window (IST UTC+5:30, 02:00–08:30): (+4 pts).
 *
 * Clamped to [0, 100]. Never claims guaranteed prediction accuracy.
 */
export function calculateFogRisk(input: FogRiskInput): FogRiskCalculation {
  const breakdown: Array<{ factor: string; contribution: number; detail: string }> = [];
  let score = 0;

  const hasVisibility = input.visibilityMeters !== null && Number.isFinite(input.visibilityMeters);
  const hasThermo =
    input.temperatureC !== null || input.humidityPct !== null || input.dewPointC !== null;

  if (!hasVisibility && !hasThermo && input.weatherCode === null) {
    return {
      score: 0,
      level: 'LOW',
      provenance: 'UNAVAILABLE',
      weatherDescription: 'No weather data available',
      breakdown: [{ factor: 'Data Availability', contribution: 0, detail: 'Missing meteorological inputs' }],
    };
  }

  // 1. Visibility contribution (0–45)
  if (hasVisibility) {
    const v = input.visibilityMeters as number;
    let pts = 0;
    if (v <= 200) pts = 45;
    else if (v <= 500) pts = 38;
    else if (v <= 1000) pts = 30;
    else if (v <= 2000) pts = 22;
    else if (v <= 4000) pts = 12;
    else if (v <= 7000) pts = 5;
    score += pts;
    breakdown.push({
      factor: 'Visibility',
      contribution: pts,
      detail: v >= 1000 ? `${(v / 1000).toFixed(1)} km` : `${Math.round(v)} m`,
    });
  }

  // 2. Dew-point depression (0–25)
  if (input.temperatureC !== null && input.dewPointC !== null) {
    const spread = Math.max(0, input.temperatureC - input.dewPointC);
    let pts = 0;
    if (spread <= 1.0) pts = 25;
    else if (spread <= 2.0) pts = 18;
    else if (spread <= 3.5) pts = 11;
    else if (spread <= 5.0) pts = 5;
    score += pts;
    breakdown.push({
      factor: 'Dew-Point Spread',
      contribution: pts,
      detail: `T−Td = ${spread.toFixed(1)}°C`,
    });
  }

  // 3. Relative humidity (0–15)
  if (input.humidityPct !== null) {
    const rh = input.humidityPct;
    let pts = 0;
    if (rh >= 95) pts = 15;
    else if (rh >= 90) pts = 11;
    else if (rh >= 85) pts = 7;
    else if (rh >= 78) pts = 3;
    score += pts;
    breakdown.push({
      factor: 'Relative Humidity',
      contribution: pts,
      detail: `${Math.round(rh)}% RH`,
    });
  }

  // 4. Wind speed modulation (0–8 only when moisture is high)
  if (input.windSpeedKmh !== null && (input.humidityPct ?? 0) >= 75) {
    const w = input.windSpeedKmh;
    let pts = 0;
    if (w <= 6) pts = 8;
    else if (w <= 12) pts = 5;
    else if (w >= 24) pts = -4;
    if (pts !== 0) {
      score += pts;
      breakdown.push({
        factor: 'Wind Dispersion',
        contribution: pts,
        detail: `${w.toFixed(1)} km/h (${pts > 0 ? 'stagnant air favors fog' : 'wind disperses mist'})`,
      });
    }
  }

  // 5. WMO weather code (0–15)
  if (input.weatherCode !== null) {
    let pts = 0;
    if (input.weatherCode === 45 || input.weatherCode === 48) pts = 15;
    else if ([51, 53, 55, 61, 63, 65].includes(input.weatherCode)) pts = 6;
    else if ([80, 81, 82, 95, 96].includes(input.weatherCode)) pts = 8;
    if (pts > 0) {
      score += pts;
      breakdown.push({
        factor: 'Weather Code',
        contribution: pts,
        detail: describeWmoCode(input.weatherCode),
      });
    }
  }

  // 6. Radiative cooling hours in India (02:00–08:30 IST) when humid
  if (input.timestampIso && (input.humidityPct ?? 0) >= 75) {
    const dt = new Date(input.timestampIso);
    if (!Number.isNaN(dt.getTime())) {
      const istHour = (dt.getUTCHours() + 5.5 + dt.getUTCMinutes() / 60) % 24;
      if (istHour >= 2 && istHour <= 8.5) {
        score += 4;
        breakdown.push({
          factor: 'Early-Morning Cooling',
          contribution: 4,
          detail: '02:00–08:30 IST radiative fog window',
        });
      }
    }
  }

  // If visibility is extremely low (<500m) even without dew-point, ensure HIGH/SEVERE visibility alert
  if (hasVisibility && (input.visibilityMeters as number) <= 500 && score < 70) {
    const lift = 72 - score;
    score = 72;
    breakdown.push({
      factor: 'Critical Visibility Floor',
      contribution: lift,
      detail: 'Visibility ≤500m forces severe risk warning',
    });
  } else if (hasVisibility && (input.visibilityMeters as number) <= 1000 && score < 50) {
    const lift = 50 - score;
    score = 50;
    breakdown.push({
      factor: 'Low Visibility Floor',
      contribution: lift,
      detail: 'Visibility ≤1 km forces high risk warning',
    });
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  let provenance: DataProvenance = 'ESTIMATED_FOG_RISK';
  if (input.isDemoSimulation) provenance = 'DEMO_SIMULATION';
  else if (input.isObservation && hasVisibility) provenance = 'OBSERVED_VISIBILITY';
  else if (hasVisibility) provenance = 'FORECAST_FOG_RISK';

  return {
    score: finalScore,
    level: scoreToRiskLevel(finalScore),
    provenance,
    weatherDescription: describeWmoCode(input.weatherCode),
    breakdown,
  };
}
