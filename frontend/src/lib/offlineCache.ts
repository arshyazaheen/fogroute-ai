import type { EvaluatedRoute, RawRouteOption } from '../types/domain';

const CACHE_KEY = 'fogroute_offline_routes_v1';

export interface CachedTripBundle {
  key: string;
  originName: string;
  destinationName: string;
  savedAt: string;
  rawRoutes: RawRouteOption[];
  evaluatedRoutes: EvaluatedRoute[];
}

export function saveOfflineRoutes(bundle: CachedTripBundle): void {
  try {
    const existing = listOfflineRoutes().filter((b) => b.key !== bundle.key);
    const updated = [bundle, ...existing].slice(0, 6);
    localStorage.setItem(CACHE_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage quota errors
  }
}

export function listOfflineRoutes(): CachedTripBundle[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function removeOfflineRoute(key: string): void {
  try {
    const updated = listOfflineRoutes().filter((b) => b.key !== key);
    localStorage.setItem(CACHE_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
}
