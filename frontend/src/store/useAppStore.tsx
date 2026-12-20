import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { DEFAULT_DESTINATION, DEFAULT_ORIGIN } from '../config/constants';
import { api, getStoredToken, setStoredToken } from '../lib/api';
import { fetchNearbySafeStops, fetchRealRoutes, searchPlaces } from '../lib/osmServices';
import { saveOfflineRoutes } from '../lib/offlineCache';
import { midpointOfRoute } from '../lib/geo';
import { getFogWarningHeadline, getRouteAvgRainProb } from '../lib/plainLanguage';
import { speakText } from '../lib/speech';
import type {
  EvaluatedRoute,
  HazardReport,
  HealthStatus,
  LanguageCode,
  LatLng,
  MapStyleMode,
  PlaceSuggestion,
  RawRouteOption,
  RerouteDecision,
  SafeStopFacility,
  ThemeMode,
  UserProfile,
  VehicleType,
} from '../types/domain';

interface Toast {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

interface AppContextValue {
  // User & auth
  user: UserProfile | null;
  setUserSession: (user: UserProfile, token: string) => void;
  logout: () => void;

  // Preferences
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  vehicleType: VehicleType;
  setVehicleType: (v: VehicleType) => void;
  mapStyle: MapStyleMode;
  setMapStyle: (m: MapStyleMode) => void;
  simulateFog: boolean;
  setSimulateFog: (v: boolean) => void;
  voiceSheetOpen: boolean;
  setVoiceSheetOpen: (open: boolean) => void;
  focusedStopId: string | null;
  setFocusedStopId: (id: string | null) => void;

  // Backend health
  health: HealthStatus | null;

  // Location & Routing
  userLocation: LatLng | null;
  locateUser: () => Promise<LatLng | null>;
  origin: PlaceSuggestion;
  destination: PlaceSuggestion;
  setOrigin: (p: PlaceSuggestion) => void;
  setDestination: (p: PlaceSuggestion) => void;
  rawRoutes: RawRouteOption[];
  evaluatedRoutes: EvaluatedRoute[];
  selectedRouteId: string | null;
  setSelectedRouteId: (id: string) => void;
  aiExplanation: string;
  explanationMode: 'GEMINI_AI' | 'RULE_BASED';
  routeWarnings: string[];
  loadingRoutes: boolean;
  routeError: string | null;
  loadRoutes: (opts?: { origin?: PlaceSuggestion; destination?: PlaceSuggestion; simulateFog?: boolean; vehicleType?: VehicleType }) => Promise<void>;
  navigateToPlaceQuery: (query: string, startImmediately?: boolean) => Promise<PlaceSuggestion | null>;

  // Active Navigation & Fatigue
  isNavigating: boolean;
  navStartedAtMs: number | null;
  activeStepIndex: number;
  setActiveStepIndex: (i: number) => void;
  startNavigation: () => Promise<void>;
  endNavigation: () => void;

  // Hazards & Dynamic Rerouting
  hazards: HazardReport[];
  storageMode: 'dynamodb' | 'local';
  refreshHazards: () => Promise<void>;
  rerouteDecision: RerouteDecision | null;
  dismissReroute: () => void;
  acceptReroute: () => void;
  checkReroute: (newHazardIds?: string[]) => Promise<RerouteDecision | null>;

  // Safe Stops
  safeStops: SafeStopFacility[];
  stopsWarning: string | null;
  loadSafeStops: (center?: LatLng) => Promise<void>;

  // Toasts
  toasts: Toast[];
  pushToast: (message: string, tone?: Toast['tone']) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem('fogroute_theme_v1') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [vehicleType, setVehicleType] = useState<VehicleType>('CAR');
  const [mapStyle, setMapStyle] = useState<MapStyleMode>(() =>
    theme === 'light' ? 'streets' : 'dark'
  );
  const [simulateFog, setSimulateFog] = useState<boolean>(false);
  const [voiceSheetOpen, setVoiceSheetOpen] = useState<boolean>(false);
  const [focusedStopId, setFocusedStopId] = useState<string | null>(null);

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [userLocation, setUserLocation] = useState<LatLng | null>(null);

