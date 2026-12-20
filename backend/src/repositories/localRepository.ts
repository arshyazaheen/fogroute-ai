import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type { HazardReport, JourneyRecord, ShareSession, UserRecord } from '../types/domain.js';
import { env } from '../config/env.js';
import { getDefaultExpiryDate } from '../engines/hazardCredibilityEngine.js';
import { hashPassword } from '../services/authService.js';
import { log } from '../services/logger.js';
import type { DataRepository } from './types.js';

interface LocalStoreData {
  hazards: HazardReport[];
  users: UserRecord[];
  journeys: JourneyRecord[];
  shares: ShareSession[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'fogroute-store.json');

function buildSeedData(): LocalStoreData {
  const now = new Date();
  const iso = (offsetHours: number) => new Date(now.getTime() + offsetHours * 3600 * 1000).toISOString();

  const makeSeedHazard = (
    id: string,
    lat: number,
    lng: number,
    locationLabel: string,
    highwayRef: string,
    category: HazardReport['category'],
    severity: 1 | 2 | 3 | 4 | 5,
    description: string,
    hoursAgo: number,
    status: HazardReport['verificationStatus'],
    confirmationsCount: number,
    confidenceScore: number
  ): HazardReport => {
    const ts = iso(-hoursAgo);
    const { expiresAt, expiryEpoch } = getDefaultExpiryDate(category, ts);
    const confirmations = Array.from({ length: confirmationsCount }, (_, i) => ({
      userId: `seed-driver-${i + 1}`,
      timestamp: iso(-Math.max(0.2, hoursAgo - 0.3 * (i + 1))),
      distanceKm: 0.2,
    }));
    return {
      id,
      lat,
      lng,
      locationLabel,
      highwayRef,
      category,
      severity,
      description,
      reportedByUserId: 'seed-driver-0',
      reportedByName: 'Corridor Demo Seed',
      timestamp: ts,
      updatedAt: ts,
      expiresAt,
      expiryEpoch,
      verificationStatus: status,
      confidenceScore,
      credibilityFactors: {
        ageScore: 17,
        confirmationScore: Math.min(30, confirmationsCount * 10),
        proximityScore: 14,
        evidenceScore: 6,
        consistencyScore: confirmationsCount > 0 ? 12 : 6,
        verificationBoost: status === 'VERIFIED' ? 25 : 0,
        notes: [
          'Demo seed entry for Vijayawada–Hyderabad NH 65 demonstration.',
          status === 'VERIFIED' ? 'Pre-marked verified for demo rerouting workflow.' : 'Community confirmation sample.',
        ],
      },
      confirmations,
      disputes: [],
      source: 'DEMO_SEED',
    };
  };

  const hazards: HazardReport[] = [
    makeSeedHazard(
      'HZ-DEMO-NH65-001',
      16.9278,
      80.0972,
      'Near Nandigama Bypass, AP',
      'NH 65',
      'POOR_VISIBILITY',
      4,
      '[Demo Seed] Recurrent early-morning low-visibility patch near Munneru river crossing.',
      1.2,
      'COMMUNITY_CONFIRMED',
      3,
      79
    ),
    makeSeedHazard(
      'HZ-DEMO-NH65-002',
      17.1319,
      79.6228,
      'Suryapet East Highway Stretch, TS',
      'NH 65',
      'POTHOLE',
      3,
      '[Demo Seed] Surface pothole cluster in left lane reported after rain runoff.',
      4.5,
      'VERIFIED',
      4,
      88
    ),
    makeSeedHazard(
      'HZ-DEMO-NH65-003',
      17.2038,
      79.1932,
      'Narketpally Junction Approach, TS',
      'NH 65',
      'CONSTRUCTION',
      3,
      '[Demo Seed] Culvert widening lane narrowing — watch cones in low visibility.',
      8.0,
      'VERIFIED',
      2,
      82
    ),
    makeSeedHazard(
      'HZ-DEMO-NH65-004',
      17.2562,
      78.8981,
      'Choutuppal Industrial Belt, TS',
      'NH 65',
      'FLOODING',
      4,
      '[Demo Seed] Waterlogging advisory along service-road merger during heavy showers.',
      2.5,
      'UNVERIFIED',
      1,
      46
    ),
    makeSeedHazard(
      'HZ-DEMO-NH365-005',
      17.0725,
      79.2683,
      'Nalgonda Town Outer Ring, TS',
      'SH 2 / NH 167',
      'DAMAGED_ROAD',
      2,
      '[Demo Seed] Uneven asphalt patch near junction approach.',
      10.0,
      'UNVERIFIED',
      0,
      34
    ),
  ];

  const users: UserRecord[] = [
    {
      id: 'usr-demo-driver',
      email: 'driver@fogroute.demo',
      name: 'Arjun Reddy (Demo Driver)',
      phone: '+91-9000000001',
      role: 'DRIVER',
      preferredLanguage: 'en',
      passwordHash: hashPassword('FogRoute#2026'),
      createdAt: iso(-72),
    },
    {
      id: 'usr-demo-admin',
      email: 'admin@fogroute.demo',
      name: 'NHAI Reviewer (Demo Admin)',
      phone: '+91-9000000002',
      role: 'ADMIN',
      preferredLanguage: 'en',
      passwordHash: hashPassword('AdminFog#2026'),
      createdAt: iso(-120),
    },
  ];

  const journeys: JourneyRecord[] = [
    {
      id: 'JRN-DEMO-001',
      userId: 'usr-demo-driver',
      originName: 'Vijayawada, AP',
      originCoords: { lat: 16.5062, lng: 80.648 },
      destinationName: 'Hyderabad, TS',
      destinationCoords: { lat: 17.385, lng: 78.4867 },
      selectedRouteName: 'NH 65 via Suryapet (Demo)',
      distanceKm: 274.2,
      durationMin: 278,
      fogRiskScore: 54,
      overallRiskScore: 49,
      overallRiskLevel: 'HIGH',
      hazardsEncountered: 3,
      vehicleType: 'CAR',
      startedAt: iso(-26),
      completedAt: iso(-21),
      status: 'COMPLETED',
      notes: 'Historical sample trip for UI demonstration (source: local seed).',
    },
  ];

  const shares: ShareSession[] = [
    {
      id: 'SHR-DEMO-001',
      token: crypto.randomBytes(6).toString('hex'),
      userId: 'usr-demo-driver',
      ownerName: 'Arjun Reddy (Demo Driver)',
      originName: 'Vijayawada, AP',
      destinationName: 'Hyderabad, TS',
      currentLat: 17.1319,
      currentLng: 79.6228,
      etaIso: iso(2.4),
      remainingKm: 132.5,
      fogRiskLevel: 'MODERATE',
      trustedContacts: ['family@example.com'],
      active: false,
      createdAt: iso(-26),
      updatedAt: iso(-24),
      expiresAt: iso(24),
      expiryEpoch: Math.floor((Date.now() + 24 * 3600 * 1000) / 1000),
    },
  ];

  return { hazards, users, journeys, shares };
}

export class LocalJsonRepository implements DataRepository {
  readonly mode = 'local' as const;
  private cache: LocalStoreData | null = null;
  private loadPromise: Promise<LocalStoreData> | null = null;

