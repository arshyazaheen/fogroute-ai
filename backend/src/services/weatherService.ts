import { env } from '../config/env.js';
import { calculateFogRisk } from '../engines/fogRiskEngine.js';
import type { WeatherPoint } from '../types/domain.js';
import { log } from './logger.js';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 min cache reduces API traffic
const weatherCache = new Map<string, CacheEntry<WeatherPoint>>();

function cacheKey(lat: number, lng: number): string {
  return `${lat.toFixed(2)},${lng.toFixed(2)}`;
}

interface OpenMeteoResponse {
  latitude: number;
  longitude: number;
  current?: {
    time?: string;
    temperature_2m?: number;
    relative_humidity_2m?: number;
    dew_point_2m?: number;
    precipitation?: number;
    weather_code?: number;
    cloud_cover?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    visibility?: number;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    relative_humidity_2m?: number[];
    dew_point_2m?: number[];
    visibility?: number[];
    wind_speed_10m?: number[];
    precipitation_probability?: number[];
    weather_code?: number[];
  };
}

function mapOpenMeteoEntry(
  raw: OpenMeteoResponse,
  requestedLat: number,
  requestedLng: number,
  label?: string
): WeatherPoint {
  const c = raw.current ?? {};
  const timestamp = c.time ? new Date(c.time).toISOString() : new Date().toISOString();

  // Open-Meteo current visibility / rain probability may be omitted on some endpoints; pick closest hourly slot
  let closestHourlyIdx = 0;
  if (raw.hourly?.time?.length) {
    const nowMs = Date.now();
    let bestDiff = Infinity;
    for (let i = 0; i < raw.hourly.time.length; i++) {
      const diff = Math.abs(new Date(raw.hourly.time[i]).getTime() - nowMs);
      if (diff < bestDiff) {
        bestDiff = diff;
        closestHourlyIdx = i;
      }
    }
  }

  let visibilityMeters: number | null = typeof c.visibility === 'number' ? c.visibility : null;
  if (visibilityMeters === null && raw.hourly?.visibility) {
    const hv = raw.hourly.visibility[closestHourlyIdx];
    if (typeof hv === 'number') visibilityMeters = hv;
  }

  const precipitationProbabilityPct: number | null =
    typeof raw.hourly?.precipitation_probability?.[closestHourlyIdx] === 'number'
      ? raw.hourly.precipitation_probability[closestHourlyIdx]
      : null;

  const temp = typeof c.temperature_2m === 'number' ? c.temperature_2m : null;
  const dew = typeof c.dew_point_2m === 'number' ? c.dew_point_2m : null;
  const rh = typeof c.relative_humidity_2m === 'number' ? c.relative_humidity_2m : null;
  const wind = typeof c.wind_speed_10m === 'number' ? c.wind_speed_10m : null;
  const windDir = typeof c.wind_direction_10m === 'number' ? c.wind_direction_10m : null;
  const precip = typeof c.precipitation === 'number' ? c.precipitation : null;
  const cloud = typeof c.cloud_cover === 'number' ? c.cloud_cover : null;
  const wmo = typeof c.weather_code === 'number' ? c.weather_code : null;

  const risk = calculateFogRisk({
    temperatureC: temp,
    dewPointC: dew,
    humidityPct: rh,
    visibilityMeters,
    windSpeedKmh: wind,
    weatherCode: wmo,
    timestampIso: timestamp,
    isObservation: false, // Open-Meteo is gridded model forecast/analysis, NOT a physical station sensor
  });

  const hourlyForecast: WeatherPoint['hourlyForecast'] = [];
  if (raw.hourly?.time) {
    const nowMs = Date.now() - 3600 * 1000;
    for (let i = 0; i < raw.hourly.time.length && hourlyForecast.length < 24; i++) {
      const t = raw.hourly.time[i];
      if (new Date(t).getTime() < nowMs) continue;
      const ht = raw.hourly.temperature_2m?.[i] ?? null;
      const hd = raw.hourly.dew_point_2m?.[i] ?? null;
      const hrh = raw.hourly.relative_humidity_2m?.[i] ?? null;
      const hvis = raw.hourly.visibility?.[i] ?? null;
      const hw = raw.hourly.wind_speed_10m?.[i] ?? null;
      const hcode = raw.hourly.weather_code?.[i] ?? null;
      const hrRisk = calculateFogRisk({
        temperatureC: ht,
        dewPointC: hd,
        humidityPct: hrh,
        visibilityMeters: hvis,
        windSpeedKmh: hw,
        weatherCode: hcode,
        timestampIso: t,
      });
      hourlyForecast.push({
        time: t,
        temperatureC: ht,
        dewPointC: hd,
        humidityPct: hrh,
        visibilityMeters: hvis,
        windSpeedKmh: hw,
        precipitationProbabilityPct: raw.hourly.precipitation_probability?.[i] ?? null,
        weatherCode: hcode,
        fogRiskScore: hrRisk.score,
        fogRiskLevel: hrRisk.level,
      });
    }
  }

  return {
    lat: requestedLat,
    lng: requestedLng,
    label,
    timestamp,
    temperatureC: temp,
    dewPointC: dew,
    humidityPct: rh,
    visibilityMeters,
    windSpeedKmh: wind,
    windDirectionDeg: windDir,
    precipitationMm: precip,
    precipitationProbabilityPct,
    cloudCoverPct: cloud,
    weatherCode: wmo,
    weatherDescription: risk.weatherDescription,
    fogRiskScore: risk.score,
    fogRiskLevel: risk.level,
    provenance: risk.provenance,
    calculationBreakdown: risk.breakdown,
    sourceName: 'Open-Meteo Meteorological Model Forecast',
    hourlyForecast,
  };
}

