import { getRepository } from '../repositories/index.js';
import { ok, type ApiResponse } from './httpTypes.js';

export async function handleAnalyticsSummary(): Promise<ApiResponse> {
  const repo = getRepository();
  const [hazards, journeys] = await Promise.all([repo.listHazards(), repo.listAllJourneys()]);

  const byCategory: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  const byHighway: Record<string, { count: number; avgSeverity: number; totalSeverity: number }> = {};

  for (const h of hazards) {
    byCategory[h.category] = (byCategory[h.category] ?? 0) + 1;
    byStatus[h.verificationStatus] = (byStatus[h.verificationStatus] ?? 0) + 1;
    const hw = h.highwayRef || 'Unspecified Road';
    const entry = byHighway[hw] ?? { count: 0, avgSeverity: 0, totalSeverity: 0 };
    entry.count += 1;
    entry.totalSeverity += h.severity;
    entry.avgSeverity = Math.round((entry.totalSeverity / entry.count) * 10) / 10;
    byHighway[hw] = entry;
  }

  // Grid-bucketed heatmap points (rounded to 0.1° ~ 11 km cells) for repeated hazard hotspots
  const cellMap = new Map<string, { lat: number; lng: number; count: number; categories: Set<string>; avgConfidence: number; totalConf: number }>();
  for (const h of hazards) {
    if (h.verificationStatus === 'REJECTED') continue;
    const cLat = Math.round(h.lat * 10) / 10;
    const cLng = Math.round(h.lng * 10) / 10;
    const key = `${cLat},${cLng}`;
    const cell = cellMap.get(key) ?? {
      lat: cLat,
      lng: cLng,
      count: 0,
      categories: new Set<string>(),
      avgConfidence: 0,
      totalConf: 0,
    };
    cell.count += 1;
    cell.categories.add(h.category);
    cell.totalConf += h.confidenceScore;
    cell.avgConfidence = Math.round(cell.totalConf / cell.count);
    cellMap.set(key, cell);
  }

  const repeatedHotspots = Array.from(cellMap.values())
    .sort((a, b) => b.count - a.count)
    .map((c) => ({
      lat: c.lat,
      lng: c.lng,
      count: c.count,
      categories: Array.from(c.categories),
      avgConfidence: c.avgConfidence,
    }));

  const journeyStats = {
    totalRecorded: journeys.length,
    avgFogRiskScore: journeys.length
      ? Math.round(journeys.reduce((s, j) => s + j.fogRiskScore, 0) / journeys.length)
      : 0,
    avgOverallRiskScore: journeys.length
      ? Math.round(journeys.reduce((s, j) => s + j.overallRiskScore, 0) / journeys.length)
      : 0,
  };

  return ok({
    dataNotice:
      'Aggregated strictly from stored database records (user submissions + local DEMO_SEED entries when enabled). Not connected to live NHAI/traffic sensors.',
    storageMode: repo.mode,
    totalHazards: hazards.length,
    demoSeedCount: hazards.filter((h) => h.source === 'DEMO_SEED').length,
    userReportCount: hazards.filter((h) => h.source === 'USER_REPORT').length,
    byCategory,
    byStatus,
    byHighway: Object.entries(byHighway).map(([highway, stats]) => ({
      highway,
      count: stats.count,
      avgSeverity: stats.avgSeverity,
    })),
    repeatedHotspots,
    journeyStats,
    recentJourneys: journeys.slice(0, 10),
    generatedAt: new Date().toISOString(),
  });
}