  private async ensureLoaded(): Promise<LocalStoreData> {
    if (this.cache) return this.cache;
    if (!this.loadPromise) {
      this.loadPromise = (async () => {
        try {
          const raw = await fs.readFile(DATA_FILE, 'utf8');
          this.cache = JSON.parse(raw) as LocalStoreData;
          return this.cache;
        } catch {
          const initial = env.seedLocalData
            ? buildSeedData()
            : { hazards: [], users: [], journeys: [], shares: [] };
          this.cache = initial;
          await this.persist();
          log('INFO', 'Initialized local JSON dev datastore', {
            path: DATA_FILE,
            seeded: env.seedLocalData,
          });
          return this.cache;
        }
      })();
    }
    return this.loadPromise;
  }

  private async persist(): Promise<void> {
    if (!this.cache) return;
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(DATA_FILE, JSON.stringify(this.cache, null, 2), 'utf8');
  }

  async listHazards(): Promise<HazardReport[]> {
    const db = await this.ensureLoaded();
    return [...db.hazards].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }

  async getHazard(id: string): Promise<HazardReport | null> {
    const db = await this.ensureLoaded();
    return db.hazards.find((h) => h.id === id) ?? null;
  }

  async saveHazard(report: HazardReport): Promise<HazardReport> {
    const db = await this.ensureLoaded();
    const idx = db.hazards.findIndex((h) => h.id === report.id);
    if (idx >= 0) db.hazards[idx] = report;
    else db.hazards.unshift(report);
    await this.persist();
    return report;
  }

  async deleteHazard(id: string): Promise<void> {
    const db = await this.ensureLoaded();
    db.hazards = db.hazards.filter((h) => h.id !== id);
    await this.persist();
  }

  async getUserByEmail(email: string): Promise<UserRecord | null> {
    const db = await this.ensureLoaded();
    const norm = email.trim().toLowerCase();
    return db.users.find((u) => u.email.toLowerCase() === norm) ?? null;
  }

  async getUserById(id: string): Promise<UserRecord | null> {
    const db = await this.ensureLoaded();
    return db.users.find((u) => u.id === id) ?? null;
  }

  async saveUser(user: UserRecord): Promise<UserRecord> {
    const db = await this.ensureLoaded();
    const idx = db.users.findIndex((u) => u.id === user.id);
    if (idx >= 0) db.users[idx] = user;
    else db.users.push(user);
    await this.persist();
    return user;
  }

  async listJourneysByUser(userId: string): Promise<JourneyRecord[]> {
    const db = await this.ensureLoaded();
    return db.journeys
      .filter((j) => j.userId === userId)
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  }

  async listAllJourneys(): Promise<JourneyRecord[]> {
    const db = await this.ensureLoaded();
    return [...db.journeys].sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  }

  async saveJourney(journey: JourneyRecord): Promise<JourneyRecord> {
    const db = await this.ensureLoaded();
    const idx = db.journeys.findIndex((j) => j.id === journey.id);
    if (idx >= 0) db.journeys[idx] = journey;
    else db.journeys.unshift(journey);
    await this.persist();
    return journey;
  }

  async getShareByToken(token: string): Promise<ShareSession | null> {
    const db = await this.ensureLoaded();
    return db.shares.find((s) => s.token === token) ?? null;
  }

  async listSharesByUser(userId: string): Promise<ShareSession[]> {
    const db = await this.ensureLoaded();
    return db.shares
      .filter((s) => s.userId === userId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  async saveShare(share: ShareSession): Promise<ShareSession> {
    const db = await this.ensureLoaded();
    const idx = db.shares.findIndex((s) => s.id === share.id);
    if (idx >= 0) db.shares[idx] = share;
    else db.shares.unshift(share);
    await this.persist();
    return share;
  }
}