/**
 * Generates an explicitly labelled DEMO_SIMULATION winter fog profile for Vijayawada–Hyderabad
 * (or any route) ONLY when the user toggles Demo Winter Fog Mode OR opts into simulation.
 * Never silently masquerades as live weather!
 */
export function buildSimulatedFogPoints(
  coords: Array<{ lat: number; lng: number; label?: string }>
): WeatherPoint[] {
  return coords.map((pt, i) => {
    const ratio = coords.length > 1 ? i / (coords.length - 1) : 0.5;
    // Simulate realistic early-morning river-basin / low-lying highway fog belt (e.g., Krishna/Musi valley patches)
    const bell1 = Math.exp(-Math.pow((ratio - 0.32) / 0.16, 2));
    const bell2 = Math.exp(-Math.pow((ratio - 0.72) / 0.14, 2));
    const intensity = Math.max(bell1 * 0.96, bell2 * 0.78);

    const visibilityMeters = Math.round(4500 - intensity * 4320); // down to ~180m in dense patch
    const temp = Math.round((19.5 - intensity * 6.2) * 10) / 10;
    const dew = Math.round((temp - (3.8 - intensity * 3.5)) * 10) / 10;
    const rh = Math.min(99, Math.round(68 + intensity * 30));
    const wind = Math.round((14 - intensity * 10.5) * 10) / 10;
    const wmo = visibilityMeters <= 600 ? 45 : visibilityMeters <= 1600 ? 45 : 2;
    const ts = new Date().toISOString();

    const calc = calculateFogRisk({
      temperatureC: temp,
      dewPointC: dew,
      humidityPct: rh,
      visibilityMeters,
      windSpeedKmh: wind,
      weatherCode: wmo,
      timestampIso: ts,
      isDemoSimulation: true,
    });

    return {
      lat: pt.lat,
      lng: pt.lng,
      label: pt.label,
      timestamp: ts,
      temperatureC: temp,
      dewPointC: dew,
      humidityPct: rh,
      visibilityMeters,
      windSpeedKmh: wind,
      windDirectionDeg: 45,
      precipitationMm: 0,
      precipitationProbabilityPct: 10,
      cloudCoverPct: Math.round(35 + intensity * 60),
      weatherCode: wmo,
      weatherDescription:
        visibilityMeters <= 400
          ? 'Simulated dense winter fog'
          : visibilityMeters <= 1200
            ? 'Simulated moderate fog'
            : 'Simulated light haze',
      fogRiskScore: calc.score,
      fogRiskLevel: calc.level,
      provenance: 'DEMO_SIMULATION',
      calculationBreakdown: calc.breakdown,
      sourceName: 'Demo Winter Fog Simulation (NOT live weather)',
    };
  });
}

