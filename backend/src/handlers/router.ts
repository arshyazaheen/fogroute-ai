import { extractUserFromHeader } from '../middleware/auth.js';
import { checkRateLimit } from '../middleware/rateLimit.js';
import { log } from '../services/logger.js';
import { fail, type ApiRequest, type ApiResponse } from './httpTypes.js';
import { handleHealth } from './healthHandler.js';
import { handleLogin, handleMe, handleRegister } from './authHandler.js';
import {
  handleConfirmHazard,
  handleCreateHazard,
  handleDisputeHazard,
  handleListHazards,
  handlePresignUpload,
  handleQueryHazardsByRoute,
  handleVerifyHazardAdmin,
} from './hazardsHandler.js';
import {
  handleDepartureAdvisor,
  handleEvaluateRoutes,
  handleRerouteEvaluation,
  handleWeatherPoints,
} from './intelligenceHandler.js';
import { handleImageAnalysis, handleVoiceQuery } from './aiHandler.js';
import {
  handleCompleteJourney,
  handleCreateJourney,
  handleCreateShare,
  handleGetShareByToken,
  handleListJourneys,
  handleListMyShares,
  handleUpdateShare,
} from './journeysHandler.js';
import { handleAnalyticsSummary } from './analyticsHandler.js';

interface RouteMatch {
  method: string;
  regex: RegExp;
  paramNames: string[];
  handler: (req: ApiRequest) => Promise<ApiResponse> | ApiResponse;
}

function def(
  method: string,
  pattern: string,
  handler: (req: ApiRequest) => Promise<ApiResponse> | ApiResponse
): RouteMatch {
  const paramNames: string[] = [];
  const regexStr =
    '^' +
    pattern.replace(/:([a-zA-Z0-9_]+)/g, (_m, name) => {
      paramNames.push(name);
      return '([^/]+)';
    }) +
    '$';
  return { method, regex: new RegExp(regexStr), paramNames, handler };
}

const ROUTES: RouteMatch[] = [
  def('GET', '/api/health', () => handleHealth()),

  // Auth
  def('POST', '/api/auth/register', handleRegister),
  def('POST', '/api/auth/login', handleLogin),
  def('GET', '/api/auth/me', handleMe),

  // Hazards & S3 Presign
  def('GET', '/api/hazards', handleListHazards),
  def('POST', '/api/hazards', handleCreateHazard),
  def('POST', '/api/hazards/by-route', handleQueryHazardsByRoute),
  def('POST', '/api/hazards/:id/confirm', handleConfirmHazard),
  def('POST', '/api/hazards/:id/dispute', handleDisputeHazard),
  def('PATCH', '/api/hazards/:id/verify', handleVerifyHazardAdmin),
  def('POST', '/api/uploads/presign', handlePresignUpload),

  // Intelligence (weather, fog-risk, route comparison, rerouting, departure advisor)
  def('POST', '/api/intelligence/weather-points', handleWeatherPoints),
  def('POST', '/api/intelligence/evaluate-routes', handleEvaluateRoutes),
  def('POST', '/api/intelligence/reroute-check', handleRerouteEvaluation),
  def('POST', '/api/intelligence/departure-advisor', handleDepartureAdvisor),

  // AI modules
  def('POST', '/api/ai/analyze-image', handleImageAnalysis),
  def('POST', '/api/ai/voice-query', handleVoiceQuery),

  // Journeys & Family Sharing
  def('GET', '/api/journeys', handleListJourneys),
  def('POST', '/api/journeys', handleCreateJourney),
  def('PATCH', '/api/journeys/:id/complete', handleCompleteJourney),
  def('GET', '/api/shares', handleListMyShares),
  def('POST', '/api/shares', handleCreateShare),
  def('GET', '/api/shares/:token', handleGetShareByToken),
  def('PATCH', '/api/shares/:token', handleUpdateShare),

  // Fleet & Road Authority Analytics
  def('GET', '/api/analytics/summary', () => handleAnalyticsSummary()),
];

export async function dispatchApiRequest(raw: {
  method: string;
  path: string;
  query: Record<string, string | undefined>;
  body: unknown;
  headers: Record<string, string | undefined>;
  baseUrl: string;
  clientIp: string;
}): Promise<ApiResponse> {
  const method = raw.method.toUpperCase();
  const normalizedPath = raw.path.length > 1 ? raw.path.replace(/\/+$/, '') : raw.path;

  if (method === 'OPTIONS') {
    return { statusCode: 204, body: null };
  }

  if (!checkRateLimit(`${raw.clientIp}:${normalizedPath.split('/')[2] ?? 'api'}`, 180, 60_000)) {
    return fail(429, 'Rate limit exceeded. Please retry in a moment.');
  }

  const lowerHeaders: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(raw.headers)) {
    lowerHeaders[k.toLowerCase()] = v;
  }

  const user = extractUserFromHeader(lowerHeaders['authorization']);

  for (const route of ROUTES) {
    if (route.method !== method) continue;
    const match = route.regex.exec(normalizedPath);
    if (!match) continue;

    const params: Record<string, string> = {};
    route.paramNames.forEach((name, idx) => {
      params[name] = decodeURIComponent(match[idx + 1]);
    });

    try {
      return await route.handler({
        method,
        path: normalizedPath,
        query: raw.query,
        params,
        body: raw.body,
        headers: lowerHeaders,
        user,
        baseUrl: raw.baseUrl,
        clientIp: raw.clientIp,
      });
    } catch (err) {
      log('ERROR', 'Unhandled API handler error', {
        method,
        path: normalizedPath,
        error: err instanceof Error ? err.message : String(err),
      });
      return fail(500, 'Internal server error while processing request.');
    }
  }

  return fail(404, `Endpoint not found: ${method} ${normalizedPath}`);
}
