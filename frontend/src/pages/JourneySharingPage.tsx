import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Share2, Copy, StopCircle, Search, Shield, MapPin, Lock } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { api } from '../lib/api';
import { Button, Panel } from '../components/ui/Primitives';
import { RiskPill } from '../components/layout/DataBadge';
import type { ShareSession } from '../types/domain';

export const JourneySharingPage: React.FC = () => {
  const {
    user,
    origin,
    destination,
    evaluatedRoutes,
    selectedRouteId,
    userLocation,
    pushToast,
  } = useAppStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const selectedRoute = evaluatedRoutes.find((r) => r.id === selectedRouteId) ?? evaluatedRoutes[0];
  const [contactsInput, setContactsInput] = useState('family@example.com');
  const [myShares, setMyShares] = useState<ShareSession[]>([]);
  const [lookupToken, setLookupToken] = useState('');
  const [viewedShare, setViewedShare] = useState<ShareSession | null>(null);
  const [creating, setCreating] = useState(false);

  const loadShares = async () => {
    try {
      const res = await api.listShares();
      setMyShares(res.shares);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadShares();
    const urlToken = searchParams.get('token');
    if (urlToken) {
      setLookupToken(urlToken);
      void api
        .getShare(urlToken)
        .then((res) => setViewedShare(res.share))
        .catch(() => {
          setViewedShare(null);
          pushToast('Shared journey link not found or expired.', 'warning');
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, searchParams]);

  const handleStartSharing = async () => {
    setCreating(true);
    try {
      const etaMs = Date.now() + (selectedRoute?.durationMin ?? 270) * 60 * 1000;
      const contacts = contactsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.createShare({
        originName: origin.name,
        destinationName: destination.name,
        currentLat: userLocation?.lat ?? origin.lat,
        currentLng: userLocation?.lng ?? origin.lng,
        etaIso: new Date(etaMs).toISOString(),
        remainingKm: selectedRoute?.distanceKm ?? 274,
        fogRiskLevel: selectedRoute?.fogRiskLevel ?? 'LOW',
        trustedContacts: contacts,
      });
      await loadShares();
      setLookupToken(res.share.token);
      setViewedShare(res.share);
      pushToast(`Live journey sharing enabled (token: ${res.share.token})`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to start sharing.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleStopSharing = async (token: string) => {
    try {
      await api.updateShare(token, { active: false });
      await loadShares();
      if (viewedShare?.token === token) setViewedShare({ ...viewedShare, active: false });
      pushToast('Journey sharing stopped — location hidden from link.', 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not stop sharing.', 'error');
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupToken.trim()) return;
    try {
      const res = await api.getShare(lookupToken.trim());
      setViewedShare(res.share);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Token not found.', 'error');
      setViewedShare(null);
    }
  };

  const copyLink = (token: string) => {
    const url = `${window.location.origin}/share?token=${token}`;
    void navigator.clipboard?.writeText(url);
    pushToast('Share link copied to clipboard.', 'success');
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
          <Share2 className="h-6 w-6 text-cyan-400" />
          Family Journey Sharing
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Share time-limited trip progress, ETA, and fog-risk level with trusted contacts. Auto-expires after 12 hours.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Panel className="p-5 space-y-4">
          <h2 className="text-sm font-bold text-white">Start New Shared Trip</h2>
          <div className="rounded-xl bg-[#0a1324] border border-[#1e2d4a] p-3 text-xs space-y-1 text-slate-300">
            <div><strong className="text-white">Route:</strong> {origin.name} → {destination.name}</div>
            <div><strong className="text-white">Remaining:</strong> {selectedRoute ? `${selectedRoute.distanceKm} km · ${selectedRoute.durationMin} min` : 'Pending route'}</div>
            <div className="flex items-center gap-2"><strong className="text-white">Fog Tier:</strong> {selectedRoute ? <RiskPill level={selectedRoute.fogRiskLevel} /> : '—'}</div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Trusted contacts (comma-separated email/phone)</label>
            <input
              value={contactsInput}
              onChange={(e) => setContactsInput(e.target.value)}
              placeholder="family@example.com, +91..."
              className="w-full rounded-xl border border-[#243658] bg-[#0a1222] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <Button onClick={() => void handleStartSharing()} loading={creating} disabled={!user} className="w-full">
            <Share2 className="h-4 w-4" /> Start Sharing Trip
          </Button>

          {!user && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-950/35 px-3 py-2 text-[11px] text-amber-100">
              <span className="flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                Sign in to create and revoke private family share links.
              </span>
              <button
                type="button"
                onClick={() => navigate('/auth')}
                className="underline font-semibold text-amber-200 cursor-pointer shrink-0"
              >
                Sign In
              </button>
            </div>
          )}

          <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-950/25 p-3 text-[11px] text-emerald-200">
            <Shield className="h-4 w-4 shrink-0 mt-0.5" />
            <span>Privacy safeguard: Only holders of the random share token see coordinates, and you can revoke sharing instantly at any time.</span>
          </div>
        </Panel>

        <Panel className="p-5 space-y-4">
          <h2 className="text-sm font-bold text-white">Track Shared Trip by Token</h2>
          <form onSubmit={handleLookup} className="flex gap-2">
            <input
              value={lookupToken}
              onChange={(e) => setLookupToken(e.target.value)}
              placeholder="Paste share token…"
              className="flex-1 rounded-xl border border-[#243658] bg-[#0a1222] px-3 py-2 text-xs font-mono text-white"
            />
            <Button type="submit" size="sm" variant="secondary">
              <Search className="h-4 w-4" /> Track
            </Button>
          </form>

          {viewedShare && (
            <div className="rounded-xl border border-cyan-500/35 bg-[#0a1529] p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">{viewedShare.ownerName}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    viewedShare.active
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-slate-700 text-slate-300'
                  }`}
                >
                  {viewedShare.active ? 'LIVE SHARING' : 'STOPPED'}
                </span>
              </div>
              <div className="text-slate-300">{viewedShare.originName} → {viewedShare.destinationName}</div>
              <div className="flex items-center gap-1 text-cyan-300 font-mono text-[11px]">
                <MapPin className="h-3 w-3" />
                {viewedShare.currentLat.toFixed(4)}, {viewedShare.currentLng.toFixed(4)}
              </div>
              <div className="text-slate-400">
                ETA: {new Date(viewedShare.etaIso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} · Remaining {viewedShare.remainingKm} km
              </div>
            </div>
          )}

          <div className="space-y-2 pt-2 border-t border-[#1d2d4a]">
            <div className="text-xs font-semibold text-slate-400">Your Recent Share Sessions</div>
            {myShares.map((s) => (
              <div key={s.token} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1e2d4a] bg-[#0a1324] px-3 py-2 text-xs">
                <div>
                  <div className="font-mono text-cyan-300">{s.token}</div>
                  <div className="text-[10px] text-slate-400">
                    {s.originName} → {s.destinationName} · {s.active ? 'Active' : 'Stopped'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="secondary" onClick={() => copyLink(s.token)}>
                    <Copy className="h-3 w-3" />
                  </Button>
                  {s.active && (
                    <Button size="sm" variant="danger" onClick={() => void handleStopSharing(s.token)}>
                      <StopCircle className="h-3 w-3" /> Stop
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
};
