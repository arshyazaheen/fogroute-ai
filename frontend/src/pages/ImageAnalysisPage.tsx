import React, { useState } from 'react';
import { Camera, Sparkles, AlertCircle, Upload } from 'lucide-react';
import { api } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import { Button, Panel, RiskMeter } from '../components/ui/Primitives';
import type { ImageAnalysisResult } from '../types/domain';

export const ImageAnalysisPage: React.FC = () => {
  const { health, pushToast } = useAppStore();
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [userHint, setUserHint] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<ImageAnalysisResult | null>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMimeType(file.type || 'image/jpeg');
    setResult(null);
    const reader = new FileReader();
    reader.onload = () => setImageBase64(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async () => {
    if (!imageBase64) return;
    setAnalyzing(true);
    try {
      const res = await api.analyzeImage(imageBase64, mimeType, userHint || undefined);
      setResult(res.analysis);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Image analysis failed.', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
          <Camera className="h-6 w-6 text-cyan-400" />
          AI Road Image Analysis
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Upload an authorized road photograph to detect potholes, flooding, obstructions, damaged surfaces, or low visibility.
        </p>
      </div>

      {/* Explicit Provenance Notice */}
      <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/30 p-3.5 text-xs text-cyan-100 flex items-start gap-2.5">
        <AlertCircle className="h-4 w-4 text-cyan-300 shrink-0 mt-0.5" />
        <span>
          <strong>Static Photo Analysis Only</strong> — This module analyzes uploaded photographs,{' '}
          <strong>NOT live CCTV road monitoring</strong>. Backend mode:{' '}
          <strong>
            {health?.integrations.ai.geminiConfigured
              ? 'Gemini Multimodal Vision Active'
              : 'Heuristic Pre-Screening Fallback (configure GEMINI_API_KEY for real vision detection)'}
          </strong>
          .
        </span>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Panel className="p-5 space-y-4">
          <label className="flex h-56 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#2c4470] bg-[#0a1324] text-center hover:border-cyan-400 overflow-hidden">
            {imageBase64 ? (
              <img src={imageBase64} alt="Uploaded road" className="h-full w-full object-cover" />
            ) : (
              <div className="p-4 space-y-2">
                <Upload className="mx-auto h-8 w-8 text-cyan-400" />
                <div className="text-sm font-semibold text-white">Upload Road Photo</div>
                <div className="text-[11px] text-slate-400">JPEG, PNG, or WebP (max 8 MB)</div>
              </div>
            )}
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFile} className="hidden" />
          </label>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Optional context note</label>
            <input
              value={userHint}
              onChange={(e) => setUserHint(e.target.value)}
              placeholder="e.g., deep pothole near toll plaza in fog"
              className="w-full rounded-xl border border-[#243658] bg-[#0a1222] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <Button onClick={() => void handleAnalyze()} loading={analyzing} disabled={!imageBase64} className="w-full">
            <Sparkles className="h-4 w-4" /> Analyze Road Photograph
          </Button>
        </Panel>

        <Panel className="p-5 space-y-4">
          <h2 className="text-sm font-bold text-white">Analysis Output</h2>
          {!result ? (
            <div className="flex h-64 items-center justify-center text-xs text-slate-400 text-center px-6">
              Upload a photograph and click Analyze to inspect visible road hazards and visibility cues.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Detected Category</div>
                  <div className="text-xl font-extrabold text-cyan-300">
                    {result.detectedCategory.replace(/_/g, ' ')}
                  </div>
                </div>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                    result.analysisMode === 'GEMINI_VISION'
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {result.analysisMode === 'GEMINI_VISION' ? 'Gemini Vision' : 'Heuristic Fallback'}
                </span>
              </div>

              <RiskMeter score={result.confidenceScore} label="Confidence Score" />

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-[#0a1324] border border-[#1e2d4a] p-3">
                  <div className="text-[10px] text-slate-400">Severity Estimate</div>
                  <div className="mt-0.5 font-bold text-white">{result.severityEstimate} / 5</div>
                </div>
                <div className="rounded-xl bg-[#0a1324] border border-[#1e2d4a] p-3">
                  <div className="text-[10px] text-slate-400">Visibility</div>
                  <div className="mt-0.5 font-bold text-white">{result.visibilityAssessment.replace(/_/g, ' ')}</div>
                </div>
              </div>

              <div className="rounded-xl bg-[#0a1324] border border-[#1e2d4a] p-3 text-xs leading-relaxed text-slate-300">
                {result.explanation}
              </div>

              <div className="rounded-xl border border-amber-500/35 bg-amber-950/30 p-3 text-[11px] text-amber-200">
                {result.disclaimer}
              </div>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
};
