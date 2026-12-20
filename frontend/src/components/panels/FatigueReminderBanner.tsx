import React, { useEffect, useState } from 'react';
import { Coffee, X } from 'lucide-react';

interface FatigueReminderBannerProps {
  navStartedAtMs: number | null;
  onFindStops: () => void;
}

export const FatigueReminderBanner: React.FC<FatigueReminderBannerProps> = ({
  navStartedAtMs,
  onFindStops,
}) => {
  const [elapsedMin, setElapsedMin] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!navStartedAtMs) {
      setElapsedMin(0);
      setDismissed(false);
      return;
    }
    const tick = () => setElapsedMin(Math.floor((Date.now() - navStartedAtMs) / 60000));
    tick();
    const timer = setInterval(tick, 30000);
    return () => clearInterval(timer);
  }, [navStartedAtMs]);

  if (!navStartedAtMs || dismissed || elapsedMin < 110) return null;

  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/50 bg-amber-950/75 px-3 py-2 text-xs text-amber-100">
      <div className="flex items-center gap-2">
        <Coffee className="h-4 w-4 text-amber-300 shrink-0" />
        <span>
          Fatigue reminder: {elapsedMin} min active drive. Consider a 15-minute rest at a verified fuel/rest stop.
        </span>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={onFindStops}
          className="rounded-md bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-slate-950 cursor-pointer"
        >
          Safe Stops
        </button>
        <button onClick={() => setDismissed(true)} className="text-amber-300 cursor-pointer">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
