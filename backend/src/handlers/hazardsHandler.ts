import crypto from 'node:crypto';
import { getRepository } from '../repositories/index.js';
import { createHazardSchema, presignSchema } from '../middleware/validation.js';
import { hasRole } from '../middleware/auth.js';
import {
  evaluateHazardCredibility,
  getDefaultExpiryDate,
} from '../engines/hazardCredibilityEngine.js';
import { haversineKm, pointToPolylineDistanceKm } from '../engines/geo.js';
import { createPhotoUploadTicket } from '../services/s3Service.js';
import { log } from '../services/logger.js';
import type { HazardReport } from '../types/domain.js';
import { fail, ok, type ApiRequest, type ApiResponse } from './httpTypes.js';

function refreshExpiryIfNeeded(h: HazardReport): HazardReport {
  if (h.verificationStatus !== 'EXPIRED' && new Date(h.expiresAt).getTime() <= Date.now()) {
    return { ...h, verificationStatus: 'EXPIRED', confidenceScore: 0 };
  }
  return h;
}

export async function handleListHazards(req: ApiRequest): Promise<ApiResponse> {
  const repo = getRepository();
  const all = (await repo.listHazards()).map(refreshExpiryIfNeeded);

  const includeExpired = req.query.includeExpired === 'true';
  const statusFilter = req.query.status?.toUpperCase();
  const categoryFilter = req.query.category?.toUpperCase();
  const lat = req.query.lat ? Number(req.query.lat) : undefined;
  const lng = req.query.lng ? Number(req.query.lng) : undefined;
  const radiusKm = req.query.radiusKm ? Number(req.query.radiusKm) : 30;

  let filtered = all.filter((h) => {
    if (!includeExpired && h.verificationStatus === 'EXPIRED') return false;
    if (statusFilter && h.verificationStatus !== statusFilter) return false;
    if (categoryFilter && h.category !== categoryFilter) return false;
    if (
      typeof lat === 'number' &&
      typeof lng === 'number' &&
      Number.isFinite(lat) &&
      Number.isFinite(lng)
    ) {
      if (haversineKm(lat, lng, h.lat, h.lng) > radiusKm) return false;
    }
    return true;
  });

  return ok({
    hazards: filtered,
    count: filtered.length,
    storageMode: repo.mode,
    retrievedAt: new Date().toISOString(),
  });
}

export async function handleQueryHazardsByRoute(req: ApiRequest): Promise<ApiResponse> {
  const body = req.body as { coordinates?: Array<[number, number]>; bufferKm?: number };
  if (!body || !Array.isArray(body.coordinates) || body.coordinates.length < 2) {
    return fail(400, 'Valid route coordinates array ([lng, lat][]) is required.');
  }
  const bufferKm = Math.min(20, Math.max(0.2, Number(body.bufferKm ?? 1.5)));
  const repo = getRepository();
  const all = (await repo.listHazards()).map(refreshExpiryIfNeeded);
  const matching = all
    .filter((h) => h.verificationStatus !== 'EXPIRED' && h.verificationStatus !== 'REJECTED')
    .map((h) => ({
      hazard: h,
      distanceToRouteKm: Number(
        pointToPolylineDistanceKm(h.lat, h.lng, body.coordinates!).distanceKm.toFixed(2)
      ),
    }))
    .filter((item) => item.distanceToRouteKm <= bufferKm)
    .sort((a, b) => a.distanceToRouteKm - b.distanceToRouteKm);

  return ok({
    hazards: matching.map((m) => ({ ...m.hazard, distanceToRouteKm: m.distanceToRouteKm })),
    count: matching.length,
    bufferKm,
  });
}

