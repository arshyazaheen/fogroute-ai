import {
  INDIA_MAJOR_CITIES,
  NH65_REFERENCE_STOPS,
  NOMINATIM_BASE_URL,
  OSRM_BASE_URL,
} from '../config/constants';
import type { LatLng, PlaceSuggestion, RawRouteOption, SafeStopFacility, TurnStep } from '../types/domain';
import { buildVijayawadaHyderabadFallbackRoutes } from './demoCorridor';
import { haversineKm } from './geo';

interface OsrmRoute {
  distance: number;
  duration: number;
  geometry: { type: 'LineString'; coordinates: Array<[number, number]> };
  legs: Array<{
    summary?: string;
    steps: Array<{
      distance: number;
      duration: number;
      name: string;
      ref?: string;
      maneuver: {
        type: string;
        modifier?: string;
        location: [number, number];
      };
    }>;
  }>;
}

function buildInstruction(step: OsrmRoute['legs'][0]['steps'][0]): string {
  const road = step.name || step.ref || 'the road';
  const mod = step.maneuver.modifier ? ` ${step.maneuver.modifier}` : '';
  switch (step.maneuver.type) {
    case 'depart':
      return `Head${mod} on ${road}`;
    case 'arrive':
      return `Arrive at destination via ${road}`;
    case 'roundabout':
    case 'rotary':
      return `Take roundabout onto ${road}`;
    case 'merge':
      return `Merge${mod} onto ${road}`;
    case 'on ramp':
      return `Take ramp onto ${road}`;
    case 'off ramp':
      return `Take exit toward ${road}`;
    case 'fork':
      return `Keep${mod} onto ${road}`;
    case 'turn':
      return `Turn${mod} onto ${road}`;
    default:
      return `Continue on ${road}`;
  }
}

function parseOsrmRoute(route: OsrmRoute, id: string, fallbackName: string): RawRouteOption {
  const steps: TurnStep[] = [];
  const refs = new Set<string>();
  let primarySummary = '';

  for (const leg of route.legs) {
    if (!primarySummary && leg.summary) primarySummary = leg.summary;
    for (const s of leg.steps) {
      if (s.ref) s.ref.split(';').forEach((r) => refs.add(r.trim()));
      steps.push({
        instruction: buildInstruction(s),
        distanceMeters: s.distance,
        durationSec: s.duration,
        roadName: s.name || s.ref || 'Highway',
        maneuverType: s.maneuver.type,
        modifier: s.maneuver.modifier,
        location: s.maneuver.location,
      });
    }
  }

  const refLabel = Array.from(refs).slice(0, 2).join(' / ');
  const name = primarySummary
    ? `${refLabel ? `${refLabel} — ` : ''}${primarySummary}`
    : fallbackName;

  return {
    id,
    name,
    distanceKm: Math.round((route.distance / 1000) * 10) / 10,
    durationMin: Math.round(route.duration / 60),
    coordinates: route.geometry.coordinates,
    steps,
    highwayRefs: Array.from(refs).slice(0, 4),
    source: 'OSRM_LIVE',
  };
}

async function fetchOsrmCoords(waypoints: LatLng[], alternatives = false): Promise<OsrmRoute[]> {
  const coordStr = waypoints.map((w) => `${w.lng.toFixed(5)},${w.lat.toFixed(5)}`).join(';');
  const url = `${OSRM_BASE_URL}/route/v1/driving/${coordStr}?overview=full&geometries=geojson&steps=true&alternatives=${alternatives ? 'true' : 'false'}`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(9000) });
  if (!resp.ok) throw new Error(`OSRM HTTP ${resp.status}`);
  const data = (await resp.json()) as { code: string; routes?: OsrmRoute[] };
  if (data.code !== 'Ok' || !data.routes?.length) throw new Error(`OSRM returned ${data.code}`);
  return data.routes;
}

