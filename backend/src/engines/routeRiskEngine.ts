import type {
  DataProvenance,
  EvaluatedRoute,
  HazardReport,
  RouteCandidateInput,
  RouteSegmentRisk,
  WeatherPoint,
} from '../types/domain.js';
import { scoreToRiskLevel } from './fogRiskEngine.js';
import { haversineKm, pointToPolylineDistanceKm, polylineLengthKm, round2 } from './geo.js';

const HAZARD_CORRIDOR_KM = 1.5;

const VEHICLE_HAZARD_WEIGHT: Record<string, number> = {
  CAR: 1.0,
  TWO_WHEELER: 1.28, // Much higher exposure to potholes, fog & flooding
  BUS: 1.12,
  TRUCK: 1.18,
};

function nearestWeatherPoint(lat: number, lng: number, points: WeatherPoint[]): WeatherPoint | null {
  if (points.length === 0) return null;
  let best = points[0];
  let bestD = Infinity;
  for (const pt of points) {
    const d = haversineKm(lat, lng, pt.lat, pt.lng);
    if (d < bestD) {
      bestD = d;
      best = pt;
    }
  }
  return best;
}

function buildRouteSegments(
  coords: Array<[number, number]>,
  weatherPoints: WeatherPoint[],
  hazards: HazardReport[],
  targetSegments = 16
): RouteSegmentRisk[] {
  if (coords.length < 2) return [];
  const segCount = Math.min(targetSegments, Math.max(1, coords.length - 1));
  const step = (coords.length - 1) / segCount;
  const segments: RouteSegmentRisk[] = [];

  for (let i = 0; i < segCount; i++) {
    const startIdx = Math.floor(i * step);
    const endIdx = i === segCount - 1 ? coords.length - 1 : Math.floor((i + 1) * step);
    const slice = coords.slice(startIdx, Math.max(startIdx + 2, endIdx + 1));
    if (slice.length < 2) continue;

    const mid = slice[Math.floor(slice.length / 2)];
    const wp = nearestWeatherPoint(mid[1], mid[0], weatherPoints);
    const segHazards = hazards.filter(
      (h) => pointToPolylineDistanceKm(h.lat, h.lng, slice).distanceKm <= HAZARD_CORRIDOR_KM
    );

    segments.push({
      segmentIndex: i,
      startCoord: slice[0],
      endCoord: slice[slice.length - 1],
      coordinates: slice,
      distanceKm: round2(polylineLengthKm(slice)),
      fogRiskScore: wp?.fogRiskScore ?? 0,
      fogRiskLevel: wp?.fogRiskLevel ?? 'LOW',
      visibilityMeters: wp?.visibilityMeters ?? null,
      temperatureC: wp?.temperatureC ?? null,
      humidityPct: wp?.humidityPct ?? null,
      windSpeedKmh: wp?.windSpeedKmh ?? null,
      provenance: wp?.provenance ?? 'UNAVAILABLE',
      hazardsCount: segHazards.length,
    });
  }

  return segments;
}

function computeHazardRisk(hazards: HazardReport[], vehicleType: string): number {
  if (hazards.length === 0) return 0;
  const weightMult = VEHICLE_HAZARD_WEIGHT[vehicleType] ?? 1.0;

  let raw = 0;
  for (const h of hazards) {
    if (h.verificationStatus === 'EXPIRED' || h.verificationStatus === 'REJECTED') continue;
    const credibilityFactor = Math.max(0.25, h.confidenceScore / 100);
    let basePts = h.severity * 4.5;
    if (h.category === 'ROADBLOCK' || h.category === 'ACCIDENT') basePts *= 1.4;
    if (h.category === 'FLOODING' || h.category === 'POOR_VISIBILITY') basePts *= 1.25;
    if (vehicleType === 'TWO_WHEELER' && (h.category === 'POTHOLE' || h.category === 'DAMAGED_ROAD')) {
      basePts *= 1.35;
    }
    raw += basePts * credibilityFactor;
  }

  return Math.max(0, Math.min(100, Math.round(raw * weightMult)));
}

function computeVehicleWarnings(
  vehicleType: string,
  hazards: HazardReport[],
  fogRiskScore: number
): string[] {
  const warnings: string[] = [];
  if (vehicleType === 'TWO_WHEELER' && fogRiskScore >= 40) {
    warnings.push('Two-wheeler advisory: elevated exposure in reduced visibility — use reflective gear and low-beam lamps.');
  }
  if (vehicleType === 'TWO_WHEELER' && hazards.some((h) => h.category === 'POTHOLE' || h.category === 'FLOODING')) {
    warnings.push('Two-wheeler warning: reported potholes/flooding along corridor pose higher balance risk.');
  }
  if ((vehicleType === 'TRUCK' || vehicleType === 'BUS') && hazards.some((h) => h.category === 'ROADBLOCK' || h.category === 'CONSTRUCTION')) {
    warnings.push('Heavy-vehicle advisory: construction or roadblock reported; confirm lane width & clearance restrictions (official height/axle databases not yet connected).');
  }
  return warnings;
}

