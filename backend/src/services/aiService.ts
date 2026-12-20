import { env } from '../config/env.js';
import type { EvaluatedRoute, HazardCategory, ImageAnalysisResult, VoiceAction } from '../types/domain.js';
import { log } from './logger.js';

const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${env.geminiModel}:generateContent`;

export async function explainRouteWithAI(
  routes: EvaluatedRoute[],
  originName: string,
  destinationName: string,
  language: 'en' | 'hi' | 'te' = 'en'
): Promise<{ explanation: string; mode: 'GEMINI_AI' | 'RULE_BASED' }> {
  const recommended = routes.find((r) => r.tags.includes('LOWER_RISK')) ?? routes[0];
  if (!recommended) {
    return { explanation: 'No routes available to explain.', mode: 'RULE_BASED' };
  }

  if (env.geminiApiKey) {
    try {
      const langLabel = language === 'hi' ? 'Hindi' : language === 'te' ? 'Telugu' : 'English';
      const summaryLines = routes.map(
        (r) =>
          `- ${r.name} [${r.tags.join(', ')}]: ${r.distanceKm} km, ${r.durationMin} min, fogRisk=${r.fogRiskScore}/100 (${r.fogRiskLevel}), hazardRisk=${r.hazardRiskScore}/100, overallRisk=${r.overallRiskScore}/100, minVis=${r.minVisibilityMeters ?? 'n/a'}m, hazards=${r.affectedHazards.length}, provenance=${r.provenance}`
      );
      const prompt = [
        `You are FogRoute AI, an Indian highway safety navigation assistant.`,
        `Explain in concise, practical ${langLabel} (3–4 sentences max) why "${recommended.name}" is recommended for ${originName} to ${destinationName}.`,
        `Never guarantee complete safety. Mention visibility/fog provenance clearly (forecast vs simulated vs unavailable).`,
        `Route metrics:\n${summaryLines.join('\n')}`,
      ].join('\n\n');

      const resp = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(env.geminiApiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(9000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 280 },
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return { explanation: text, mode: 'GEMINI_AI' };
      }
    } catch (err) {
      log('WARN', 'Gemini route explanation failed, using deterministic explanation', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Transparent deterministic fallback
  const fastest = routes.find((r) => r.tags.includes('FASTEST'));
  const provenanceNote =
    recommended.provenance === 'DEMO_SIMULATION'
      ? 'Based on Demo Winter Fog Simulation (not live weather).'
      : recommended.provenance === 'UNAVAILABLE'
        ? 'Live weather data is currently unavailable — verify conditions before driving.'
        : 'Based on available Open-Meteo model forecast data and submitted road hazard reports.';

  let explanation = '';
  if (language === 'hi') {
    explanation =
      `${originName} से ${destinationName} के लिए ${recommended.name} को कम अनुमानित जोखिम (${recommended.overallRiskScore}/100, कोहरा जोखिम ${recommended.fogRiskScore}/100) के कारण प्राथमिकता दी गई है। ` +
      `अनुमानित समय ${recommended.durationMin} मिनट और दूरी ${recommended.distanceKm} किमी है। ` +
      `नोट: कोई भी मार्ग पूरी तरह सुरक्षित होने की गारंटी नहीं है। ${provenanceNote}`;
  } else if (language === 'te') {
    explanation =
      `${originName} నుండి ${destinationName} వరకు ${recommended.name} మార్గం తక్కువ అంచనా ప్రమాద స్కోరు (${recommended.overallRiskScore}/100, పొగమంచు ప్రమాదం ${recommended.fogRiskScore}/100) కారణంగా సూచించబడింది. ` +
      `అంచనా సమయం ${recommended.durationMin} నిమిషాలు, దూరం ${recommended.distanceKm} కి.మీ. ` +
      `గమనిక: ఏ మార్గం పూర్తిగా సురక్షితమని హామీ ఇవ్వలేము. ${provenanceNote}`;
  } else {
    const compare =
      fastest && fastest.id !== recommended.id
        ? ` Compared to the fastest option (${fastest.name}, ${fastest.durationMin} min, risk ${fastest.overallRiskScore}/100), it trades ${Math.max(0, recommended.durationMin - fastest.durationMin)} min for ${Math.max(0, fastest.overallRiskScore - recommended.overallRiskScore)} pts lower estimated risk.`
        : '';
    explanation =
      `For ${originName} → ${destinationName}, ${recommended.name} (${recommended.distanceKm} km, ~${recommended.durationMin} min) ranks lowest in composite risk (${recommended.overallRiskScore}/100 — fog ${recommended.fogRiskScore}/100, hazards ${recommended.hazardRiskScore}/100).${compare} ${provenanceNote} No route can be guaranteed completely safe.`;
  }

  return { explanation, mode: 'RULE_BASED' };
}

export async function analyzeRoadImage(
  imageBase64: string,
  mimeType: string,
  userHint?: string
): Promise<ImageAnalysisResult> {
  const analyzedAt = new Date().toISOString();

  if (env.geminiApiKey) {
    try {
      const cleanB64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
      const prompt = [
        `You are a road-safety image inspection assistant for Indian roads.`,
        `Inspect this uploaded road photograph (note: NOT a live camera feed).`,
        `Identify visible hazards from: POTHOLE, ACCIDENT, FLOODING, ROADBLOCK, POOR_VISIBILITY, FALLEN_TREE, DAMAGED_ROAD, CONSTRUCTION, OTHER, CLEAR_ROAD, UNKNOWN.`,
        `Return ONLY valid JSON matching:`,
        `{"detectedCategory":"...","secondaryCategories":[],"confidenceScore":0,"severityEstimate":1,"visibilityAssessment":"CLEAR|HAZY|LOW_VISIBILITY|SEVERE_FOG|UNCLEAR","explanation":"concise honest description"}`,
        userHint ? `User context note: ${userHint}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const resp = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(env.geminiApiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inline_data: { mime_type: mimeType, data: cleanB64 } },
              ],
            },
          ],
          generationConfig: { temperature: 0.15, maxOutputTokens: 320, responseMimeType: 'application/json' },
        }),
      });

      if (resp.ok) {
        const data = (await resp.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        const parsed = JSON.parse(rawText) as Partial<ImageAnalysisResult>;
        if (parsed.detectedCategory) {
          return {
            detectedCategory: parsed.detectedCategory,
            secondaryCategories: Array.isArray(parsed.secondaryCategories) ? parsed.secondaryCategories : [],
            confidenceScore: Math.max(0, Math.min(100, Math.round(Number(parsed.confidenceScore ?? 55)))),
            severityEstimate: Math.max(1, Math.min(5, Math.round(Number(parsed.severityEstimate ?? 3)))) as 1 | 2 | 3 | 4 | 5,
            visibilityAssessment: parsed.visibilityAssessment ?? 'UNCLEAR',
            explanation: parsed.explanation ?? 'AI inspection completed.',
            analysisMode: 'GEMINI_VISION',
            disclaimer:
              'Static image-based AI analysis of an uploaded photograph — NOT live road monitoring. Always review manually before publishing as verified.',
            analyzedAt,
          };
        }
      }
    } catch (err) {
      log('WARN', 'Gemini image analysis failed, returning heuristic fallback', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Honest heuristic fallback — never pretends to be Gemini Vision!
  const hint = (userHint ?? '').toLowerCase();
  let detectedCategory: HazardCategory | 'CLEAR_ROAD' | 'UNKNOWN' = 'UNKNOWN';
  let severity: 1 | 2 | 3 | 4 | 5 = 3;
  let visibility: ImageAnalysisResult['visibilityAssessment'] = 'UNCLEAR';

  if (hint.includes('pothole') || hint.includes('crater') || hint.includes('pit')) {
    detectedCategory = 'POTHOLE';
    severity = 3;
  } else if (hint.includes('flood') || hint.includes('water') || hint.includes('submerg')) {
    detectedCategory = 'FLOODING';
    severity = 4;
  } else if (hint.includes('fog') || hint.includes('mist') || hint.includes('visib')) {
    detectedCategory = 'POOR_VISIBILITY';
    visibility = 'LOW_VISIBILITY';
    severity = 4;
  } else if (hint.includes('accident') || hint.includes('crash')) {
    detectedCategory = 'ACCIDENT';
    severity = 5;
  } else if (hint.includes('tree')) {
    detectedCategory = 'FALLEN_TREE';
    severity = 4;
  } else if (hint.includes('block') || hint.includes('barricade')) {
    detectedCategory = 'ROADBLOCK';
    severity = 4;
  } else if (hint.includes('construct') || hint.includes('work')) {
    detectedCategory = 'CONSTRUCTION';
    severity = 2;
  }

  const sizeKb = Math.round((imageBase64.length * 0.75) / 1024);
  return {
    detectedCategory,
    secondaryCategories: [],
    confidenceScore: detectedCategory === 'UNKNOWN' ? 18 : 38,
    severityEstimate: severity,
    visibilityAssessment: visibility,
    explanation:
      detectedCategory === 'UNKNOWN'
        ? `Image received (${sizeKb} KB, ${mimeType}), but GEMINI_API_KEY is not configured on the backend. Without a vision model key, automated pixel-level hazard classification is disabled — please select the hazard category manually.`
        : `Heuristic pre-classification based on your description note ("${userHint}"). GEMINI_API_KEY is not configured on the server; configure it for real multimodal computer vision analysis of the uploaded image (${sizeKb} KB).`,
    analysisMode: 'HEURISTIC_FALLBACK',
    disclaimer:
      'Fallback mode active (no vision API key configured). This is NOT live road monitoring and NOT deep-learning image detection. Human verification required.',
    analyzedAt,
  };
}

function humanProvenance(provenance: string | undefined, lang: 'en' | 'hi' | 'te'): string {
  if (provenance === 'DEMO_SIMULATION') {
    return lang === 'hi' ? 'यह डेमो सिमुलेशन डेटा है' : lang === 'te' ? 'ఇది డెమో సిమ్యులేషన్ డేటా' : 'this is simulated demo data';
  }
  if (provenance === 'OBSERVED_VISIBILITY') {
    return lang === 'hi' ? 'लाइव अवलोकित डेटा' : lang === 'te' ? 'లైవ్ పరిశీలించిన డేటా' : 'live observed data';
  }
  if (provenance === 'UNAVAILABLE') {
    return lang === 'hi' ? 'लाइव मौसम डेटा उपलब्ध नहीं है' : lang === 'te' ? 'లైవ్ వాతావరణ డేటా అందుబాటులో లేదు' : 'live weather data is currently unavailable';
  }
  return lang === 'hi' ? 'मौसम पूर्वानुमान के अनुसार' : lang === 'te' ? 'వాతావరణ సూచన ప్రకారం' : 'based on weather forecast';
}

function humanFogLevel(level: string | undefined, lang: 'en' | 'hi' | 'te'): string {
  const up = (level ?? 'LOW').toUpperCase();
  if (lang === 'hi') {
    if (up === 'SEVERE') return 'गंभीर कोहरा चेतावनी';
    if (up === 'HIGH') return 'घना कोहरा चेतावनी';
    if (up === 'MODERATE') return 'मध्यम कोहरे का जोखिम';
    return 'साफ मौसम';
  }
  if (lang === 'te') {
    if (up === 'SEVERE') return 'తీవ్ర పొగమంచు హెచ్చరిక';
    if (up === 'HIGH') return 'దట్టమైన పొగమంచు హెచ్చరిక';
    if (up === 'MODERATE') return 'మధ్యస్థ పొగమంచు ప్రమాదం';
    return 'స్పష్టమైన వాతావరణం';
  }
  if (up === 'SEVERE') return 'dense fog warning';
  if (up === 'HIGH') return 'high fog risk';
  if (up === 'MODERATE') return 'moderate fog risk';
  return 'clear conditions';
}

function formatSpokenVis(meters: number | null | undefined, lang: 'en' | 'hi' | 'te'): string {
  if (meters == null || !Number.isFinite(meters)) {
    return lang === 'hi' ? 'उपलब्ध नहीं' : lang === 'te' ? 'అందుబాటులో లేదు' : 'unavailable';
  }
  if (meters >= 1000) {
    const km = (meters / 1000).toFixed(1);
    return lang === 'hi' ? `${km} किलोमीटर` : lang === 'te' ? `${km} కిలోమీటర్లు` : `${km} kilometers`;
  }
  const m = Math.round(meters);
  return lang === 'hi' ? `${m} मीटर` : lang === 'te' ? `${m} మీటర్లు` : `${m} meters`;
}

function extractDestinationQuery(query: string): string | null {
  const trimmed = query.trim().replace(/[?.!,।]+$/g, '').trim();
  // English patterns: "start navigation to Hyderabad", "navigate to Warangal", "take me to Guntur", "go to Vijayawada", "route to Agra"
  const enPatterns = [
    /(?:start\s+navigation|navigate|directions|take\s+me|go|drive|route|head)\s+(?:to|towards)\s+([a-zA-Z0-9\s,.-]{2,50})$/i,
    /(?:set\s+destination\s+(?:to|as))\s+([a-zA-Z0-9\s,.-]{2,50})$/i,
  ];
  for (const re of enPatterns) {
    const m = trimmed.match(re);
    if (m?.[1]) {
      const dest = m[1].replace(/\s+(please|now|safely|via\s+.+)$/i, '').trim();
      if (dest.length >= 2 && !/^(my|the|a|safer|safe|nearest|fuel|petrol|hospital|stop)$/i.test(dest)) {
        return dest;
      }
    }
  }
  // Hindi patterns: "हैदराबाद का रास्ता बताओ", "वारंगल ले चलो", "हैदराबाद जाना है"
  const hiMatch = trimmed.match(/^(.{2,35}?)\s+(?:का\s+रास्ता|की\s+तरफ|ले\s+चलो|जाना\s+है|नेविगेट\s+करो|चलो)/);
  if (hiMatch?.[1]) return hiMatch[1].replace(/^(मुझे|हमें)\s+/, '').trim();
  // Telugu patterns: "హైదరాబాద్‌కు నావిగేట్ చేయి", "విజయవాడకు వెళ్ళాలి", "హైదరాబాద్ దారి చెప్పు"
  const teMatch = trimmed.match(/^(.{2,35}?)(?:\u200c)?(?:కు|కి|వెళ్ళాలి|దారి)\s*(?:నావిగేట్|వెళ్ళాలి|వెళ్లాలి|చెప్పు|చూపించు)?/);
  if (teMatch?.[1] && !/^(నా|ఈ|ముందు|దగ్గరి|సురక్షిత)/.test(teMatch[1].trim())) {
    const cleaned = teMatch[1].replace(/(?:\u200c)?(?:కు|కి)$/, '').trim();
    if (cleaned.length >= 2 && /(నావిగేట్|వెళ్ళాలి|వెళ్లాలి|దారి|రూట్)/.test(trimmed)) {
      return cleaned;
    }
  }
  return null;
}

export async function answerVoiceQuery(
  query: string,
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
    language: 'en' | 'hi' | 'te';
  }
): Promise<{ reply: string; intent: string; action: VoiceAction; mode: 'GEMINI_AI' | 'RULE_BASED' }> {
  const q = query.toLowerCase();
  const lang = context.language;

  // Deterministic intent & real executable action detection
  let intent = 'GENERAL';
  let action: VoiceAction = { type: 'NONE' };

  const destQuery = extractDestinationQuery(query);
  const wantsStartNow = /(start\s+navigation|begin\s+navigation|शुरू\s+करो|ప్రారంభించు)/i.test(query);

  if (destQuery) {
    intent = 'NAVIGATE_TO';
    action = { type: 'NAVIGATE_TO', destinationQuery: destQuery, startImmediately: wantsStartNow };
  } else if (/(next\s+(?:turn|instruction|step|direction)|read\s+(?:the\s+)?next|अगला\s+(?:मोड़|निर्देश)|తదుపరి\s+(?:సూచన|మలుపు))/.test(q)) {
    intent = 'READ_NEXT_STEP';
    action = { type: 'READ_NEXT_STEP' };
  } else if (/(how\s+long|eta|when\s+will\s+i\s+(?:reach|arrive)|arrival\s+time|time\s+(?:left|remaining)|कितना\s+समय|कब\s+पहुँच|ఎంత\s+సమయం|ఎప్పుడు\s+చేరు)/.test(q)) {
    intent = 'ETA_STATUS';
  } else if (/(reroute|re-route|change\s+route|alternate\s+route|alternative\s+route|new\s+route|नया\s+रास्ता|दूसरा\s+रास्ता|మార్గాన్ని\s+మార్చు|వేరే\s+మార్గం)/.test(q)) {
    intent = 'REROUTE';
    action = { type: 'REROUTE' };
  } else if (/(which\s+route|safer\s+route|safest|lower\s+risk|less\s+fog|best\s+route|कौन\s+सा\s+रास्ता|सुरक्षित\s+रास्ता|ఏ\s+మార్గం|సురక్షితమైన\s+మార్గం)/.test(q)) {
    intent = 'COMPARE_SAFER';
    action = { type: 'SWITCH_SAFER_ROUTE' };
  } else if (/(petrol|fuel|gas\s+station|diesel|पेट्रोल|ईंधन|పెట్రోల్|ఫ్యూయల్)/.test(q)) {
    intent = 'FIND_SAFE_STOP';
    action = { type: 'FIND_SAFE_STOP', stopType: 'FUEL' };
  } else if (/(hospital|medical|doctor|clinic|ambulance|अस्पताल|डॉक्टर|ఆసుపత్రి|హాస్పిటల్)/.test(q)) {
    intent = 'FIND_SAFE_STOP';
    action = { type: 'FIND_SAFE_STOP', stopType: 'HOSPITAL' };
  } else if (/(safe\s+stop|stop(?:ping)?\s+place|rest\s+(?:area|stop)|parking|break|restaurant|dhaba|food|रुकने|सुरक्षित\s+जगह|पार्किंग|ఆగవచ్చ|ఆగే\s+చోటు|పార్కింగ్|రెస్ట్)/.test(q)) {
    intent = 'FIND_SAFE_STOP';
    action = { type: 'FIND_SAFE_STOP', stopType: 'ANY' };
  } else if (/(report\s+(?:a\s+)?hazard|add\s+hazard|submit\s+hazard|रिपोर्ट|खतरा\s+दर्ज|ఫిర్యాదు|నివేదించ)/.test(q)) {
    intent = 'REPORT_HAZARD';
    action = { type: 'OPEN_REPORT_HAZARD' };
  } else if (/(easy\s+mode|simple\s+mode|आसान\s+मोड|సులభ\s+మోడ్)/.test(q)) {
    intent = 'OPEN_EASY_MODE';
    action = { type: 'OPEN_EASY_MODE' };
  } else if (/(visibility|how\s+far\s+can\s+i\s+see|दृश्यता|कितना\s+दिख|దృశ్యమానత|కనిపిస్తు)/.test(q)) {
    intent = 'VISIBILITY_STATUS';
  } else if (/(hazard|pothole|accident|block|flood|construction|danger|गड्ढ|दुर्घटना|खतर|ప్రమాద|గుంత)/.test(q)) {
    intent = 'HAZARDS_AHEAD';
  } else if (/(fog|mist|weather|rain|temperature|कोहरा|धुंध|मौसम|बारिश|పొగమంచు|వాతావరణం|వర్షం)/.test(q)) {
    intent = 'FOG_STATUS';
  } else if (wantsStartNow) {
    intent = 'START_NAVIGATION';
    action = { type: 'START_NAVIGATION' };
  }

  // Optional Gemini conversational reply (never replaces verified route actions)
  if (env.geminiApiKey) {
    try {
      const langLabel = lang === 'hi' ? 'Hindi' : lang === 'te' ? 'Telugu' : 'English';
      const prompt = [
        `You are FogRoute AI, a friendly voice navigation companion for Indian travellers (including elderly or first-time smartphone users).`,
        `Answer in 1-2 short, warm, spoken-friendly sentences in ${langLabel}.`,
        `Use simple everyday language. NEVER guarantee complete safety. Always mention if data is simulated or unavailable.`,
        `Detected intent=${intent}. Action=${JSON.stringify(action)}.`,
        `Context: origin=${context.originName ?? 'unknown'}, destination=${context.destinationName ?? 'unknown'}, route=${context.routeName ?? 'none'}, eta=${context.durationMin ?? 'n/a'} min, dist=${context.distanceKm ?? 'n/a'} km, fogLevel=${context.fogRiskLevel ?? 'unknown'} (${context.fogRiskScore ?? 'n/a'}/100), minVis=${context.minVisibilityMeters ?? 'n/a'}m, rainProb=${context.precipitationProbabilityPct ?? 'n/a'}%, hazards=${context.hazardsCount ?? 0} (${context.topHazardSummary ?? 'none'}), nextTurn=${context.nextInstruction ?? 'none'}, provenance=${context.provenance ?? 'unknown'}, saferOption=${context.recommendedRouteName ?? 'none'}.`,
        `Driver asked: "${query}"`,
      ].join('\n');

      const resp = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(env.geminiApiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(7000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.25, maxOutputTokens: 160 },
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return { reply: text, intent, action, mode: 'GEMINI_AI' };
      }
    } catch {
      // fall through cleanly to deterministic voice response
    }
  }

  const visStr = formatSpokenVis(context.minVisibilityMeters, lang);
  const provStr = humanProvenance(context.provenance, lang);
  const fogStr = humanFogLevel(context.fogRiskLevel, lang);
  const routeLabel = context.routeName ?? (lang === 'hi' ? 'आपका मार्ग' : lang === 'te' ? 'మీ మార్గం' : 'your route');

  let reply = '';
  switch (intent) {
    case 'NAVIGATE_TO':
      reply =
        lang === 'hi'
          ? `${destQuery} के लिए सुरक्षित और कम कोहरे वाला रास्ता खोज रहा हूँ।`
          : lang === 'te'
            ? `${destQuery} కోసం తక్కువ పొగమంచు ఉన్న మార్గాలను వెతుకుతున్నాను.`
            : `Searching routes to ${destQuery} and checking fog and road hazards.`;
      break;
    case 'START_NAVIGATION':
      reply =
        lang === 'hi'
          ? `${routeLabel} पर नेविगेशन शुरू कर रहा हूँ।`
          : lang === 'te'
            ? `${routeLabel} పై నావిగేషన్ ప్రారంభిస్తున్నాను.`
            : `Starting navigation along ${routeLabel}.`;
      break;
    case 'READ_NEXT_STEP':
      if (context.nextInstruction) {
        const dStr = context.nextDistanceMeters != null
          ? context.nextDistanceMeters >= 1000
            ? `${(context.nextDistanceMeters / 1000).toFixed(1)} km`
            : `${Math.round(context.nextDistanceMeters)} m`
          : '';
        reply =
          lang === 'hi'
            ? `अगला निर्देश${dStr ? ` (${dStr} बाद)` : ''}: ${context.nextInstruction}।`
            : lang === 'te'
              ? `తదుపరి సూచన${dStr ? ` (${dStr}లో)` : ''}: ${context.nextInstruction}.`
              : `Next instruction${dStr ? ` in ${dStr}` : ''}: ${context.nextInstruction}.`;
      } else {
        reply =
          lang === 'hi'
            ? 'पहले कोई मार्ग चुनें, फिर मैं अगला मोड़ पढ़कर सुनाऊँगा।'
            : lang === 'te'
              ? 'ముందుగా ఒక మార్గాన్ని ఎంచుకోండి, నేను తదుపరి సూచనను చదువుతాను.'
              : 'Please pick a destination first so I can read the next turn.';
      }
      break;
    case 'ETA_STATUS':
      if (context.durationMin != null) {
        const hrs = Math.floor(context.durationMin / 60);
        const mins = Math.round(context.durationMin % 60);
        const durText = hrs > 0 ? `${hrs}h ${mins}m` : `${mins} minutes`;
        const arrival = new Date(Date.now() + context.durationMin * 60000).toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        });
        reply =
          lang === 'hi'
            ? `${context.destinationName ?? 'गंतव्य'} पहुँचने में लगभग ${durText} लगेंगे (अनुमानित आगमन ${arrival})।`
            : lang === 'te'
              ? `${context.destinationName ?? 'గమ్యం'} చేరడానికి సుమారు ${durText} పడుతుంది (అంచనా సమయం ${arrival}).`
              : `You are about ${durText} away from ${context.destinationName ?? 'your destination'}${context.distanceKm ? ` (${context.distanceKm.toFixed(1)} km)` : ''}. Expected arrival around ${arrival}.`;
      } else {
        reply =
          lang === 'hi'
            ? 'मार्ग लोड होने के बाद मैं पहुँचने का समय बताऊँगा।'
            : lang === 'te'
              ? 'మార్గం లోడ్ అయిన తర్వాత చేరుకునే సమయాన్ని చెప్తాను.'
              : 'Select a route first so I can calculate your arrival time.';
      }
      break;
    case 'VISIBILITY_STATUS':
      reply =
        lang === 'hi'
          ? `${routeLabel} पर सबसे कम दृश्यता लगभग ${visStr} है। ${provStr}।`
          : lang === 'te'
            ? `${routeLabel} పై కనిష్ట దృశ్యమానత సుమారు ${visStr}. ${provStr}.`
            : `Lowest visibility along ${routeLabel} is around ${visStr}, ${provStr}.`;
      break;
    case 'FOG_STATUS': {
      const rainNote =
        context.precipitationProbabilityPct != null
          ? lang === 'hi'
            ? ` बारिश की संभावना ${context.precipitationProbabilityPct}% है।`
            : lang === 'te'
              ? ` వర్షం అవకాశం ${context.precipitationProbabilityPct}%.`
              : ` Rain chance is ${context.precipitationProbabilityPct}%.`
          : '';
      reply =
        lang === 'hi'
          ? `${routeLabel} पर आगे ${fogStr} है। दृश्यता लगभग ${visStr} है।${rainNote} ${provStr}।`
          : lang === 'te'
            ? `${routeLabel} పై ముందు ${fogStr}. కనిష్ట దృశ్యమానత ${visStr}.${rainNote} ${provStr}.`
            : `Ahead on ${routeLabel}: ${fogStr}, with lowest visibility around ${visStr}.${rainNote} (${provStr}).`;
      break;
    }
    case 'HAZARDS_AHEAD': {
      const count = context.hazardsCount ?? 0;
      const top = context.topHazardSummary ? ` ${context.topHazardSummary}.` : '';
      reply =
        lang === 'hi'
          ? `${routeLabel} पर ${count} सक्रिय सड़क खतरा रिपोर्ट हैं।${top} कृपया गति कम रखें।`
          : lang === 'te'
            ? `${routeLabel} పై ${count} సక్రియ రహదారి ప్రమాద నివేదికలు ఉన్నాయి.${top} దయచేసి వేగం తగ్గించి నడపండి.`
            : count === 0
              ? `No active road hazard reports are currently listed along ${routeLabel}. Still stay alert for unreported obstacles.`
              : `There are ${count} active road hazard report(s) along ${routeLabel}.${top} Slow down near marked pins.`;
      break;
    }
    case 'COMPARE_SAFER':
      if (context.recommendedRouteName) {
        reply =
          lang === 'hi'
            ? `कम जोखिम वाला विकल्प ${context.recommendedRouteName} है (${context.recommendedDurationMin ?? '—'} मिनट, जोखिम स्कोर ${context.recommendedRiskScore ?? '—'}/100)। कोई भी मार्ग पूरी तरह सुरक्षित होने की गारंटी नहीं है।`
            : lang === 'te'
              ? `తక్కువ ప్రమాదం గల మార్గం ${context.recommendedRouteName} (${context.recommendedDurationMin ?? '—'} నిమిషాలు, ప్రమాద స్కోరు ${context.recommendedRiskScore ?? '—'}/100). ఏ మార్గమూ పూర్తిగా సురక్షితమని హామీ ఇవ్వలేము.`
              : `${context.recommendedRouteName} currently has the lowest estimated risk (${context.recommendedRiskScore ?? '—'}/100, ~${context.recommendedDurationMin ?? '—'} min). No route can be guaranteed completely safe. Switching to compare it now.`;
      } else {
        reply =
          lang === 'hi'
            ? 'मार्गों की तुलना करने के लिए पहले गंतव्य चुनें।'
            : lang === 'te'
              ? 'మార్గాలను పోల్చడానికి ముందుగా గమ్యాన్ని ఎంచుకోండి.'
              : 'Load routes first so I can compare fog and hazard risk.';
      }
      break;
    case 'REROUTE':
      reply =
        lang === 'hi'
          ? 'मौजूदा कोहरे और सत्यापित खतरों के लिए वैकल्पिक मार्गों की फिर से जाँच कर रहा हूँ।'
          : lang === 'te'
            ? 'పొగమంచు మరియు ధృవీకరించిన ప్రమాదాల కోసం ప్రత్యామ్నాయ మార్గాలను మళ్ళీ తనిఖీ చేస్తున్నాను.'
            : 'Checking alternative routes against current fog risk and verified hazards now.';
      break;
    case 'FIND_SAFE_STOP':
      if (context.nearestStopName) {
        reply =
          lang === 'hi'
            ? `पास का सुरक्षित विकल्प: ${context.nearestStopName}${context.nearestStopDistanceKm != null ? ` (${context.nearestStopDistanceKm} किमी दूर)` : ''}।`
            : lang === 'te'
              ? `దగ్గరి సురక్షిత ఆపు ప్రదేశం: ${context.nearestStopName}${context.nearestStopDistanceKm != null ? ` (${context.nearestStopDistanceKm} కి.మీ దూరంలో)` : ''}.`
              : `Highlighting nearest stop: ${context.nearestStopName}${context.nearestStopDistanceKm != null ? `, about ${context.nearestStopDistanceKm} km away` : ''}. Never stop on highway shoulders in fog.`;
      } else {
        reply =
          lang === 'hi'
            ? 'आस-पास के पेट्रोल पंप, अस्पताल और सुरक्षित रुकने की जगहें खोज रहा हूँ।'
            : lang === 'te'
              ? 'దగ్గరి పెట్రోల్ బంకులు, ఆసుపత్రులు మరియు సురక్షిత ఆపు ప్రదేశాలను వెతుకుతున్నాను.'
              : 'Looking up nearby fuel stations, hospitals, and safe stopping places along your route.';
      }
      break;
    case 'REPORT_HAZARD':
      reply =
        lang === 'hi'
          ? 'खतरा रिपोर्ट करने की स्क्रीन खोल रहा हूँ।'
          : lang === 'te'
            ? 'ప్రమాద నివేదిక పేజీని తెరుస్తున్నాను.'
            : 'Opening the hazard reporting form so you can submit with GPS and photo.';
      break;
    case 'OPEN_EASY_MODE':
      reply =
        lang === 'hi'
          ? 'आसान मोड खोल रहा हूँ।'
          : lang === 'te'
            ? 'సులభ మోడ్‌ను తెరుస్తున్నాను.'
            : 'Switching to Easy Mode with large high-contrast controls.';
      break;
    default:
      reply =
        lang === 'hi'
          ? 'मैं मदद के लिए तैयार हूँ। पूछें: "आगे कोहरा है?", "पास का पेट्रोल पंप", "हैदराबाद ले चलो", या "अगला मोड़ बताओ"।'
          : lang === 'te'
            ? 'నేను సహాయం చేయడానికి సిద్ధంగా ఉన్నాను. అడగండి: "ముందు పొగమంచు ఉందా?", "దగ్గరి పెట్రోల్ బంక్", లేదా "తదుపరి సూచన చదువు".'
            : 'I can help you navigate safely. Try saying: "Start navigation to Hyderabad", "Is there fog ahead?", "Find the nearest petrol station", or "Which route is safer?"';
      break;
  }

  return { reply, intent, action, mode: 'RULE_BASED' };
}
