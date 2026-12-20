import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api';
import { useAppStore } from '../store/useAppStore';
import { getRouteAvgRainProb } from './plainLanguage';
import {
  isSpeechRecognitionSupported,
  speakText,
  startListening,
  stopSpeaking,
  type RecognitionHandle,
} from './speech';
import type { LanguageCode, SafeStopFacility, VoiceAction } from '../types/domain';

export interface VoiceMessage {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  mode?: 'GEMINI_AI' | 'RULE_BASED';
  actionNote?: string;
}

function getGreeting(lang: LanguageCode): string {
  if (lang === 'hi') {
    return 'नमस्ते! माइक दबाएँ और पूछें: "आगे कोहरा है?", "पास का पेट्रोल पंप", "हैदराबाद ले चलो", या "अगला मोड़ बताओ"।';
  }
  if (lang === 'te') {
    return 'నమస్కారం! మైక్ నొక్కి అడగండి: "ముందు పొగమంచు ఉందా?", "దగ్గరి పెట్రోల్ బంక్", "హైదరాబాద్‌కు నావిగేట్ చేయి", లేదా "తదుపరి సూచన చదువు".';
  }
  return 'Hello! Tap the mic and ask: "Start navigation to Hyderabad", "Is there fog ahead?", "Find the nearest petrol station", or "Which route is safer?"';
}

