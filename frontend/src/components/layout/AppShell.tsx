import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Navigation,
  CloudFog,
  AlertTriangle,
  Camera,
  Mic,
  Accessibility,
  Share2,
  PhoneCall,
  History,
  ShieldCheck,
  BarChart3,
  User,
  FlaskConical,
  Info,
  Menu,
  X,
  Sun,
  Moon,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { StorageBadge } from './DataBadge';
import { VoiceAssistantSheet } from '../panels/VoiceAssistantSheet';
import type { LanguageCode } from '../../types/domain';

const DRIVER_NAV_ITEMS = [
  { to: '/', label: 'Navigation Map', icon: Navigation, end: true },
  { to: '/weather', label: 'Fog & Weather', icon: CloudFog },
  { to: '/hazards', label: 'Report Hazard', icon: AlertTriangle },
  { to: '/voice', label: 'Voice Assistant', icon: Mic },
  { to: '/easy-mode', label: 'Easy Mode', icon: Accessibility },
  { to: '/share', label: 'Share Trip', icon: Share2 },
  { to: '/emergency', label: 'Emergency SOS', icon: PhoneCall },
  { to: '/history', label: 'Trip History', icon: History },
];

const ADVANCED_NAV_ITEMS = [
  { to: '/image-analysis', label: 'AI Road Photo Check', icon: Camera },
  { to: '/admin', label: 'Admin Verification', icon: ShieldCheck },
  { to: '/fleet', label: 'Fleet & Roads', icon: BarChart3 },
  { to: '/about', label: 'About FogRoute AI', icon: Info },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    user,
    logout,
    language,
    setLanguage,
    theme,
    toggleTheme,
    simulateFog,
    setSimulateFog,
    loadRoutes,
    storageMode,
    toasts,
    pushToast,
  } = useAppStore();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const isMapFullscreen = location.pathname === '/' || location.pathname === '/navigate';
  const isEasyMode = location.pathname === '/easy-mode';
  const isLight = theme === 'light';

  // Allow NavigationDashboard's floating search pill to open the single shared slide-over menu
  useEffect(() => {
    const onOpen = () => setMenuOpen(true);
    window.addEventListener('fogroute:open-menu', onOpen);
    return () => window.removeEventListener('fogroute:open-menu', onOpen);
  }, []);

  const handleToggleFogDemo = () => {
    const next = !simulateFog;
    setSimulateFog(next);
    pushToast(
      next
        ? 'Demo Winter Fog Mode ON — showing simulated demo data, NOT live weather.'
        : 'Switched back to live Open-Meteo weather forecast.',
      next ? 'warning' : 'info'
    );
    void loadRoutes({ simulateFog: next });
  };

  return (
    <div
      className={`flex h-screen w-full overflow-hidden ${
        isLight ? 'bg-slate-100 text-slate-900' : 'bg-[#070c16] text-slate-100'
      }`}
    >
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Compact Header shown on secondary pages (Map screens put menu right inside the floating search bar!) */}
        {!isEasyMode && !isMapFullscreen && (
          <header className="flex items-center justify-between gap-2 border-b border-[#18253e] bg-[#0a101d] px-3 sm:px-5 py-2.5 text-slate-100 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={() => setMenuOpen(true)}
                className="rounded-xl p-2 cursor-pointer hover:bg-white/10 text-slate-100"
              >
                <Menu className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="flex items-center gap-2 cursor-pointer min-w-0"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-blue-600">
                  <CloudFog className="h-4 w-4 text-slate-950" />
                </div>
                <span className="truncate text-sm sm:text-base font-bold">FogRoute AI</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#243658] bg-[#111c33] px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:border-cyan-400 cursor-pointer"
              >
                <Navigation className="h-3.5 w-3.5" /> Back to Map
              </button>
              <select
                aria-label="Language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                className="rounded-xl border border-[#243658] bg-[#0f192d] px-2 py-1.5 text-xs font-semibold text-slate-200"
              >
                <option value="en">EN</option>
                <option value="hi">हिं</option>
                <option value="te">తె</option>
              </select>
            </div>
          </header>
        )}

        {/* Prominent Demo Fog Banner whenever simulated mode is toggled */}
        {simulateFog && !isEasyMode && (
          <div className="flex items-center justify-between gap-2 border-b border-fuchsia-500/40 bg-fuchsia-950/90 px-3 sm:px-4 py-1.5 text-[11px] sm:text-xs text-fuchsia-100 shrink-0 z-30">
            <span className="flex items-center gap-2 font-medium min-w-0">
              <FlaskConical className="h-3.5 w-3.5 text-fuchsia-300 shrink-0" />
              <span className="truncate">
                <strong>SIMULATED DEMO DATA ACTIVE</strong> — Synthetic fog overlay (NOT live weather or CCTV).
              </span>
            </span>
            <button
              type="button"
              onClick={handleToggleFogDemo}
              className="flex items-center gap-1 rounded-full border border-fuchsia-400/50 bg-fuchsia-900/70 px-2.5 py-0.5 text-[11px] font-semibold hover:bg-fuchsia-800 cursor-pointer shrink-0"
            >
              <X className="h-3 w-3" /> Live
            </button>
          </div>
        )}

        <main
          className={`flex-1 min-h-0 relative ${
            isMapFullscreen || isEasyMode ? 'overflow-hidden' : 'overflow-y-auto bg-[#070c16] text-slate-100'
          }`}
        >
          {children}
        </main>
      </div>

      {/* Unified Slide-Over Navigation Drawer (keeps main map completely uncluttered!) */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="FogRoute Menu"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMenuOpen(false);
          }}
        >
          <div
            className={`flex h-full w-[290px] max-w-[85vw] flex-col border-r shadow-2xl ${
              isLight
                ? 'border-slate-200 bg-white text-slate-900'
                : 'border-[#18253e] bg-[#0a101d] text-slate-100'
            }`}
          >
            <div className={`flex items-center justify-between border-b px-4 py-4 ${isLight ? 'border-slate-200' : 'border-[#18253e]'}`}>
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 shadow-lg shadow-cyan-500/20">
                  <CloudFog className="h-5 w-5 text-slate-950" />
                </div>
                <div>
                  <div className="text-base font-extrabold leading-tight">FogRoute AI</div>
                  <div className="text-[10px] uppercase tracking-widest text-cyan-500 font-semibold">
                    Smart Road Safety
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMenuOpen(false)}
                className={`rounded-xl p-1.5 cursor-pointer ${isLight ? 'hover:bg-slate-100' : 'hover:bg-white/10'}`}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
              <div>
                <div className={`px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  Driver Navigation
                </div>
                <div className="space-y-0.5">
                  {DRIVER_NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        onClick={() => setMenuOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
                            isActive
                              ? isLight
                                ? 'bg-cyan-50 text-cyan-800 border border-cyan-200'
                                : 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                              : isLight
                                ? 'text-slate-700 hover:bg-slate-100 border border-transparent'
                                : 'text-slate-300 hover:bg-white/5 border border-transparent'
                          }`
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </NavLink>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className={`px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  Authority &amp; Tools
                </div>
                <div className="space-y-0.5">
                  {ADVANCED_NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={() => setMenuOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                            isActive
                              ? isLight
                                ? 'bg-slate-100 text-cyan-800'
                                : 'bg-cyan-500/15 text-cyan-300'
                              : isLight
                                ? 'text-slate-600 hover:bg-slate-100'
                                : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
                          }`
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            </nav>

            <div className={`border-t p-3 space-y-2.5 ${isLight ? 'border-slate-200 bg-slate-50' : 'border-[#18253e] bg-[#080e1a]'}`}>
              <button
                type="button"
                onClick={handleToggleFogDemo}
                className={`flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                  simulateFog
                    ? 'border-fuchsia-500/60 bg-fuchsia-500/20 text-fuchsia-300'
                    : isLight
                      ? 'border-slate-300 bg-white text-slate-700 hover:border-cyan-500'
                      : 'border-[#243656] bg-[#111c33] text-slate-200 hover:border-cyan-400'
                }`}
              >
                <FlaskConical className="h-3.5 w-3.5" />
                {simulateFog ? 'Simulated Demo Fog ON' : 'Preview Winter Fog Demo'}
              </button>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                    isLight ? 'border-slate-300 bg-white text-slate-700' : 'border-[#243656] bg-[#111c33] text-slate-200'
                  }`}
                >
                  {isLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5 text-amber-300" />}
                  {isLight ? 'Dark' : 'Light'}
                </button>
                <select
                  aria-label="Language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                    isLight ? 'border-slate-300 bg-white text-slate-800' : 'border-[#243656] bg-[#0f192d] text-slate-200'
                  }`}
                >
                  <option value="en">English</option>
                  <option value="hi">हिन्दी</option>
                  <option value="te">తెలుగు</option>
                </select>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <StorageBadge mode={storageMode} />
                {user ? (
                  <button
                    type="button"
                    onClick={() => { logout(); setMenuOpen(false); }}
                    className="text-xs font-semibold text-red-400 hover:underline cursor-pointer"
                  >
                    Sign Out ({user.name.split(' ')[0]})
                  </button>
                ) : (
                  <NavLink
                    to="/auth"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-1 text-xs font-semibold text-cyan-500 hover:underline"
                  >
                    <User className="h-3.5 w-3.5" /> Sign In
                  </NavLink>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Global Action-Executing Voice Assistant Floating Sheet */}
      <VoiceAssistantSheet />

      {/* Global Toasts — centered below banner/search so controls & map buttons never collide */}
      <div
        className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-[60] flex flex-col items-center gap-1.5 max-w-[85vw] sm:max-w-sm ${
          simulateFog ? 'top-[104px] sm:top-12' : 'top-[104px] sm:top-4'
        }`}
      >
        {toasts.map((toast) => {
          const cls = {
            info: 'border-cyan-500/45 bg-[#0d182d]/95 text-cyan-100',
            success: 'border-emerald-500/45 bg-[#072219]/95 text-emerald-100',
            warning: 'border-amber-500/55 bg-[#271b07]/95 text-amber-100',
            error: 'border-red-500/55 bg-[#280a0d]/95 text-red-100',
          }[toast.tone];
          return (
            <div
              key={toast.id}
              className={`pointer-events-auto rounded-2xl border px-3.5 py-2.5 text-xs font-semibold shadow-2xl backdrop-blur-md ${cls}`}
            >
              {toast.message}
            </div>
          );
        })}
      </div>
    </div>
  );
};
