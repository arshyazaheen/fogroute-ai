import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Menu,
  Search,
  Mic,
  Sun,
  Moon,
  Navigation,
  Crosshair,
  AlertTriangle,
  Eye,
  RefreshCw,
  ChevronRight,
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  Fuel,
  Hospital,
  ParkingSquare,
  CloudFog,
  FlaskConical,
  Accessibility,
  Square,
  Volume2,
  Droplets,
  Wind,
  CloudRain,
  MapPin,
  ArrowUpDown,
  Car,
  Bike,
  Bus,
  Truck,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { searchPlaces } from '../lib/osmServices';
import { api } from '../lib/api';
import { formatDistance, formatDuration, formatVisibility } from '../lib/geo';
import {
  formatArrivalTime,
  getFogWarningHeadline,
  getRouteAvgRainProb,
  getSimpleProvenanceLabel,
  getSimpleRouteBadges,
} from '../lib/plainLanguage';
import { speakText } from '../lib/speech';
import { NavigationMap } from '../components/map/NavigationMap';
import { RerouteAlertModal } from '../components/panels/RerouteAlertModal';
import { DriverEyeModal } from '../components/panels/DriverEyeModal';
import { FatigueReminderBanner } from '../components/panels/FatigueReminderBanner';
import type { PlaceSuggestion, SafeStopFacility, VehicleType } from '../types/domain';

type SheetState = 'peek' | 'half' | 'full';
type PanelTab = 'routes' | 'stops' | 'steps';

