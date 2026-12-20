import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CloudFog, ShieldCheck, UserPlus, LogIn } from 'lucide-react';
import { api } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import { Button, Panel } from '../components/ui/Primitives';
import type { LanguageCode } from '../types/domain';

export const AuthPage: React.FC = () => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>('en');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { user, setUserSession, logout, pushToast } = useAppStore();
  const navigate = useNavigate();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res =
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({ name, email, password, phone: phone || undefined, preferredLanguage });
      setUserSession(res.user, res.token);
      pushToast(`Welcome, ${res.user.name}!`, 'success');
      navigate('/navigate');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const quickFill = (demoEmail: string, demoPass: string) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword(demoPass);
  };

  if (user) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <Panel className="p-6 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-white">{user.name}</h1>
          <p className="text-sm text-slate-400">{user.email} · Role: <span className="text-cyan-300 font-semibold">{user.role}</span></p>
          <div className="flex gap-2 justify-center pt-2">
            <Button onClick={() => navigate('/navigate')}>Go to Navigation</Button>
            {user.role === 'ADMIN' && (
              <Button variant="secondary" onClick={() => navigate('/admin')}>Admin Verify</Button>
            )}
            <Button variant="danger" onClick={logout}>Sign Out</Button>
          </div>
        </Panel>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10 space-y-5">
      <div className="text-center space-y-1.5">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 shadow-lg shadow-cyan-500/25">
          <CloudFog className="h-6 w-6 text-slate-950" />
        </div>
        <h1 className="text-2xl font-bold text-white">FogRoute AI Account</h1>
        <p className="text-xs text-slate-400">
          Sync journey history, family sharing, and hazard verification roles.
        </p>
      </div>

      <Panel className="p-6 space-y-4">
        <div className="grid grid-cols-2 rounded-xl bg-[#0a1222] p-1 border border-[#1e2d4a]">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold cursor-pointer ${
              mode === 'login' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400'
            }`}
          >
            <LogIn className="h-3.5 w-3.5" /> Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold cursor-pointer ${
              mode === 'register' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" /> Register
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3">
          {mode === 'register' && (
            <div>
              <label className="mb-1 block text-xs text-slate-400">Full Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Priya Sharma"
                className="w-full rounded-xl border border-[#243658] bg-[#0a1222] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs text-slate-400">Email</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="driver@example.com"
              className="w-full rounded-xl border border-[#243658] bg-[#0a1222] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Password</label>
            <input
              required
              type="password"
              minLength={mode === 'register' ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-[#243658] bg-[#0a1222] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          {mode === 'register' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Phone (optional)</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98..."
                  className="w-full rounded-xl border border-[#243658] bg-[#0a1222] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Language</label>
                <select
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)}
                  className="w-full rounded-xl border border-[#243658] bg-[#0a1222] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
                >
                  <option value="en">English</option>
                  <option value="hi">हिन्दी</option>
                  <option value="te">తెలుగు</option>
                </select>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          <Button type="submit" loading={loading} className="w-full">
            {mode === 'login' ? 'Sign In' : 'Create Driver Account'}
          </Button>
        </form>

        <div className="border-t border-[#1d2d4a] pt-3 space-y-2">
          <div className="text-[11px] text-slate-400 font-medium">
            Local Dev Seed Accounts (only active in local dev mode):
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => quickFill('driver@fogroute.demo', 'FogRoute#2026')}
              className="rounded-lg border border-[#243658] bg-[#0e192e] px-2.5 py-1.5 text-[11px] text-cyan-300 hover:border-cyan-400 cursor-pointer"
            >
              Fill Demo Driver
            </button>
            <button
              type="button"
              onClick={() => quickFill('admin@fogroute.demo', 'AdminFog#2026')}
              className="rounded-lg border border-[#243658] bg-[#0e192e] px-2.5 py-1.5 text-[11px] text-emerald-300 hover:border-emerald-400 cursor-pointer"
            >
              Fill Demo Admin
            </button>
          </div>
        </div>
      </Panel>
    </div>
  );
};
