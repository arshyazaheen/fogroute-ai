import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Volume2, VolumeX, Square, Send, X, CheckCircle2, Loader2 } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { useVoiceAssistant } from '../../lib/useVoiceAssistant';
import type { LanguageCode } from '../../types/domain';

const QUICK_CHIPS: Record<LanguageCode, string[]> = {
  en: [
    'Is there fog ahead?',
    'Start navigation to Hyderabad',
    'Find the nearest petrol station',
    'Are there any road hazards ahead?',
    'Which route is safer?',
    'Reroute me',
    'How long until I reach?',
    'Read the next instruction',
  ],
  hi: [
    'आगे कोहरा है?',
    'हैदराबाद ले चलो',
    'पास का पेट्रोल पंप',
    'आगे कोई खतरा है?',
    'कौन सा रास्ता सुरक्षित है?',
    'नया रास्ता बताओ',
    'कितना समय लगेगा?',
    'अगला मोड़ बताओ',
  ],
  te: [
    'ముందు పొగమంచు ఉందా?',
    'హైదరాబాద్‌కు నావిగేట్ చేయి',
    'దగ్గరి పెట్రోల్ బంక్',
    'ముందు ప్రమాదాలు ఉన్నాయా?',
    'ఏ మార్గం తక్కువ ప్రమాదం?',
    'మార్గాన్ని మార్చు',
    'ఎంత సమయం పడుతుంది?',
    'తదుపరి సూచన చదువు',
  ],
};

