import { z } from 'zod';

export const latLngSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(128),
  phone: z.string().trim().max(24).optional(),
  preferredLanguage: z.enum(['en', 'hi', 'te']).default('en'),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export const hazardCategorySchema = z.enum([
  'POTHOLE',
  'ACCIDENT',
  'FLOODING',
  'ROADBLOCK',
  'POOR_VISIBILITY',
  'FALLEN_TREE',
  'DAMAGED_ROAD',
  'CONSTRUCTION',
  'OTHER',
]);

export const createHazardSchema = z.object({
  lat: z.number().min(5).max(38), // India geographic bounds guard with generous margin
  lng: z.number().min(66).max(99),
  locationLabel: z.string().trim().max(140).optional(),
  highwayRef: z.string().trim().max(40).optional(),
  category: hazardCategorySchema,
  severity: z.number().int().min(1).max(5).default(3),
  description: z.string().trim().min(3).max(600),
  photoUrl: z
    .string()
    .max(500000)
    .refine(
      (val) => /^https?:\/\//i.test(val) || val.startsWith('/api/uploads/local/'),
      'photoUrl must be an http(s) URL or local upload path.'
    )
    .optional(),
  photoKey: z.string().max(300).optional(),
  photoStorageType: z.enum(['s3', 'local', 'none']).optional(),
  reporterLat: z.number().min(-90).max(90).optional(),
  reporterLng: z.number().min(-180).max(180).optional(),
});

export const presignSchema = z.object({
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
});

export const routeCandidateSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(140),
  distanceKm: z.number().min(0).max(10000),
  durationMin: z.number().min(0).max(20000),
  coordinates: z.array(z.tuple([z.number(), z.number()])).min(2).max(5000),
  highwayRefs: z.array(z.string()).optional(),
  vehicleType: z.enum(['CAR', 'TWO_WHEELER', 'BUS', 'TRUCK']).optional(),
});

export const evaluateRoutesSchema = z.object({
  originName: z.string().max(140).default('Origin'),
  destinationName: z.string().max(140).default('Destination'),
  routes: z.array(routeCandidateSchema).min(1).max(6),
  simulateFog: z.boolean().optional(),
  language: z.enum(['en', 'hi', 'te']).default('en'),
});

export const rerouteEvalSchema = z.object({
  currentRouteId: z.string().min(1),
  routes: z.array(routeCandidateSchema).min(1).max(6),
  newHazardIds: z.array(z.string()).optional(),
  simulateFog: z.boolean().optional(),
});

export const weatherRouteSchema = z.object({
  points: z
    .array(
      z.object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        label: z.string().max(100).optional(),
      })
    )
    .min(1)
    .max(15),
  simulateFog: z.boolean().optional(),
});

export const departureAdvisorSchema = z.object({
  points: z
    .array(z.object({ lat: z.number(), lng: z.number(), label: z.string().optional() }))
    .min(1)
    .max(10),
  journeyDurationMin: z.number().min(10).max(3000),
  simulateFog: z.boolean().optional(),
});

export const imageAnalysisSchema = z.object({
  imageBase64: z.string().min(50).max(8_000_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).default('image/jpeg'),
  userHint: z.string().max(300).optional(),
});

export const voiceQuerySchema = z.object({
  query: z.string().trim().min(1).max(400),
  language: z.enum(['en', 'hi', 'te']).default('en'),
  context: z
    .object({
      originName: z.string().optional(),
      destinationName: z.string().optional(),
      routeName: z.string().optional(),
      durationMin: z.number().optional(),
      distanceKm: z.number().optional(),
      fogRiskLevel: z.string().optional(),
      fogRiskScore: z.number().optional(),
      minVisibilityMeters: z.number().nullable().optional(),
      hazardsCount: z.number().optional(),
      topHazardSummary: z.string().optional(),
      provenance: z.string().optional(),
      nextInstruction: z.string().optional(),
      nextDistanceMeters: z.number().optional(),
      recommendedRouteName: z.string().optional(),
      recommendedDurationMin: z.number().optional(),
      recommendedRiskScore: z.number().optional(),
      safeStopsCount: z.number().optional(),
      nearestStopName: z.string().optional(),
      nearestStopType: z.string().optional(),
      nearestStopDistanceKm: z.number().optional(),
      precipitationProbabilityPct: z.number().nullable().optional(),
    })
    .optional(),
});

export const createJourneySchema = z.object({
  originName: z.string().min(1).max(120),
  originCoords: latLngSchema,
  destinationName: z.string().min(1).max(120),
  destinationCoords: latLngSchema,
  selectedRouteName: z.string().min(1).max(140),
  distanceKm: z.number().min(0),
  durationMin: z.number().min(0),
  fogRiskScore: z.number().min(0).max(100),
  overallRiskScore: z.number().min(0).max(100),
  overallRiskLevel: z.enum(['LOW', 'MODERATE', 'HIGH', 'SEVERE']),
  hazardsEncountered: z.number().int().min(0).default(0),
  vehicleType: z.string().default('CAR'),
  status: z.enum(['ACTIVE', 'COMPLETED', 'CANCELLED']).default('ACTIVE'),
  notes: z.string().max(400).optional(),
});

export const createShareSchema = z.object({
  originName: z.string().min(1).max(120),
  destinationName: z.string().min(1).max(120),
  currentLat: z.number().min(-90).max(90),
  currentLng: z.number().min(-180).max(180),
  etaIso: z.string(),
  remainingKm: z.number().min(0),
  fogRiskLevel: z.enum(['LOW', 'MODERATE', 'HIGH', 'SEVERE']).default('LOW'),
  trustedContacts: z.array(z.string().max(120)).max(10).default([]),
});

export const updateShareSchema = z.object({
  currentLat: z.number().min(-90).max(90).optional(),
  currentLng: z.number().min(-180).max(180).optional(),
  etaIso: z.string().optional(),
  remainingKm: z.number().min(0).optional(),
  fogRiskLevel: z.enum(['LOW', 'MODERATE', 'HIGH', 'SEVERE']).optional(),
  active: z.boolean().optional(),
});
