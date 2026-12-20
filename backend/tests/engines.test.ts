import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateFogRisk, scoreToRiskLevel } from '../src/engines/fogRiskEngine.js';
import {
  evaluateHazardCredibility,
  getDefaultExpiryDate,
  isCredibleForRerouting,
} from '../src/engines/hazardCredibilityEngine.js';
import { evaluateRoutes } from '../src/engines/routeRiskEngine.js';
import { evaluateReroute } from '../src/engines/reroutingEngine.js';
import { buildDepartureWindows } from '../src/engines/departureAdvisorEngine.js';
import { buildSimulatedFogPoints } from '../src/services/weatherService.js';
import type { HazardReport, RouteCandidateInput, WeatherPoint } from '../src/types/domain.js';

function makeHazard(overrides: Partial<HazardReport> = {}): HazardReport {
  const ts = new Date().toISOString();
  const { expiresAt, expiryEpoch } = getDefaultExpiryDate(overrides.category ?? 'POTHOLE', ts);
  return {
    id: overrides.id ?? 'HZ-TEST-1',
    lat: 17.13,
    lng: 79.62,
    category: 'POTHOLE',
    severity: 3,
    description: 'Test pothole report',
    timestamp: ts,
    updatedAt: ts,
    expiresAt,
    expiryEpoch,
    verificationStatus: 'UNVERIFIED',
    confidenceScore: 40,
    credibilityFactors: {
      ageScore: 20,
      confirmationScore: 0,
      proximityScore: 10,
      evidenceScore: 3,
      consistencyScore: 6,
      verificationBoost: 0,
      notes: [],
    },
    confirmations: [],
    disputes: [],
    source: 'USER_REPORT',
    ...overrides,
  };
}

test('fogRiskEngine: severe fog with 180m visibility and saturated air scores SEVERE', () => {
  const result = calculateFogRisk({
    temperatureC: 14.0,
    dewPointC: 13.7,
    humidityPct: 98,
    visibilityMeters: 180,
    windSpeedKmh: 3.5,
    weatherCode: 45,
    timestampIso: '2026-01-15T01:00:00Z', // 06:30 IST
  });
  assert.equal(result.level, 'SEVERE');
  assert.ok(result.score >= 85, `Expected >=85, got ${result.score}`);
  assert.equal(result.provenance, 'FORECAST_FOG_RISK');
  assert.ok(result.breakdown.length >= 4);
});

test('fogRiskEngine: clear warm afternoon scores LOW', () => {
  const result = calculateFogRisk({
    temperatureC: 32,
    dewPointC: 18,
    humidityPct: 44,
    visibilityMeters: 10000,
    windSpeedKmh: 16,
    weatherCode: 0,
    timestampIso: '2026-01-15T09:00:00Z',
  });
  assert.equal(result.level, 'LOW');
  assert.ok(result.score < 25);
});

test('fogRiskEngine: missing inputs mark provenance UNAVAILABLE', () => {
  const result = calculateFogRisk({
    temperatureC: null,
    dewPointC: null,
    humidityPct: null,
    visibilityMeters: null,
    windSpeedKmh: null,
    weatherCode: null,
  });
  assert.equal(result.provenance, 'UNAVAILABLE');
  assert.equal(result.score, 0);
});

test('hazardCredibilityEngine: never auto-verifies single fresh user report', () => {
  const report = makeHazard({ photoUrl: 'https://example.com/p.jpg', reportedByUserId: 'u1' });
  const evalRes = evaluateHazardCredibility(report, [], Date.now(), 0.2);
  assert.equal(evalRes.verificationStatus, 'UNVERIFIED');
  assert.equal(isCredibleForRerouting({ ...report, ...evalRes }), false);
});

test('hazardCredibilityEngine: flags duplicate report nearby from another user', () => {
  const older = makeHazard({
    id: 'HZ-OLD',
    reportedByUserId: 'u1',
    timestamp: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
  });
  const newer = makeHazard({
    id: 'HZ-NEW',
    reportedByUserId: 'u2',
    lat: 17.131,
    lng: 79.621,
  });
  const evalRes = evaluateHazardCredibility(newer, [older], Date.now(), 0.3);
  assert.equal(evalRes.verificationStatus, 'FLAGGED_DUPLICATE');
  assert.equal(evalRes.duplicateOfId, 'HZ-OLD');
});