export const VoiceAssistantSheet: React.FC = () => {
  const { language, setLanguage, theme, voiceSheetOpen, setVoiceSheetOpen } = useAppStore();
  const {
    messages,
    status,
    interimTranscript,
    lastError,
    autoSpeak,
    isSupported,
    sendQuery,
    toggleListening,
    interruptSpeech,
    toggleAutoSpeak,
  } = useVoiceAssistant();
  const [textInput, setTextInput] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, interimTranscript, voiceSheetOpen]);

  if (!voiceSheetOpen) return null;

  const isLight = theme === 'light';
  const shellCls = isLight
    ? 'bg-white/97 text-slate-900 border-slate-200 shadow-2xl'
    : 'bg-[#0b1324]/97 text-slate-100 border-[#243658] shadow-2xl';
  const subText = isLight ? 'text-slate-600' : 'text-slate-400';

  const statusLabel =
    status === 'listening'
      ? language === 'hi' ? 'सुन रहा हूँ… बोलें' : language === 'te' ? 'వింటున్నాను… మాట్లాడండి' : 'Listening… speak now'
      : status === 'processing'
        ? language === 'hi' ? 'समझ रहा हूँ…' : language === 'te' ? 'ప్రాసెస్ అవుతోంది…' : 'Checking route & weather…'
        : status === 'speaking'
          ? language === 'hi' ? 'बोल रहा हूँ… रोकने के लिए टैप करें' : language === 'te' ? 'మాట్లాడుతున్నాను… ఆపడానికి నొక్కండి' : 'Speaking… tap to interrupt'
          : language === 'hi' ? 'बोलने के लिए माइक टैप करें' : language === 'te' ? 'మాట్లాడటానికి మైక్ నొక్కండి' : 'Press to talk (hands-free)';

  return (
    <div
      className={`fixed inset-x-2 bottom-2 sm:inset-x-auto sm:right-4 sm:bottom-4 z-50 sm:w-[400px] max-h-[82vh] flex flex-col rounded-3xl border backdrop-blur-xl overflow-hidden ${shellCls}`}
      role="dialog"
      aria-label="FogRoute Voice Assistant"
    >
      {/* Header */}
      <div className={`flex items-center justify-between px-4 py-3 border-b ${isLight ? 'border-slate-200' : 'border-[#1d2d4a]'}`}>
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-cyan-500/20 text-cyan-500">
            <Mic className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-bold leading-tight">FogRoute Voice</div>
            <div className={`text-[10px] ${subText}`}>Press-to-talk · EN / हिं / తె</div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <select
            aria-label="Voice Language"
            value={language}
            onChange={(e) => setLanguage(e.target.value as LanguageCode)}
            className={`rounded-lg border px-2 py-1 text-xs font-semibold focus:outline-none ${
              isLight ? 'border-slate-300 bg-slate-50 text-slate-800' : 'border-[#243658] bg-[#0f1a30] text-slate-100'
            }`}
          >
            <option value="en">EN</option>
            <option value="hi">हिं</option>
            <option value="te">తె</option>
          </select>
          <button
            type="button"
            onClick={toggleAutoSpeak}
            aria-label={autoSpeak ? 'Mute voice replies' : 'Enable voice replies'}
            className={`rounded-lg p-1.5 cursor-pointer ${isLight ? 'hover:bg-slate-100' : 'hover:bg-white/10'}`}
          >
            {autoSpeak ? <Volume2 className="h-4 w-4 text-emerald-500" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
          </button>
          <button
            type="button"
            onClick={() => { interruptSpeech(); setVoiceSheetOpen(false); }}
            aria-label="Close voice assistant"
            className={`rounded-lg p-1.5 cursor-pointer ${isLight ? 'hover:bg-slate-100' : 'hover:bg-white/10'}`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5 max-h-56">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-2xl px-3.5 py-2.5 text-sm leading-snug ${
              m.role === 'user'
                ? 'ml-8 bg-cyan-500 text-slate-950 font-medium'
                : isLight
                  ? 'mr-6 bg-slate-100 text-slate-900 border border-slate-200'
                  : 'mr-6 bg-[#111c33] text-slate-100 border border-[#223456]'
            }`}
          >
            <div>{m.text}</div>
            {m.actionNote && (
              <div className={`mt-1.5 flex items-center gap-1 text-[11px] font-semibold ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{m.actionNote}</span>
              </div>
            )}
          </div>
        ))}
        {interimTranscript && (
          <div className="ml-8 rounded-2xl border border-dashed border-cyan-400/60 bg-cyan-500/10 px-3.5 py-2 text-xs italic text-cyan-500">
            “{interimTranscript}…”
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Error Notice */}
      {lastError && (
        <div className="mx-4 mb-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] leading-snug text-amber-500">
          {lastError}
        </div>
      )}

      {/* Animated Press-to-Talk Mic Area */}
      <div className="flex flex-col items-center gap-2 px-4 py-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleListening}
            aria-label={status === 'listening' ? 'Stop listening' : 'Tap to speak'}
            className={`flex h-16 w-16 items-center justify-center rounded-full border-4 transition-all shadow-xl cursor-pointer ${
              status === 'listening'
                ? 'border-red-400 bg-red-500 text-white pulse-severe scale-105'
                : status === 'processing'
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-400'
                  : 'border-cyan-400 bg-cyan-500 text-slate-950 hover:bg-cyan-400'
            }`}
          >
            {status === 'listening' ? (
              <MicOff className="h-7 w-7" />
            ) : status === 'processing' ? (
              <Loader2 className="h-7 w-7 animate-spin" />
            ) : (
              <Mic className="h-7 w-7" />
            )}
          </button>

          {status === 'speaking' && (
            <button
              type="button"
              onClick={interruptSpeech}
              className="flex items-center gap-1.5 rounded-full border border-red-400/60 bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-400 cursor-pointer hover:bg-red-500/25"
            >
              <Square className="h-3.5 w-3.5 fill-current" /> Stop Audio
            </button>
          )}
        </div>
        <div className={`text-xs font-medium ${subText}`}>{statusLabel}</div>
        {!isSupported && (
          <div className="text-[10px] text-amber-500 text-center">
            Browser speech recognition unavailable — type commands below.
          </div>
        )}
      </div>

      {/* Quick Voice Command Chips */}
      <div className="flex gap-1.5 overflow-x-auto px-4 pb-2.5 no-scrollbar">
        {QUICK_CHIPS[language].map((chip) => (
          <button
            type="button"
            key={chip}
            onClick={() => void sendQuery(chip)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
              isLight
                ? 'border-slate-300 bg-slate-50 text-slate-700 hover:border-cyan-500'
                : 'border-[#253a60] bg-[#101c33] text-slate-200 hover:border-cyan-400'
            }`}
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Text Input Fallback */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendQuery(textInput);
          setTextInput('');
        }}
        className={`flex items-center gap-2 border-t px-3 py-2.5 ${isLight ? 'border-slate-200 bg-slate-50' : 'border-[#1d2d4a] bg-[#080f1d]'}`}
      >
        <input
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          placeholder={language === 'hi' ? 'यहाँ लिखकर पूछें…' : language === 'te' ? 'ఇక్కడ టైప్ చేయండి…' : 'Type a command instead…'}
          className={`flex-1 rounded-full border px-4 py-2 text-sm focus:outline-none ${
            isLight
              ? 'border-slate-300 bg-white text-slate-900 focus:border-cyan-500'
              : 'border-[#243658] bg-[#0f1a30] text-white focus:border-cyan-400'
          }`}
        />
        <button
          type="submit"
          aria-label="Send command"
          disabled={!textInput.trim() || status === 'processing'}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cyan-500 text-slate-950 disabled:opacity-40 cursor-pointer"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
};
