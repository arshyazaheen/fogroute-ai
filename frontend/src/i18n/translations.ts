import type { LanguageCode } from '../types/domain';

interface Dict {
  appName: string;
  tagline: string;
  findRoutes: string;
  startNavigation: string;
  stopNavigation: string;
  reportHazard: string;
  easyMode: string;
  fogMode: string;
  fogModeOn: string;
  fogModeOff: string;
  origin: string;
  destination: string;
  fastest: string;
  shortest: string;
  lowerRisk: string;
  emergency: string;
  safeStops: string;
  voicePromptHint: string;
  disclaimerShort: string;
}

export const TRANSLATIONS: Record<LanguageCode, Dict> = {
  en: {
    appName: 'FogRoute AI',
    tagline: 'Fog-Aware Navigation & Road Safety',
    findRoutes: 'Compare Routes',
    startNavigation: 'Start Navigation',
    stopNavigation: 'End Trip',
    reportHazard: 'Report Hazard',
    easyMode: 'Easy Mode',
    fogMode: 'Winter Fog Demo',
    fogModeOn: 'Demo Fog ON (Simulated)',
    fogModeOff: 'Live Weather Forecast',
    origin: 'Starting location',
    destination: 'Where to?',
    fastest: 'Fastest',
    shortest: 'Shortest',
    lowerRisk: 'Lower Risk',
    emergency: 'Emergency SOS',
    safeStops: 'Safe Stops Ahead',
    voicePromptHint: 'Ask: "How is fog ahead?" or "Any hazards on NH 65?"',
    disclaimerShort: 'Risk estimates use available weather forecasts & reports; never guarantee complete safety.',
  },
  hi: {
    appName: 'FogRoute AI',
    tagline: 'कोहरा-जागरूक नेविगेशन और सड़क सुरक्षा',
    findRoutes: 'मार्गों की तुलना करें',
    startNavigation: 'नेविगेशन शुरू करें',
    stopNavigation: 'यात्रा समाप्त करें',
    reportHazard: 'खतरा रिपोर्ट करें',
    easyMode: 'आसान मोड',
    fogMode: 'सर्द कोहरा डेमो',
    fogModeOn: 'डेमो कोहरा चालू (सिम्युलेटेड)',
    fogModeOff: 'लाइव मौसम पूर्वानुमान',
    origin: 'प्रारंभिक स्थान',
    destination: 'कहाँ जाना है?',
    fastest: 'सबसे तेज़',
    shortest: 'सबसे छोटा',
    lowerRisk: 'कम जोखिम',
    emergency: 'आपातकालीन सहायता',
    safeStops: 'आगे सुरक्षित स्टॉप',
    voicePromptHint: 'पूछें: "आगे कोहरा कैसा है?" या "क्या कोई खतरा है?"',
    disclaimerShort: 'जोखिम अनुमान उपलब्ध मौसम पूर्वानुमान और रिपोर्ट पर आधारित हैं; पूर्ण सुरक्षा की गारंटी नहीं।',
  },
  te: {
    appName: 'FogRoute AI',
    tagline: 'పొగమంచు అవగాహన నావిగేషన్ & రహదారి భద్రత',
    findRoutes: 'మార్గాలను పోల్చండి',
    startNavigation: 'నావిగేషన్ ప్రారంభించండి',
    stopNavigation: 'ప్రయాణం ముగించండి',
    reportHazard: 'ప్రమాదాన్ని నివేదించండి',
    easyMode: 'సులభ మోడ్',
    fogMode: 'శీతాకాల పొగమంచు డెమో',
    fogModeOn: 'డెమో పొగమంచు ఆన్ (నమూనా)',
    fogModeOff: 'లైవ్ వాతావరణ సూచన',
    origin: 'ప్రారంభ స్థలం',
    destination: 'ఎక్కడికి వెళ్లాలి?',
    fastest: 'వేగవంతమైనది',
    shortest: 'చిన్న మార్గం',
    lowerRisk: 'తక్కువ ప్రమాదం',
    emergency: 'అత్యవసర సహాయం',
    safeStops: 'ముందు సురక్షిత ఆపులు',
    voicePromptHint: 'అడగండి: "ముందు పొగమంచు ఎలా ఉంది?" లేదా "ఏవైనా ప్రమాదాలు ఉన్నాయా?"',
    disclaimerShort: 'ప్రమాద అంచనాలు అందుబాటులో ఉన్న వాతావరణ సూచనలు & నివేదికలపై ఆధారపడి ఉంటాయి.',
  },
};