export async function handleCreateHazard(req: ApiRequest): Promise<ApiResponse> {
  const parsed = createHazardSchema.safeParse(req.body);
  if (!parsed.success) {
    return fail(400, 'Invalid hazard report submission.', parsed.error.flatten());
  }

  const repo = getRepository();
  const existing = await repo.listHazards();
  const nowIso = new Date().toISOString();
  const { expiresAt, expiryEpoch } = getDefaultExpiryDate(parsed.data.category, nowIso);

  const proximityKm =
    typeof parsed.data.reporterLat === 'number' && typeof parsed.data.reporterLng === 'number'
      ? haversineKm(parsed.data.lat, parsed.data.lng, parsed.data.reporterLat, parsed.data.reporterLng)
      : undefined;

  const isAuthority = hasRole(req.user, ['AUTHORITY', 'ADMIN']);

  const draft: HazardReport = {
    id: `HZ-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    lat: parsed.data.lat,
    lng: parsed.data.lng,
    locationLabel: parsed.data.locationLabel,
    highwayRef: parsed.data.highwayRef,
    category: parsed.data.category,
    severity: parsed.data.severity as 1 | 2 | 3 | 4 | 5,
    description: parsed.data.description,
    photoUrl: parsed.data.photoUrl,
    photoKey: parsed.data.photoKey,
    photoStorageType: parsed.data.photoStorageType ?? (parsed.data.photoUrl ? 'local' : 'none'),
    reportedByUserId: req.user?.sub ?? `anon-${req.clientIp.slice(0, 12)}`,
    reportedByName: req.user?.name ?? 'Guest Traveller',
    timestamp: nowIso,
    updatedAt: nowIso,
    expiresAt,
    expiryEpoch,
    verificationStatus: isAuthority ? 'VERIFIED' : 'UNVERIFIED',
    confidenceScore: 0,
    credibilityFactors: {
      ageScore: 20,
      confirmationScore: 0,
      proximityScore: 8,
      evidenceScore: 3,
      consistencyScore: 6,
      verificationBoost: 0,
      notes: [],
    },
    confirmations: [],
    disputes: [],
    source: isAuthority ? 'AUTHORITY_ENTRY' : 'USER_REPORT',
  };

  const cred = evaluateHazardCredibility(draft, existing, Date.now(), proximityKm);
  draft.confidenceScore = cred.confidenceScore;
  draft.verificationStatus = cred.verificationStatus;
  draft.credibilityFactors = cred.credibilityFactors;
  draft.duplicateOfId = cred.duplicateOfId;

  await repo.saveHazard(draft);
  log('INFO', 'Hazard report saved', {
    id: draft.id,
    category: draft.category,
    status: draft.verificationStatus,
    confidence: draft.confidenceScore,
    storageMode: repo.mode,
  });

  return ok({ hazard: draft, storageMode: repo.mode }, 201);
}

function getActorId(req: ApiRequest): string {
  if (req.user?.sub) return req.user.sub;
  const ua = req.headers['user-agent'] ?? '';
  const digest = crypto.createHash('sha256').update(`${req.clientIp}|${ua}`).digest('hex').slice(0, 12);
  return `guest-${digest}`;
}

export async function handleConfirmHazard(req: ApiRequest): Promise<ApiResponse> {
  const id = req.params.id;
  const repo = getRepository();
  const report = await repo.getHazard(id);
  if (!report) return fail(404, 'Hazard report not found.');

  const body = (req.body ?? {}) as { lat?: number; lng?: number };
  const actorId = getActorId(req);

  if (report.confirmations.some((c) => c.userId === actorId)) {
    return ok({ hazard: report, message: 'You have already confirmed this hazard report.' });
  }

  const distKm =
    typeof body.lat === 'number' && typeof body.lng === 'number'
      ? haversineKm(report.lat, report.lng, body.lat, body.lng)
      : undefined;

  report.confirmations.push({
    userId: actorId,
    timestamp: new Date().toISOString(),
    distanceKm: distKm,
  });
  report.updatedAt = new Date().toISOString();

  const existing = await repo.listHazards();
  const cred = evaluateHazardCredibility(report, existing);
  report.confidenceScore = cred.confidenceScore;
  report.verificationStatus = cred.verificationStatus;
  report.credibilityFactors = cred.credibilityFactors;

  await repo.saveHazard(report);
  log('INFO', 'Hazard confirmed', { id, confirmations: report.confirmations.length, status: report.verificationStatus });
  return ok({ hazard: report });
}

export async function handleDisputeHazard(req: ApiRequest): Promise<ApiResponse> {
  const id = req.params.id;
  const repo = getRepository();
  const report = await repo.getHazard(id);
  if (!report) return fail(404, 'Hazard report not found.');

  const body = (req.body ?? {}) as { reason?: string };
  const actorId = getActorId(req);

  if (report.disputes.some((d) => d.userId === actorId)) {
    return ok({ hazard: report, message: 'You have already disputed this hazard report.' });
  }

  report.disputes.push({
    userId: actorId,
    timestamp: new Date().toISOString(),
    reason: body.reason?.slice(0, 200),
  });
  report.updatedAt = new Date().toISOString();

  const existing = await repo.listHazards();
  const cred = evaluateHazardCredibility(report, existing);
  report.confidenceScore = cred.confidenceScore;
  report.verificationStatus = cred.verificationStatus;
  report.credibilityFactors = cred.credibilityFactors;

  await repo.saveHazard(report);
  log('INFO', 'Hazard disputed', { id, disputes: report.disputes.length, status: report.verificationStatus });
  return ok({ hazard: report });
}

export async function handleVerifyHazardAdmin(req: ApiRequest): Promise<ApiResponse> {
  if (!hasRole(req.user, ['ADMIN', 'AUTHORITY'])) {
    return fail(403, 'Admin or Road Authority role required.');
  }
  const id = req.params.id;
  const repo = getRepository();
  const report = await repo.getHazard(id);
  if (!report) return fail(404, 'Hazard report not found.');

  const body = (req.body ?? {}) as {
    action?: 'VERIFY' | 'REJECT' | 'EXPIRE' | 'REOPEN';
    adminNotes?: string;
  };
  const action = body.action ?? 'VERIFY';
  const nowIso = new Date().toISOString();

  if (action === 'VERIFY') {
    report.verificationStatus = 'VERIFIED';
    report.verifiedBy = req.user?.name ?? req.user?.email;
  } else if (action === 'REJECT') {
    report.verificationStatus = 'REJECTED';
  } else if (action === 'EXPIRE') {
    report.verificationStatus = 'EXPIRED';
    report.expiresAt = nowIso;
    report.expiryEpoch = Math.floor(Date.now() / 1000);
  } else if (action === 'REOPEN') {
    const ext = getDefaultExpiryDate(report.category, nowIso);
    report.verificationStatus = 'UNVERIFIED';
    report.expiresAt = ext.expiresAt;
    report.expiryEpoch = ext.expiryEpoch;
  }

  if (body.adminNotes) report.adminNotes = body.adminNotes.slice(0, 400);
  report.updatedAt = nowIso;

  const existing = await repo.listHazards();
  const cred = evaluateHazardCredibility(report, existing);
  report.confidenceScore = cred.confidenceScore;
  if (action !== 'VERIFY' && action !== 'REJECT' && action !== 'EXPIRE') {
    report.verificationStatus = cred.verificationStatus;
  }
  report.credibilityFactors = cred.credibilityFactors;

  await repo.saveHazard(report);
  log('INFO', 'Admin updated hazard verification', { id, action, by: req.user?.email });
  return ok({ hazard: report });
}

export async function handlePresignUpload(req: ApiRequest): Promise<ApiResponse> {
  const parsed = presignSchema.safeParse(req.body);
  if (!parsed.success) {
    return fail(400, 'Supported content types: image/jpeg, image/png, image/webp.');
  }
  try {
    const ticket = await createPhotoUploadTicket(parsed.data.contentType, req.baseUrl);
    return ok(ticket);
  } catch (err) {
    return fail(400, err instanceof Error ? err.message : 'Could not create upload URL.');
  }
}