test('hazardCredibilityEngine: promotes to COMMUNITY_CONFIRMED with >=2 independent confirmations', () => {
  const report = makeHazard({
    photoUrl: 'https://example.com/p.jpg',
    confirmations: [
      { userId: 'u2', timestamp: new Date().toISOString() },
      { userId: 'u3', timestamp: new Date().toISOString() },
    ],
  });
  const evalRes = evaluateHazardCredibility(report, [], Date.now(), 0.3);
  assert.equal(evalRes.verificationStatus, 'COMMUNITY_CONFIRMED');
  assert.ok(evalRes.confidenceScore >= 60);
});

test('routeRiskEngine & reroutingEngine: refuses unverified reroute, recommends credible reroute', () => {
  const routeA: RouteCandidateInput = {
    id: 'nh65',
    name: 'NH 65 via Suryapet',
    distanceKm: 274,
    durationMin: 275,
    coordinates: [
      [80.648, 16.5062],
      [79.6228, 17.1319],
      [78.4867, 17.385],
    ],
  };
  const routeB: RouteCandidateInput = {
    id: 'alt-south',
    name: 'SH 2 / NH 167 via Miryalguda',
    distanceKm: 292,
    durationMin: 300,
    coordinates: [
      [80.648, 16.5062],
      [79.566, 16.874],
      [78.4867, 17.385],
    ],
  };

  const map = new Map<string, WeatherPoint[]>();
  map.set('nh65', buildSimulatedFogPoints([{ lat: 16.5062, lng: 80.648 }, { lat: 17.1319, lng: 79.6228 }, { lat: 17.385, lng: 78.4867 }]));
  map.set('alt-south', [
    {
      lat: 16.5062,
      lng: 80.648,
      timestamp: new Date().toISOString(),
      temperatureC: 24,
      dewPointC: 16,
      humidityPct: 60,
      visibilityMeters: 6500,
      windSpeedKmh: 15,
      windDirectionDeg: 90,
      precipitationMm: 0,
      cloudCoverPct: 20,
      weatherCode: 1,
      weatherDescription: 'Mainly clear',
      fogRiskScore: 10,
      fogRiskLevel: scoreToRiskLevel(10),
      provenance: 'DEMO_SIMULATION',
      calculationBreakdown: [],
      sourceName: 'Demo',
    },
  ]);

  const unverifiedHazard = makeHazard({
    id: 'HZ-UNV',
    lat: 17.1319,
    lng: 79.6228,
    severity: 4,
    category: 'ACCIDENT',
    verificationStatus: 'UNVERIFIED',
    confidenceScore: 30,
  });

  const verifiedHazard = makeHazard({
    id: 'HZ-VER',
    lat: 17.1319,
    lng: 79.6228,
    severity: 5,
    category: 'ROADBLOCK',
    verificationStatus: 'VERIFIED',
    confidenceScore: 95,
  });

  const evalVerified = evaluateRoutes([routeA, routeB], map, [verifiedHazard]);
  const decisionVerified = evaluateReroute('nh65', [routeA, routeB], evalVerified, [verifiedHazard]);
  assert.equal(decisionVerified.shouldRecommendReroute, true);
  assert.equal(decisionVerified.recommendedRouteId, 'alt-south');

  // If route risks were close and only unverified hazard reported, do NOT reroute
  const sameWeather = new Map<string, WeatherPoint[]>();
  sameWeather.set('nh65', map.get('alt-south')!);
  sameWeather.set('alt-south', map.get('alt-south')!);
  const evalUnverified = evaluateRoutes([routeA, routeB], sameWeather, [unverifiedHazard]);
  const decisionUnverified = evaluateReroute('nh65', [routeA, routeB], evalUnverified, [unverifiedHazard]);
  assert.equal(decisionUnverified.shouldRecommendReroute, false);
  assert.equal(decisionUnverified.ignoredUnverifiedHazards.length, 1);
});

test('departureAdvisorEngine: flags recommended window correctly', () => {
  const sim = buildSimulatedFogPoints([{ lat: 17.13, lng: 79.62 }]);
  const windows = buildDepartureWindows(sim, 270, '2026-01-15T00:00:00Z');
  assert.equal(windows.length, 6);
  const recommended = windows.filter((w) => w.recommended);
  assert.equal(recommended.length, 1);
});
