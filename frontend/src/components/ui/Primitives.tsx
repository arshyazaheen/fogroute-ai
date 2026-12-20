import React from 'react';
import { Loader2 } from 'lucide-react';

export const Panel: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className = '', children, ...rest }) => (
  <div
    className={`rounded-2xl border border-[#1e2d4a] bg-[#0d1526]/92 backdrop-blur-md shadow-xl shadow-black/25 ${className}`}
    {...rest}
  >
    {children}
  </div>
);

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'emerald';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  children,
  disabled,
  ...rest
}) => {
  const variantCls = {
    primary: 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold shadow-lg shadow-cyan-500/20',
    secondary: 'bg-[#16223b] hover:bg-[#1e2e4f] text-slate-100 border border-[#2a3f66]',
    danger: 'bg-red-600 hover:bg-red-500 text-white font-semibold shadow-lg shadow-red-600/25',
    emerald: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold shadow-lg shadow-emerald-500/20',
    ghost: 'bg-transparent hover:bg-white/5 text-slate-300',
  }[variant];

  const sizeCls = {
    sm: 'px-3 py-1.5 text-xs rounded-lg gap-1.5',
    md: 'px-4 py-2 text-sm rounded-xl gap-2',
    lg: 'px-5 py-3 text-base rounded-xl gap-2.5',
  }[size];

  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${variantCls} ${sizeCls} ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
};

export const StatCard: React.FC<{
  label: string;
  value: string | number;
  sub?: string;
  icon?: React.ReactNode;
  accent?: 'cyan' | 'emerald' | 'amber' | 'orange' | 'red';
}> = ({ label, value, sub, icon, accent = 'cyan' }) => {
  const accentText = {
    cyan: 'text-cyan-400',
    emerald: 'text-emerald-400',
    amber: 'text-amber-400',
    orange: 'text-orange-400',
    red: 'text-red-400',
  }[accent];

  return (
    <Panel className="p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">{label}</span>
        {icon && <span className={accentText}>{icon}</span>}
      </div>
      <div className={`mt-2 text-2xl font-bold tracking-tight ${accentText}`}>{value}</div>
      {sub && <p className="mt-1 text-xs text-slate-400">{sub}</p>}
    </Panel>
  );
};

export const RiskMeter: React.FC<{ score: number; label?: string }> = ({ score, label }) => {
  const clamped = Math.max(0, Math.min(100, score));
  const color =
    clamped >= 72 ? 'bg-red-500' : clamped >= 48 ? 'bg-orange-500' : clamped >= 25 ? 'bg-amber-400' : 'bg-emerald-400';
  return (
    <div>
      {label && (
        <div className="mb-1 flex items-center justify-between text-xs text-slate-400">
          <span>{label}</span>
          <span className="font-mono font-semibold text-slate-200">{clamped}/100</span>
        </div>
      )}
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
        <div className={`h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
};