/**
 * Fetches up to 3 genuine road-geometry routes from OSRM.
 * For Vijayawada–Hyderabad, adds real intermediate corridor waypoints (Miryalguda/Nalgonda & Khammam)
 * if OSRM returns fewer than 3 distinct alternatives.
 */
export async function fetchRealRoutes(
  origin: LatLng,
  destination: LatLng
): Promise<{ routes: RawRouteOption[]; warning?: string }> {
  const isVjaHyd =
    haversineKm(origin.lat, origin.lng, 16.5062, 80.648) < 40 &&
    haversineKm(destination.lat, destination.lng, 17.385, 78.4867) < 45;

  try {
    const primaryRoutes = await fetchOsrmCoords([origin, destination], true);
    const results: RawRouteOption[] = primaryRoutes.slice(0, 3).map((r, i) =>
      parseOsrmRoute(r, `route-osrm-${i + 1}`, i === 0 ? 'Primary Highway Route' : `Alternative ${i}`)
    );

    if (results.length < 3) {
      const viaList: Array<{ label: string; wps: LatLng[] }> = isVjaHyd
        ? [
            { label: 'SH 2 / NH 167 via Miryalguda', wps: [{ lat: 16.874, lng: 79.566 }] },
            {
              // Pass through both Khammam and Jangaon so OSRM stays on the northern NH 365B / NH 163 corridor
              // instead of looping back onto NH 65 at Suryapet
              label: 'NH 365B / NH 163 via Khammam & Jangaon',
              wps: [
                { lat: 17.2473, lng: 80.1514 },
                { lat: 17.7219, lng: 79.1585 },
              ],
            },
          ]
        : [
            {
              // Generate orthogonal offset waypoint so OSRM explores a realistic parallel highway corridor
              label: 'Northern Corridor Alternative',
              wps: [
                {
                  lat: (origin.lat + destination.lat) / 2 + 0.28,
                  lng: (origin.lng + destination.lng) / 2 + 0.14,
                },
              ],
            },
            {
              label: 'Southern Corridor Alternative',
              wps: [
                {
                  lat: (origin.lat + destination.lat) / 2 - 0.26,
                  lng: (origin.lng + destination.lng) / 2 - 0.14,
                },
              ],
            },
          ];

      for (const via of viaList) {
        if (results.length >= 3) break;
        try {
          const alt = await fetchOsrmCoords([origin, ...via.wps, destination], false);
          if (alt[0]) {
            const parsed = parseOsrmRoute(alt[0], `route-via-${results.length + 1}`, via.label);
            // Deduplicate if nearly identical distance
            const dup = results.some((r) => Math.abs(r.distanceKm - parsed.distanceKm) < 2.5);
            if (!dup) {
              parsed.name = via.label;
              results.push(parsed);
            }
          }
        } catch {
          // ignore single failed alternative
        }
      }
    }

    return { routes: results };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    if (isVjaHyd) {
      return {
        routes: buildVijayawadaHyderabadFallbackRoutes(),
        warning: `Live OSRM routing server unreachable (${msg}). Showing cached NH-65 / Miryalguda / Khammam fallback corridor geometry — NOT live routing.`,
      };
    }
    throw new Error(`Could not calculate road route via OSRM (${msg}). Please check internet connection and retry.`);
  }
}

/**
 * Geocoding search via OpenStreetMap Nominatim (India-scoped) with curated instant matches.
 */