export const NavigationDashboard: React.FC = () => {
  const {
    language,
    theme,
    toggleTheme,
    origin,
    destination,
    setOrigin,
    setDestination,
    userLocation,
    locateUser,
    rawRoutes,
    evaluatedRoutes,
    selectedRouteId,
    setSelectedRouteId,
    aiExplanation,
    routeWarnings,
    loadingRoutes,
    routeError,
    loadRoutes,
    vehicleType,
    setVehicleType,
    mapStyle,
    setMapStyle,
    simulateFog,
    setSimulateFog,
    hazards,
    refreshHazards,
    safeStops,
    stopsWarning,
    loadSafeStops,
    focusedStopId,
    setFocusedStopId,
    isNavigating,
    navStartedAtMs,
    activeStepIndex,
    setActiveStepIndex,
    startNavigation,
    endNavigation,
    rerouteDecision,
    acceptReroute,
    dismissReroute,
    checkReroute,
    setVoiceSheetOpen,
    pushToast,
  } = useAppStore();

  const navigate = useNavigate();
  const isLight = theme === 'light';

  const [searchExpanded, setSearchExpanded] = useState(false);
  const [originQuery, setOriginQuery] = useState(origin.name);
  const [destQuery, setDestQuery] = useState(destination.name);
  const [originSuggestions, setOriginSuggestions] = useState<PlaceSuggestion[]>([]);
  const [destSuggestions, setDestSuggestions] = useState<PlaceSuggestion[]>([]);
  const [activeField, setActiveField] = useState<'origin' | 'dest' | null>(null);
  const [showDriverEye, setShowDriverEye] = useState(false);
  const [checkingReroute, setCheckingReroute] = useState(false);
  const [panelTab, setPanelTab] = useState<PanelTab>('routes');
  const [sheetState, setSheetState] = useState<SheetState>('half');
  const [stopFilter, setStopFilter] = useState<'ALL' | 'FUEL' | 'HOSPITAL' | 'REST_AREA'>('ALL');
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);

  useEffect(() => { setOriginQuery(origin.name); }, [origin.name]);
  useEffect(() => { setDestQuery(destination.name); }, [destination.name]);

  // Debounced Nominatim place suggestions
  useEffect(() => {
    if (activeField !== 'origin') return;
    const timer = setTimeout(() => { void searchPlaces(originQuery).then(setOriginSuggestions); }, 300);
    return () => clearTimeout(timer);
  }, [originQuery, activeField]);

  useEffect(() => {
    if (activeField !== 'dest') return;
    const timer = setTimeout(() => { void searchPlaces(destQuery).then(setDestSuggestions); }, 300);
    return () => clearTimeout(timer);
  }, [destQuery, activeField]);

  const selectedEval = evaluatedRoutes.find((r) => r.id === selectedRouteId) ?? evaluatedRoutes[0];
  const selectedRaw = rawRoutes.find((r) => r.id === selectedEval?.id) ?? rawRoutes[0];
  const activeStep = selectedRaw?.steps?.[activeStepIndex];

  const hasPoorVisReport = Boolean(
    selectedEval?.affectedHazards.some((h) => h.category === 'POOR_VISIBILITY' && h.verificationStatus !== 'REJECTED')
  );
  const fogHeadline = selectedEval
    ? getFogWarningHeadline(selectedEval.fogRiskLevel, selectedEval.minVisibilityMeters, selectedEval.provenance, hasPoorVisReport, language)
    : null;
  const provLabel = selectedEval ? getSimpleProvenanceLabel(selectedEval.provenance, language) : 'UNAVAILABLE';
  const rainProb = getRouteAvgRainProb(selectedEval);
  const midWeather = selectedEval?.weatherPoints[Math.floor((selectedEval.weatherPoints.length ?? 1) / 2)];
  const avgTemp = selectedEval?.weatherPoints.find((w) => w.temperatureC !== null)?.temperatureC ?? midWeather?.temperatureC ?? null;
  const avgRh = selectedEval?.weatherPoints.find((w) => w.humidityPct !== null)?.humidityPct ?? midWeather?.humidityPct ?? null;
  const avgWind = selectedEval?.weatherPoints.find((w) => w.windSpeedKmh !== null)?.windSpeedKmh ?? midWeather?.windSpeedKmh ?? null;

  const filteredStops = safeStops.filter((s) =>
    stopFilter === 'ALL' ? true : stopFilter === 'REST_AREA' ? s.type === 'REST_AREA' || s.type === 'PARKING' : s.type === stopFilter
  );

  // Resolve typed queries cleanly if user hits Enter without clicking dropdown
  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActiveField(null);
    let nextOrigin = origin;
    let nextDest = destination;

    if (originQuery.trim() && originQuery.trim().toLowerCase() !== origin.name.toLowerCase()) {
      const m = await searchPlaces(originQuery.trim());
      if (m[0]) { nextOrigin = m[0]; setOrigin(m[0]); }
    }
    if (destQuery.trim() && destQuery.trim().toLowerCase() !== destination.name.toLowerCase()) {
      const m = await searchPlaces(destQuery.trim());
      if (m[0]) { nextDest = m[0]; setDestination(m[0]); }
      else { pushToast(`Could not find "${destQuery.trim()}"`, 'warning'); return; }
    }

    setSearchExpanded(false);
    setPanelTab('routes');
    setSheetState('half');
    void loadRoutes({ origin: nextOrigin, destination: nextDest });
  };

  const handleUseGpsOrigin = async () => {
    const coords = await locateUser();
    if (coords) {
      const place: PlaceSuggestion = {
        name: 'My Location',
        displayName: `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`,
        lat: coords.lat,
        lng: coords.lng,
        source: 'NOMINATIM',
      };
      setOrigin(place);
      setOriginQuery(place.name);
      void loadRoutes({ origin: place, destination });
    }
  };

  const handleSwapEndpoints = () => {
    setOrigin(destination);
    setDestination(origin);
    setOriginQuery(destination.name);
    setDestQuery(origin.name);
    void loadRoutes({ origin: destination, destination: origin });
  };

  const handleQuickStop = async (filter: 'FUEL' | 'HOSPITAL' | 'REST_AREA') => {
    setStopFilter(filter);
    setPanelTab('stops');
    setDesktopCollapsed(false);
    setSheetState('half');
    if (safeStops.length === 0) {
      await loadSafeStops(userLocation ?? { lat: origin.lat, lng: origin.lng });
    }
    const target = safeStops.find((s) =>
      filter === 'REST_AREA' ? s.type === 'REST_AREA' || s.type === 'PARKING' : s.type === filter
    );
    if (target) setFocusedStopId(target.id);
  };

  const handleToggleFogDemo = () => {
    const next = !simulateFog;
    setSimulateFog(next);
    pushToast(
      next ? 'SIMULATED DEMO DATA ON — synthetic winter fog.' : 'Switched back to live weather forecast.',
      next ? 'warning' : 'info'
    );
    void loadRoutes({ simulateFog: next });
  };

  const handleConfirmHazard = async (id: string) => {
    try {
      await api.confirmHazard(id, userLocation ?? undefined);
      await refreshHazards();
      pushToast('Confirmation recorded — credibility updated.', 'success');
      void checkReroute([id]);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not confirm hazard.', 'error');
    }
  };

  const handleDisputeHazard = async (id: string) => {
    try {
      await api.disputeHazard(id, 'Driver disputed hazard via map popup');
      await refreshHazards();
      pushToast('Dispute logged — credibility updated.', 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not dispute hazard.', 'error');
    }
  };

  const handleRerouteCheck = async () => {
    setCheckingReroute(true);
    await checkReroute();
    setCheckingReroute(false);
  };

  const cardBg = isLight
    ? 'bg-white/95 border-slate-200 text-slate-900 shadow-xl'
    : 'bg-[#0b1324]/93 border-[#223456] text-slate-100 shadow-2xl';
  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';
  const inputBg = isLight
    ? 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-500'
    : 'bg-[#101b32] border-[#243658] text-white placeholder-slate-400';
  const subtleBg = isLight ? 'bg-slate-100/90 border-slate-200' : 'bg-[#101c33]/90 border-[#1f3152]';

  const fogBannerTone = {
    clear: isLight ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-emerald-950/60 border-emerald-500/40 text-emerald-100',
    mild: isLight ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-amber-950/55 border-amber-500/40 text-amber-100',
    mod: isLight ? 'bg-orange-50 border-orange-200 text-orange-900' : 'bg-orange-950/60 border-orange-500/45 text-orange-100',
    dense: isLight ? 'bg-red-50 border-red-200 text-red-900' : 'bg-red-950/70 border-red-500/50 text-red-100',
    unavailable: isLight ? 'bg-slate-100 border-slate-300 text-slate-800' : 'bg-slate-900/80 border-slate-600 text-slate-200',
  };

  const renderPanelContent = () => (
    <div className="space-y-3">
      <FatigueReminderBanner navStartedAtMs={navStartedAtMs} onFindStops={() => void handleQuickStop('REST_AREA')} />

      {routeError && (
        <div className="rounded-2xl border border-red-500/40 bg-red-950/45 p-3 text-xs text-red-100">{routeError}</div>
      )}

      {routeWarnings.map((w, i) => (
        <div key={i} className={`rounded-2xl border px-3 py-2 text-[11px] leading-snug ${isLight ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-amber-500/35 bg-amber-950/35 text-amber-200'}`}>
          {w}
        </div>
      ))}

      {/* Simple Plain-Language Weather & Fog Summary Card */}
      {selectedEval && fogHeadline && (
        <div className={`rounded-2xl border p-3 space-y-2 ${fogBannerTone[fogHeadline.tone]}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-sm font-extrabold">
                <CloudFog className="h-4 w-4 shrink-0" />
                <span className="truncate">{fogHeadline.headline}</span>
              </div>
              <p className="text-[11px] opacity-85 mt-0.5">{fogHeadline.sub}</p>
            </div>
            <span className="shrink-0 rounded-full border border-current/30 px-2 py-0.5 text-[9px] font-bold tracking-wide uppercase whitespace-nowrap">
              {provLabel}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold opacity-95">
            <span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" /> Vis {formatVisibility(selectedEval.minVisibilityMeters)}</span>
            {avgTemp !== null && <span>{avgTemp}°C</span>}
            {avgRh !== null && <span className="inline-flex items-center gap-0.5"><Droplets className="h-3 w-3" /> {avgRh}%</span>}
            {avgWind !== null && <span className="inline-flex items-center gap-0.5"><Wind className="h-3 w-3" /> {avgWind} km/h</span>}
            {rainProb !== null && <span className="inline-flex items-center gap-0.5"><CloudRain className="h-3 w-3" /> Rain {rainProb}%</span>}
          </div>
        </div>
      )}

      {/* Simple Tabs: Routes | Safe Stops | Turns */}
      <div className={`grid grid-cols-3 rounded-xl border p-1 ${subtleBg}`}>
        {(
          [
            { id: 'routes', label: `Routes (${evaluatedRoutes.length})` },
            { id: 'stops', label: `Stops (${safeStops.length})` },
            { id: 'steps', label: `Turns (${selectedRaw?.steps.length ?? 0})` },
          ] as Array<{ id: PanelTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setPanelTab(tab.id)}
            className={`rounded-lg py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              panelTab === tab.id
                ? 'bg-cyan-500 text-slate-950 shadow-sm'
                : `${mutedText} hover:opacity-100`
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Route Alternatives */}
      {panelTab === 'routes' && (
        <div className="space-y-2.5">
          {evaluatedRoutes.map((route) => {
            const isSelected = route.id === selectedEval?.id;
            const badges = getSimpleRouteBadges(route, language);
            const rawMatch = rawRoutes.find((r) => r.id === route.id);
            return (
              <button
                key={route.id}
                type="button"
                onClick={() => {
                  setSelectedRouteId(route.id);
                  setActiveStepIndex(0);
                }}
                className={`w-full rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                  isSelected
                    ? isLight
                      ? 'border-cyan-600 bg-cyan-50/90 shadow-md ring-1 ring-cyan-500/30'
                      : 'border-cyan-400/80 bg-[#102340] shadow-lg shadow-cyan-500/10'
                    : isLight
                      ? 'border-slate-200 bg-white hover:border-slate-300'
                      : 'border-[#1d2e4e] bg-[#0d172c] hover:border-[#304a78]'
                }`}
              >
                <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                  {badges.map((b) => (
                    <span
                      key={b.label}
                      className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide whitespace-nowrap ${
                        b.tone === 'emerald'
                          ? 'bg-emerald-500/20 text-emerald-500'
                          : b.tone === 'cyan'
                            ? 'bg-cyan-500/20 text-cyan-500'
                            : b.tone === 'amber'
                              ? 'bg-amber-500/20 text-amber-500'
                              : isLight ? 'bg-slate-200 text-slate-700' : 'bg-slate-700 text-slate-200'
                      }`}
                    >
                      {b.label}
                    </span>
                  ))}
                  {rawMatch?.source === 'OFFLINE_CORRIDOR_FALLBACK' && (
                    <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-500">
                      OFFLINE FALLBACK
                    </span>
                  )}
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <div className="text-xl font-extrabold leading-none">{formatDuration(route.durationMin)}</div>
                  <div className={`text-xs font-semibold ${mutedText}`}>
                    {formatDistance(route.distanceKm)} · Arrives {formatArrivalTime(route.durationMin)}
                  </div>
                </div>

                <div className={`mt-1 truncate text-xs font-semibold ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                  {route.name}
                </div>

                <div className={`mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px] font-medium ${mutedText}`}>
                  <span>
                    Fog: <strong className={route.fogRiskLevel === 'LOW' ? 'text-emerald-500' : route.fogRiskLevel === 'MODERATE' ? 'text-amber-500' : 'text-red-500'}>
                      {route.fogRiskLevel}
                    </strong> · Vis {formatVisibility(route.minVisibilityMeters)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3 text-amber-500" />
                    {route.affectedHazards.length} alert{route.affectedHazards.length === 1 ? '' : 's'}
                  </span>
                </div>
              </button>
            );
          })}

          {aiExplanation && (
            <div className={`rounded-2xl border p-3 text-xs leading-relaxed ${subtleBg}`}>
              <div className="font-bold mb-1 flex items-center justify-between">
                <span>Why this route?</span>
                <button
                  type="button"
                  onClick={() => speakText(aiExplanation, language)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-500 cursor-pointer"
                >
                  <Volume2 className="h-3.5 w-3.5" /> Read
                </button>
              </div>
              <p className={mutedText}>{aiExplanation}</p>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowDriverEye(true)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold cursor-pointer ${subtleBg}`}
            >
              <Eye className="h-3.5 w-3.5 text-cyan-500" /> Road View
            </button>
            <button
              type="button"
              onClick={() => void handleRerouteCheck()}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold cursor-pointer ${subtleBg}`}
            >
              <RefreshCw className={`h-3.5 w-3.5 text-amber-500 ${checkingReroute ? 'animate-spin' : ''}`} />
              Recheck Risk
            </button>
          </div>
          <p className={`text-[10px] leading-snug ${mutedText}`}>
            Traffic sensors &amp; live CCTV are unavailable on this corridor. Risk labels never guarantee complete safety.
          </p>
        </div>
      )}

      {/* TAB 2: Nearby Safe Stops */}
      {panelTab === 'stops' && (
        <div className="space-y-2.5">
          {stopsWarning && (
            <div className={`rounded-xl border px-3 py-2 text-[11px] ${isLight ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-amber-500/35 bg-amber-950/35 text-amber-200'}`}>
              {stopsWarning}
            </div>
          )}
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {(['ALL', 'FUEL', 'HOSPITAL', 'REST_AREA'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setStopFilter(f)}
                className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                  stopFilter === f
                    ? 'bg-cyan-500 border-cyan-500 text-slate-950'
                    : subtleBg
                }`}
              >
                {f === 'ALL' ? 'All' : f === 'FUEL' ? 'Petrol' : f === 'HOSPITAL' ? 'Hospitals' : 'Rest / Parking'}
              </button>
            ))}
          </div>
          <div className="space-y-2">
            {filteredStops.slice(0, 10).map((s: SafeStopFacility) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setFocusedStopId(s.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-2xl border p-3 text-left cursor-pointer ${
                  focusedStopId === s.id ? 'border-cyan-400 bg-cyan-500/15' : subtleBg
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold">{s.name}</div>
                  <div className={`text-[10px] ${mutedText}`}>
                    {s.type.replace('_', ' ')}{s.distanceKm != null ? ` · ${s.distanceKm} km` : ''} · {s.source === 'OVERPASS_OSM' ? 'LIVE OSM' : 'REFERENCE STOP'}
                  </div>
                </div>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="shrink-0 rounded-lg bg-cyan-500/20 px-2 py-1 text-[10px] font-bold text-cyan-500"
                >
                  Go
                </a>
              </button>
            ))}
            {filteredStops.length === 0 && (
              <div className={`py-6 text-center text-xs ${mutedText}`}>No stops match this filter.</div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Turn-by-Turn Instructions */}
      {panelTab === 'steps' && (
        <div className="space-y-1.5">
          {selectedRaw?.steps.map((step, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                setActiveStepIndex(i);
                speakText(step.instruction, language);
              }}
              className={`flex w-full items-start gap-2.5 rounded-xl border px-3 py-2 text-left text-xs cursor-pointer ${
                i === activeStepIndex ? 'border-cyan-400 bg-cyan-500/15 font-semibold' : subtleBg
              }`}
            >
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[10px] font-bold text-cyan-300">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="leading-snug">{step.instruction}</div>
                <div className={`mt-0.5 text-[10px] ${mutedText}`}>
                  {formatDistance(step.distanceMeters / 1000)} · {step.roadName}
                </div>
              </div>
            </button>
          ))}
          {(!selectedRaw || selectedRaw.steps.length === 0) && (
            <div className={`py-6 text-center text-xs ${mutedText}`}>No turn-by-turn steps loaded yet.</div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* 1. FULL-BLEED REAL INDIAN ROAD MAP */}
      <NavigationMap
        origin={origin}
        originName={origin.name}
        destination={destination}
        destinationName={destination.name}
        userLocation={userLocation}
        rawRoutes={rawRoutes}
        evaluatedRoutes={evaluatedRoutes}
        selectedRouteId={selectedRouteId}
        onSelectRoute={(id) => {
          setSelectedRouteId(id);
          setActiveStepIndex(0);
        }}
        hazards={hazards}
        safeStops={safeStops}
        focusedStopId={focusedStopId}
        mapStyle={mapStyle}
        onChangeMapStyle={setMapStyle}
        onLocateUser={() => void locateUser()}
        onConfirmHazard={(id) => void handleConfirmHazard(id)}
        onDisputeHazard={(id) => void handleDisputeHazard(id)}
        className="absolute inset-0 h-full w-full"
      />

      {/* 2. ACTIVE TURN-BY-TURN TOP BANNER (when navigating) */}
      {isNavigating && activeStep ? (
        <div className="pointer-events-auto absolute left-2 right-14 sm:left-4 sm:right-auto sm:w-[440px] top-2.5 sm:top-4 z-30 rounded-3xl border border-emerald-400/60 bg-[#05291e]/95 px-4 py-3 text-white shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => window.dispatchEvent(new CustomEvent('fogroute:open-menu'))}
              className="rounded-xl p-1.5 hover:bg-white/10 cursor-pointer shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                Step {activeStepIndex + 1}/{selectedRaw?.steps.length ?? 0} · {formatDistance(activeStep.distanceMeters / 1000)}
              </div>
              <div className="truncate text-base sm:text-lg font-extrabold leading-tight">
                {activeStep.instruction}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label="Speak instruction"
                onClick={() => speakText(activeStep.instruction, language)}
                className="rounded-xl bg-white/10 p-2 hover:bg-white/20 cursor-pointer"
              >
                <Volume2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Previous step"
                onClick={() => setActiveStepIndex(Math.max(0, activeStepIndex - 1))}
                className="rounded-xl bg-white/10 p-1.5 hover:bg-white/20 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next step"
                onClick={() => setActiveStepIndex(Math.min((selectedRaw?.steps.length ?? 1) - 1, activeStepIndex + 1))}
                className="rounded-xl bg-white/10 p-1.5 hover:bg-white/20 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* 2b. PROMINENT GOOGLE-MAPS-STYLE FLOATING SEARCH BAR + QUICK CHIPS */
        <div className="pointer-events-none absolute left-2.5 right-14 sm:left-4 sm:right-auto sm:max-w-[calc(100vw-88px)] top-2.5 sm:top-4 z-30 flex flex-col gap-2">
          <div className={`pointer-events-auto sm:w-[364px] rounded-3xl border backdrop-blur-xl transition-all ${cardBg}`}>
            {!searchExpanded ? (
              <div className="flex items-center gap-1 px-2 py-1.5">
                <button
                  type="button"
                  aria-label="Open navigation menu"
                  onClick={() => window.dispatchEvent(new CustomEvent('fogroute:open-menu'))}
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full cursor-pointer ${
                    isLight ? 'hover:bg-slate-100 text-slate-800' : 'hover:bg-white/10 text-slate-100'
                  }`}
                >
                  <Menu className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchExpanded(true);
                    setActiveField('dest');
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2 px-1 py-2 text-left cursor-pointer"
                >
                  <Search className="h-4 w-4 shrink-0 text-cyan-500" />
                  <span className="truncate text-sm font-semibold">
                    {origin.name} → {destination.name}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label="Open Voice Assistant"
                  onClick={() => setVoiceSheetOpen(true)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cyan-500/15 text-cyan-500 hover:bg-cyan-500/25 cursor-pointer"
                >
                  <Mic className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  aria-label="Toggle day/night theme"
                  onClick={toggleTheme}
                  className={`hidden sm:flex h-9 w-9 shrink-0 items-center justify-center rounded-full cursor-pointer ${
                    isLight ? 'hover:bg-slate-100 text-slate-700' : 'hover:bg-white/10 text-amber-300'
                  }`}
                >
                  {isLight ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSearchSubmit(e)} className="p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-cyan-500">Plan Journey</span>
                  <button
                    type="button"
                    aria-label="Close search"
                    onClick={() => { setSearchExpanded(false); setActiveField(null); }}
                    className="rounded-lg p-1 cursor-pointer opacity-70 hover:opacity-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Origin */}
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-cyan-500" />
                  <input
                    value={originQuery}
                    onFocus={() => setActiveField('origin')}
                    onChange={(e) => setOriginQuery(e.target.value)}
                    placeholder="Starting point"
                    aria-label="Origin"
                    className={`w-full rounded-xl border py-2.5 pl-9 pr-10 text-sm font-medium focus:border-cyan-500 focus:outline-none ${inputBg}`}
                  />
                  <button
                    type="button"
                    title="Use my GPS location"
                    onClick={() => void handleUseGpsOrigin()}
                    className="absolute right-2.5 top-2.5 text-cyan-500 cursor-pointer"
                  >
                    <Crosshair className="h-5 w-5" />
                  </button>
                  {activeField === 'origin' && originSuggestions.length > 0 && (
                    <div className={`absolute left-0 right-0 top-12 z-50 max-h-48 overflow-y-auto rounded-xl border shadow-2xl ${cardBg}`}>
                      {originSuggestions.map((s) => (
                        <button
                          key={`${s.lat}-${s.lng}`}
                          type="button"
                          onClick={() => { setOrigin(s); setOriginQuery(s.name); setActiveField(null); }}
                          className="flex w-full flex-col border-b border-current/10 px-3 py-2 text-left cursor-pointer hover:bg-cyan-500/10"
                        >
                          <span className="text-xs font-bold">{s.name}</span>
                          <span className={`truncate text-[10px] ${mutedText}`}>{s.displayName}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Destination */}
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-emerald-500" />
                  <input
                    autoFocus
                    value={destQuery}
                    onFocus={() => setActiveField('dest')}
                    onChange={(e) => setDestQuery(e.target.value)}
                    placeholder="Where to? (City, landmark, address)"
                    aria-label="Destination"
                    className={`w-full rounded-xl border py-2.5 pl-9 pr-10 text-sm font-medium focus:border-emerald-500 focus:outline-none ${inputBg}`}
                  />
                  <button
                    type="button"
                    title="Swap origin and destination"
                    onClick={handleSwapEndpoints}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-cyan-500 cursor-pointer"
                  >
                    <ArrowUpDown className="h-4 w-4" />
                  </button>
                  {activeField === 'dest' && destSuggestions.length > 0 && (
                    <div className={`absolute left-0 right-0 top-12 z-50 max-h-48 overflow-y-auto rounded-xl border shadow-2xl ${cardBg}`}>
                      {destSuggestions.map((s) => (
                        <button
                          key={`${s.lat}-${s.lng}`}
                          type="button"
                          onClick={() => { setDestination(s); setDestQuery(s.name); setActiveField(null); }}
                          className="flex w-full flex-col border-b border-current/10 px-3 py-2 text-left cursor-pointer hover:bg-emerald-500/10"
                        >
                          <span className="text-xs font-bold">{s.name}</span>
                          <span className={`truncate text-[10px] ${mutedText}`}>{s.displayName}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className={`flex items-center gap-1 rounded-xl border p-1 ${subtleBg}`}>
                    {(
                      [
                        { id: 'CAR', icon: Car, label: 'Car' },
                        { id: 'TWO_WHEELER', icon: Bike, label: '2W' },
                        { id: 'BUS', icon: Bus, label: 'Bus' },
                        { id: 'TRUCK', icon: Truck, label: 'Truck' },
                      ] as Array<{ id: VehicleType; icon: React.FC<{ className?: string }>; label: string }>
                    ).map((v) => {
                      const Icon = v.icon;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          title={v.label}
                          onClick={() => { setVehicleType(v.id); void loadRoutes({ vehicleType: v.id }); }}
                          className={`rounded-lg p-1.5 cursor-pointer ${vehicleType === v.id ? 'bg-cyan-500 text-slate-950' : mutedText}`}
                        >
                          <Icon className="h-4 w-4" />
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="submit"
                    disabled={loadingRoutes}
                    className="flex-1 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm py-2 px-4 cursor-pointer disabled:opacity-50"
                  >
                    {loadingRoutes ? 'Finding…' : 'Compare Routes'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* One-Tap Quick Action Chips (hidden while search card is expanded so nothing overlaps) */}
          {!searchExpanded && (
          <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => void handleQuickStop('FUEL')}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold backdrop-blur-md cursor-pointer ${cardBg}`}
            >
              <Fuel className="h-3.5 w-3.5 text-sky-500" /> Petrol
            </button>
            <button
              type="button"
              onClick={() => void handleQuickStop('HOSPITAL')}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold backdrop-blur-md cursor-pointer ${cardBg}`}
            >
              <Hospital className="h-3.5 w-3.5 text-rose-500" /> Hospital
            </button>
            <button
              type="button"
              onClick={() => void handleQuickStop('REST_AREA')}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold backdrop-blur-md cursor-pointer ${cardBg}`}
            >
              <ParkingSquare className="h-3.5 w-3.5 text-emerald-500" /> Safe Stop
            </button>
            <button
              type="button"
              onClick={handleToggleFogDemo}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold backdrop-blur-md cursor-pointer ${
                simulateFog ? 'bg-fuchsia-600 border-fuchsia-400 text-white' : cardBg
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5" /> {simulateFog ? 'Demo Fog ON' : 'Fog Demo'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/hazards')}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold backdrop-blur-md cursor-pointer ${cardBg}`}
            >
              <AlertTriangle className="h-3.5 w-3.5 text-amber-500" /> Report
            </button>
            <button
              type="button"
              onClick={() => navigate('/easy-mode')}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold backdrop-blur-md cursor-pointer ${cardBg}`}
            >
              <Accessibility className="h-3.5 w-3.5 text-emerald-500" /> Easy
            </button>
          </div>
          )}
        </div>
      )}

      {/* 3. DESKTOP FLOATING COMPACT ROUTE PANEL (leaves >70% screen purely for map!) */}
      {!desktopCollapsed ? (
        <aside
          className={`hidden lg:flex flex-col absolute left-4 ${
            isNavigating ? 'top-24' : 'top-[122px]'
          } bottom-4 w-[364px] z-20 rounded-3xl border backdrop-blur-xl overflow-hidden ${cardBg}`}
        >
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-current/10 shrink-0">
            <div className="text-xs font-bold uppercase tracking-wider opacity-80">
              {isNavigating ? 'Active Journey' : 'Route & Fog Safety'}
            </div>
            <button
              type="button"
              onClick={() => setDesktopCollapsed(true)}
              aria-label="Collapse panel"
              className="rounded-lg p-1 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5">{renderPanelContent()}</div>

          <div className="border-t border-current/10 p-3 flex items-center gap-2 shrink-0">
            {!isNavigating ? (
              <button
                type="button"
                disabled={!selectedEval}
                onClick={() => {
                  void startNavigation();
                  setPanelTab('steps');
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm py-3 px-4 shadow-lg shadow-emerald-500/25 cursor-pointer disabled:opacity-50"
              >
                <Navigation className="h-5 w-5" /> Start Navigation
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={endNavigation}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-extrabold text-sm py-3 px-4 cursor-pointer"
                >
                  <Square className="h-4 w-4 fill-current" /> End Trip
                </button>
                <button
                  type="button"
                  onClick={() => void handleRerouteCheck()}
                  className={`rounded-2xl border px-3 py-3 text-xs font-bold cursor-pointer ${subtleBg}`}
                >
                  {checkingReroute ? '…' : 'Recheck'}
                </button>
              </>
            )}
          </div>
        </aside>
      ) : (
        <button
          type="button"
          onClick={() => setDesktopCollapsed(false)}
          className={`hidden lg:inline-flex items-center gap-2 absolute left-4 bottom-5 z-20 rounded-full border px-4 py-2.5 text-sm font-bold backdrop-blur-xl cursor-pointer ${cardBg}`}
        >
          <ChevronRight className="h-4 w-4 text-cyan-500" />
          {selectedEval ? `${formatDuration(selectedEval.durationMin)} · ${formatDistance(selectedEval.distanceKm)}` : 'Show Routes'}
        </button>
      )}

      {/* 4. MOBILE COLLAPSIBLE BOTTOM SHEET (peek / half / full) */}
      <div
        className={`flex lg:hidden flex-col absolute inset-x-0 bottom-0 z-30 rounded-t-3xl border-t backdrop-blur-xl transition-all duration-300 ${cardBg} ${
          sheetState === 'full' ? 'h-[78vh]' : sheetState === 'half' ? 'h-[44vh]' : 'h-auto'
        }`}
      >
        {/* Drag / Toggle Handle */}
        <button
          type="button"
          onClick={() => setSheetState((s) => (s === 'peek' ? 'half' : s === 'half' ? 'full' : 'peek'))}
          aria-label="Toggle route sheet height"
          className="flex flex-col items-center gap-1 pt-2 pb-1.5 w-full shrink-0 cursor-pointer"
        >
          <span className="h-1.5 w-10 rounded-full bg-slate-400/50" />
          <div className="flex w-full items-center justify-between px-4">
            <div className="min-w-0 text-left">
              <div className="flex items-baseline gap-2">
                <span className="text-lg font-extrabold">
                  {selectedEval ? formatDuration(selectedEval.durationMin) : loadingRoutes ? 'Loading…' : 'Select route'}
                </span>
                {selectedEval && (
                  <span className={`text-xs font-semibold ${mutedText}`}>
                    {formatDistance(selectedEval.distanceKm)} · {formatArrivalTime(selectedEval.durationMin)}
                  </span>
                )}
              </div>
              {fogHeadline && (
                <div className="text-[11px] font-bold text-cyan-500 truncate">
                  {fogHeadline.headline} · {provLabel}
                </div>
              )}
            </div>
            <span className={`p-1 rounded-full ${mutedText}`}>
              {sheetState === 'full' ? <ChevronDown className="h-5 w-5" /> : <ChevronUp className="h-5 w-5" />}
            </span>
          </div>
        </button>

        {/* Scrollable Sheet Body */}
        {sheetState !== 'peek' && (
          <div className="flex-1 overflow-y-auto px-3.5 pb-2">{renderPanelContent()}</div>
        )}

        {/* Primary Mobile Action Bar */}
        <div className="px-3.5 py-2.5 border-t border-current/10 flex items-center gap-2 shrink-0">
          {!isNavigating ? (
            <button
              type="button"
              disabled={!selectedEval}
              onClick={() => {
                void startNavigation();
                setPanelTab('steps');
                setSheetState('peek');
              }}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm py-3 px-4 cursor-pointer disabled:opacity-50"
            >
              <Navigation className="h-5 w-5" /> Start Navigation
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={endNavigation}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-red-600 text-white font-extrabold text-sm py-3 px-4 cursor-pointer"
              >
                <Square className="h-4 w-4 fill-current" /> End Trip
              </button>
              <button
                type="button"
                onClick={() => void handleRerouteCheck()}
                className={`rounded-2xl border px-3 py-3 text-xs font-bold cursor-pointer ${subtleBg}`}
              >
                Recheck
              </button>
            </>
          )}
          <button
            type="button"
            aria-label="Open Voice Assistant"
            onClick={() => setVoiceSheetOpen(true)}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-500/30 cursor-pointer"
          >
            <Mic className="h-6 w-6" />
          </button>
        </div>
      </div>

      {/* 5. DESKTOP FLOATING ANIMATED MIC BUTTON (Bottom-Right above Legend) */}
      <button
        type="button"
        aria-label="Open Voice Assistant"
        onClick={() => setVoiceSheetOpen(true)}
        className="hidden lg:flex items-center gap-2 absolute right-4 bottom-16 z-30 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-sm px-4 py-3.5 shadow-2xl shadow-cyan-500/40 cursor-pointer transition-transform hover:scale-105"
      >
        <Mic className="h-5 w-5" />
        <span>Ask Voice</span>
      </button>

      {/* Reroute Recommendation Modal */}
      {rerouteDecision && (
        <RerouteAlertModal
          decision={rerouteDecision}
          routes={evaluatedRoutes}
          onAccept={acceptReroute}
          onDismiss={dismissReroute}
        />
      )}

      {/* Driver-Eye Road View Modal */}
      {showDriverEye && (
        <DriverEyeModal
          route={selectedEval}
          hazards={hazards}
          onClose={() => setShowDriverEye(false)}
        />
      )}
    </div>
  );
};
