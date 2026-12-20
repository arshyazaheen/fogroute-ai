import React from 'react';
import { PhoneCall, Hospital, Fuel, ParkingSquare, Shield, MapPin, Copy, RefreshCw } from 'lucide-react';
import { EMERGENCY_NUMBERS } from '../config/constants';
import { useAppStore } from '../store/useAppStore';
import { Button, Panel } from '../components/ui/Primitives';

export const EmergencyPage: React.FC = () => {
  const { userLocation, origin, locateUser, safeStops, stopsWarning, loadSafeStops, pushToast } = useAppStore();
  const activeCoords = userLocation ?? { lat: origin.lat, lng: origin.lng };

  const copySosLocation = () => {
    const msg = `SOS / Need road assistance. Location: https://www.google.com/maps?q=${activeCoords.lat.toFixed(5)},${activeCoords.lng.toFixed(5)} (${activeCoords.lat.toFixed(5)}, ${activeCoords.lng.toFixed(5)}) — Sent via FogRoute AI.`;
    void navigator.clipboard?.writeText(msg);
    pushToast('Emergency location text copied to clipboard!', 'success');
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <PhoneCall className="h-6 w-6 text-red-400" />
            Emergency Assistance &amp; Safe Stops
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Never stop on highway shoulders in dense fog. Move to verified fuel stations, parking bays, or rest plazas.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void locateUser()}>
          <MapPin className="h-4 w-4 text-cyan-400" /> Update GPS
        </Button>
      </div>

      {/* Large Accessible SOS Dial Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {EMERGENCY_NUMBERS.map((e) => (
          <a
            key={e.number}
            href={`tel:${e.number}`}
            className="flex flex-col justify-between rounded-2xl border-2 border-red-500/50 bg-red-950/45 p-5 hover:bg-red-900/55 transition-colors"
          >
            <div className="text-3xl font-extrabold tracking-tight text-white">{e.number}</div>
            <div className="mt-2">
              <div className="text-sm font-bold text-red-100">{e.label}</div>
              <div className="text-[11px] text-red-200/80">{e.detail}</div>
            </div>
          </a>
        ))}
      </div>

      {/* Share Location Block */}
      <Panel className="p-5 flex flex-wrap items-center justify-between gap-4 border-cyan-500/30">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-cyan-400">Current Coordinates</div>
          <div className="mt-1 font-mono text-lg font-bold text-white">
            {activeCoords.lat.toFixed(5)}, {activeCoords.lng.toFixed(5)}
          </div>
          <div className="text-[11px] text-slate-400">
            {userLocation ? 'From live browser GPS fix' : `Reference origin (${origin.name}) — tap Update GPS for live fix`}
          </div>
        </div>
        <Button variant="primary" size="lg" onClick={copySosLocation}>
          <Copy className="h-4 w-4" /> Copy SOS Location Link
        </Button>
      </Panel>

      {/* Safe Stopping Suggestions */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-white">Nearby Safe Stopping Facilities &amp; Hospitals</h2>
          <Button size="sm" variant="secondary" onClick={() => void loadSafeStops(activeCoords)}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh Nearby
          </Button>
        </div>

        {stopsWarning && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-950/35 px-3 py-2 text-xs text-amber-200">
            {stopsWarning}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {safeStops.map((stop) => {
            const Icon =
              stop.type === 'HOSPITAL'
                ? Hospital
                : stop.type === 'FUEL'
                  ? Fuel
                  : stop.type === 'POLICE'
                    ? Shield
                    : ParkingSquare;
            const iconColor =
              stop.type === 'HOSPITAL'
                ? 'text-rose-400'
                : stop.type === 'FUEL'
                  ? 'text-sky-400'
                  : 'text-emerald-400';

            return (
              <Panel key={stop.id} className="p-4 flex flex-col justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className={`rounded-xl bg-[#13203b] p-2.5 ${iconColor}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white leading-snug">{stop.name}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {stop.type.replace('_', ' ')} {stop.distanceKm != null ? `· ${stop.distanceKm} km away` : ''}
                    </div>
                    <div className="mt-1 text-[9px] uppercase tracking-wider text-cyan-300/90">
                      {stop.source}
                    </div>
                  </div>
                </div>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${stop.lat},${stop.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-xl border border-[#243658] bg-[#101c33] px-3 py-2 text-center text-xs font-semibold text-cyan-300 hover:border-cyan-400"
                >
                  Open Directions
                </a>
              </Panel>
            );
          })}
        </div>
      </div>
    </div>
  );
};
