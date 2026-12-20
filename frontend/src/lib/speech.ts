import type { LanguageCode } from '../types/domain';

const LANG_BCP47: Record<LanguageCode, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  te: 'te-IN',
};

let cachedVoices: SpeechSynthesisVoice[] = [];
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  const refresh = () => {
    try {
      cachedVoices = window.speechSynthesis.getVoices();
    } catch {
      cachedVoices = [];
    }
  };
  refresh();
  window.speechSynthesis.onvoiceschanged = refresh;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function speakText(
  text: string,
  lang: LanguageCode,
  callbacks?: { onStart?: () => void; onEnd?: () => void }
): void {
  if (!isSpeechSynthesisSupported()) {
    callbacks?.onEnd?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = LANG_BCP47[lang];
    utter.rate = 0.96;
    utter.pitch = 1.0;

    const voices = cachedVoices.length ? cachedVoices : window.speechSynthesis.getVoices();
    const exact = voices.find((v) => v.lang.toLowerCase() === LANG_BCP47[lang].toLowerCase());
    const prefix = voices.find((v) => v.lang.toLowerCase().startsWith(lang));
    if (exact) utter.voice = exact;
    else if (prefix) utter.voice = prefix;

    utter.onstart = () => callbacks?.onStart?.();
    utter.onend = () => callbacks?.onEnd?.();
    utter.onerror = () => callbacks?.onEnd?.();

    window.speechSynthesis.speak(utter);
  } catch {
    callbacks?.onEnd?.();
  }
}

export function stopSpeaking(): void {
  if (isSpeechSynthesisSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export interface RecognitionHandle {
  stop: () => void;
  abort: () => void;
}

function friendlyRecognitionError(code: string | undefined): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission denied. Please allow microphone access in your browser settings, or type your command below.';
    case 'no-speech':
      return 'No speech detected. Tap the microphone and speak clearly when ready, or type your question below.';
    case 'audio-capture':
      return 'No microphone detected on this device. Please connect a mic or type your command below.';
    case 'network':
      return 'Voice recognition network error. Check internet connection or use text input below.';
    case 'aborted':
      return '';
    default:
      return `Could not capture voice (${code ?? 'unavailable'}). You can type your command below.`;
  }
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((ev: {
    resultIndex: number;
    results: ArrayLike<{ isFinal: boolean; [index: number]: { transcript: string } }>;
  }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export function startListening(
  lang: LanguageCode,
  onFinalResult: (transcript: string) => void,
  onError: (message: string) => void,
  onEnd: () => void,
  onInterimResult?: (transcript: string) => void
): RecognitionHandle | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };

  const Rec = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Rec) {
    onError('Voice input is not supported in this browser. Try Chrome/Edge on Android or desktop, or type your question below.');
    onEnd();
    return null;
  }

  // Always stop TTS before opening microphone so assistant never hears itself
  stopSpeaking();

  const recognition = new Rec();
  recognition.lang = LANG_BCP47[lang];
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;

  let dispatchedFinal = false;

  recognition.onresult = (ev) => {
    let interim = '';
    let finalText = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const res = ev.results[i];
      const text = res?.[0]?.transcript ?? '';
      if (res.isFinal) finalText += text;
      else interim += text;
    }
    if (interim && onInterimResult) onInterimResult(interim.trim());
    if (finalText.trim() && !dispatchedFinal) {
      dispatchedFinal = true;
      onFinalResult(finalText.trim());
    }
  };

  recognition.onerror = (ev) => {
    const msg = friendlyRecognitionError(ev.error);
    if (msg) onError(msg);
  };

  recognition.onend = () => onEnd();

  try {
    recognition.start();
  } catch (err) {
    onError(err instanceof Error ? err.message : 'Unable to start microphone.');
    onEnd();
    return null;
  }

  return {
    stop: () => {
      try { recognition.stop(); } catch { /* ignore */ }
    },
    abort: () => {
      try { recognition.abort(); } catch { /* ignore */ }
    },
  };
}
