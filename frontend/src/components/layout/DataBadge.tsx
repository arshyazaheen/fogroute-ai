import React from 'react';
import { Cloud, Eye, FlaskConical, AlertCircle, Database } from 'lucide-react';
import type { DataProvenance, FogRiskLevel, VerificationStatus } from '../../types/domain';

export const ProvenanceBadge: React.FC<{ provenance: DataProvenance; compact?: boolean }> = ({
  provenance,
  compact,
}) => {
  const meta: Record<DataProvenance, { label: string; short: string; cls: string; icon: React.ReactNode }> = {
    OBSERVED_VISIBILITY: {
      label: 'Observed Visibility',
      short: 'Observed',
      cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
      icon: <Eye className="h-3 w-3" />,
    },
    FORECAST_FOG_RISK: {
      label: 'Forecast-Based Risk',
      short: 'Forecast',
      cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
      icon: <Cloud className="h-3 w-3" />,
    },
    ESTIMATED_FOG_RISK: {
      label: 'Estimated Risk',
      short: 'Estimated',
      cls: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
      icon: <Cloud className="h-3 w-3" />,
    },
    DEMO_SIMULATION: {
      label: 'Simulated Fog (Demo)',
      short: 'Simulated',
      cls: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/45',
      icon: <FlaskConical className="h-3 w-3" />,
    },
    UNAVAILABLE: {
      label: 'Weather Unavailable',
      short: 'Unavailable',
      cls: 'bg-slate-600/25 text-slate-300 border-slate-500/40',
      icon: <AlertCircle className="h-3 w-3" />,
    },
  };
  const info = meta[provenance] ?? meta.UNAVAILABLE;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${info.cls}`}
      title={info.label}
    >
      {info.icon}
      {compact ? info.short : info.label}
    </span>
  );
};

export const RiskPill: React.FC<{ level: FogRiskLevel; score?: number }> = ({ level, score }) => {
  const cls: Record<FogRiskLevel, string> = {
    LOW: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    MODERATE: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    HIGH: 'bg-orange-500/15 text-orange-300 border-orange-500/45',
    SEVERE: 'bg-red-500/20 text-red-300 border-red-500/50',
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap shrink-0 ${cls[level]}`}>
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          level === 'SEVERE'
            ? 'bg-red-400'
            : level === 'HIGH'
              ? 'bg-orange-400'
              : level === 'MODERATE'
                ? 'bg-amber-400'
                : 'bg-emerald-400'
        }`}
      />
      {level}
      {typeof score === 'number' ? ` · ${score}` : ''}
    </span>
  );
};

export const VerificationBadge: React.FC<{ status: VerificationStatus }> = ({ status }) => {
  const styles: Record<VerificationStatus, string> = {
    VERIFIED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    COMMUNITY_CONFIRMED: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
    UNVERIFIED: 'bg-slate-600/25 text-slate-300 border-slate-500/40',
    DISPUTED: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    FLAGGED_DUPLICATE: 'bg-purple-500/15 text-purple-300 border-purple-500/40',
    FLAGGED_SUSPICIOUS: 'bg-red-500/20 text-red-300 border-red-500/45',
    REJECTED: 'bg-rose-950/60 text-rose-300 border-rose-500/40',
    EXPIRED: 'bg-slate-800 text-slate-400 border-slate-600/40',
  };
  return (
    <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${styles[status]}`}>
      {status.replace(/_/g, ' ')}
    </span>
  );
};

export const StorageBadge: React.FC<{ mode: 'dynamodb' | 'local' }> = ({ mode }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
      mode === 'dynamodb'
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
        : 'bg-slate-700/40 text-slate-300 border-slate-600/60'
    }`}
    title={mode === 'dynamodb' ? 'Connected to Amazon DynamoDB' : 'Running with local JSON dev adapter (AWS SAM ready)'}
  >
    <Database className="h-2.5 w-2.5" />
    {mode === 'dynamodb' ? 'AWS DynamoDB' : 'Local Dev Store'}
  </span>
);
