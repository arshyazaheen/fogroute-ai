import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Volume2,
  AlertTriangle,
  PhoneCall,
  Fuel,
  ArrowLeft,
  Navigation,
  CloudFog,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatDistance, formatDuration, formatVisibility } from '../lib/geo';
import { getFogWarningHeadline, getSimpleProvenanceLabel } from '../lib/plainLanguage';
import { speakText } from '../lib/speech';
import { TRANSLATIONS } from '../i18n/translations';
import type { LanguageCode } from '../types/domain';

export const EasyModePage: React.FC = () => {
  const {
    language,
    setLanguage,
    origin,
    destination,
    evaluatedRoutes,
    selectedRouteId,
    rawRoutes,
    activeStepIndex,
    safeStops,
    loadingRoutes,
    loadRoutes,
    pushToast,
  } = useAppStore();
  const navigate = useNavigate();
  const t = TRANSLATIONS[language];

  useEffect(() => {
    if (evaluatedRoutes.length === 0 && !loadingRoutes) {
      void loadRoutes();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const route = evaluatedRoutes.find((r) => r.id === selectedRouteId) ?? evaluatedRoutes[0];
  const raw = rawRoutes.find((r) => r.id === selectedRouteId) ?? rawRoutes[0];
  const nextStep = raw?.steps[activeStepIndex] ?? raw?.steps[0];
  const fogHeadline = route
    ? getFogWarningHeadline(
        route.fogRiskLevel,
        route.minVisibilityMeters,
        route.provenance,
        route.affectedHazards.some((h) => h.category === 'POOR_VISIBILITY' && h.verificationStatus !== 'REJECTED'),
        language
      )
    : null;
  const provLabel = route ? getSimpleProvenanceLabel(route.provenance, language) : getSimpleProvenanceLabel('UNAVAILABLE', language);

  const bgAlert =
    route?.fogRiskLevel === 'SEVERE'
      ? 'border-red-500 bg-red-950/70'
      : route?.fogRiskLevel === 'HIGH'
        ? 'border-orange-500 bg-orange-950/65'
        : route?.fogRiskLevel === 'MODERATE'
          ? 'border-amber-400 bg-amber-950/55'
          : 'border-emerald-400 bg-emerald-950/50';

  const handleReadAloud = () => {
    const condText = fogHeadline?.headline ?? (language === 'hi' ? 'डेटा लोड हो रहा है' : language === 'te' ? 'డేటా లోడ్ అవుతోంది' : 'Loading route conditions');
    const visText = formatVisibility(route?.minVisibilityMeters ?? null);
    const text =
      language === 'hi'
        ? `${origin.name} से ${destination.name}। स्थिति: ${condText} (${provLabel})। दृश्यता ${visText}। आगे निर्देश: ${nextStep?.instruction ?? 'सीधे चलें'}।`
        : language === 'te'
          ? `${origin.name} నుండి ${destination.name}. పరిస్థితి: ${condText} (${provLabel}). దృశ్యమానత ${visText}. తదుపరి సూచన: ${nextStep?.instruction ?? 'నేరుగా వెళ్లండి'}.`
          : `${origin.name} to ${destination.name}. ${condText} (${provLabel}). Lowest visibility is ${visText}. ${nextStep?.instruction ?? 'Continue on highway'}.`;
    speakText(text, language);
    pushToast('Speaking route safety summary…', 'info');
  };

  return (
    <div className="flex h-screen flex-col justify-between bg-[#05080f] p-4 sm:p-6 overflow-y-auto gap-4">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          onClick={() => navigate('/navigate')}
          className="flex items-center gap-2 rounded-2xl border-2 border-slate-600 bg-slate-900 px-4 py-3 text-base font-bold text-white cursor-pointer hover:border-cyan-400"
        >
          <ArrowLeft className="h-6 w-6" /> Exit Easy Mode
        </button>

        <div className="flex gap-2">
          {(['en', 'hi', 'te'] as LanguageCode[]).map((code) => (
            <button
              key={code}
              onClick={() => setLanguage(code)}
              className={`rounded-2xl border-2 px-4 py-3 text-base font-bold cursor-pointer ${
                language === code
                  ? 'border-cyan-400 bg-cyan-500 text-slate-950'
                  : 'border-slate-700 bg-slate-900 text-white'
              }`}
            >
              {code === 'en' ? 'EN' : code === 'hi' ? 'हिं' : 'తె'}
            </button>
          ))}
        </div>
      </div>

      {/* High-Contrast Risk Hero */}
      <div className={`rounded-3xl border-4 p-5 sm:p-8 text-center space-y-2.5 ${bgAlert}`}>
        <div className="flex flex-wrap items-center justify-center gap-2 text-base sm:text-lg font-bold uppercase tracking-wide text-white">
          <CloudFog className="h-6 w-6 sm:h-7 sm:w-7" />
          <span>{fogHeadline?.headline ?? (loadingRoutes ? 'Loading route…' : 'Check conditions')}</span>
        </div>
        <div className="inline-block rounded-full border border-white/30 bg-black/25 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-100">
          {provLabel}
        </div>
        <div className="text-4xl sm:text-6xl font-extrabold text-white tracking-tight">
          {formatVisibility(route?.minVisibilityMeters ?? null)}
        </div>
        <div className="text-lg sm:text-2xl font-semibold text-slate-200">
          {origin.name} → {destination.name}
        </div>
        {route && (
          <div className="text-base sm:text-xl text-slate-200 font-medium">
            {formatDuration(route.durationMin)} · {formatDistance(route.distanceKm)} ·{' '}
            {route.affectedHazards.length} hazard(s)
          </div>
        )}
      </div>

      {/* Giant Next Turn Strip */}
      <div className="rounded-3xl border-2 border-slate-700 bg-[#0d172b] p-5 flex items-center gap-4">
        <Navigation className="h-10 w-10 text-cyan-400 shrink-0" />
        <div className="min-w-0">
          <div className="text-xs font-bold uppercase tracking-widest text-cyan-400">Next Instruction</div>
          <div className="text-xl sm:text-2xl font-bold text-white leading-snug">
            {nextStep?.instruction ?? 'Select route on map screen'}
          </div>
        </div>
      </div>

      {/* Huge Accessible Action Buttons */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <button
          onClick={handleReadAloud}
          className="flex flex-col items-center justify-center gap-2 rounded-3xl border-2 border-cyan-400 bg-cyan-500/20 px-2 py-6 sm:py-7 text-base sm:text-xl font-extrabold leading-tight text-center text-cyan-100 hover:bg-cyan-500/30 cursor-pointer"
        >
          <Volume2 className="h-9 w-9 sm:h-10 sm:w-10 shrink-0" />
          Read Alert Aloud
        </button>

        <button
          onClick={() => navigate('/hazards')}
          className="flex flex-col items-center justify-center gap-2 rounded-3xl border-2 border-amber-400 bg-amber-500/20 px-2 py-6 sm:py-7 text-base sm:text-xl font-extrabold leading-tight text-center text-amber-100 hover:bg-amber-500/30 cursor-pointer"
        >
          <AlertTriangle className="h-9 w-9 sm:h-10 sm:w-10 shrink-0" />
          {t.reportHazard}
        </button>

        <button
          onClick={() => navigate('/emergency')}
          className="flex flex-col items-center justify-center gap-2 rounded-3xl border-2 border-emerald-400 bg-emerald-500/20 px-2 py-6 sm:py-7 text-base sm:text-xl font-extrabold leading-tight text-center text-emerald-100 hover:bg-emerald-500/30 cursor-pointer"
        >
          <Fuel className="h-9 w-9 sm:h-10 sm:w-10 shrink-0" />
          {t.safeStops} ({safeStops.length})
        </button>

        <a
          href="tel:112"
          className="flex flex-col items-center justify-center gap-2 rounded-3xl border-2 border-red-400 bg-red-600/80 px-2 py-6 sm:py-7 text-base sm:text-xl font-extrabold leading-tight text-center text-white hover:bg-red-500"
        >
          <PhoneCall className="h-9 w-9 sm:h-10 sm:w-10 shrink-0" />
          Call 112 SOS
        </a>
      </div>
    </div>
  );
};
