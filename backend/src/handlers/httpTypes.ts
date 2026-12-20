import type { JwtPayload } from '../services/authService.js';

export interface ApiRequest {
  method: string;
  path: string;
  query: Record<string, string | undefined>;
  params: Record<string, string>;
  body: unknown;
  headers: Record<string, string | undefined>;
  user: JwtPayload | null;
  baseUrl: string;
  clientIp: string;
}

export interface ApiResponse {
  statusCode: number;
  body: unknown;
  headers?: Record<string, string>;
}

export function ok(body: unknown, statusCode = 200): ApiResponse {
  return { statusCode, body };
}

export function fail(statusCode: number, error: string, details?: unknown): ApiResponse {
  return { statusCode, body: details ? { error, details } : { error } };
}
