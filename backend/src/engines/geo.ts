const EARTH_RADIUS_KM = 6371;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

/**
 * Approximate shortest distance from point (lat, lng) to a line segment in km
 * using equirectangular projection (accurate well within <0.2% across highway corridor segments).
 */
export function pointToSegmentDistanceKm(
  pLat: number,
  pLng: number,
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number
): number {
  const cosLat = Math.cos(toRad((aLat + bLat + pLat) / 3));
  const kmPerDegLat = 111.32;
  const kmPerDegLng = 111.32 * cosLat;

  const px = (pLng - aLng) * kmPerDegLng;
  const py = (pLat - aLat) * kmPerDegLat;
  const bx = (bLng - aLng) * kmPerDegLng;
  const by = (bLat - aLat) * kmPerDegLat;

  const lenSq = bx * bx + by * by;
  if (lenSq === 0) return Math.hypot(px, py);

  const t = Math.max(0, Math.min(1, (px * bx + py * by) / lenSq));
  const projX = t * bx;
  const projY = t * by;
  return Math.hypot(px - projX, py - projY);
}

/**
 * Distance from point to GeoJSON polyline (`[lng, lat][]`) in km.
 */
export function pointToPolylineDistanceKm(
  lat: number,
  lng: number,
  coords: Array<[number, number]>
): { distanceKm: number; closestIndex: number } {
  if (coords.length === 0) return { distanceKm: Infinity, closestIndex: -1 };
  if (coords.length === 1) {
    return { distanceKm: haversineKm(lat, lng, coords[0][1], coords[0][0]), closestIndex: 0 };
  }

  let best = Infinity;
  let closestIndex = 0;

  // Step through every segment for accuracy on realistic road geometry
  for (let i = 0; i < coords.length - 1; i++) {
    const a = coords[i];
    const b = coords[i + 1];
    const d = pointToSegmentDistanceKm(lat, lng, a[1], a[0], b[1], b[0]);
    if (d < best) {
      best = d;
      closestIndex = i;
    }
  }
  return { distanceKm: best, closestIndex };
}

/**
 * Sample N evenly spaced `[lng, lat]` coordinates along a polyline.
 */
export function samplePolyline(
  coords: Array<[number, number]>,
  count: number
): Array<[number, number]> {
  if (coords.length <= count) return coords;
  if (count <= 1) return [coords[0]];
  const result: Array<[number, number]> = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.round((i / (count - 1)) * (coords.length - 1));
    result.push(coords[idx]);
  }
  return result;
}

export function polylineLengthKm(coords: Array<[number, number]>): number {
  let total = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    total += haversineKm(coords[i][1], coords[i][0], coords[i + 1][1], coords[i + 1][0]);
  }
  return total;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
