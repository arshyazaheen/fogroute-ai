import React, { useState } from 'react';
import { Mic, MicOff, Volume2, VolumeX, Send, Globe, Square, CheckCircle2, Loader2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useVoiceAssistant } from '../lib/useVoiceAssistant';
import { Button, Panel } from '../components/ui/Primitives';
import type { LanguageCode } from '../types/domain';

const SAMPLE_PROMPTS: Record<LanguageCode, string[]> = {
  en: [
    'Start navigation to Hyderabad',
    'Find the nearest petrol station',
    'Is there fog ahead?',
    'What is the visibility on this route?',
    'Are there any road hazards ahead?',
    'Find a safe stopping place',
    'Which route is safer?',
    'Reroute me',
    'How long until I reach my destination?',
    'Read the next navigation instruction',
  ],
  hi: [
    'हैदराबाद का रास्ता बताओ',
    'पास का पेट्रोल पंप',
    'आगे कोहरा है?',
    'दृश्यता कितनी है?',
    'क्या आगे कोई सड़क खतरा है?',
    'सुरक्षित रुकने की जगह',
    'कौन सा रास्ता सुरक्षित है?',
    'नया रास्ता बताओ',
    'पहुँचने में कितना समय लगेगा?',
    'अगला मोड़ बताओ',
  ],
  te: [
    'హైదరాబాద్‌కు నావిగేట్ చేయి',
    'దగ్గరి పెట్రోల్ బంక్',
    'ముందు పొగమంచు ఉందా?',
    'దృశ్యమానత ఎంత ఉంది?',
    'ముందు ఏవైనా రహదారి ప్రమాదాలు ఉన్నాయా?',
    'సురక్షితంగా ఆగే చోటు',
    'ఏ మార్గం తక్కువ ప్రమాదం?',
    'మార్గాన్ని మార్చు',
    'చేరుకోవడానికి ఎంత సమయం పడుతుంది?',
    'తదుపరి సూచన చదువు',
  ],
};

export const VoiceAssistantPage: React.FC = () => {
  const { language, setLanguage } = useAppStore();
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
  const [input, setInput] = useState('');

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2.5">
            <Mic className="h-6 w-6 text-cyan-400" />
            Hands-Free Voice Assistant
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Reliable press-to-talk assistant that actually controls navigation, routes, stops &amp; safety alerts (EN / HI / TE).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-[#243658] bg-[#0d1628] px-2.5 py-1.5 text-xs text-slate-100">
            <Globe className="h-3.5 w-3.5 text-cyan-400" />
            <select
              aria-label="Language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="bg-transparent text-slate-100 focus:outline-none"
            >
              <option value="en" className="bg-[#0d1628]">English (IN)</option>
              <option value="hi" className="bg-[#0d1628]">हिन्दी (Hindi)</option>
              <option value="te" className="bg-[#0d1628]">తెలుగు (Telugu)</option>
            </select>
          </div>
          <Button size="sm" variant="secondary" onClick={toggleAutoSpeak}>
            {autoSpeak ? <Volume2 className="h-4 w-4 text-emerald-400" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
            {autoSpeak ? 'Audio ON' : 'Muted'}
          </Button>
        </div>
      </div>

      {/* Big Animated Press-to-Talk Mic */}
      <Panel className="p-6 text-center space-y-3">
        <div className="flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={toggleListening}
            className={`flex h-24 w-24 items-center justify-center rounded-full border-4 transition-all cursor-pointer shadow-2xl ${
              status === 'listening'
                ? 'border-red-400 bg-red-600/30 text-red-100 pulse-severe scale-105'
                : status === 'processing'
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-cyan-400/70 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30'
            }`}
            aria-label="Toggle voice input"
          >
            {status === 'listening' ? (
              <MicOff className="h-10 w-10" />
            ) : status === 'processing' ? (
              <Loader2 className="h-10 w-10 animate-spin" />
            ) : (
              <Mic className="h-10 w-10" />
            )}
          </button>

          {status === 'speaking' && (
            <Button variant="danger" size="sm" onClick={interruptSpeech}>
              <Square className="h-3.5 w-3.5 fill-current" /> Stop Speaking
            </Button>
          )}
        </div>

        <div className="text-sm font-semibold">
          {status === 'listening'
            ? 'Listening… speak now'
            : status === 'processing'
              ? 'Processing your request…'
              : status === 'speaking'
                ? 'Speaking response…'
                : 'Tap Microphone to Speak'}
        </div>

        {interimTranscript && (
          <div className="text-xs italic text-cyan-400">“{interimTranscript}…”</div>
        )}

        {lastError && (
          <div className="mx-auto max-w-md rounded-xl border border-amber-500/40 bg-amber-950/35 px-3 py-2 text-xs text-amber-200">
            {lastError}
          </div>
        )}

        {!isSupported && (
          <div className="text-[11px] text-amber-300">
            SpeechRecognition API is not supported in this browser — use text input or command buttons below.
          </div>
        )}

        <div className="flex flex-wrap justify-center gap-2 pt-2">
          {SAMPLE_PROMPTS[language].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => void sendQuery(p)}
              className="rounded-full border border-[#243658] bg-[#101c33] px-3 py-1.5 text-xs text-slate-200 hover:border-cyan-400 cursor-pointer"
            >
              {p}
            </button>
          ))}
        </div>
      </Panel>

      {/* Conversation Feed */}
      <Panel className="p-4 space-y-3">
        <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'ml-8 bg-cyan-500/20 text-cyan-100 border border-cyan-500/30'
                  : 'mr-8 bg-[#0a1324] text-slate-200 border border-[#1e2d4a]'
              }`}
            >
              <div>{m.text}</div>
              {m.actionNote && (
                <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{m.actionNote}</span>
                </div>
              )}
              {m.mode && (
                <div className="mt-1 text-[9px] uppercase tracking-wider text-slate-500">
                  {m.mode === 'GEMINI_AI' ? 'Gemini AI' : 'Deterministic Voice Engine'}
                </div>
              )}
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendQuery(input);
            setInput('');
          }}
          className="flex items-center gap-2 pt-2 border-t border-[#1d2d4a]"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type a voice command or safety question…"
            className="flex-1 rounded-xl border border-[#243658] bg-[#0a1222] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
          />
          <Button type="submit" loading={status === 'processing'}>
            <Send className="h-4 w-4" /> Ask
          </Button>
        </form>
      </Panel>
    </div>
  );
};