export function evaluateRoutes(
  candidates: RouteCandidateInput[],
  weatherByRouteId: Map<string, WeatherPoint[]>,
  allHazards: HazardReport[]
): EvaluatedRoute[] {
  const activeHazards = allHazards.filter(
    (h) => h.verificationStatus !== 'EXPIRED' && h.verificationStatus !== 'REJECTED'
  );

  const evaluated: EvaluatedRoute[] = candidates.map((cand) => {
    const weatherPoints = weatherByRouteId.get(cand.id) ?? [];
    const vehicleType = cand.vehicleType ?? 'CAR';

    const affectedHazards = activeHazards.filter((h) => {
      const { distanceKm } = pointToPolylineDistanceKm(h.lat, h.lng, cand.coordinates);
      return distanceKm <= HAZARD_CORRIDOR_KM;
    });

    // Aggregate fog risk using 60% average + 40% peak so localized dense fog patches surface properly
    const fogScores = weatherPoints.map((w) => w.fogRiskScore);
    const avgFog = fogScores.length ? fogScores.reduce((a, b) => a + b, 0) / fogScores.length : 0;
    const peakFog = fogScores.length ? Math.max(...fogScores) : 0;
    const fogRiskScore = Math.round(avgFog * 0.6 + peakFog * 0.4);
    const fogRiskLevel = scoreToRiskLevel(fogRiskScore);

    const hazardRiskScore = computeHazardRisk(affectedHazards, vehicleType);
    const overallRiskScore = Math.max(0, Math.min(100, Math.round(fogRiskScore * 0.62 + hazardRiskScore * 0.38)));
    const overallRiskLevel = scoreToRiskLevel(overallRiskScore);

    const visValues = weatherPoints
      .map((w) => w.visibilityMeters)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    const minVisibilityMeters = visValues.length ? Math.round(Math.min(...visValues)) : null;
    const avgVisibilityMeters = visValues.length
      ? Math.round(visValues.reduce((a, b) => a + b, 0) / visValues.length)
      : null;

    // Provenance priority: DEMO_SIMULATION > FORECAST > ESTIMATED > OBSERVED > UNAVAILABLE
    let provenance: DataProvenance = 'UNAVAILABLE';
    if (weatherPoints.some((w) => w.provenance === 'DEMO_SIMULATION')) provenance = 'DEMO_SIMULATION';
    else if (weatherPoints.some((w) => w.provenance === 'FORECAST_FOG_RISK')) provenance = 'FORECAST_FOG_RISK';
    else if (weatherPoints.some((w) => w.provenance === 'OBSERVED_VISIBILITY')) provenance = 'OBSERVED_VISIBILITY';
    else if (weatherPoints.some((w) => w.provenance === 'ESTIMATED_FOG_RISK')) provenance = 'ESTIMATED_FOG_RISK';

    const segments = buildRouteSegments(cand.coordinates, weatherPoints, affectedHazards, 18);
    const vehicleWarnings = computeVehicleWarnings(vehicleType, affectedHazards, fogRiskScore);

    const credibleHazardCount = affectedHazards.filter(
      (h) => h.verificationStatus === 'VERIFIED' || h.verificationStatus === 'COMMUNITY_CONFIRMED'
    ).length;

    const visNote =
      minVisibilityMeters !== null
        ? `Lowest segment visibility is ${minVisibilityMeters >= 1000 ? `${(minVisibilityMeters / 1000).toFixed(1)} km` : `${minVisibilityMeters} m`}.`
        : 'Visibility sensor data unavailable; score relies on meteorological humidity/dew-point estimate.';

    const explanation =
      `Estimated ${overallRiskLevel.toLowerCase()} composite risk (${overallRiskScore}/100): ` +
      `fog risk ${fogRiskScore}/100 (${fogRiskLevel.toLowerCase()}), hazard risk ${hazardRiskScore}/100 ` +
      `across ${affectedHazards.length} active report(s) (${credibleHazardCount} verified/community-confirmed). ` +
      visNote;

    return {
      id: cand.id,
      name: cand.name,
      distanceKm: round2(cand.distanceKm),
      durationMin: Math.round(cand.durationMin),
      tags: [],
      fogRiskScore,
      fogRiskLevel,
      hazardRiskScore,
      overallRiskScore,
      overallRiskLevel,
      minVisibilityMeters,
      avgVisibilityMeters,
      affectedHazards,
      weatherPoints,
      segments,
      explanation,
      recommendationDisclaimer:
        'Risk scores reflect available weather forecasts and submitted hazard reports only. FogRoute AI cannot guarantee any route is completely safe; always obey road signage and local conditions.',
      provenance,
      vehicleWarnings,
    };
  });

  // Assign FASTEST, SHORTEST, LOWER_RISK tags
  if (evaluated.length > 0) {
    const fastest = [...evaluated].sort((a, b) => a.durationMin - b.durationMin)[0];
    const shortest = [...evaluated].sort((a, b) => a.distanceKm - b.distanceKm)[0];
    const lowestRisk = [...evaluated].sort(
      (a, b) => a.overallRiskScore - b.overallRiskScore || a.durationMin - b.durationMin
    )[0];

    fastest.tags.push('FASTEST');
    shortest.tags.push('SHORTEST');
    lowestRisk.tags.push('LOWER_RISK');

    if (lowestRisk.id !== fastest.id) {
      const diffRisk = fastest.overallRiskScore - lowestRisk.overallRiskScore;
      const diffMin = lowestRisk.durationMin - fastest.durationMin;
      lowestRisk.explanation =
        `Recommended lower-risk alternative: ${diffRisk > 0 ? `${diffRisk} pts lower estimated risk` : 'balanced risk profile'} ` +
        `versus fastest route (${diffMin >= 0 ? `+${diffMin} min` : `${diffMin} min`}). ` +
        lowestRisk.explanation;
    } else {
      lowestRisk.explanation = `Fastest route also carries the lowest estimated risk among available options. ` + lowestRisk.explanation;
    }
  }

  return evaluated;
}