  const [origin, setOrigin] = useState<PlaceSuggestion>(DEFAULT_ORIGIN);
  const [destination, setDestination] = useState<PlaceSuggestion>(DEFAULT_DESTINATION);
  const [rawRoutes, setRawRoutes] = useState<RawRouteOption[]>([]);
  const [evaluatedRoutes, setEvaluatedRoutes] = useState<EvaluatedRoute[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [aiExplanation, setAiExplanation] = useState<string>('');
  const [explanationMode, setExplanationMode] = useState<'GEMINI_AI' | 'RULE_BASED'>('RULE_BASED');
  const [routeWarnings, setRouteWarnings] = useState<string[]>([]);
  const [loadingRoutes, setLoadingRoutes] = useState<boolean>(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  const [isNavigating, setIsNavigating] = useState<boolean>(false);
  const [navStartedAtMs, setNavStartedAtMs] = useState<number | null>(null);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);

  const [hazards, setHazards] = useState<HazardReport[]>([]);
  const [storageMode, setStorageMode] = useState<'dynamodb' | 'local'>('local');
  const [rerouteDecision, setRerouteDecision] = useState<RerouteDecision | null>(null);

  const [safeStops, setSafeStops] = useState<SafeStopFacility[]>([]);
  const [stopsWarning, setStopsWarning] = useState<string | null>(null);

  const [toasts, setToasts] = useState<Toast[]>([]);
  const loadRoutesReqIdRef = useRef(0);

  const pushToast = useCallback((message: string, tone: Toast['tone'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-1), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('fogroute_theme_v1', next);
      } catch {
        // ignore
      }
      setMapStyle((cur) => (cur === 'satellite' ? 'satellite' : next === 'light' ? 'streets' : 'dark'));
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const setUserSession = useCallback((profile: UserProfile, token: string) => {
    setStoredToken(token);
    setUser(profile);
    if (profile.preferredLanguage) setLanguage(profile.preferredLanguage);
  }, []);

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    pushToast('Signed out.', 'info');
  }, [pushToast]);

  const refreshHazards = useCallback(async () => {
    try {
      const res = await api.listHazards();
      setHazards(res.hazards);
      setStorageMode(res.storageMode);
    } catch (err) {
      pushToast(`Could not load hazard reports: ${err instanceof Error ? err.message : 'offline'}`, 'warning');
    }
  }, [pushToast]);

  const loadSafeStops = useCallback(async (center?: LatLng) => {
    const pt = center ?? { lat: 17.1319, lng: 79.6228 }; // Suryapet NH-65 midpoint default
    const res = await fetchNearbySafeStops(pt, 25000);
    setSafeStops(res.stops);
    setStopsWarning(res.warning ?? null);
  }, []);

