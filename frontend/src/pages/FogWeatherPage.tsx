import React, { useEffect, useState } from 'react';
import {
  CloudFog,
  Thermometer,
  Droplets,
  Wind,
  Eye,
  Clock,
  FlaskConical,
  Info,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useAppStore } from '../store/useAppStore';
import { api } from '../lib/api';
import { formatVisibility } from '../lib/geo';
import { ProvenanceBadge, RiskPill } from '../components/layout/DataBadge';
import { Button, Panel, StatCard } from '../components/ui/Primitives';
import type { DepartureWindow } from '../types/domain';

export const FogWeatherPage: React.FC = () => {
  const {
    evaluatedRoutes,
    selectedRouteId,
    simulateFog,
    setSimulateFog,
    loadRoutes,
    loadingRoutes,
  } = useAppStore();

  const selectedRoute = evaluatedRoutes.find((r) => r.id === selectedRouteId) ?? evaluatedRoutes[0];
  const [windows, setWindows] = useState<DepartureWindow[]>([]);
  const [advisorNote, setAdvisorNote] = useState<string>('');
  const [loadingAdvisor, setLoadingAdvisor] = useState(false);

  const weatherPoints = selectedRoute?.weatherPoints ?? [];

  const avgTemp = weatherPoints.filter((w) => w.temperatureC !== null).length
    ? (
        weatherPoints.reduce((s, w) => s + (w.temperatureC ?? 0), 0) /
        weatherPoints.filter((w) => w.temperatureC !== null).length
      ).toFixed(1)
    : '—';

  const avgRh = weatherPoints.filter((w) => w.humidityPct !== null).length
    ? Math.round(
        weatherPoints.reduce((s, w) => s + (w.humidityPct ?? 0), 0) /
          weatherPoints.filter((w) => w.humidityPct !== null).length
      )
    : '—';

  const avgWind = weatherPoints.filter((w) => w.windSpeedKmh !== null).length
    ? (
        weatherPoints.reduce((s, w) => s + (w.windSpeedKmh ?? 0), 0) /
        weatherPoints.filter((w) => w.windSpeedKmh !== null).length
      ).toFixed(1)
    : '—';

  const loadDepartureWindows = async () => {
    if (!selectedRoute || selectedRoute.weatherPoints.length === 0) return;
    setLoadingAdvisor(true);
    try {
      const res = await api.departureAdvisor(
        selectedRoute.weatherPoints.slice(0, 5).map((p) => ({ lat: p.lat, lng: p.lng, label: p.label })),
        selectedRoute.durationMin,
        simulateFog
      );
      setWindows(res.windows);
      setAdvisorNote(res.note);
    } catch {
      setWindows([]);
    } finally {
      setLoadingAdvisor(false);
    }
  };

  useEffect(() => {
    void loadDepartureWindows();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRoute?.id, simulateFog]);

  const segmentChartData = weatherPoints.map((w, i) => ({
    name: w.label || `Pt ${i + 1}`,
    fogRisk: w.fogRiskScore,
    humidity: w.humidityPct ?? 0,
    visKm: w.visibilityMeters !== null ? Math.round((w.visibilityMeters / 1000) * 10) / 10 : null,
  }));

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <CloudFog className="h-6 w-6 text-cyan-400" />
            Fog &amp; Weather Intelligence
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Route corridor meteorological analysis{selectedRoute ? ` for ${selectedRoute.name}` : ''}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={simulateFog ? 'danger' : 'secondary'}
            size="sm"
            onClick={() => {
              const next = !simulateFog;
              setSimulateFog(next);
              void loadRoutes({ simulateFog: next });
            }}
          >
            <FlaskConical className="h-4 w-4" />
            {simulateFog ? 'Switch to Live Weather' : 'Preview Winter Fog Sim'}
          </Button>
          <Button size="sm" variant="secondary" loading={loadingRoutes} onClick={() => void loadRoutes()}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard
          label="Min Visibility"
          value={formatVisibility(selectedRoute?.minVisibilityMeters ?? null)}
          sub={selectedRoute?.provenance.replace(/_/g, ' ') ?? 'Unavailable'}
          icon={<Eye className="h-5 w-5" />}
          accent={
            (selectedRoute?.minVisibilityMeters ?? 9999) <= 500
              ? 'red'
              : (selectedRoute?.minVisibilityMeters ?? 9999) <= 1500
                ? 'orange'
                : 'cyan'
          }
        />
        <StatCard
          label="Avg Temperature"
          value={avgTemp === '—' ? '—' : `${avgTemp}°C`}
          sub="Across sampled route points"
          icon={<Thermometer className="h-5 w-5" />}
          accent="amber"
        />
        <StatCard
          label="Avg Humidity"
          value={avgRh === '—' ? '—' : `${avgRh}%`}
          sub="Condensation risk ≥85%"
          icon={<Droplets className="h-5 w-5" />}
          accent="cyan"
        />
        <StatCard
          label="Avg Wind Speed"
          value={avgWind === '—' ? '—' : `${avgWind} km/h`}
          sub="Light wind (<10) traps fog"
          icon={<Wind className="h-5 w-5" />}
          accent="emerald"
        />
      </div>

      {/* Real Data Chart */}
      <Panel className="p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white">Segment-by-Segment Fog Risk Profile</h2>
            <p className="text-xs text-slate-400">
              Calculated from actual route weather query points (not decorative data).
            </p>
          </div>
          {selectedRoute && <ProvenanceBadge provenance={selectedRoute.provenance} />}
        </div>

        {segmentChartData.length > 0 ? (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                key={`${selectedRoute?.id ?? 'none'}-${selectedRoute?.provenance ?? 'none'}-${simulateFog}`}
                data={segmentChartData}
                margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="fogGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#22d3ee" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2d4a" />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0c1628',
                    border: '1px solid #243658',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="fogRisk"
                  name="Fog Risk Score"
                  stroke="#22d3ee"
                  strokeWidth={2.5}
                  fill="url(#fogGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="py-12 text-center text-xs text-slate-400">
            Select a route on Navigation to inspect its weather profile.
          </div>
        )}
      </Panel>

      {/* Smart Departure Advisor */}
      <Panel className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Clock className="h-5 w-5 text-emerald-400" />
              Smart Departure Window Advisor
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Compares expected fog risk across departure windows for a{' '}
              {selectedRoute ? `${selectedRoute.durationMin} min` : 'scheduled'} trip.
            </p>
          </div>
          <Button size="sm" variant="secondary" loading={loadingAdvisor} onClick={() => void loadDepartureWindows()}>
            Recalculate Windows
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {windows.map((win) => (
            <div
              key={win.offsetHours}
              className={`rounded-2xl border p-4 space-y-2 ${
                win.recommended
                  ? 'border-emerald-500/60 bg-emerald-950/25'
                  : 'border-[#1e2d4a] bg-[#0a1324]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">{win.label}</span>
                {win.recommended && (
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 border border-emerald-500/40">
                    BEST WINDOW
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400">
                Depart {new Date(win.departureTimeIso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} →
                Arrive {new Date(win.estimatedArrivalIso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
              </div>
              <div className="flex items-center justify-between">
                <RiskPill level={win.fogRiskLevel} score={win.avgFogRiskScore} />
                <span className="text-xs font-mono text-cyan-300">
                  Min {formatVisibility(win.minVisibilityMeters)}
                </span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-300">{win.summary}</p>
            </div>
          ))}
        </div>

        {advisorNote && (
          <div className="flex items-start gap-2 rounded-xl border border-[#243658] bg-[#0a1222] p-3 text-[11px] text-slate-400">
            <Info className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
            <span>
              {advisorNote} For official India Meteorological Department (IMD) warnings, check{' '}
              <a
                href="https://mausam.imd.gov.in"
                target="_blank"
                rel="noreferrer"
                className="text-cyan-300 underline"
              >
                mausam.imd.gov.in
              </a>
              .
            </span>
          </div>
        )}
      </Panel>

      {/* Transparent Calculation Breakdown Table */}
      <Panel className="p-5 space-y-3 overflow-x-auto">
        <h2 className="text-sm font-bold text-white">Transparent Fog-Risk Calculation Breakdown</h2>
        <table className="w-full min-w-[680px] text-left text-xs">
          <thead>
            <tr className="border-b border-[#1e2d4a] text-[10px] uppercase tracking-wider text-slate-400">
              <th className="py-2 pr-3">Corridor Point</th>
              <th className="py-2 pr-3">Visibility</th>
              <th className="py-2 pr-3">Temp / Dew</th>
              <th className="py-2 pr-3">RH / Wind</th>
              <th className="py-2 pr-3">Score &amp; Tier</th>
              <th className="py-2 pr-3">Provenance</th>
              <th className="py-2">Factors</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#152038]">
            {weatherPoints.map((wp, idx) => (
              <tr key={idx} className="text-slate-300">
                <td className="py-2.5 pr-3 font-medium text-white">
                  {wp.label || `Point ${idx + 1}`}
                  <div className="text-[10px] font-mono text-slate-500">
                    {wp.lat.toFixed(3)}, {wp.lng.toFixed(3)}
                  </div>
                </td>
                <td className="py-2.5 pr-3 font-mono">{formatVisibility(wp.visibilityMeters)}</td>
                <td className="py-2.5 pr-3 font-mono">
                  {wp.temperatureC ?? '—'}°C / {wp.dewPointC ?? '—'}°C
                </td>
                <td className="py-2.5 pr-3 font-mono">
                  {wp.humidityPct ?? '—'}% / {wp.windSpeedKmh ?? '—'} km/h
                </td>
                <td className="py-2.5 pr-3">
                  <RiskPill level={wp.fogRiskLevel} score={wp.fogRiskScore} />
                </td>
                <td className="py-2.5 pr-3">
                  <ProvenanceBadge provenance={wp.provenance} compact />
                </td>
                <td className="py-2.5 text-[10px] text-slate-400">
                  {wp.calculationBreakdown.map((b) => `${b.factor}(+${b.contribution})`).join(', ')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
};
