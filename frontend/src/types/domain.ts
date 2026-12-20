export type DataProvenance =
  | 'OBSERVED_VISIBILITY'
  | 'FORECAST_FOG_RISK'
  | 'ESTIMATED_FOG_RISK'
  | 'DEMO_SIMULATION'
  | 'UNAVAILABLE';

export type FogRiskLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'SEVERE';

export type HazardCategory =
  | 'POTHOLE'
  | 'ACCIDENT'
  | 'FLOODING'
  | 'ROADBLOCK'
  | 'POOR_VISIBILITY'
  | 'FALLEN_TREE'
  | 'DAMAGED_ROAD'
  | 'CONSTRUCTION'
  | 'OTHER';

export type VerificationStatus =
  | 'UNVERIFIED'
  | 'COMMUNITY_CONFIRMED'
  | 'VERIFIED'
  | 'DISPUTED'
  | 'FLAGGED_DUPLICATE'
  | 'FLAGGED_SUSPICIOUS'
  | 'REJECTED'
  | 'EXPIRED';

export type LanguageCode = 'en' | 'hi' | 'te';
export type VehicleType = 'CAR' | 'TWO_WHEELER' | 'BUS' | 'TRUCK';
export type MapStyleMode = 'dark' | 'streets' | 'satellite' | 'maptiler';
export type ThemeMode = 'dark' | 'light';

export type VoiceAction =
  | { type: 'NONE' }
  | { type: 'NAVIGATE_TO'; destinationQuery: string; startImmediately?: boolean }
  | { type: 'FIND_SAFE_STOP'; stopType: 'FUEL' | 'HOSPITAL' | 'REST_AREA' | 'PARKING' | 'ANY' }
  | { type: 'REROUTE' }
  | { type: 'SWITCH_SAFER_ROUTE' }
  | { type: 'START_NAVIGATION' }
  | { type: 'READ_NEXT_STEP' }
  | { type: 'OPEN_REPORT_HAZARD' }
  | { type: 'OPEN_EASY_MODE' };

export interface LatLng {
  lat: number;
  lng: number;
}

export interface PlaceSuggestion {
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  source: 'NOMINATIM' | 'CURATED_INDIA';
}

export interface TurnStep {
  instruction: string;
  distanceMeters: number;
  durationSec: number;
  roadName: string;
  maneuverType: string;
  modifier?: string;
  location: [number, number]; // [lng, lat]
}

export interface RawRouteOption {
  id: string;
  name: string;
  distanceKm: number;
  durationMin: number;
  coordinates: Array<[number, number]>; // [lng, lat]
  steps: TurnStep[];
  highwayRefs: string[];
  source: 'OSRM_LIVE' | 'OFFLINE_CORRIDOR_FALLBACK';
}

export interface HazardReport {
  id: string;
  lat: number;
  lng: number;
  locationLabel?: string;
  highwayRef?: string;
  category: HazardCategory;
  severity: 1 | 2 | 3 | 4 | 5;
  description: string;
  photoUrl?: string;
  photoKey?: string;
  photoStorageType?: 's3' | 'local' | 'none';
  reportedByUserId?: string;
  reportedByName?: string;
  timestamp: string;
  updatedAt: string;
  expiresAt: string;
  expiryEpoch: number;
  verificationStatus: VerificationStatus;
  confidenceScore: number;
  credibilityFactors: {
    ageScore: number;
    confirmationScore: number;
    proximityScore: number;
    evidenceScore: number;
    consistencyScore: number;
    verificationBoost: number;
    notes: string[];
  };
  confirmations: Array<{ userId: string; timestamp: string; distanceKm?: number }>;
  disputes: Array<{ userId: string; timestamp: string; reason?: string }>;
  duplicateOfId?: string;
  source: 'USER_REPORT' | 'AUTHORITY_ENTRY' | 'DEMO_SEED';
  adminNotes?: string;
  verifiedBy?: string;
}

export interface WeatherPoint {
  lat: number;
  lng: number;
  label?: string;
  timestamp: string;
  temperatureC: number | null;
  dewPointC: number | null;
  humidityPct: number | null;
  visibilityMeters: number | null;
  windSpeedKmh: number | null;
  windDirectionDeg: number | null;
  precipitationMm: number | null;
  precipitationProbabilityPct?: number | null;
  cloudCoverPct: number | null;
  weatherCode: number | null;
  weatherDescription: string;
  fogRiskScore: number;
  fogRiskLevel: FogRiskLevel;
  provenance: DataProvenance;
  calculationBreakdown: Array<{ factor: string; contribution: number; detail: string }>;
  sourceName: string;
  hourlyForecast?: Array<{
    time: string;
    temperatureC: number | null;
    dewPointC: number | null;
    humidityPct: number | null;
    visibilityMeters: number | null;
    windSpeedKmh: number | null;
    precipitationProbabilityPct?: number | null;
    weatherCode: number | null;
    fogRiskScore: number;
    fogRiskLevel: FogRiskLevel;
  }>;
}