  const locateUser = useCallback(async (): Promise<LatLng | null> => {
    if (!navigator.geolocation) {
      pushToast('Geolocation is not supported in this browser.', 'warning');
      return null;
    }
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setUserLocation(coords);
          pushToast('GPS location updated.', 'success');
          resolve(coords);
        },
        (err) => {
          pushToast(`Location permission unavailable (${err.message}). Using Vijayawada demo start.`, 'warning');
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    });
  }, [pushToast]);

  const loadRoutes = useCallback(
    async (opts?: {
      origin?: PlaceSuggestion;
      destination?: PlaceSuggestion;
      simulateFog?: boolean;
      vehicleType?: VehicleType;
    }) => {
      const orig = opts?.origin ?? origin;
      const dest = opts?.destination ?? destination;
      const simFog = opts?.simulateFog ?? simulateFog;
      const vType = opts?.vehicleType ?? vehicleType;

      const reqId = ++loadRoutesReqIdRef.current;
      setLoadingRoutes(true);
      setRouteError(null);
      setRouteWarnings([]);
      const collectedWarnings: string[] = [];

      try {
        const fetched = await fetchRealRoutes({ lat: orig.lat, lng: orig.lng }, { lat: dest.lat, lng: dest.lng });
        if (reqId !== loadRoutesReqIdRef.current) return;
        setRawRoutes(fetched.routes);
        if (fetched.warning) collectedWarnings.push(fetched.warning);

        const evaluated = await api.evaluateRoutes({
          originName: orig.name,
          destinationName: dest.name,
          simulateFog: simFog,
          language,
          routes: fetched.routes.map((r) => ({
            id: r.id,
            name: r.name,
            distanceKm: r.distanceKm,
            durationMin: r.durationMin,
            coordinates: r.coordinates,
            highwayRefs: r.highwayRefs,
            vehicleType: vType,
          })),
        });
        if (reqId !== loadRoutesReqIdRef.current) return;

        setEvaluatedRoutes(evaluated.routes);
        setAiExplanation(evaluated.aiExplanation);
        setExplanationMode(evaluated.explanationMode);
        setRouteWarnings([...collectedWarnings, ...evaluated.warnings]);

        const recommended = evaluated.routes.find((r) => r.tags.includes('LOWER_RISK')) ?? evaluated.routes[0];
        if (recommended) {
          const corridorChanged = Boolean(opts?.origin || opts?.destination);
          setSelectedRouteId((prev) =>
            !corridorChanged && prev && evaluated.routes.some((r) => r.id === prev) ? prev : recommended.id
          );
          const mid = midpointOfRoute(
            fetched.routes.find((r) => r.id === recommended.id)?.coordinates ?? fetched.routes[0].coordinates
          );
          void loadSafeStops({ lat: mid[1], lng: mid[0] });
        }

        // Persist offline route cache automatically
        saveOfflineRoutes({
          key: `${orig.name.toLowerCase()}__${dest.name.toLowerCase()}`,
          originName: orig.name,
          destinationName: dest.name,
          savedAt: new Date().toISOString(),
          rawRoutes: fetched.routes,
          evaluatedRoutes: evaluated.routes,
        });
      } catch (err) {
        if (reqId !== loadRoutesReqIdRef.current) return;
        const msg = err instanceof Error ? err.message : 'Unable to evaluate routes.';
        setRouteError(msg);
        pushToast(msg, 'error');
      } finally {
        if (reqId === loadRoutesReqIdRef.current) {
          setLoadingRoutes(false);
        }
      }
    },
    [origin, destination, simulateFog, vehicleType, language, loadSafeStops, pushToast]
  );

  const navigateToPlaceQuery = useCallback(
    async (query: string, startImmediately = false): Promise<PlaceSuggestion | null> => {
      const matches = await searchPlaces(query);
      if (matches.length === 0) {
        pushToast(`Could not find "${query}" in India. Try adding a city or state name.`, 'warning');
        return null;
      }
      const chosen = matches[0];
      setDestination(chosen);
      await loadRoutes({ origin, destination: chosen });
      if (startImmediately) {
        setIsNavigating(true);
        setNavStartedAtMs(Date.now());
        setActiveStepIndex(0);
      }
      pushToast(`Destination set to ${chosen.name}`, 'success');
      return chosen;
    },
    [origin, loadRoutes, pushToast]
  );

  const checkReroute = useCallback(
    async (newHazardIds?: string[]): Promise<RerouteDecision | null> => {
      if (!selectedRouteId || rawRoutes.length === 0) return null;
      try {
        const res = await api.rerouteCheck({
          currentRouteId: selectedRouteId,
          simulateFog,
          newHazardIds,
          routes: rawRoutes.map((r) => ({
            id: r.id,
            name: r.name,
            distanceKm: r.distanceKm,
            durationMin: r.durationMin,
            coordinates: r.coordinates,
            highwayRefs: r.highwayRefs,
            vehicleType,
          })),
        });
        setEvaluatedRoutes(res.routes);
        setRerouteDecision(res.decision);
        if (res.decision.shouldRecommendReroute) {
          pushToast('Alternative lower-risk route recommended — review alert.', 'warning');
        }
        return res.decision;
      } catch (err) {
        pushToast(`Reroute check failed: ${err instanceof Error ? err.message : 'error'}`, 'error');
        return null;
      }
    },
    [selectedRouteId, rawRoutes, simulateFog, vehicleType, pushToast]
  );

  const acceptReroute = useCallback(() => {
    if (rerouteDecision?.recommendedRouteId) {
      setSelectedRouteId(rerouteDecision.recommendedRouteId);
      setActiveStepIndex(0);
      pushToast('Switched to recommended alternative route.', 'success');
    }
    setRerouteDecision(null);
  }, [rerouteDecision, pushToast]);

  const dismissReroute = useCallback(() => {
    setRerouteDecision(null);
  }, []);

  const startNavigation = useCallback(async () => {
    const selected = evaluatedRoutes.find((r) => r.id === selectedRouteId) ?? evaluatedRoutes[0];
    const selectedRaw = rawRoutes.find((r) => r.id === selected?.id) ?? rawRoutes[0];
    if (!selected) {
      pushToast('Select a route first before starting navigation.', 'warning');
      return;
    }
    setIsNavigating(true);
    setNavStartedAtMs(Date.now());
    setActiveStepIndex(0);
    pushToast(`Navigation started: ${selected.name}`, 'success');

    // Speak first instruction + fog warning concisely
    const firstTurn = selectedRaw?.steps?.[0]?.instruction ?? '';
    const hasPoorVis = selected.affectedHazards.some((h) => h.category === 'POOR_VISIBILITY');
    const fogInfo = getFogWarningHeadline(
      selected.fogRiskLevel,
      selected.minVisibilityMeters,
      selected.provenance,
      hasPoorVis,
      language
    );
    const rainPct = getRouteAvgRainProb(selected);
    const alertLine =
      language === 'hi'
        ? `नेविगेशन शुरू। ${fogInfo.headline}। ${firstTurn}`
        : language === 'te'
          ? `నావిగేషన్ ప్రారంభమైంది. ${fogInfo.headline}. ${firstTurn}`
          : `Starting navigation along ${selected.name}. ${fogInfo.headline}${rainPct && rainPct >= 40 ? `, ${rainPct}% rain chance` : ''}. ${firstTurn}`;
    speakText(alertLine, language);

    if (user) {
      try {
        await api.createJourney({
          originName: origin.name,
          originCoords: { lat: origin.lat, lng: origin.lng },
          destinationName: destination.name,
          destinationCoords: { lat: destination.lat, lng: destination.lng },
          selectedRouteName: selected.name,
          distanceKm: selected.distanceKm,
          durationMin: selected.durationMin,
          fogRiskScore: selected.fogRiskScore,
          overallRiskScore: selected.overallRiskScore,
          overallRiskLevel: selected.overallRiskLevel,
          hazardsEncountered: selected.affectedHazards.length,
          vehicleType,
          status: 'ACTIVE',
        });
      } catch {
        // keep navigation functional even if journey log call fails
      }
    }
  }, [user, evaluatedRoutes, rawRoutes, selectedRouteId, origin, destination, vehicleType, language, pushToast]);

  const endNavigation = useCallback(() => {
    setIsNavigating(false);
    setNavStartedAtMs(null);
    setActiveStepIndex(0);
    pushToast('Active navigation ended.', 'info');
  }, [pushToast]);

  // Initial bootstrap: health, existing JWT session, hazards, and initial Vijayawada → Hyderabad routes
  useEffect(() => {
    void (async () => {
      try {
        const h = await api.health();
        setHealth(h);
      } catch {
        setHealth(null);
      }
      if (getStoredToken()) {
        try {
          const me = await api.me();
          setUser(me.user);
        } catch {
          setStoredToken(null);
        }
      }
      await refreshHazards();
    })();
  }, [refreshHazards]);

  useEffect(() => {
    // Load initial demo Vijayawada → Hyderabad routes once on startup
    void loadRoutes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        setUserSession,
        logout,
        language,
        setLanguage,
        theme,
        toggleTheme,
        vehicleType,
        setVehicleType,
        mapStyle,
        setMapStyle,
        simulateFog,
        setSimulateFog,
        voiceSheetOpen,
        setVoiceSheetOpen,
        focusedStopId,
        setFocusedStopId,
        health,
        userLocation,
        locateUser,
        origin,
        destination,
        setOrigin,
        setDestination,
        rawRoutes,
        evaluatedRoutes,
        selectedRouteId,
        setSelectedRouteId,
        aiExplanation,
        explanationMode,
        routeWarnings,
        loadingRoutes,
        routeError,
        loadRoutes,
        navigateToPlaceQuery,
        isNavigating,
        navStartedAtMs,
        activeStepIndex,
        setActiveStepIndex,
        startNavigation,
        endNavigation,
        hazards,
        storageMode,
        refreshHazards,
        rerouteDecision,
        dismissReroute,
        acceptReroute,
        checkReroute,
        safeStops,
        stopsWarning,
        loadSafeStops,
        toasts,
        pushToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useAppStore(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppProvider');
  return ctx;
}
