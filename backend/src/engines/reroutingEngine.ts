import type { EvaluatedRoute, HazardReport, RouteCandidateInput } from '../types/domain.js';
import { isCredibleForRerouting } from './hazardCredibilityEngine.js';
import { pointToPolylineDistanceKm } from './geo.js';

export interface RerouteDecision {
  shouldRecommendReroute: boolean;
  reason: string;
  impactedByHazards: HazardReport[];
  ignoredUnverifiedHazards: HazardReport[];
  currentRouteId: string;
  recommendedRouteId: string | null;
  riskReductionPoints: number;
  etaDeltaMin: number;
}

/**
 * Dynamic risk-based rerouting evaluator.
 * Strictly follows the rule: do NOT reroute based on unverified reports alone.
 */
export function evaluateReroute(
  currentRouteId: string,
  candidates: RouteCandidateInput[],
  evaluatedRoutes: EvaluatedRoute[],
  newHazards: HazardReport[]
): RerouteDecision {
  const currentCand = candidates.find((c) => c.id === currentRouteId);
  const currentEval = evaluatedRoutes.find((r) => r.id === currentRouteId);

  if (!currentCand || !currentEval) {
    return {
      shouldRecommendReroute: false,
      reason: 'Current active route not found in evaluation set.',
      impactedByHazards: [],
      ignoredUnverifiedHazards: [],
      currentRouteId,
      recommendedRouteId: null,
      riskReductionPoints: 0,
      etaDeltaMin: 0,
    };
  }

  const impactedByHazards: HazardReport[] = [];
  const ignoredUnverifiedHazards: HazardReport[] = [];

  for (const h of newHazards) {
    const dist = pointToPolylineDistanceKm(h.lat, h.lng, currentCand.coordinates).distanceKm;
    if (dist <= 1.5) {
      if (isCredibleForRerouting(h)) {
        impactedByHazards.push(h);
      } else {
        ignoredUnverifiedHazards.push(h);
      }
    }
  }

  // Also check if current route has substantially higher fog/overall risk than an alternative
  const bestAlt = [...evaluatedRoutes]
    .filter((r) => r.id !== currentRouteId)
    .sort((a, b) => a.overallRiskScore - b.overallRiskScore || a.durationMin - b.durationMin)[0];

  if (!bestAlt) {
    return {
      shouldRecommendReroute: false,
      reason:
        impactedByHazards.length > 0
          ? 'Credible hazard impacts current route, but no safer alternative route is currently available. Proceed with caution or use a safe stop.'
          : 'No alternative routes available for comparison.',
      impactedByHazards,
      ignoredUnverifiedHazards,
      currentRouteId,
      recommendedRouteId: null,
      riskReductionPoints: 0,
      etaDeltaMin: 0,
    };
  }

  const riskReduction = currentEval.overallRiskScore - bestAlt.overallRiskScore;
  const etaDelta = bestAlt.durationMin - currentEval.durationMin;

  if (impactedByHazards.length > 0 && riskReduction >= 6) {
    return {
      shouldRecommendReroute: true,
      reason:
        `${impactedByHazards.length} credible hazard report(s) affect your active route. ` +
        `${bestAlt.name} lowers estimated risk by ${riskReduction} points ` +
        `(${etaDelta >= 0 ? `+${etaDelta} min` : `${etaDelta} min`} ETA change).`,
      impactedByHazards,
      ignoredUnverifiedHazards,
      currentRouteId,
      recommendedRouteId: bestAlt.id,
      riskReductionPoints: riskReduction,
      etaDeltaMin: etaDelta,
    };
  }

  if (impactedByHazards.length === 0 && ignoredUnverifiedHazards.length > 0 && riskReduction < 15) {
    return {
      shouldRecommendReroute: false,
      reason:
        `${ignoredUnverifiedHazards.length} nearby report(s) are still unverified. ` +
        `FogRoute AI does not automatically reroute solely on unverified reports — stay alert and confirm if encountered.`,
      impactedByHazards,
      ignoredUnverifiedHazards,
      currentRouteId,
      recommendedRouteId: null,
      riskReductionPoints: Math.max(0, riskReduction),
      etaDeltaMin: etaDelta,
    };
  }

  if (riskReduction >= 12 && etaDelta <= 45) {
    return {
      shouldRecommendReroute: true,
      reason:
        `Elevated fog/hazard risk detected along ${currentEval.name}. ` +
        `Switching to ${bestAlt.name} reduces estimated risk by ${riskReduction} points ` +
        `for ${etaDelta >= 0 ? `+${etaDelta} min` : `${etaDelta} min`} change.`,
      impactedByHazards,
      ignoredUnverifiedHazards,
      currentRouteId,
      recommendedRouteId: bestAlt.id,
      riskReductionPoints: riskReduction,
      etaDeltaMin: etaDelta,
    };
  }

  return {
    shouldRecommendReroute: false,
    reason: 'Current route remains within acceptable risk relative to alternatives.',
    impactedByHazards,
    ignoredUnverifiedHazards,
    currentRouteId,
    recommendedRouteId: null,
    riskReductionPoints: Math.max(0, riskReduction),
    etaDeltaMin: etaDelta,
  };
}
