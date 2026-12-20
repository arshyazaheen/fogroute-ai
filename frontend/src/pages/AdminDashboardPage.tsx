import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, CheckCircle2, XCircle, Clock, RotateCcw, Lock } from 'lucide-react';
import { api } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import { HAZARD_CATEGORY_META } from '../config/constants';
import { Button, Panel } from '../components/ui/Primitives';
import { StorageBadge, VerificationBadge } from '../components/layout/DataBadge';
import type { HazardReport } from '../types/domain';

export const AdminDashboardPage: React.FC = () => {
  const { user, storageMode, refreshHazards, pushToast } = useAppStore();
  const navigate = useNavigate();
  const [items, setItems] = useState<HazardReport[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAll = async () => {
    try {
      const res = await api.listHazards({ includeExpired: true });
      setItems(res.hazards);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load reports.', 'error');
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isAdmin = user?.role === 'ADMIN' || user?.role === 'AUTHORITY';

  const act = async (id: string, action: 'VERIFY' | 'REJECT' | 'EXPIRE' | 'REOPEN') => {
    setBusyId(id);
    try {
      await api.verifyHazardAdmin(id, action, `Reviewed by ${user?.name ?? 'admin'}`);
      await loadAll();
      await refreshHazards();
      pushToast(`Hazard ${id} updated → ${action}`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Action rejected — Admin login required.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const filtered = items.filter((h) => statusFilter === 'ALL' || h.verificationStatus === statusFilter);

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <ShieldCheck className="h-6 w-6 text-emerald-400" />
            Admin Hazard Verification Dashboard
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Inspect AI credibility factors, duplicate/suspicious flags, and verify, reject, or expire submitted reports.
          </p>
        </div>
        <StorageBadge mode={storageMode} />
      </div>

      {!isAdmin && (
        <div className="rounded-xl border border-amber-500/45 bg-amber-950/40 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-100">
          <div className="flex items-center gap-2.5">
            <Lock className="h-4 w-4 text-amber-300 shrink-0" />
            <span>
              Viewing read-only queue. Sign in with an <strong>ADMIN</strong> or <strong>AUTHORITY</strong> account (e.g. demo admin in local dev mode) to modify verification statuses.
            </span>
          </div>
          <Button size="sm" variant="secondary" onClick={() => navigate('/auth')}>
            Sign In as Admin
          </Button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          'ALL',
          'UNVERIFIED',
          'FLAGGED_DUPLICATE',
          'FLAGGED_SUSPICIOUS',
          'COMMUNITY_CONFIRMED',
          'VERIFIED',
          'DISPUTED',
          'REJECTED',
          'EXPIRED',
        ].map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`rounded-full border px-3 py-1 text-[11px] font-semibold cursor-pointer ${
              statusFilter === st
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-[#243658] bg-[#0b1324] text-slate-400 hover:text-white'
            }`}
          >
            {st.replace(/_/g, ' ')}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filtered.map((h) => {
          const meta = HAZARD_CATEGORY_META[h.category];
          return (
            <Panel key={h.id} className="p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-cyan-300">{h.id}</span>
                    <span className="text-sm font-bold text-white">{meta.label}</span>
                    <VerificationBadge status={h.verificationStatus} />
                    {h.duplicateOfId && (
                      <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] text-purple-300">
                        Dup of {h.duplicateOfId}
                      </span>
                    )}
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                      {h.source}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{h.description}</p>
                  <div className="text-[10px] text-slate-400">
                    {h.locationLabel || `${h.lat.toFixed(4)}, ${h.lng.toFixed(4)}`} · Reported by {h.reportedByName ?? 'Guest'} · Confirm: {h.confirmations.length} / Dispute: {h.disputes.length}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-lg font-extrabold text-cyan-300">{h.confidenceScore}%</div>
                  <div className="text-[10px] uppercase text-slate-400">Credibility</div>
                </div>
              </div>

              {/* Credibility Score Breakdown */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center text-[10px]">
                {[
                  { label: 'Freshness', val: h.credibilityFactors.ageScore },
                  { label: 'Confirms', val: h.credibilityFactors.confirmationScore },
                  { label: 'GPS Prox', val: h.credibilityFactors.proximityScore },
                  { label: 'Evidence', val: h.credibilityFactors.evidenceScore },
                  { label: 'Cluster', val: h.credibilityFactors.consistencyScore },
                  { label: 'Official', val: h.credibilityFactors.verificationBoost },
                ].map((f) => (
                  <div key={f.label} className="rounded-lg bg-[#091120] border border-[#1a2842] px-2 py-1.5">
                    <div className="text-slate-400">{f.label}</div>
                    <div className="font-mono font-bold text-white">+{f.val}</div>
                  </div>
                ))}
              </div>

              {h.credibilityFactors.notes.length > 0 && (
                <div className="text-[11px] text-slate-400">
                  Notes: {h.credibilityFactors.notes.join(' · ')}
                </div>
              )}

              {isAdmin && (
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-[#18253e]">
                  <Button
                    size="sm"
                    variant="emerald"
                    loading={busyId === h.id}
                    onClick={() => void act(h.id, 'VERIFY')}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verify
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    loading={busyId === h.id}
                    onClick={() => void act(h.id, 'REJECT')}
                  >
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busyId === h.id}
                    onClick={() => void act(h.id, 'EXPIRE')}
                  >
                    <Clock className="h-3.5 w-3.5" /> Expire
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={busyId === h.id}
                    onClick={() => void act(h.id, 'REOPEN')}
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reopen
                  </Button>
                </div>
              )}
            </Panel>
          );
        })}
        {filtered.length === 0 && (
          <Panel className="p-8 text-center text-xs text-slate-400">
            No hazard reports match this verification status filter.
          </Panel>
        )}
      </div>
    </div>
  );
};
