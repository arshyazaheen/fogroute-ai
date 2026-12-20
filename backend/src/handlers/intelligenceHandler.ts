import {
  departureAdvisorSchema,
  evaluateRoutesSchema,
  rerouteEvalSchema,
  weatherRouteSchema,
} from '../middleware/validation.js';
import { getRepository } from '../repositories/index.js';
import { samplePolyline } from '../engines/geo.js';
import { evaluateRoutes } from '../engines/routeRiskEngine.js';
import { evaluateReroute } from '../engines/reroutingEngine.js';
import { buildDepartureWindows } from '../engines/departureAdvisorEngine.js';
import { fetchSupplementaryAlertSummary, fetchWeatherPoints } from '../services/weatherService.js';
import { explainRouteWithAI } from '../services/aiService.js';
import type { WeatherPoint } from '../types/domain.js';
import { fail, ok, type ApiRequest, type ApiResponse } from './httpTypes.js';

export async function handleWeatherPoints(req: ApiRequest): Promise<ApiResponse> {
  const parsed = weatherRouteSchema.safeParse(req.body);
  if (!parsed.success) {
    return fail(400, 'Invalid coordinates payload.', parsed.error.flatten());
  }
  const { points, warning } = await fetchWeatherPoints(parsed.data.points, {
    simulateFog: parsed.data.simulateFog,
  });

  const supplementary =
    !parsed.data.simulateFog && points[0]
      ? await fetchSupplementaryAlertSummary(points[0].lat, points[0].lng)
      : null;

  return ok({
    weatherPoints: points,
    warning,
    supplementaryAlert: supplementary,
    retrievedAt: new Date().toISOString(),
  });
}

export async function handleEvaluateRoutes(req: ApiRequest): Promise<ApiResponse> {
  const parsed = evaluateRoutesSchema.safeParse(req.body);
  if (!parsed.success) {
    return fail(400, 'Invalid route evaluation request.', parsed.error.flatten());
  }

  const repo = getRepository();
  const hazards = await repo.listHazards();
  const weatherByRouteId = new Map<string, WeatherPoint[]>();
  const warnings = new Set<string>();

  await Promise.all(
    parsed.data.routes.map(async (route) => {
      const sampled = samplePolyline(route.coordinates, 7).map(([lng, lat], i, arr) => ({
        lat,
        lng,
        label: i === 0 ? parsed.data.originName : i === arr.length - 1 ? parsed.data.destinationName : `Segment ${i}`,
      }));
      const res = await fetchWeatherPoints(sampled, { simulateFog: parsed.data.simulateFog });
      if (res.warning) warnings.add(res.warning);
      weatherByRouteId.set(route.id, res.points);
    })
  );

  const evaluated = evaluateRoutes(parsed.data.routes, weatherByRouteId, hazards);
  const aiSummary = await explainRouteWithAI(
    evaluated,
    parsed.data.originName,
    parsed.data.destinationName,
    parsed.data.language
  );

  return ok({
    routes: evaluated,
    aiExplanation: aiSummary.explanation,
    explanationMode: aiSummary.mode,
    warnings: Array.from(warnings),
    evaluatedAt: new Date().toISOString(),
  });
}

export async function handleRerouteEvaluation(req: ApiRequest): Promise<ApiResponse> {
  const parsed = rerouteEvalSchema.safeParse(req.body);
  if (!parsed.success) {
    return fail(400, 'Invalid reroute evaluation request.', parsed.error.flatten());
  }

  const repo = getRepository();
  const hazards = await repo.listHazards();
  const weatherByRouteId = new Map<string, WeatherPoint[]>();

  await Promise.all(
    parsed.data.routes.map(async (route) => {
      const sampled = samplePolyline(route.coordinates, 6).map(([lng, lat]) => ({ lat, lng }));
      const res = await fetchWeatherPoints(sampled, { simulateFog: parsed.data.simulateFog });
      weatherByRouteId.set(route.id, res.points);
    })
  );

  const evaluated = evaluateRoutes(parsed.data.routes, weatherByRouteId, hazards);
  const newHazards =
    parsed.data.newHazardIds && parsed.data.newHazardIds.length > 0
      ? hazards.filter((h) => parsed.data.newHazardIds!.includes(h.id))
      : hazards.filter(
          (h) => Date.now() - new Date(h.timestamp).getTime() <= 2 * 3600 * 1000
        );

  const decision = evaluateReroute(
    parsed.data.currentRouteId,
    parsed.data.routes,
    evaluated,
    newHazards
  );

  return ok({
    decision,
    routes: evaluated,
    evaluatedAt: new Date().toISOString(),
  });
}

export async function handleDepartureAdvisor(req: ApiRequest): Promise<ApiResponse> {
  const parsed = departureAdvisorSchema.safeParse(req.body);
  if (!parsed.success) {
    return fail(400, 'Invalid departure advisor request.', parsed.error.flatten());
  }
  const { points, warning } = await fetchWeatherPoints(parsed.data.points, {
    simulateFog: parsed.data.simulateFog,
  });
  const windows = buildDepartureWindows(points, parsed.data.journeyDurationMin);

  return ok({
    windows,
    warning,
    note:
      'Departure recommendations are derived from gridded Open-Meteo hourly forecasts (or simulation when toggled). Check IMD official advisories before driving.',
    generatedAt: new Date().toISOString(),
  });
}
