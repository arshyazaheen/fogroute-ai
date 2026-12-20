import type { HazardCategory, HazardReport, VerificationStatus } from '../types/domain.js';
import { haversineKm } from './geo.js';

const CATEGORY_EXPIRY_HOURS: Record<HazardCategory, number> = {
  ACCIDENT: 6,
  POOR_VISIBILITY: 4,
  ROADBLOCK: 24,
  FALLEN_TREE: 18,
  FLOODING: 24,
  POTHOLE: 24 * 14,
  DAMAGED_ROAD: 24 * 21,
  CONSTRUCTION: 24 * 30,
  OTHER: 48,
};

export function getDefaultExpiryDate(category: HazardCategory, fromIso: string): {
  expiresAt: string;
  expiryEpoch: number;
} {
  const hours = CATEGORY_EXPIRY_HOURS[category] ?? 24;
  const expiryMs = new Date(fromIso).getTime() + hours * 3600 * 1000;
  return {
    expiresAt: new Date(expiryMs).toISOString(),
    expiryEpoch: Math.floor(expiryMs / 1000),
  };
}

export interface CredibilityEvaluation {
  confidenceScore: number;
  verificationStatus: VerificationStatus;
  credibilityFactors: HazardReport['credibilityFactors'];
  duplicateOfId?: string;
}

/**
 * AI-assisted hazard credibility scoring engine.
 * Combines report freshness, independent confirmations, GPS proximity evidence,
 * uploaded photo evidence, cluster consistency/duplicate detection, and official verification.
 *
 * IMPORTANT: Never automatically marks a fresh unverified user report as VERIFIED.
 */
