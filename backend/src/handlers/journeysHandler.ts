import crypto from 'node:crypto';
import { getRepository } from '../repositories/index.js';
import { createJourneySchema, createShareSchema, updateShareSchema } from '../middleware/validation.js';
import type { JourneyRecord, ShareSession } from '../types/domain.js';
import { fail, ok, type ApiRequest, type ApiResponse } from './httpTypes.js';

export async function handleListJourneys(req: ApiRequest): Promise<ApiResponse> {
  const repo = getRepository();
  if (!req.user) {
    // Only expose the explicitly seeded demo journey for unauthenticated preview
    const demo = (await repo.listJourneysByUser('usr-demo-driver')).filter((j) => j.id.startsWith('JRN-DEMO-'));
    return ok({ journeys: demo, count: demo.length, isGuestPreview: true });
  }
  const journeys = await repo.listJourneysByUser(req.user.sub);
  return ok({ journeys, count: journeys.length, isGuestPreview: false });
}

export async function handleCreateJourney(req: ApiRequest): Promise<ApiResponse> {
  if (!req.user) {
    return fail(401, 'Sign in to save journey history.');
  }
  const parsed = createJourneySchema.safeParse(req.body);
  if (!parsed.success) {
    return fail(400, 'Invalid journey payload.', parsed.error.flatten());
  }
  const repo = getRepository();
  const nowIso = new Date().toISOString();
  const journey: JourneyRecord = {
    id: `JRN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    userId: req.user.sub,
    ...parsed.data,
    startedAt: nowIso,
    completedAt: parsed.data.status === 'COMPLETED' ? nowIso : undefined,
  };
  await repo.saveJourney(journey);
  return ok({ journey }, 201);
}

export async function handleCompleteJourney(req: ApiRequest): Promise<ApiResponse> {
  if (!req.user) {
    return fail(401, 'Authentication required.');
  }
  const id = req.params.id;
  const repo = getRepository();
  const list = await repo.listJourneysByUser(req.user.sub);
  const found = list.find((j) => j.id === id);
  if (!found) return fail(404, 'Journey not found.');
  found.status = 'COMPLETED';
  found.completedAt = new Date().toISOString();
  await repo.saveJourney(found);
  return ok({ journey: found });
}

export async function handleCreateShare(req: ApiRequest): Promise<ApiResponse> {
  if (!req.user) {
    return fail(401, 'Sign in to create a revocable family share link.');
  }
  const parsed = createShareSchema.safeParse(req.body);
  if (!parsed.success) {
    return fail(400, 'Invalid journey sharing payload.', parsed.error.flatten());
  }
  const repo = getRepository();
  const now = new Date();
  const expiresMs = now.getTime() + 12 * 3600 * 1000;
  const share: ShareSession = {
    id: `SHR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    token: crypto.randomBytes(8).toString('hex'),
    userId: req.user.sub,
    ownerName: req.user.name,
    ...parsed.data,
    active: true,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    expiresAt: new Date(expiresMs).toISOString(),
    expiryEpoch: Math.floor(expiresMs / 1000),
  };
  await repo.saveShare(share);
  return ok({ share }, 201);
}

export async function handleListMyShares(req: ApiRequest): Promise<ApiResponse> {
  if (!req.user) {
    return ok({ shares: [], requiresAuth: true });
  }
  const repo = getRepository();
  const shares = await repo.listSharesByUser(req.user.sub);
  return ok({ shares, requiresAuth: false });
}

export async function handleGetShareByToken(req: ApiRequest): Promise<ApiResponse> {
  const token = req.params.token;
  const repo = getRepository();
  const share = await repo.getShareByToken(token);
  if (!share) return fail(404, 'Shared journey link not found or expired.');
  if (new Date(share.expiresAt).getTime() <= Date.now()) {
    share.active = false;
  }
  return ok({
    share: {
      token: share.token,
      ownerName: share.ownerName,
      originName: share.originName,
      destinationName: share.destinationName,
      currentLat: share.currentLat,
      currentLng: share.currentLng,
      etaIso: share.etaIso,
      remainingKm: share.remainingKm,
      fogRiskLevel: share.fogRiskLevel,
      active: share.active,
      updatedAt: share.updatedAt,
      expiresAt: share.expiresAt,
    },
  });
}

export async function handleUpdateShare(req: ApiRequest): Promise<ApiResponse> {
  if (!req.user) {
    return fail(401, 'Authentication required to modify a share session.');
  }
  const parsed = updateShareSchema.safeParse(req.body);
  if (!parsed.success) {
    return fail(400, 'Invalid share update payload.', parsed.error.flatten());
  }
  const repo = getRepository();
  const share = await repo.getShareByToken(req.params.token);
  if (!share) return fail(404, 'Share session not found.');
  if (share.userId !== req.user.sub && req.user.role !== 'ADMIN') {
    return fail(403, 'You do not have permission to update this share session.');
  }
  Object.assign(share, parsed.data, { updatedAt: new Date().toISOString() });
  await repo.saveShare(share);
  return ok({ share });
}
