import dotenv from 'dotenv';
import path from 'node:path';
import crypto from 'node:crypto';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '..', '.env') });

const generatedDevSecret = crypto.randomBytes(32).toString('hex');

export const env = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProduction: process.env.NODE_ENV === 'production',
  allowedOrigin: process.env.ALLOWED_ORIGIN ?? '*',
  storageMode: (process.env.STORAGE_MODE ?? 'auto') as 'auto' | 'dynamodb' | 'local',
  seedLocalData: process.env.SEED_LOCAL_DATA !== 'false',

  // Auth — in production require explicit secret; never hardcode a static secret string
  jwtSecret:
    process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16
      ? process.env.JWT_SECRET
      : generatedDevSecret,
  hasExplicitJwtSecret: Boolean(process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16),
  jwtExpiresInSeconds: Number(process.env.JWT_EXPIRES_IN_SECONDS ?? 60 * 60 * 24 * 7),

  // AWS
  awsRegion: process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? 'ap-south-1',
  dynamoHazardsTable: process.env.DYNAMODB_HAZARDS_TABLE ?? '',
  dynamoUsersTable: process.env.DYNAMODB_USERS_TABLE ?? '',
  dynamoJourneysTable: process.env.DYNAMODB_JOURNEYS_TABLE ?? '',
  dynamoSharesTable: process.env.DYNAMODB_SHARES_TABLE ?? '',
  s3UploadsBucket: process.env.S3_UPLOADS_BUCKET ?? '',
  cloudwatchLogGroup: process.env.CLOUDWATCH_LOG_GROUP ?? '/aws/lambda/fogroute-ai',

  // Weather
  openMeteoBaseUrl: (process.env.OPEN_METEO_BASE_URL ?? 'https://api.open-meteo.com/v1/forecast').replace(/\/$/, ''),
  openWeatherApiKey: process.env.OPENWEATHER_API_KEY ?? '',

  // AI
  geminiApiKey: process.env.GEMINI_API_KEY ?? '',
  geminiModel: process.env.GEMINI_MODEL ?? 'gemini-2.0-flash',
};

export function isDynamoConfigured(): boolean {
  if (env.storageMode === 'local') return false;
  const hasTables = Boolean(
    env.dynamoHazardsTable && env.dynamoUsersTable && env.dynamoJourneysTable && env.dynamoSharesTable
  );
  if (env.storageMode === 'dynamodb') return hasTables;
  // auto mode: only activate DynamoDB when running in AWS Lambda or credentials/endpoint explicitly set
  const inAwsRuntime = Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.AWS_EXECUTION_ENV);
  const hasAwsCreds = Boolean(
    process.env.AWS_ACCESS_KEY_ID || process.env.AWS_PROFILE || process.env.DYNAMODB_ENDPOINT
  );
  return hasTables && (inAwsRuntime || hasAwsCreds);
}

export function isS3Configured(): boolean {
  if (!env.s3UploadsBucket) return false;
  const inAwsRuntime = Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.AWS_EXECUTION_ENV);
  const hasAwsCreds = Boolean(process.env.AWS_ACCESS_KEY_ID || process.env.AWS_PROFILE);
  return inAwsRuntime || hasAwsCreds;
}
