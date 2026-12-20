import type { UserRole } from '../types/domain.js';
import { verifyToken, type JwtPayload } from '../services/authService.js';

export function extractUserFromHeader(authHeader?: string): JwtPayload | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;
  return verifyToken(token);
}

export function hasRole(user: JwtPayload | null, roles: UserRole[]): boolean {
  if (!user) return false;
  return roles.includes(user.role);
}