export async function searchPlaces(query: string): Promise<PlaceSuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return INDIA_MAJOR_CITIES.slice(0, 6);

  const curatedMatches = INDIA_MAJOR_CITIES.filter(
    (c) => c.name.toLowerCase().includes(q.toLowerCase()) || c.displayName.toLowerCase().includes(q.toLowerCase())
  );

  try {
    const url = `${NOMINATIM_BASE_URL}/search?format=json&countrycodes=in&limit=6&q=${encodeURIComponent(q)}`;
    const resp = await fetch(url, {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) return curatedMatches;
    const data = (await resp.json()) as Array<{ display_name: string; lat: string; lon: string; name?: string }>;
    const remote: PlaceSuggestion[] = data.map((item) => ({
      name: item.name || item.display_name.split(',')[0],
      displayName: item.display_name,
      lat: Number(item.lat),
      lng: Number(item.lon),
      source: 'NOMINATIM',
    }));

    const seen = new Set(remote.map((r) => `${r.lat.toFixed(2)},${r.lng.toFixed(2)}`));
    return [...remote, ...curatedMatches.filter((c) => !seen.has(`${c.lat.toFixed(2)},${c.lng.toFixed(2)}`))].slice(0, 8);
  } catch {
    return curatedMatches;
  }
}

const stopsCache = new Map<string, { expiresAt: number; result: { stops: SafeStopFacility[]; warning?: string } }>();
const STOPS_CACHE_TTL_MS = 10 * 60 * 1000;

/**
 * Fetches REAL nearby fuel stations, hospitals, rest areas & parking via OpenStreetMap Overpass API.
 * Caches results per ~5 km grid cell for 10 min to prevent rate-limiting (HTTP 429).
 * Falls back transparently to labelled NH-65 reference POIs if Overpass times out or is offline.
 */
export async function fetchNearbySafeStops(
  center: LatLng,
  radiusMeters = 15000
): Promise<{ stops: SafeStopFacility[]; warning?: string }> {
  const key = `${center.lat.toFixed(2)},${center.lng.toFixed(2)},${radiusMeters}`;
  const cached = stopsCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.result;
  }

  const query = `[out:json][timeout:8];(node["amenity"="fuel"](around:${radiusMeters},${center.lat},${center.lng});node["amenity"="hospital"](around:${radiusMeters},${center.lat},${center.lng});node["amenity"="parking"](around:${radiusMeters},${center.lat},${center.lng});node["highway"="rest_area"](around:${radiusMeters},${center.lat},${center.lng});node["amenity"="police"](around:${radiusMeters},${center.lat},${center.lng}););out body 25;`;

  try {
    const resp = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(query)}`,
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) throw new Error(`Overpass HTTP ${resp.status}`);
    const data = (await resp.json()) as {
      elements?: Array<{ id: number; lat: number; lon: number; tags?: Record<string, string> }>;
    };

    const stops: SafeStopFacility[] = (data.elements ?? []).map((el) => {
      const tags = el.tags ?? {};
      let type: SafeStopFacility['type'] = 'REST_AREA';
      if (tags.amenity === 'fuel') type = 'FUEL';
      else if (tags.amenity === 'hospital') type = 'HOSPITAL';
      else if (tags.amenity === 'parking') type = 'PARKING';
      else if (tags.amenity === 'police') type = 'POLICE';

      return {
        id: `osm-${el.id}`,
        name: tags.name || tags.brand || `${type.replace('_', ' ')} (OSM)`,
        type,
        lat: el.lat,
        lng: el.lon,
        distanceKm: Math.round(haversineKm(center.lat, center.lng, el.lat, el.lon) * 10) / 10,
        source: 'OVERPASS_OSM',
      };
    });

    if (stops.length > 0) {
      const result = { stops: stops.sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0)).slice(0, 16) };
      stopsCache.set(key, { expiresAt: Date.now() + STOPS_CACHE_TTL_MS, result });
      return result;
    }
  } catch {
    // fallback below
  }

  const fallback = NH65_REFERENCE_STOPS.map((s) => ({
    ...s,
    distanceKm: Math.round(haversineKm(center.lat, center.lng, s.lat, s.lng) * 10) / 10,
  })).sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));

  const result = {
    stops: fallback,
    warning: 'Live OpenStreetMap Overpass query unavailable — displaying reference NH-65 corridor stops.',
  };
  stopsCache.set(key, { expiresAt: Date.now() + 2 * 60 * 1000, result });
  return result;
}
