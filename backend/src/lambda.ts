import { dispatchApiRequest } from './handlers/router.js';
import { env } from './config/env.js';

interface HttpApiV2Event {
  requestContext?: {
    http?: {
      method?: string;
      path?: string;
      sourceIp?: string;
    };
    domainName?: string;
    stage?: string;
  };
  rawPath?: string;
  rawQueryString?: string;
  queryStringParameters?: Record<string, string | undefined>;
  headers?: Record<string, string | undefined>;
  body?: string | null;
  isBase64Encoded?: boolean;
}

interface LambdaResult {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

/**
 * AWS Lambda handler for Amazon API Gateway HTTP API (Payload format v2.0).
 * Connects directly to DynamoDB, S3, and CloudWatch JSON logs when deployed via infrastructure/template.yaml.
 */
export async function handler(event: HttpApiV2Event): Promise<LambdaResult> {
  const method = event.requestContext?.http?.method ?? 'GET';
  const rawPath = event.rawPath ?? event.requestContext?.http?.path ?? '/api/health';
  // Strip stage prefix if deployed on non-$default stage
  const stage = event.requestContext?.stage;
  const path =
    stage && stage !== '$default' && rawPath.startsWith(`/${stage}/`)
      ? rawPath.slice(stage.length + 1)
      : rawPath;

  let body: unknown = undefined;
  if (event.body) {
    const rawStr = event.isBase64Encoded
      ? Buffer.from(event.body, 'base64').toString('utf8')
      : event.body;
    try {
      body = JSON.parse(rawStr);
    } catch {
      body = rawStr;
    }
  }

  const domain = event.requestContext?.domainName;
  const baseUrl = domain ? `https://${domain}` : '';

  const res = await dispatchApiRequest({
    method,
    path,
    query: event.queryStringParameters ?? {},
    body,
    headers: event.headers ?? {},
    baseUrl,
    clientIp: event.requestContext?.http?.sourceIp ?? 'unknown',
  });

  const allowedOrigin = env.allowedOrigin === '*' ? '*' : env.allowedOrigin;

  return {
    statusCode: res.statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': allowedOrigin,
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'X-Content-Type-Options': 'nosniff',
      ...(res.headers ?? {}),
    },
    body: res.body === null ? '' : JSON.stringify(res.body),
  };
}