export function evaluateHazardCredibility(
  report: HazardReport,
  existingReports: HazardReport[],
  nowMs = Date.now(),
  reporterProximityKm?: number
): CredibilityEvaluation {
  const notes: string[] = [];

  // 1. Check expiry first
  const expiresMs = new Date(report.expiresAt).getTime();
  if (expiresMs <= nowMs) {
    return {
      confidenceScore: 0,
      verificationStatus: 'EXPIRED',
      credibilityFactors: {
        ageScore: 0,
        confirmationScore: 0,
        proximityScore: 0,
        evidenceScore: report.photoUrl ? 10 : 0,
        consistencyScore: 0,
        verificationBoost: 0,
        notes: ['Report exceeded category TTL and requires revalidation.'],
      },
    };
  }

  // Respect explicit admin rejection or verification
  const isExplicitlyRejected = report.verificationStatus === 'REJECTED';
  const isExplicitlyVerified = report.verificationStatus === 'VERIFIED' || report.source === 'AUTHORITY_ENTRY';

  // 2. Age freshness score (0–20)
  const ageHours = Math.max(0, (nowMs - new Date(report.timestamp).getTime()) / (3600 * 1000));
  const ttlHours = Math.max(1, (expiresMs - new Date(report.timestamp).getTime()) / (3600 * 1000));
  const freshnessRatio = Math.max(0, 1 - ageHours / ttlHours);
  const ageScore = Math.round(freshnessRatio * 20);
  if (ageHours > ttlHours * 0.7) {
    notes.push(`Report is aging (${ageHours.toFixed(1)}h old) — revalidation recommended.`);
  }

  // 3. Independent confirmations vs disputes (0–30)
  const uniqueConfirmers = new Set(report.confirmations.map((c) => c.userId)).size;
  const uniqueDisputers = new Set(report.disputes.map((d) => d.userId)).size;
  const confirmationScore = Math.max(0, Math.min(30, uniqueConfirmers * 10 - uniqueDisputers * 12));
  if (uniqueConfirmers > 0) notes.push(`${uniqueConfirmers} independent confirmation(s).`);
  if (uniqueDisputers > 0) notes.push(`${uniqueDisputers} dispute(s) logged.`);

  // 4. GPS proximity score (0–15) — higher if submitted near the reported pin
  let proximityScore = 8; // default when browser didn't supply separate live GPS offset
  if (typeof reporterProximityKm === 'number' && Number.isFinite(reporterProximityKm)) {
    if (reporterProximityKm <= 0.5) proximityScore = 15;
    else if (reporterProximityKm <= 2) proximityScore = 12;
    else if (reporterProximityKm <= 10) proximityScore = 7;
    else {
      proximityScore = 2;
      notes.push(`Reported ${reporterProximityKm.toFixed(1)} km away from GPS fix.`);
    }
  }

  // 5. Evidence score (0–15) — photo uploaded
  const evidenceScore = report.photoUrl ? 15 : 3;
  if (report.photoUrl) notes.push('Photographic evidence attached.');
  else notes.push('No photo evidence attached.');

  // 6. Nearby consistency / duplicate / suspicious burst detection (0–15)
  let consistencyScore = 6;
  let duplicateOfId: string | undefined;
  let sameReporterBurst = 0;
  let similarCluster = 0;

  for (const other of existingReports) {
    if (other.id === report.id || other.verificationStatus === 'EXPIRED' || other.verificationStatus === 'REJECTED') {
      continue;
    }
    const dist = haversineKm(report.lat, report.lng, other.lat, other.lng);
    const dtHours = Math.abs(new Date(report.timestamp).getTime() - new Date(other.timestamp).getTime()) / (3600 * 1000);

    if (other.category === report.category && dist <= 0.35 && dtHours <= 6) {
      if (other.reportedByUserId && report.reportedByUserId && other.reportedByUserId === report.reportedByUserId) {
        sameReporterBurst += 1;
      } else {
        similarCluster += 1;
        // Prefer older higher-confidence report as canonical parent
        if (!duplicateOfId && new Date(other.timestamp).getTime() <= new Date(report.timestamp).getTime()) {
          duplicateOfId = other.id;
        }
      }
    } else if (
      other.reportedByUserId &&
      report.reportedByUserId &&
      other.reportedByUserId === report.reportedByUserId &&
      dtHours <= 0.25 &&
      dist <= 2
    ) {
      sameReporterBurst += 1;
    }
  }

  if (similarCluster > 0) {
    consistencyScore = Math.min(15, 6 + similarCluster * 4);
    notes.push(`Matches ${similarCluster} nearby similar report(s).`);
  }

  // 7. Official verification boost (0–25)
  const verificationBoost = isExplicitlyVerified ? 25 : 0;
  if (isExplicitlyVerified) notes.push('Verified by road authority or admin reviewer.');

  let confidenceScore = ageScore + confirmationScore + proximityScore + evidenceScore + consistencyScore + verificationBoost;
  if (sameReporterBurst >= 2) {
    confidenceScore -= 25;
    notes.push('Flagged suspicious: multiple rapid submissions from same user/area.');
  }
  if (uniqueDisputers >= 2 && uniqueDisputers >= uniqueConfirmers) {
    confidenceScore -= 20;
  }
  if (isExplicitlyRejected) confidenceScore = 0;

  confidenceScore = Math.max(0, Math.min(100, Math.round(confidenceScore)));

  // Determine verification status (never auto-VERIFIED for user reports!)
  let verificationStatus: VerificationStatus = 'UNVERIFIED';
  if (isExplicitlyRejected) {
    verificationStatus = 'REJECTED';
  } else if (isExplicitlyVerified) {
    verificationStatus = 'VERIFIED';
  } else if (sameReporterBurst >= 2) {
    verificationStatus = 'FLAGGED_SUSPICIOUS';
  } else if (duplicateOfId && uniqueConfirmers === 0) {
    verificationStatus = 'FLAGGED_DUPLICATE';
    notes.push(`Possible duplicate of ${duplicateOfId}.`);
  } else if (uniqueDisputers >= 2 && uniqueDisputers > uniqueConfirmers) {
    verificationStatus = 'DISPUTED';
  } else if (uniqueConfirmers >= 2 && confidenceScore >= 60) {
    verificationStatus = 'COMMUNITY_CONFIRMED';
  } else {
    verificationStatus = 'UNVERIFIED';
  }

  return {
    confidenceScore,
    verificationStatus,
    credibilityFactors: {
      ageScore,
      confirmationScore,
      proximityScore,
      evidenceScore,
      consistencyScore,
      verificationBoost,
      notes,
    },
    duplicateOfId,
  };
}

/**
 * Determines whether a hazard is credible enough to trigger automatic route risk rerouting.
 * Unverified single reports alone do NOT trigger rerouting.
 */
export function isCredibleForRerouting(report: HazardReport): boolean {
  if (report.verificationStatus === 'VERIFIED') return true;
  if (report.verificationStatus === 'COMMUNITY_CONFIRMED') return true;
  if (report.source === 'AUTHORITY_ENTRY') return true;
  return report.confidenceScore >= 68 && report.confirmations.length >= 2;
}