export function useVoiceAssistant() {
  const {
    language,
    origin,
    destination,
    evaluatedRoutes,
    rawRoutes,
    selectedRouteId,
    setSelectedRouteId,
    activeStepIndex,
    safeStops,
    loadSafeStops,
    setFocusedStopId,
    userLocation,
    navigateToPlaceQuery,
    startNavigation,
    checkReroute,
    pushToast,
  } = useAppStore();
  const navigate = useNavigate();

  const [messages, setMessages] = useState<VoiceMessage[]>([
    { id: 1, role: 'assistant', text: getGreeting(language) },
  ]);
  const [status, setStatus] = useState<'idle' | 'listening' | 'processing' | 'speaking'>('idle');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [lastError, setLastError] = useState<string | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const recRef = useRef<RecognitionHandle | null>(null);

  // Keep initial greeting matched to the active language until user sends a message
  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0]?.id === 1 ? [{ id: 1, role: 'assistant', text: getGreeting(language) }] : prev
    );
  }, [language]);

  const selectedRoute = evaluatedRoutes.find((r) => r.id === selectedRouteId) ?? evaluatedRoutes[0];
  const selectedRaw = rawRoutes.find((r) => r.id === selectedRoute?.id) ?? rawRoutes[0];
  const recommendedRoute = evaluatedRoutes.find((r) => r.tags.includes('LOWER_RISK')) ?? evaluatedRoutes[0];
  const activeStep = selectedRaw?.steps?.[activeStepIndex] ?? selectedRaw?.steps?.[0];

  const speakIfEnabled = useCallback(
    (text: string) => {
      if (!autoSpeak) return;
      setStatus('speaking');
      speakText(text, language, {
        onStart: () => setStatus('speaking'),
        onEnd: () => setStatus((cur) => (cur === 'speaking' ? 'idle' : cur)),
      });
    },
    [autoSpeak, language]
  );

  const pickNearestStop = useCallback(
    (stopType: 'FUEL' | 'HOSPITAL' | 'REST_AREA' | 'PARKING' | 'ANY'): SafeStopFacility | undefined => {
      const pool = stopType === 'ANY' ? safeStops : safeStops.filter((s) => s.type === stopType);
      return [...pool].sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999))[0] ?? safeStops[0];
    },
    [safeStops]
  );

  const executeAction = useCallback(
    async (action: VoiceAction): Promise<string | undefined> => {
      switch (action.type) {
        case 'NAVIGATE_TO': {
          const place = await navigateToPlaceQuery(action.destinationQuery, action.startImmediately);
          if (place) {
            navigate('/navigate');
            return action.startImmediately
              ? `Action executed: Started navigation to ${place.name}.`
              : `Action executed: Loaded routes to ${place.name}.`;
          }
          return `Could not find "${action.destinationQuery}". Try a city or landmark in India.`;
        }
        case 'START_NAVIGATION':
          if (!selectedRoute) return 'No route loaded yet. Choose a destination first.';
          await startNavigation();
          navigate('/navigate');
          return `Action executed: Navigation started on ${selectedRoute.name}.`;
        case 'SWITCH_SAFER_ROUTE':
          if (recommendedRoute && recommendedRoute.id !== selectedRouteId) {
            setSelectedRouteId(recommendedRoute.id);
            navigate('/navigate');
            return `Action executed: Selected lower-risk route (${recommendedRoute.name}).`;
          }
          return recommendedRoute ? `Already viewing ${recommendedRoute.name}.` : undefined;
        case 'REROUTE': {
          const decision = await checkReroute();
          navigate('/navigate');
          if (!decision) return 'No active route available to recalculate.';
          if (decision.shouldRecommendReroute && decision.recommendedRouteId) {
            const alt = evaluatedRoutes.find((r) => r.id === decision.recommendedRouteId);
            return `Alternative recommended: ${alt?.name ?? 'safer route'} (${decision.riskReductionPoints} pts lower risk). Confirm on map to switch.`;
          }
          return `Recalculated: ${decision.reason}`;
        }
        case 'FIND_SAFE_STOP': {
          if (safeStops.length === 0) {
            await loadSafeStops(userLocation ?? { lat: origin.lat, lng: origin.lng });
          }
          const stop = pickNearestStop(action.stopType);
          if (stop) {
            setFocusedStopId(stop.id);
            navigate('/navigate');
            return `Highlighted ${stop.name}${stop.distanceKm != null ? ` (${stop.distanceKm} km away)` : ''}.`;
          }
          navigate('/emergency');
          return 'Opened nearby safe stops & emergency panel.';
        }
        case 'OPEN_REPORT_HAZARD':
          navigate('/hazards');
          return 'Opened Hazard Reporting screen.';
        case 'OPEN_EASY_MODE':
          navigate('/easy-mode');
          return 'Switched to Easy Mode.';
        default:
          return undefined;
      }
    },
    [
      navigateToPlaceQuery,
      navigate,
      selectedRoute,
      startNavigation,
      recommendedRoute,
      selectedRouteId,
      setSelectedRouteId,
      checkReroute,
      evaluatedRoutes,
      safeStops,
      loadSafeStops,
      userLocation,
      origin,
      pickNearestStop,
      setFocusedStopId,
    ]
  );

  const sendQuery = useCallback(
    async (queryText: string) => {
      const trimmed = queryText.trim();
      if (!trimmed) return;
      setLastError(null);
      setInterimTranscript('');
      setStatus('processing');

      const userMsgId = Date.now();
      setMessages((prev) => [...prev.slice(-14), { id: userMsgId, role: 'user', text: trimmed }]);

      const topHazard = selectedRoute?.affectedHazards?.[0];
      const nearestFuel = pickNearestStop('FUEL');
      const nearestHospital = pickNearestStop('HOSPITAL');
      const nearestAny = pickNearestStop('ANY');
      const wantsFuel = /(petrol|fuel|diesel|gas\s+station|पेट्रोल|ईंधन|పెట్రోల్|ఫ్యూయల్)/i.test(trimmed);
      const wantsHospital = /(hospital|medical|doctor|clinic|ambulance|अस्पताल|डॉक्टर|ఆసుపత్రి|హాస్పిటల్)/i.test(trimmed);
      const nearestStop = wantsFuel
        ? nearestFuel ?? nearestAny
        : wantsHospital
          ? nearestHospital ?? nearestAny
          : nearestAny;

      try {
        const res = await api.voiceQuery(trimmed, language, {
          originName: origin.name,
          destinationName: destination.name,
          routeName: selectedRoute?.name,
          durationMin: selectedRoute?.durationMin,
          distanceKm: selectedRoute?.distanceKm,
          fogRiskLevel: selectedRoute?.fogRiskLevel,
          fogRiskScore: selectedRoute?.fogRiskScore,
          minVisibilityMeters: selectedRoute?.minVisibilityMeters,
          hazardsCount: selectedRoute?.affectedHazards.length ?? 0,
          topHazardSummary: topHazard
            ? `${topHazard.category.replace(/_/g, ' ')} near ${topHazard.locationLabel || topHazard.highwayRef || 'route'}`
            : undefined,
          provenance: selectedRoute?.provenance,
          nextInstruction: activeStep?.instruction,
          nextDistanceMeters: activeStep?.distanceMeters,
          recommendedRouteName: recommendedRoute?.name,
          recommendedDurationMin: recommendedRoute?.durationMin,
          recommendedRiskScore: recommendedRoute?.overallRiskScore,
          safeStopsCount: safeStops.length,
          nearestStopName: nearestStop?.name,
          nearestStopType: nearestStop?.type,
          nearestStopDistanceKm: nearestStop?.distanceKm,
          precipitationProbabilityPct: getRouteAvgRainProb(selectedRoute),
        });

        const actionNote = await executeAction(res.action ?? { type: 'NONE' });
        const replyText = res.reply;
        setMessages((prev) => [
          ...prev.slice(-14),
          { id: Date.now() + 1, role: 'assistant', text: replyText, mode: res.mode, actionNote },
        ]);
        speakIfEnabled(replyText);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to reach voice assistant backend.';
        setLastError(msg);
        setStatus('idle');
        pushToast(msg, 'error');
      }
    },
    [
      selectedRoute,
      pickNearestStop,
      language,
      origin.name,
      destination.name,
      activeStep,
      recommendedRoute,
      safeStops.length,
      executeAction,
      speakIfEnabled,
      pushToast,
    ]
  );

  const toggleListening = useCallback(() => {
    setLastError(null);
    if (status === 'listening') {
      recRef.current?.stop();
      setStatus('idle');
      return;
    }
    if (status === 'speaking') {
      stopSpeaking();
      setStatus('idle');
    }
    if (!isSpeechRecognitionSupported()) {
      setLastError('Voice input is not supported in this browser. Try Chrome/Edge, or type below.');
      return;
    }
    setInterimTranscript('');
    setStatus('listening');
    recRef.current = startListening(
      language,
      (finalText) => {
        setInterimTranscript('');
        void sendQuery(finalText);
      },
      (errMsg) => {
        setLastError(errMsg);
        setStatus('idle');
      },
      () => {
        setStatus((cur) => (cur === 'listening' ? 'idle' : cur));
      },
      (interim) => setInterimTranscript(interim)
    );
  }, [status, language, sendQuery]);

  const interruptSpeech = useCallback(() => {
    stopSpeaking();
    setStatus((cur) => (cur === 'speaking' ? 'idle' : cur));
  }, []);

  const toggleAutoSpeak = useCallback(() => {
    setAutoSpeak((prev) => {
      if (prev) stopSpeaking();
      return !prev;
    });
  }, []);

  return {
    messages,
    status,
    interimTranscript,
    lastError,
    autoSpeak,
    isSupported: isSpeechRecognitionSupported(),
    sendQuery,
    toggleListening,
    interruptSpeech,
    toggleAutoSpeak,
  };
}
