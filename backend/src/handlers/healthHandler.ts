import { env, isDynamoConfigured, isS3Configured } from '../config/env.js';
import { getRepository } from '../repositories/index.js';
import { getS3Status } from '../services/s3Service.js';
import { ok, type ApiResponse } from './httpTypes.js';

export function handleHealth(): ApiResponse {
  const repo = getRepository();
  const s3 = getS3Status();
  return ok({
    status: 'ok',
    service: 'FogRoute AI Backend',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    environment: env.nodeEnv,
    integrations: {
      database: {
        mode: repo.mode,
        dynamoConfigured: isDynamoConfigured(),
        tables: {
          hazards: env.dynamoHazardsTable || 'local-json-store',
          users: env.dynamoUsersTable || 'local-json-store',
          journeys: env.dynamoJourneysTable || 'local-json-store',
          shares: env.dynamoSharesTable || 'local-json-store',
        },
      },
      storage: {
        mode: isS3Configured() ? 's3' : 'local',
        bucket: s3.bucket,
        region: s3.region,
      },
      weather: {
        provider: 'Open-Meteo (free, no key required)',
        openWeatherSupplementary: Boolean(env.openWeatherApiKey),
      },
      ai: {
        provider: env.geminiApiKey ? `Gemini (${env.geminiModel})` : 'Rule-based fallback (GEMINI_API_KEY not set)',
        geminiConfigured: Boolean(env.geminiApiKey),
      },
      cloudwatch: {
        logGroup: env.cloudwatchLogGroup,
        structuredJsonLogs: true,
      },
      security: {
        explicitJwtSecret: env.hasExplicitJwtSecret,
      },
    },
  });
}
