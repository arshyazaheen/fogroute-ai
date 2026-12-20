import type { RawRouteOption } from '../types/domain';

/**
 * Fallback real-coordinate highway corridors for Vijayawada → Hyderabad
 * used ONLY when the live OSRM routing server is unreachable or offline.
 * Explicitly labelled `OFFLINE_CORRIDOR_FALLBACK`.
 */
export function buildVijayawadaHyderabadFallbackRoutes(): RawRouteOption[] {
  const nh65: Array<[number, number]> = [
    [80.648, 16.5062], [80.5802, 16.5405], [80.5065, 16.5835], [80.422, 16.6525],
    [80.3401, 16.7161], [80.2879, 16.7745], [80.2194, 16.8271], [80.145, 16.889],
    [80.0972, 16.9278], [80.0321, 16.968], [79.9612, 16.9985], [79.882, 17.041],
    [79.7761, 17.089], [79.685, 17.115], [79.6228, 17.1319], [79.532, 17.148],
    [79.4205, 17.169], [79.315, 17.185], [79.1932, 17.2038], [79.085, 17.229],
    [78.992, 17.241], [78.8981, 17.2562], [78.812, 17.274], [78.725, 17.292],
    [78.645, 17.319], [78.575, 17.338], [78.532, 17.362], [78.4867, 17.385],
  ];

  const southernMiryalguda: Array<[number, number]> = [
    [80.648, 16.5062], [80.515, 16.471], [80.362, 16.432], [80.195, 16.498],
    [80.042, 16.585], [79.895, 16.665], [79.762, 16.752], [79.645, 16.812],
    [79.566, 16.874], [79.435, 16.942], [79.325, 17.015], [79.2683, 17.0725],
    [79.115, 17.112], [78.985, 17.165], [78.865, 17.218], [78.745, 17.252],
    [78.618, 17.298], [78.535, 17.345], [78.4867, 17.385],
  ];

  const northernKhammam: Array<[number, number]> = [
    [80.648, 16.5062], [80.618, 16.662], [80.545, 16.812], [80.425, 16.968],
    [80.312, 17.115], [80.1514, 17.2473], [80.015, 17.358], [79.845, 17.465],
    [79.685, 17.542], [79.525, 17.615], [79.365, 17.652], [79.165, 17.628],
    [78.985, 17.562], [78.825, 17.498], [78.695, 17.448], [78.575, 17.412],
    [78.4867, 17.385],
  ];

  return [
    {
      id: 'route-nh65',
      name: 'NH 65 via Nandigama & Suryapet',
      distanceKm: 274.2,
      durationMin: 278,
      coordinates: nh65,
      highwayRefs: ['NH 65'],
      source: 'OFFLINE_CORRIDOR_FALLBACK',
      steps: [
        { instruction: 'Head northwest out of Vijayawada on NH 65 toward Nandigama', distanceMeters: 48000, durationSec: 3100, roadName: 'NH 65', maneuverType: 'depart', location: [80.648, 16.5062] },
        { instruction: 'Continue on NH 65 across Munneru bridge past Nandigama', distanceMeters: 42000, durationSec: 2500, roadName: 'NH 65', maneuverType: 'continue', location: [80.2879, 16.7745] },
        { instruction: 'Proceed via Kodad bypass toward Suryapet', distanceMeters: 49000, durationSec: 2900, roadName: 'NH 65', maneuverType: 'continue', location: [79.9612, 16.9985] },
        { instruction: 'Follow NH 65 through Suryapet toward Narketpally', distanceMeters: 52000, durationSec: 3000, roadName: 'NH 65', maneuverType: 'continue', location: [79.6228, 17.1319] },
        { instruction: 'Stay on NH 65 past Choutuppal toward LB Nagar', distanceMeters: 62000, durationSec: 3600, roadName: 'NH 65', maneuverType: 'continue', location: [78.8981, 17.2562] },
        { instruction: 'Arrive in central Hyderabad', distanceMeters: 21200, durationSec: 1580, roadName: 'NH 65 / Inner Ring Rd', maneuverType: 'arrive', location: [78.4867, 17.385] },
      ],
    },
    {
      id: 'route-miryalguda',
      name: 'SH 2 / NH 167 via Miryalguda & Nalgonda',
      distanceKm: 291.6,
      durationMin: 312,
      coordinates: southernMiryalguda,
      highwayRefs: ['SH 2', 'NH 167', 'NH 65'],
      source: 'OFFLINE_CORRIDOR_FALLBACK',
      steps: [
        { instruction: 'Exit Vijayawada west toward Guntur–Macherla corridor', distanceMeters: 56000, durationSec: 3800, roadName: 'NH 16 / SH 2', maneuverType: 'depart', location: [80.648, 16.5062] },
        { instruction: 'Continue toward Miryalguda via Piduguralla / Dachepalli', distanceMeters: 94000, durationSec: 5900, roadName: 'NH 167A / SH 2', maneuverType: 'continue', location: [79.895, 16.665] },
        { instruction: 'Pass Miryalguda and continue north toward Nalgonda', distanceMeters: 44000, durationSec: 2800, roadName: 'SH 2', maneuverType: 'turn', modifier: 'right', location: [79.566, 16.874] },
        { instruction: 'Merge toward Choutuppal / NH 65 bypassing Narketpally', distanceMeters: 59000, durationSec: 3800, roadName: 'NH 65 / State Rd', maneuverType: 'merge', location: [79.2683, 17.0725] },
        { instruction: 'Arrive in Hyderabad via LB Nagar', distanceMeters: 38600, durationSec: 2420, roadName: 'NH 65', maneuverType: 'arrive', location: [78.4867, 17.385] },
      ],
    },
    {
      id: 'route-khammam',
      name: 'NH 365A / NH 163 via Khammam & Jangaon',
      distanceKm: 332.4,
      durationMin: 356,
      coordinates: northernKhammam,
      highwayRefs: ['NH 30', 'NH 365A', 'NH 163'],
      source: 'OFFLINE_CORRIDOR_FALLBACK',
      steps: [
        { instruction: 'Head north from Vijayawada on NH 30 toward Tiruvuru / Khammam', distanceMeters: 108000, durationSec: 6900, roadName: 'NH 30 / SH', maneuverType: 'depart', location: [80.648, 16.5062] },
        { instruction: 'Pass Khammam town continuing west-northwest', distanceMeters: 82000, durationSec: 5300, roadName: 'NH 365A', maneuverType: 'turn', modifier: 'left', location: [80.1514, 17.2473] },
        { instruction: 'Connect toward Jangaon / NH 163 highway corridor', distanceMeters: 64000, durationSec: 4100, roadName: 'NH 163', maneuverType: 'continue', location: [79.365, 17.652] },
        { instruction: 'Follow NH 163 past Bhongir / Ghatkesar into Hyderabad', distanceMeters: 78400, durationSec: 5060, roadName: 'NH 163', maneuverType: 'arrive', location: [78.4867, 17.385] },
      ],
    },
  ];
}
