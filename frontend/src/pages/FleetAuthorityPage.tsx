import React, { useEffect, useState } from 'react';
import { BarChart3, AlertTriangle, MapPin, ShieldCheck, Route } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { api } from '../lib/api';
import { Panel, StatCard } from '../components/ui/Primitives';
import { StorageBadge } from '../components/layout/DataBadge';

type SummaryData = Awaited<ReturnType<typeof api.analyticsSummary>>;

export const FleetAuthorityPage: React.FC = () => {
  const [data, setData] = useState<SummaryData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api
      .analyticsSummary()
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load analytics.'));
  }, []);

  if (error) {
    return (
      <div className="p-6">
        <Panel className="p-6 text-sm text-red-300">{error}</Panel>
      </div>
    );
  }

  if (!data) {
    return <div className="p-6 text-sm text-slate-400">Loading road authority analytics…</div>;
  }

  const categoryChart = Object.entries(data.byCategory).map(([name, count]) => ({
    name: name.replace(/_/g, ' '),
    count,
  }));

  const highwayChart = data.byHighway.map((h) => ({
    highway: h.highway,
    reports: h.count,
    avgSeverity: h.avgSeverity,
  }));

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <BarChart3 className="h-6 w-6 text-cyan-400" />
            Fleet &amp; Road Authority Intelligence Dashboard
          </h1>
          <p className="mt-1 text-xs text-slate-400">{data.dataNotice}</p>
        </div>
        <StorageBadge mode={data.storageMode} />
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard
          label="Total Hazard Records"
          value={data.totalHazards}
          sub={`${data.userReportCount} user · ${data.demoSeedCount} demo seed`}
          icon={<AlertTriangle className="h-5 w-5" />}
          accent="amber"
        />
        <StatCard
          label="Verified / Confirmed"
          value={(data.byStatus.VERIFIED ?? 0) + (data.byStatus.COMMUNITY_CONFIRMED ?? 0)}
          sub="Eligible for rerouting triggers"
          icon={<ShieldCheck className="h-5 w-5" />}
          accent="emerald"
        />
        <StatCard
          label="Recorded Journeys"
          value={data.journeyStats.totalRecorded}
          sub={`Avg fog risk: ${data.journeyStats.avgFogRiskScore}/100`}
          icon={<Route className="h-5 w-5" />}
          accent="cyan"
        />
        <StatCard
          label="Hotspot Cells"
          value={data.repeatedHotspots.length}
          sub="0.1° (~11 km) spatial clusters"
          icon={<MapPin className="h-5 w-5" />}
          accent="orange"
        />
      </div>

      {/* Real Database Charts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-white">Hazards by Category (Stored DB Records)</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryChart} margin={{ top: 10, right: 12, left: -16, bottom: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2d4a" />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} angle={-22} textAnchor="end" interval={0} />
                <YAxis allowDecimals={false} stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0c1628', border: '1px solid #243658', borderRadius: 12, fontSize: 12 }}
                />
                <Bar dataKey="count" fill="#22d3ee" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-white">Reports by Highway Corridor</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={highwayChart} margin={{ top: 10, right: 12, left: -16, bottom: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2d4a" />
                <XAxis dataKey="highway" stroke="#94a3b8" fontSize={11} />
                <YAxis allowDecimals={false} stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0c1628', border: '1px solid #243658', borderRadius: 12, fontSize: 12 }}
                />
                <Bar dataKey="reports" name="Reports" fill="#f59e0b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Repeated Hazard Hotspot Clusters (Heatmap summary table) */}
      <Panel className="p-5 space-y-3 overflow-x-auto">
        <h2 className="text-sm font-bold text-white">Repeated Hazard Hotspot Clusters (Community Heatmap Grid)</h2>
        <table className="w-full min-w-[540px] text-left text-xs">
          <thead>
            <tr className="border-b border-[#1e2d4a] text-[10px] uppercase text-slate-400">
              <th className="py-2 pr-3">Grid Cell Center</th>
              <th className="py-2 pr-3">Report Count</th>
              <th className="py-2 pr-3">Categories</th>
              <th className="py-2">Avg Credibility</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#152038]">
            {data.repeatedHotspots.map((cell) => (
              <tr key={`${cell.lat}-${cell.lng}`} className="text-slate-300">
                <td className="py-2.5 pr-3 font-mono text-cyan-300">
                  {cell.lat.toFixed(1)}, {cell.lng.toFixed(1)}
                </td>
                <td className="py-2.5 pr-3 font-bold text-white">{cell.count}</td>
                <td className="py-2.5 pr-3">{cell.categories.join(', ')}</td>
                <td className="py-2.5 font-mono">{cell.avgConfidence}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
};