function unavailableWeatherPoint(lat: number, lng: number, label: string | undefined, reason: string): WeatherPoint {
  return {
    lat,
    lng,
    label,
    timestamp: new Date().toISOString(),
    temperatureC: null,
    dewPointC: null,
    humidityPct: null,
    visibilityMeters: null,
    windSpeedKmh: null,
    windDirectionDeg: null,
    precipitationMm: null,
    precipitationProbabilityPct: null,
    cloudCoverPct: null,
    weatherCode: null,
    weatherDescription: 'Weather data unavailable',
    fogRiskScore: 0,
    fogRiskLevel: 'LOW',
    provenance: 'UNAVAILABLE',
    calculationBreakdown: [{ factor: 'Service Error', contribution: 0, detail: reason }],
    sourceName: 'Unavailable',
  };
}

/**
 * Fetches REAL weather & forecast data from Open-Meteo in one batched HTTP call.
 * Returns UNAVAILABLE points (never fabricated weather!) if external service fails.
 */
export async function fetchWeatherPoints(
  points: Array<{ lat: number; lng: number; label?: string }>,
  options?: { simulateFog?: boolean }
): Promise<{ points: WeatherPoint[]; warning?: string }> {
  if (points.length === 0) return { points: [] };

  if (options?.simulateFog) {
    return {
      points: buildSimulatedFogPoints(points),
      warning: 'Demo Winter Fog Mode is ON — displaying simulated fog conditions, not live weather.',
    };
  }

  const now = Date.now();
  const results: Array<WeatherPoint | null> = new Array(points.length).fill(null);
  const toFetch: Array<{ idx: number; lat: number; lng: number; label?: string }> = [];

  points.forEach((pt, idx) => {
    const key = cacheKey(pt.lat, pt.lng);
    const cached = weatherCache.get(key);
    if (cached && cached.expiresAt > now) {
      results[idx] = { ...cached.value, label: pt.label ?? cached.value.label };
    } else {
      toFetch.push({ idx, ...pt });
    }
  });

  if (toFetch.length === 0) {
    return { points: results as WeatherPoint[] };
  }

  try {
    const lats = toFetch.map((p) => p.lat.toFixed(4)).join(',');
    const lngs = toFetch.map((p) => p.lng.toFixed(4)).join(',');
    const url =
      `${env.openMeteoBaseUrl}?latitude=${lats}&longitude=${lngs}` +
      `&current=temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,visibility` +
      `&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,visibility,wind_speed_10m,precipitation_probability,weather_code` +
      `&forecast_days=2&timezone=auto`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!resp.ok) {
      throw new Error(`Open-Meteo HTTP ${resp.status}`);
    }

    const json = (await resp.json()) as OpenMeteoResponse | OpenMeteoResponse[];
    const list = Array.isArray(json) ? json : [json];

    toFetch.forEach((item, listIdx) => {
      const entry = list[listIdx];
      if (!entry) {
        results[item.idx] = unavailableWeatherPoint(item.lat, item.lng, item.label, 'Missing batch entry');
        return;
      }
      const mapped = mapOpenMeteoEntry(entry, item.lat, item.lng, item.label);
      weatherCache.set(cacheKey(item.lat, item.lng), { value: mapped, expiresAt: now + CACHE_TTL_MS });
      results[item.idx] = mapped;
    });

    return { points: results as WeatherPoint[] };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    log('WARN', 'Open-Meteo fetch failed — returning UNAVAILABLE weather points', { error: msg });
    toFetch.forEach((item) => {
      results[item.idx] = unavailableWeatherPoint(item.lat, item.lng, item.label, `Open-Meteo unreachable (${msg})`);
    });
    return {
      points: results as WeatherPoint[],
      warning: `Live weather API unreachable (${msg}). Weather readings are marked unavailable; enable Demo Winter Fog Mode only for visual demonstration.`,
    };
  }
}

export async function fetchSupplementaryAlertSummary(lat: number, lng: number): Promise<string | null> {
  if (!env.openWeatherApiKey) return null;
  try {
    const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat.toFixed(4)}&lon=${lng.toFixed(4)}&appid=${encodeURIComponent(env.openWeatherApiKey)}&units=metric`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { visibility?: number; weather?: Array<{ description?: string }> };
    const vis = typeof data.visibility === 'number' ? `${data.visibility} m` : 'n/a';
    const desc = data.weather?.[0]?.description ?? 'reported';
    return `OpenWeatherMap station-blend check: ${desc}, visibility ${vis}.`;
  } catch {
    return null;
  }
}
