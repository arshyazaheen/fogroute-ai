import type { HazardReport, JourneyRecord, ShareSession, UserRecord } from '../types/domain.js';

export interface DataRepository {
  readonly mode: 'dynamodb' | 'local';

  // Hazards
  listHazards(): Promise<HazardReport[]>;
  getHazard(id: string): Promise<HazardReport | null>;
  saveHazard(report: HazardReport): Promise<HazardReport>;
  deleteHazard(id: string): Promise<void>;

  // Users
  getUserByEmail(email: string): Promise<UserRecord | null>;
  getUserById(id: string): Promise<UserRecord | null>;
  saveUser(user: UserRecord): Promise<UserRecord>;

  // Journeys
  listJourneysByUser(userId: string): Promise<JourneyRecord[]>;
  listAllJourneys(): Promise<JourneyRecord[]>;
  saveJourney(journey: JourneyRecord): Promise<JourneyRecord>;

  // Sharing Sessions
  getShareByToken(token: string): Promise<ShareSession | null>;
  listSharesByUser(userId: string): Promise<ShareSession[]>;
  saveShare(share: ShareSession): Promise<ShareSession>;
}
