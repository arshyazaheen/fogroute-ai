import type { DataProvenance, DepartureWindow, WeatherPoint } from '../types/domain.js';
import { scoreToRiskLevel } from './fogRiskEngine.js';

const WINDOW_OFFSETS_HOURS = [0, 2, 4, 6, 9, 12];

export function buildDepartureWindows(
  weatherPoints: WeatherPoint[],
  journeyDurationMin: number,
  baseTimeIso = new Date().toISOString()
): DepartureWindow[] {
  const baseMs = new Date(baseTimeIso).getTime();
  const windows: DepartureWindow[] = [];

  for (const offset of WINDOW_OFFSETS_HOURS) {
    const depMs = baseMs + offset * 3600 * 1000;
    const arrMs = depMs + journeyDurationMin * 60 * 1000;
    const midMs = depMs + (journeyDurationMin * 60 * 1000) / 2;

    const scores: number[] = [];
    const visList: number[] = [];
    const rhList: number[] = [];
    const windList: number[] = [];
    let provenance: DataProvenance = 'UNAVAILABLE';

    for (const wp of weatherPoints) {
      if (wp.provenance === 'DEMO_SIMULATION') {
        provenance = 'DEMO_SIMULATION';
        // Modulate simulated fog slightly by IST time-of-day (peaking pre-dawn 03:00-07:30)
        const istHour = (new Date(midMs).getUTCHours() + 5.5) % 24;
        const dawnFactor = istHour >= 2 && istHour <= 8 ? 1.1 : istHour >= 10 && istHour <= 17 ? 0.55 : 0.85;
        scores.push(Math.min(100, Math.round(wp.fogRiskScore * dawnFactor)));
        if (wp.visibilityMeters !== null) {
          visList.push(Math.round(wp.visibilityMeters / Math.max(0.4, dawnFactor)));
        }
        if (wp.humidityPct !== null) rhList.push(wp.humidityPct);
        if (wp.windSpeedKmh !== null) windList.push(wp.windSpeedKmh);
        continue;
      }

      if (wp.hourlyForecast && wp.hourlyForecast.length > 0) {
        // Find closest forecast hour to mid-journey time
        let closest = wp.hourlyForecast[0];
        let bestDiff = Infinity;
        for (const hr of wp.hourlyForecast) {
          const diff = Math.abs(new Date(hr.time).getTime() - midMs);
          if (diff < bestDiff) {
            bestDiff = diff;
            closest = hr;
          }
        }
        scores.push(closest.fogRiskScore);
        if (closest.visibilityMeters !== null) visList.push(closest.visibilityMeters);
        if (closest.humidityPct !== null) rhList.push(closest.humidityPct);
        if (closest.windSpeedKmh !== null) windList.push(closest.windSpeedKmh);
        if (provenance !== 'DEMO_SIMULATION') provenance = 'FORECAST_FOG_RISK';
      } else if (wp.provenance !== 'UNAVAILABLE') {
        scores.push(wp.fogRiskScore);
        if (wp.visibilityMeters !== null) visList.push(wp.visibilityMeters);
        if (wp.humidityPct !== null) rhList.push(wp.humidityPct);
        if (wp.windSpeedKmh !== null) windList.push(wp.windSpeedKmh);
        if (provenance === 'UNAVAILABLE') provenance = wp.provenance;
      }
    }

    const avgFog = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    const peakFog = scores.length ? Math.max(...scores) : 0;
    const minVis = visList.length ? Math.round(Math.min(...visList)) : null;
    const avgRh = rhList.length ? Math.round(rhList.reduce((a, b) => a + b, 0) / rhList.length) : null;
    const avgWind = windList.length ? Math.round((windList.reduce((a, b) => a + b, 0) / windList.length) * 10) / 10 : null;
    const level = scoreToRiskLevel(Math.round(avgFog * 0.6 + peakFog * 0.4));

    const label = offset === 0 ? 'Leave Now' : `In +${offset} hrs`;
    const summary =
      provenance === 'UNAVAILABLE'
        ? 'Forecast data unavailable for this window — verify IMD advisories before departure.'
        : minVis !== null
          ? `Forecast avg fog risk ${avgFog}/100 (peak ${peakFog}), lowest visibility ~${minVis >= 1000 ? `${(minVis / 1000).toFixed(1)} km` : `${minVis} m`}.`
          : `Estimated fog risk ${avgFog}/100 (peak ${peakFog}) from humidity/dew-point forecast.`;

    windows.push({
      departureTimeIso: new Date(depMs).toISOString(),
      offsetHours: offset,
      label,
      estimatedArrivalIso: new Date(arrMs).toISOString(),
      avgFogRiskScore: avgFog,
      peakFogRiskScore: peakFog,
      fogRiskLevel: level,
      minVisibilityMeters: minVis,
      avgHumidityPct: avgRh,
      avgWindSpeedKmh: avgWind,
      recommended: false,
      summary,
      provenance,
    });
  }

  // Recommend lowest combined risk (preferring earlier departure on tie)
  const valid = windows.filter((w) => w.provenance !== 'UNAVAILABLE');
  if (valid.length > 0) {
    const best = [...valid].sort(
      (a, b) => a.avgFogRiskScore * 0.6 + a.peakFogRiskScore * 0.4 - (b.avgFogRiskScore * 0.6 + b.peakFogRiskScore * 0.4) || a.offsetHours - b.offsetHours
    )[0];
    best.recommended = true;
  }

  return windows;
}
