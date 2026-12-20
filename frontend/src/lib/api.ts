import { API_BASE_URL } from '../config/constants';
import type {
  DepartureWindow,
  EvaluatedRoute,
  HazardCategory,
  HazardReport,
  HealthStatus,
  ImageAnalysisResult,
  JourneyRecord,
  LanguageCode,
  RawRouteOption,
  RerouteDecision,
  ShareSession,
  UserProfile,
  VehicleType,
  VoiceAction,
  WeatherPoint,
} from '../types/domain';

const TOKEN_KEY = 'fogroute_auth_token_v1';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) ?? {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const resp = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  const text = await resp.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { error: text };
  }

  if (!resp.ok) {
    const errMsg = (json as { error?: string } | null)?.error ?? `Request failed (HTTP ${resp.status})`;
    throw new Error(errMsg);
  }
  return json as T;
}

export const api = {
  health: () => request<HealthStatus>('/health'),

  register: (body: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    preferredLanguage: LanguageCode;
  }) => request<{ user: UserProfile; token: string }>('/auth/register', { method: 'POST', body: JSON.stringify(body) }),

  login: (body: { email: string; password: string }) =>
    request<{ user: UserProfile; token: string }>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),

  me: () => request<{ user: UserProfile }>('/auth/me'),

  listHazards: (params?: { includeExpired?: boolean; status?: string; category?: string }) => {
    const qs = new URLSearchParams();
    if (params?.includeExpired) qs.set('includeExpired', 'true');
    if (params?.status) qs.set('status', params.status);
    if (params?.category) qs.set('category', params.category);
    return request<{ hazards: HazardReport[]; count: number; storageMode: 'dynamodb' | 'local' }>(
      `/hazards${qs.toString() ? `?${qs.toString()}` : ''}`
    );
  },

  presignUpload: (contentType: string) =>
    request<{
      storageType: 's3' | 'local';
      key: string;
      uploadUrl: string;
      publicUrl: string;
      note: string;
    }>('/uploads/presign', { method: 'POST', body: JSON.stringify({ contentType }) }),

  uploadFileToTicket: async (ticket: { uploadUrl: string }, file: File): Promise<void> => {
    const resp = await fetch(ticket.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type || 'image/jpeg' },
      body: file,
    });
    if (!resp.ok) throw new Error(`Photo upload failed (HTTP ${resp.status}).`);
  },

  createHazard: (body: {
    lat: number;
    lng: number;
    locationLabel?: string;
    highwayRef?: string;
    category: HazardCategory;
    severity: number;
    description: string;
    photoUrl?: string;
    photoKey?: string;
    photoStorageType?: 's3' | 'local' | 'none';
    reporterLat?: number;
    reporterLng?: number;
  }) =>
    request<{ hazard: HazardReport; storageMode: 'dynamodb' | 'local' }>('/hazards', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  confirmHazard: (id: string, coords?: { lat: number; lng: number }) =>
    request<{ hazard: HazardReport }>(`/hazards/${encodeURIComponent(id)}/confirm`, {
      method: 'POST',
      body: JSON.stringify(coords ?? {}),
    }),

  disputeHazard: (id: string, reason?: string) =>
    request<{ hazard: HazardReport }>(`/hazards/${encodeURIComponent(id)}/dispute`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  verifyHazardAdmin: (
    id: string,
    action: 'VERIFY' | 'REJECT' | 'EXPIRE' | 'REOPEN',
    adminNotes?: string
  ) =>
    request<{ hazard: HazardReport }>(`/hazards/${encodeURIComponent(id)}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({ action, adminNotes }),
    }),

  evaluateRoutes: (body: {
    originName: string;
    destinationName: string;
    routes: Array<Pick<RawRouteOption, 'id' | 'name' | 'distanceKm' | 'durationMin' | 'coordinates' | 'highwayRefs'> & { vehicleType: VehicleType }>;
    simulateFog: boolean;
    language: LanguageCode;
  }) =>
    request<{
      routes: EvaluatedRoute[];
      aiExplanation: string;
      explanationMode: 'GEMINI_AI' | 'RULE_BASED';
      warnings: string[];
    }>('/intelligence/evaluate-routes', { method: 'POST', body: JSON.stringify(body) }),

  rerouteCheck: (body: {
    currentRouteId: string;
    routes: Array<Pick<RawRouteOption, 'id' | 'name' | 'distanceKm' | 'durationMin' | 'coordinates' | 'highwayRefs'> & { vehicleType: VehicleType }>;
    newHazardIds?: string[];
    simulateFog: boolean;
  }) =>
    request<{ decision: RerouteDecision; routes: EvaluatedRoute[] }>('/intelligence/reroute-check', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  weatherPoints: (points: Array<{ lat: number; lng: number; label?: string }>, simulateFog: boolean) =>
    request<{ weatherPoints: WeatherPoint[]; warning?: string; supplementaryAlert?: string | null }>(
      '/intelligence/weather-points',
      { method: 'POST', body: JSON.stringify({ points, simulateFog }) }
    ),

  departureAdvisor: (points: Array<{ lat: number; lng: number; label?: string }>, journeyDurationMin: number, simulateFog: boolean) =>
    request<{ windows: DepartureWindow[]; warning?: string; note: string }>(
      '/intelligence/departure-advisor',
      { method: 'POST', body: JSON.stringify({ points, journeyDurationMin, simulateFog }) }
    ),

  analyzeImage: (imageBase64: string, mimeType: string, userHint?: string) =>
    request<{ analysis: ImageAnalysisResult }>('/ai/analyze-image', {
      method: 'POST',
      body: JSON.stringify({ imageBase64, mimeType, userHint }),
    }),

  voiceQuery: (
    query: string,
    language: LanguageCode,
    context: {
      originName?: string;
      destinationName?: string;
      routeName?: string;
      durationMin?: number;
      distanceKm?: number;
      fogRiskLevel?: string;
      fogRiskScore?: number;
      minVisibilityMeters?: number | null;
      hazardsCount?: number;
      topHazardSummary?: string;
      provenance?: string;
      nextInstruction?: string;
      nextDistanceMeters?: number;
      recommendedRouteName?: string;
      recommendedDurationMin?: number;
      recommendedRiskScore?: number;
      safeStopsCount?: number;
      nearestStopName?: string;
      nearestStopType?: string;
      nearestStopDistanceKm?: number;
      precipitationProbabilityPct?: number | null;
    }
  ) =>
    request<{ reply: string; intent: string; action: VoiceAction; mode: 'GEMINI_AI' | 'RULE_BASED' }>('/ai/voice-query', {
      method: 'POST',
      body: JSON.stringify({ query, language, context }),
    }),

  listJourneys: () => request<{ journeys: JourneyRecord[]; count: number; isGuestPreview: boolean }>('/journeys'),

  createJourney: (body: Omit<JourneyRecord, 'id' | 'userId' | 'startedAt' | 'completedAt'>) =>
    request<{ journey: JourneyRecord }>('/journeys', { method: 'POST', body: JSON.stringify(body) }),

  listShares: () => request<{ shares: ShareSession[] }>('/shares'),

  createShare: (body: {
    originName: string;
    destinationName: string;
    currentLat: number;
    currentLng: number;
    etaIso: string;
    remainingKm: number;
    fogRiskLevel: string;
    trustedContacts: string[];
  }) => request<{ share: ShareSession }>('/shares', { method: 'POST', body: JSON.stringify(body) }),

  getShare: (token: string) => request<{ share: ShareSession }>(`/shares/${encodeURIComponent(token)}`),

  updateShare: (
    token: string,
    body: Partial<Pick<ShareSession, 'currentLat' | 'currentLng' | 'etaIso' | 'remainingKm' | 'fogRiskLevel' | 'active'>>
  ) => request<{ share: ShareSession }>(`/shares/${encodeURIComponent(token)}`, { method: 'PATCH', body: JSON.stringify(body) }),

  analyticsSummary: () =>
    request<{
      dataNotice: string;
      storageMode: 'dynamodb' | 'local';
      totalHazards: number;
      demoSeedCount: number;
      userReportCount: number;
      byCategory: Record<string, number>;
      byStatus: Record<string, number>;
      byHighway: Array<{ highway: string; count: number; avgSeverity: number }>;
      repeatedHotspots: Array<{ lat: number; lng: number; count: number; categories: string[]; avgConfidence: number }>;
      journeyStats: { totalRecorded: number; avgFogRiskScore: number; avgOverallRiskScore: number };
      recentJourneys: JourneyRecord[];
      generatedAt: string;
    }>('/analytics/summary'),
};
