import React from 'react';
import { AlertTriangle, ArrowRight, ShieldCheck, X } from 'lucide-react';
import type { EvaluatedRoute, RerouteDecision } from '../../types/domain';
import { Button } from '../ui/Primitives';

interface RerouteAlertModalProps {
  decision: RerouteDecision;
  routes: EvaluatedRoute[];
  onAccept: () => void;
  onDismiss: () => void;
}

export const RerouteAlertModal: React.FC<RerouteAlertModalProps> = ({
  decision,
  routes,
  onAccept,
  onDismiss,
}) => {
  const recommended = routes.find((r) => r.id === decision.recommendedRouteId);

  return (
    <div className="absolute inset-x-4 bottom-16 lg:bottom-12 z-30 mx-auto max-w-md">
      <div
        className={`rounded-2xl border p-4 shadow-2xl backdrop-blur-xl ${
          decision.shouldRecommendReroute
            ? 'border-amber-500/60 bg-[#1a1509]/95'
            : 'border-cyan-500/40 bg-[#0c1628]/95'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 rounded-xl p-2 ${
                decision.shouldRecommendReroute
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-cyan-500/15 text-cyan-300'
              }`}
            >
              {decision.shouldRecommendReroute ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <ShieldCheck className="h-5 w-5" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {decision.shouldRecommendReroute
                  ? 'Lower-Risk Alternative Recommended'
                  : 'Route Re-Evaluation Complete'}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">{decision.reason}</p>
              {decision.shouldRecommendReroute && recommended && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="rounded-md bg-emerald-500/15 border border-emerald-500/40 px-2 py-0.5 font-semibold text-emerald-300">
                    −{decision.riskReductionPoints} risk pts
                  </span>
                  <span className="rounded-md bg-slate-800 px-2 py-0.5 text-slate-200">
                    {decision.etaDeltaMin >= 0 ? `+${decision.etaDeltaMin}` : decision.etaDeltaMin} min ETA
                  </span>
                  <span className="text-slate-400">via {recommended.name}</span>
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            aria-label="Dismiss reroute alert"
            onClick={onDismiss}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 flex items-center justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onDismiss}>
            Keep Current Route
          </Button>
          {decision.shouldRecommendReroute && (
            <Button variant="emerald" size="sm" onClick={onAccept}>
              Accept Alternative <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
