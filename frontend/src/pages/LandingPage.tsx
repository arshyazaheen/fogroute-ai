import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CloudFog,
  Navigation,
  ShieldCheck,
  AlertTriangle,
  Mic,
  Accessibility,
  ArrowRight,
  MapPin,
  Database,
  CheckCircle2,
  FlaskConical,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { Button, Panel } from '../components/ui/Primitives';
import { ProvenanceBadge, StorageBadge } from '../components/layout/DataBadge';

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { health, setSimulateFog, loadRoutes, storageMode } = useAppStore();

  const launchDemo = (withFog: boolean) => {
    setSimulateFog(withFog);
    void loadRoutes({ simulateFog: withFog });
    navigate('/navigate');
  };

  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_top,#0f2342_0%,#070c16_58%)] px-4 py-8 sm:px-8 lg:px-12">
      <div className="mx-auto max-w-6xl space-y-12">
        {/* Hero */}
        <section className="grid gap-8 lg:grid-cols-12 lg:items-center pt-4">
          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/40 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-300">
                <CloudFog className="h-3.5 w-3.5" /> Real-World Indian Highway Safety
              </span>
              <StorageBadge mode={storageMode} />
            </div>

            <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[54px] leading-[1.08]">
              Drive Safer Through{' '}
              <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-emerald-300 bg-clip-text text-transparent">
                Fog &amp; Low Visibility
              </span>
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-slate-300">
              FogRoute AI combines real OpenStreetMap roads, OSRM highway routing, Open-Meteo
              atmospheric visibility forecasts, AWS-backed hazard credibility intelligence, and
              regional voice assistance (English · हिन्दी · తెలుగు) built for Indian drivers.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button size="lg" onClick={() => launchDemo(false)}>
                <Navigation className="h-5 w-5" />
                Open Live Navigation
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button size="lg" variant="secondary" onClick={() => launchDemo(true)}>
                <FlaskConical className="h-5 w-5 text-fuchsia-300" />
                Try Winter Fog Demo
              </Button>
              <Button size="lg" variant="ghost" onClick={() => navigate('/easy-mode')}>
                <Accessibility className="h-5 w-5 text-emerald-300" />
                Easy Mode
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 text-[11px] text-slate-400">
              <span className="font-semibold text-slate-300">Provenance clarity:</span>
              <ProvenanceBadge provenance="OBSERVED_VISIBILITY" compact />
              <ProvenanceBadge provenance="FORECAST_FOG_RISK" compact />
              <ProvenanceBadge provenance="ESTIMATED_FOG_RISK" compact />
              <ProvenanceBadge provenance="DEMO_SIMULATION" compact />
            </div>
          </div>

          {/* Demo Corridor Card */}
          <div className="lg:col-span-5">
            <Panel className="p-5 space-y-4 border-cyan-500/25 bg-[#0c162a]/90">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-widest text-cyan-400">
                    Initial Demonstration Journey
                  </div>
                  <div className="mt-1 text-xl font-bold text-white flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-cyan-400" />
                    Vijayawada → Hyderabad
                  </div>
                </div>
                <span className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-mono text-emerald-300">
                  NH 65
                </span>
              </div>

              <div className="space-y-2 text-xs text-slate-300">
                {[
                  'Compare 3 real highway routes (NH 65, Miryalguda SH 2, Khammam NH 365A)',
                  'Inspect real Open-Meteo weather & fog-risk segments per corridor',
                  'Toggle Demo Winter Fog to visualize dense atmospheric highway mist',
                  'Submit a GPS + photo pothole report saved to backend / AWS S3',
                  'Trigger dynamic re-evaluation — never reroutes on unverified reports alone',
                ].map((step, i) => (
                  <div key={i} className="flex items-start gap-2.5 rounded-xl bg-[#111e36]/80 px-3 py-2 border border-[#1d2e4c]">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-500/20 text-[10px] font-bold text-cyan-300">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </div>
                ))}
              </div>

              <Button className="w-full" variant="emerald" onClick={() => launchDemo(true)}>
                Launch Vijayawada → Hyderabad Walkthrough
              </Button>
            </Panel>
          </div>
        </section>

        {/* Feature Grid */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: <CloudFog className="h-5 w-5 text-cyan-400" />,
              title: 'Atmospheric Fog Visualization',
              desc: 'Multi-band MapLibre corridor mist & wind-drifting fog overlays driven strictly by visibility, dew-point spread, humidity, and wind.',
            },
            {
              icon: <ShieldCheck className="h-5 w-5 text-emerald-400" />,
              title: 'AI Hazard Credibility Engine',
              desc: 'Scores age decay, independent confirmations, GPS proximity, photo evidence, duplicate clusters, and spam bursts — never auto-verifying single reports.',
            },
            {
              icon: <AlertTriangle className="h-5 w-5 text-amber-400" />,
              title: 'Dynamic Risk Rerouting',
              desc: 'Re-evaluates active journeys when credible hazards arise and shows transparent ETA vs. risk tradeoffs before asking the driver to confirm.',
            },
            {
              icon: <Mic className="h-5 w-5 text-sky-400" />,
              title: 'EN / HI / TE Voice Assistant',
              desc: 'Hands-free Web Speech recognition & synthesis supporting English, Hindi, and Telugu queries about fog, hazards, and safe stopping locations.',
            },
            {
              icon: <Database className="h-5 w-5 text-indigo-400" />,
              title: 'AWS Serverless Backend',
              desc: 'Architected for AWS Lambda, API Gateway HTTP API, DynamoDB (with TTL & GSIs), private S3 presigned uploads, IAM least privilege, and CloudWatch.',
            },
            {
              icon: <CheckCircle2 className="h-5 w-5 text-teal-400" />,
              title: 'Strict Data Honesty',
              desc: 'No fake live traffic, no fake CCTV feeds, no invented weather readings. Every simulation or unavailable API is explicitly badged.',
            },
          ].map((feat) => (
            <Panel key={feat.title} className="p-5 hover:border-cyan-500/35 transition-colors">
              <div className="mb-3 inline-flex rounded-xl bg-[#13203b] p-2.5 border border-[#243658]">
                {feat.icon}
              </div>
              <h3 className="text-sm font-bold text-white">{feat.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{feat.desc}</p>
            </Panel>
          ))}
        </section>

        {/* Live System Status Strip */}
        <Panel className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4 text-slate-300">
            <span>
              <strong className="text-slate-100">Backend:</strong>{' '}
              {health ? <span className="text-emerald-300">Connected ({health.integrations.database.mode})</span> : <span className="text-amber-300">Checking / Offline</span>}
            </span>
            <span>
              <strong className="text-slate-100">Weather:</strong>{' '}
              {health?.integrations.weather.provider ?? 'Open-Meteo'}
            </span>
            <span>
              <strong className="text-slate-100">AI:</strong>{' '}
              {health?.integrations.ai.geminiConfigured ? 'Gemini Vision + Text' : 'Deterministic Fallback (add GEMINI_API_KEY)'}
            </span>
            <span>
              <strong className="text-slate-100">Storage:</strong>{' '}
              {health?.integrations.storage.mode === 's3' ? `Amazon S3 (${health.integrations.storage.bucket})` : 'Local Dev Upload Store'}
            </span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => navigate('/fleet')}>
            Authority Dashboard
          </Button>
        </Panel>
      </div>
    </div>
  );
};