export interface RouteSegmentRisk {
  segmentIndex: number;
  startCoord: [number, number];
  endCoord: [number, number];
  coordinates: Array<[number, number]>;
  distanceKm: number;
  fogRiskScore: number;
  fogRiskLevel: FogRiskLevel;
  visibilityMeters: number | null;
  temperatureC: number | null;
  humidityPct: number | null;
  windSpeedKmh: number | null;
  provenance: DataProvenance;
  hazardsCount: number;
}

export interface EvaluatedRoute {
  id: string;
  name: string;
  distanceKm: number;
  durationMin: number;
  tags: Array<'FASTEST' | 'SHORTEST' | 'LOWER_RISK'>;
  fogRiskScore: number;
  fogRiskLevel: FogRiskLevel;
  hazardRiskScore: number;
  overallRiskScore: number;
  overallRiskLevel: FogRiskLevel;
  minVisibilityMeters: number | null;
  avgVisibilityMeters: number | null;
  affectedHazards: HazardReport[];
  weatherPoints: WeatherPoint[];
  segments: RouteSegmentRisk[];
  explanation: string;
  recommendationDisclaimer: string;
  provenance: DataProvenance;
  vehicleWarnings: string[];
}

export interface RerouteDecision {
  shouldRecommendReroute: boolean;
  reason: string;
  impactedByHazards: HazardReport[];
  ignoredUnverifiedHazards: HazardReport[];
  currentRouteId: string;
  recommendedRouteId: string | null;
  riskReductionPoints: number;
  etaDeltaMin: number;
}

export interface DepartureWindow {
  departureTimeIso: string;
  offsetHours: number;
  label: string;
  estimatedArrivalIso: string;
  avgFogRiskScore: number;
  peakFogRiskScore: number;
  fogRiskLevel: FogRiskLevel;
  minVisibilityMeters: number | null;
  avgHumidityPct: number | null;
  avgWindSpeedKmh: number | null;
  recommended: boolean;
  summary: string;
  provenance: DataProvenance;
}

export interface SafeStopFacility {
  id: string;
  name: string;
  type: 'FUEL' | 'HOSPITAL' | 'REST_AREA' | 'PARKING' | 'POLICE';
  lat: number;
  lng: number;
  highwayRef?: string;
  distanceKm?: number;
  source: 'OVERPASS_OSM' | 'VERIFIED_CORRIDOR_REFERENCE';
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  phone?: string;
  role: 'DRIVER' | 'AUTHORITY' | 'ADMIN';
  preferredLanguage: LanguageCode;
  createdAt: string;
}

export interface JourneyRecord {
  id: string;
  userId: string;
  originName: string;
  originCoords: LatLng;
  destinationName: string;
  destinationCoords: LatLng;
  selectedRouteName: string;
  distanceKm: number;
  durationMin: number;
  fogRiskScore: number;
  overallRiskScore: number;
  overallRiskLevel: FogRiskLevel;
  hazardsEncountered: number;
  vehicleType: string;
  startedAt: string;
  completedAt?: string;
  status: 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  notes?: string;
}

export interface ShareSession {
  id?: string;
  token: string;
  ownerName: string;
  originName: string;
  destinationName: string;
  currentLat: number;
  currentLng: number;
  etaIso: string;
  remainingKm: number;
  fogRiskLevel: FogRiskLevel;
  trustedContacts?: string[];
  active: boolean;
  updatedAt: string;
  expiresAt: string;
}

export interface ImageAnalysisResult {
  detectedCategory: HazardCategory | 'CLEAR_ROAD' | 'UNKNOWN';
  secondaryCategories: string[];
  confidenceScore: number;
  severityEstimate: 1 | 2 | 3 | 4 | 5;
  visibilityAssessment: 'CLEAR' | 'HAZY' | 'LOW_VISIBILITY' | 'SEVERE_FOG' | 'UNCLEAR';
  explanation: string;
  analysisMode: 'GEMINI_VISION' | 'HEURISTIC_FALLBACK';
  disclaimer: string;
  analyzedAt: string;
}

export interface HealthStatus {
  status: string;
  integrations: {
    database: { mode: 'dynamodb' | 'local'; dynamoConfigured: boolean };
    storage: { mode: 's3' | 'local'; bucket: string; region: string };
    weather: { provider: string; openWeatherSupplementary: boolean };
    ai: { provider: string; geminiConfigured: boolean };
    cloudwatch: { logGroup: string };
  };
}
