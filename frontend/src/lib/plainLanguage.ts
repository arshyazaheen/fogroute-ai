import type { DataProvenance, EvaluatedRoute, FogRiskLevel, LanguageCode } from '../types/domain';

export function formatArrivalTime(durationMin: number): string {
  return new Date(Date.now() + Math.max(0, durationMin) * 60_000).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getSimpleProvenanceLabel(provenance: DataProvenance, lang: LanguageCode = 'en'): string {
  const labels: Record<LanguageCode, Record<DataProvenance, string>> = {
    en: {
      OBSERVED_VISIBILITY: 'LIVE / OBSERVED',
      FORECAST_FOG_RISK: 'FORECAST',
      ESTIMATED_FOG_RISK: 'ESTIMATED',
      DEMO_SIMULATION: 'SIMULATED DEMO DATA',
      UNAVAILABLE: 'UNAVAILABLE',
    },
    hi: {
      OBSERVED_VISIBILITY: 'लाइव / अवलोकित',
      FORECAST_FOG_RISK: 'पूर्वानुमान',
      ESTIMATED_FOG_RISK: 'अनुमानित',
      DEMO_SIMULATION: 'सिम्युलेटेड डेमो डेटा',
      UNAVAILABLE: 'उपलब्ध नहीं',
    },
    te: {
      OBSERVED_VISIBILITY: 'లైవ్ / పరిశీలించినది',
      FORECAST_FOG_RISK: 'వాతావరణ సూచన',
      ESTIMATED_FOG_RISK: 'అంచనా',
      DEMO_SIMULATION: 'సిమ్యులేటెడ్ డెమో డేటా',
      UNAVAILABLE: 'అందుబాటులో లేదు',
    },
  };
  return labels[lang][provenance] ?? labels.en.UNAVAILABLE;
}

export function getFogWarningHeadline(
  level: FogRiskLevel,
  visibilityMeters: number | null,
  provenance: DataProvenance,
  hasPoorVisibilityReport = false,
  lang: LanguageCode = 'en'
): { headline: string; sub: string; tone: 'clear' | 'mild' | 'mod' | 'dense' | 'unavailable' } {
  if (provenance === 'UNAVAILABLE') {
    return {
      headline: lang === 'hi' ? 'मौसम डेटा उपलब्ध नहीं' : lang === 'te' ? 'వాతావరణ డేటా అందుబాటులో లేదు' : 'Weather unavailable',
      sub: lang === 'hi' ? 'आगे बढ़ने से पहले स्थानीय स्थिति जाँचें' : lang === 'te' ? 'ముందు పరిస్థితులను స్వయంగా తనిఖీ చేయండి' : 'Check local visibility before driving',
      tone: 'unavailable',
    };
  }
  if (hasPoorVisibilityReport && (visibilityMeters === null || visibilityMeters > 1000)) {
    return {
      headline: lang === 'hi' ? 'कम दृश्यता की रिपोर्ट' : lang === 'te' ? 'తక్కువ దృశ్యమానత నివేదిక' : 'Poor visibility reported',
      sub: lang === 'hi' ? 'समुदाय / डेमो रिपोर्ट — मौसम साफ होने पर भी सावधान रहें' : lang === 'te' ? 'కమ్యూనిటీ / డెమో నివేదిక — జాగ్రత్తగా ఉండండి' : 'Reported by community/demo pin — forecast is clearer',
      tone: 'mild',
    };
  }
  if (level === 'SEVERE' || (visibilityMeters !== null && visibilityMeters <= 600)) {
    return {
      headline: lang === 'hi' ? 'घना कोहरा चेतावनी' : lang === 'te' ? 'దట్టమైన పొగమంచు హెచ్చరిక' : 'Dense fog warning',
      sub: lang === 'hi' ? 'लो-बीम लाइट रखें, गति कम करें' : lang === 'te' ? 'లో-బీమ్ లైట్లు వాడండి, వేగం తగ్గించండి' : 'Use low-beam lights & reduce speed',
      tone: 'dense',
    };
  }
  if (level === 'HIGH' || (visibilityMeters !== null && visibilityMeters <= 1500)) {
    return {
      headline: lang === 'hi' ? 'मध्यम से घना कोहरा जोखिम' : lang === 'te' ? 'మధ్యస్థ-దట్టమైన పొగమంచు ప్రమాదం' : 'Moderate fog risk',
      sub: lang === 'hi' ? 'आगे की गाड़ी से दूरी बनाए रखें' : lang === 'te' ? 'ముందు వాహనానికి దూరం పాటించండి' : 'Keep extra stopping distance ahead',
      tone: 'mod',
    };
  }
  if (level === 'MODERATE' || (visibilityMeters !== null && visibilityMeters <= 4500)) {
    return {
      headline: lang === 'hi' ? 'हल्का कोहरा संभव' : lang === 'te' ? 'తేలికపాటి పొగమంచు అవకాశం' : 'Light fog possible',
      sub: lang === 'hi' ? 'सुबह और नदी के पास सावधान रहें' : lang === 'te' ? 'ఉదయం వేళల్లో జాగ్రత్తగా ఉండండి' : 'Watch low-lying bends & bridges',
      tone: 'mild',
    };
  }
  return {
    headline: lang === 'hi' ? 'साफ मौसम' : lang === 'te' ? 'స్పష్టమైన వాతావరణం' : 'Clear conditions',
    sub: lang === 'hi' ? 'पूर्वानुमान के अनुसार अच्छी दृश्यता' : lang === 'te' ? 'సూచన ప్రకారం మంచి దృశ్యమానత' : 'Good visibility in forecast',
    tone: 'clear',
  };
}

export function getSimpleRouteBadges(route: EvaluatedRoute, lang: LanguageCode = 'en'): Array<{ label: string; tone: 'emerald' | 'cyan' | 'slate' | 'amber' }> {
  const out: Array<{ label: string; tone: 'emerald' | 'cyan' | 'slate' | 'amber' }> = [];
  if (route.provenance === 'UNAVAILABLE') {
    out.push({ label: 'WEATHER N/A', tone: 'amber' });
  } else if (route.fogRiskScore < 25 && (route.minVisibilityMeters === null || route.minVisibilityMeters > 4500)) {
    out.push({
      label: lang === 'hi' ? 'कम कोहरा' : lang === 'te' ? 'తక్కువ పొగమంచు' : 'LOW FOG RISK',
      tone: 'emerald',
    });
  }
  if (route.tags.includes('LOWER_RISK')) {
    out.push({
      label: lang === 'hi' ? 'कम जोखिम' : lang === 'te' ? 'తక్కువ ప్రమాదం' : 'LOWER RISK',
      tone: 'emerald',
    });
  }
  if (route.tags.includes('FASTEST')) {
    out.push({
      label: lang === 'hi' ? 'सबसे तेज़' : lang === 'te' ? 'వేగవంతం' : 'FASTEST',
      tone: 'cyan',
    });
  }
  if (route.tags.includes('SHORTEST') && !route.tags.includes('FASTEST')) {
    out.push({
      label: lang === 'hi' ? 'सबसे छोटा' : lang === 'te' ? 'చిన్న మార్గం' : 'SHORTEST',
      tone: 'slate',
    });
  }
  return out.slice(0, 3);
}

export function getRouteAvgRainProb(route: EvaluatedRoute | undefined): number | null {
  if (!route) return null;
  const vals = route.weatherPoints
    .map((w) => w.precipitationProbabilityPct)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (vals.length === 0) return null;
  return Math.round(Math.max(...vals));
}
