import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  DeleteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
} from '@aws-sdk/lib-dynamodb';
import { env } from '../config/env.js';
import type { HazardReport, JourneyRecord, ShareSession, UserRecord } from '../types/domain.js';
import type { DataRepository } from './types.js';

/**
 * Production AWS DynamoDB repository (AWS SDK v3).
 * Uses:
 * - DYNAMODB_HAZARDS_TABLE (PK: id, TTL: expiryEpoch, GSI: status-timestamp-index)
 * - DYNAMODB_USERS_TABLE   (PK: id, GSI: email-index)
 * - DYNAMODB_JOURNEYS_TABLE (PK: userId, SK: startedAt#id)
 * - DYNAMODB_SHARES_TABLE  (PK: token, TTL: expiryEpoch, GSI: userId-index)
 */
export class DynamoRepository implements DataRepository {
  readonly mode = 'dynamodb' as const;
  private readonly doc: DynamoDBDocumentClient;

  constructor() {
    const client = new DynamoDBClient({
      region: env.awsRegion,
      ...(process.env.DYNAMODB_ENDPOINT ? { endpoint: process.env.DYNAMODB_ENDPOINT } : {}),
    });
    this.doc = DynamoDBDocumentClient.from(client, {
      marshallOptions: { removeUndefinedValues: true },
    });
  }

  async listHazards(): Promise<HazardReport[]> {
    const out = await this.doc.send(new ScanCommand({ TableName: env.dynamoHazardsTable, Limit: 500 }));
    const items = (out.Items ?? []) as HazardReport[];
    return items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }

  async getHazard(id: string): Promise<HazardReport | null> {
    const out = await this.doc.send(
      new GetCommand({ TableName: env.dynamoHazardsTable, Key: { id } })
    );
    return (out.Item as HazardReport | undefined) ?? null;
  }

  async saveHazard(report: HazardReport): Promise<HazardReport> {
    await this.doc.send(
      new PutCommand({
        TableName: env.dynamoHazardsTable,
        Item: report,
      })
    );
    return report;
  }

  async deleteHazard(id: string): Promise<void> {
    await this.doc.send(new DeleteCommand({ TableName: env.dynamoHazardsTable, Key: { id } }));
  }

  async getUserByEmail(email: string): Promise<UserRecord | null> {
    const out = await this.doc.send(
      new QueryCommand({
        TableName: env.dynamoUsersTable,
        IndexName: 'email-index',
        KeyConditionExpression: 'email = :email',
        ExpressionAttributeValues: { ':email': email.trim().toLowerCase() },
        Limit: 1,
      })
    );
    return (out.Items?.[0] as UserRecord | undefined) ?? null;
  }

  async getUserById(id: string): Promise<UserRecord | null> {
    const out = await this.doc.send(
      new GetCommand({ TableName: env.dynamoUsersTable, Key: { id } })
    );
    return (out.Item as UserRecord | undefined) ?? null;
  }

  async saveUser(user: UserRecord): Promise<UserRecord> {
    await this.doc.send(
      new PutCommand({
        TableName: env.dynamoUsersTable,
        Item: { ...user, email: user.email.trim().toLowerCase() },
      })
    );
    return user;
  }

  async listJourneysByUser(userId: string): Promise<JourneyRecord[]> {
    const out = await this.doc.send(
      new QueryCommand({
        TableName: env.dynamoJourneysTable,
        KeyConditionExpression: 'userId = :u',
        ExpressionAttributeValues: { ':u': userId },
        ScanIndexForward: false,
        Limit: 100,
      })
    );
    return (out.Items ?? []) as JourneyRecord[];
  }

  async listAllJourneys(): Promise<JourneyRecord[]> {
    const out = await this.doc.send(new ScanCommand({ TableName: env.dynamoJourneysTable, Limit: 300 }));
    return ((out.Items ?? []) as JourneyRecord[]).sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    );
  }

  async saveJourney(journey: JourneyRecord): Promise<JourneyRecord> {
    await this.doc.send(
      new PutCommand({
        TableName: env.dynamoJourneysTable,
        Item: {
          ...journey,
          sortKey: `${journey.startedAt}#${journey.id}`,
        },
      })
    );
    return journey;
  }

  async getShareByToken(token: string): Promise<ShareSession | null> {
    const out = await this.doc.send(
      new GetCommand({ TableName: env.dynamoSharesTable, Key: { token } })
    );
    return (out.Item as ShareSession | undefined) ?? null;
  }

  async listSharesByUser(userId: string): Promise<ShareSession[]> {
    const out = await this.doc.send(
      new QueryCommand({
        TableName: env.dynamoSharesTable,
        IndexName: 'userId-index',
        KeyConditionExpression: 'userId = :u',
        ExpressionAttributeValues: { ':u': userId },
        Limit: 50,
      })
    );
    return ((out.Items ?? []) as ShareSession[]).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }

  async saveShare(share: ShareSession): Promise<ShareSession> {
    await this.doc.send(new PutCommand({ TableName: env.dynamoSharesTable, Item: share }));
    return share;
  }
}
