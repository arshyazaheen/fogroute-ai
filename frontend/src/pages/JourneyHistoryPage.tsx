import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { History, Download, Trash2, MapPin } from 'lucide-react';
import { api } from '../lib/api';
import { listOfflineRoutes, removeOfflineRoute, type CachedTripBundle } from '../lib/offlineCache';
import { useAppStore } from '../store/useAppStore';
import { formatDistance, formatDuration } from '../lib/geo';
import { Button, Panel } from '../components/ui/Primitives';
import { RiskPill } from '../components/layout/DataBadge';
import type { JourneyRecord } from '../types/domain';

export const JourneyHistoryPage: React.FC = () => {
  const { pushToast } = useAppStore();
  const navigate = useNavigate();
  const [journeys, setJourneys] = useState<JourneyRecord[]>([]);
  const [offlineBundles, setOfflineBundles] = useState<CachedTripBundle[]>([]);
  const [isGuest, setIsGuest] = useState(true);

  useEffect(() => {
    void api
      .listJourneys()
      .then((res) => {
        setJourneys(res.journeys);
        setIsGuest(res.isGuestPreview);
      })
      .catch(() => setJourneys([]));
    setOfflineBundles(listOfflineRoutes());
  }, []);

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
          <History className="h-6 w-6 text-cyan-400" />
          Journey Risk History &amp; Offline Cache
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          {isGuest
            ? 'Showing demo driver history — sign in to save your personal trip logs.'
            : 'Your recorded FogRoute AI trips synced from the backend database.'}
        </p>
      </div>

      {/* Stored Journey History */}
      <Panel className="p-5 space-y-3 overflow-x-auto">
        <h2 className="text-sm font-bold text-white">Recorded Journeys ({journeys.length})</h2>
        <table className="w-full min-w-[640px] text-left text-xs">
          <thead>
            <tr className="border-b border-[#1e2d4a] text-[10px] uppercase text-slate-400">
              <th className="py-2 pr-3">Corridor</th>
              <th className="py-2 pr-3">Route</th>
              <th className="py-2 pr-3">Distance / ETA</th>
              <th className="py-2 pr-3">Risk</th>
              <th className="py-2 pr-3">Vehicle</th>
              <th className="py-2">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#152038]">
            {journeys.map((j) => (
              <tr key={j.id} className="text-slate-300">
                <td className="py-3 pr-3 font-semibold text-white">
                  {j.originName} → {j.destinationName}
                  <div className="text-[10px] text-slate-500 font-mono">{j.id}</div>
                </td>
                <td className="py-3 pr-3">{j.selectedRouteName}</td>
                <td className="py-3 pr-3 font-mono">
                  {formatDistance(j.distanceKm)} · {formatDuration(j.durationMin)}
                </td>
                <td className="py-3 pr-3">
                  <RiskPill level={j.overallRiskLevel} score={j.overallRiskScore} />
                </td>
                <td className="py-3 pr-3">{j.vehicleType}</td>
                <td className="py-3 text-slate-400">{new Date(j.startedAt).toLocaleString('en-IN')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      {/* Offline Route Cache */}
      <Panel className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Download className="h-4 w-4 text-emerald-400" />
            Offline Cached Routes ({offlineBundles.length})
          </h2>
          <Button size="sm" variant="secondary" onClick={() => navigate('/navigate')}>
            Back to Map
          </Button>
        </div>

        {offlineBundles.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            Routes you search are automatically cached here for low-connectivity highway stretches.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {offlineBundles.map((b) => (
              <div
                key={b.key}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#1e2d4a] bg-[#0a1324] p-3 text-xs"
              >
                <div>
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-cyan-400" />
                    {b.originName} → {b.destinationName}
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-400">
                    {b.evaluatedRoutes.length} route option(s) · Cached {new Date(b.savedAt).toLocaleString('en-IN')}
                  </div>
                </div>
                <button
                  onClick={() => {
                    removeOfflineRoute(b.key);
                    setOfflineBundles(listOfflineRoutes());
                    pushToast('Removed cached route.', 'info');
                  }}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-red-950 hover:text-red-300 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
};
