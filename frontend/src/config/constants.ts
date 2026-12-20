import type { HazardCategory, PlaceSuggestion, SafeStopFacility } from '../types/domain';

export const DEFAULT_ORIGIN: PlaceSuggestion = {
  name: 'Vijayawada',
  displayName: 'Vijayawada, Andhra Pradesh, India',
  lat: 16.5062,
  lng: 80.648,
  source: 'CURATED_INDIA',
};

export const DEFAULT_DESTINATION: PlaceSuggestion = {
  name: 'Hyderabad',
  displayName: 'Hyderabad, Telangana, India',
  lat: 17.385,
  lng: 78.4867,
  source: 'CURATED_INDIA',
};

export const INDIA_MAJOR_CITIES: PlaceSuggestion[] = [
  DEFAULT_ORIGIN,
  DEFAULT_DESTINATION,
  { name: 'Suryapet', displayName: 'Suryapet, Telangana, India', lat: 17.1415, lng: 79.6236, source: 'CURATED_INDIA' },
  { name: 'Nalgonda', displayName: 'Nalgonda, Telangana, India', lat: 17.0575, lng: 79.2684, source: 'CURATED_INDIA' },
  { name: 'Khammam', displayName: 'Khammam, Telangana, India', lat: 17.2473, lng: 80.1514, source: 'CURATED_INDIA' },
  { name: 'Warangal', displayName: 'Warangal, Telangana, India', lat: 17.9689, lng: 79.5941, source: 'CURATED_INDIA' },
  { name: 'Guntur', displayName: 'Guntur, Andhra Pradesh, India', lat: 16.3067, lng: 80.4365, source: 'CURATED_INDIA' },
  { name: 'Visakhapatnam', displayName: 'Visakhapatnam, Andhra Pradesh, India', lat: 17.6868, lng: 83.2185, source: 'CURATED_INDIA' },
  { name: 'Bengaluru', displayName: 'Bengaluru, Karnataka, India', lat: 12.9716, lng: 77.5946, source: 'CURATED_INDIA' },
  { name: 'Chennai', displayName: 'Chennai, Tamil Nadu, India', lat: 13.0827, lng: 80.2707, source: 'CURATED_INDIA' },
  { name: 'Delhi', displayName: 'New Delhi, Delhi, India', lat: 28.6139, lng: 77.209, source: 'CURATED_INDIA' },
  { name: 'Agra', displayName: 'Agra, Uttar Pradesh, India', lat: 27.1767, lng: 78.0081, source: 'CURATED_INDIA' },
  { name: 'Lucknow', displayName: 'Lucknow, Uttar Pradesh, India', lat: 26.8467, lng: 80.9462, source: 'CURATED_INDIA' },
  { name: 'Chandigarh', displayName: 'Chandigarh, India', lat: 30.7333, lng: 76.7794, source: 'CURATED_INDIA' },
  { name: 'Jaipur', displayName: 'Jaipur, Rajasthan, India', lat: 26.9124, lng: 75.7873, source: 'CURATED_INDIA' },
  { name: 'Mumbai', displayName: 'Mumbai, Maharashtra, India', lat: 19.076, lng: 72.8777, source: 'CURATED_INDIA' },
  { name: 'Pune', displayName: 'Pune, Maharashtra, India', lat: 18.5204, lng: 73.8567, source: 'CURATED_INDIA' },
  { name: 'Nagpur', displayName: 'Nagpur, Maharashtra, India', lat: 21.1458, lng: 79.0882, source: 'CURATED_INDIA' },
  { name: 'Kolkata', displayName: 'Kolkata, West Bengal, India', lat: 22.5726, lng: 88.3639, source: 'CURATED_INDIA' },
  { name: 'Tirupati', displayName: 'Tirupati, Andhra Pradesh, India', lat: 13.6288, lng: 79.4192, source: 'CURATED_INDIA' },
];

export const EMERGENCY_NUMBERS = [
  { number: '112', label: 'National Emergency (ERSS)', detail: 'Police, Fire & Ambulance' },
  { number: '108', label: 'Medical Ambulance', detail: '24x7 Emergency Response (AP/TS)' },
  { number: '1033', label: 'NHAI Highway Helpline', detail: 'National Highway breakdown & hazards' },
  { number: '1073', label: 'Road Accident Helpline', detail: 'Highway patrol dispatch' },
];

export const HAZARD_CATEGORY_META: Record<
  HazardCategory,
  { label: string; color: string; shortCode: string }
> = {
  POTHOLE: { label: 'Pothole', color: '#f59e0b', shortCode: 'PH' },
  ACCIDENT: { label: 'Accident', color: '#ef4444', shortCode: 'AC' },
  FLOODING: { label: 'Flooding', color: '#3b82f6', shortCode: 'FL' },
  ROADBLOCK: { label: 'Roadblock', color: '#dc2626', shortCode: 'RB' },
  POOR_VISIBILITY: { label: 'Poor Visibility', color: '#94a3b8', shortCode: 'FG' },
  FALLEN_TREE: { label: 'Fallen Tree', color: '#22c55e', shortCode: 'TR' },
  DAMAGED_ROAD: { label: 'Damaged Road', color: '#f97316', shortCode: 'DR' },
  CONSTRUCTION: { label: 'Construction', color: '#eab308', shortCode: 'CW' },
  OTHER: { label: 'Other Obstacle', color: '#a855f7', shortCode: 'OT' },
};

// Reference NH-65 corridor stops used ONLY when Overpass API is unavailable or rate-limited
export const NH65_REFERENCE_STOPS: SafeStopFacility[] = [
  {
    id: 'ref-stop-nandigama-fuel',
    name: 'Nandigama Highway Fuel & Rest Plaza (Ref)',
    type: 'FUEL',
    lat: 16.7745,
    lng: 80.2879,
    highwayRef: 'NH 65',
    source: 'VERIFIED_CORRIDOR_REFERENCE',
  },
  {
    id: 'ref-stop-kodad-plaza',
    name: 'Kodad Wayside Amenity & Parking (Ref)',
    type: 'REST_AREA',
    lat: 16.9985,
    lng: 79.9612,
    highwayRef: 'NH 65',
    source: 'VERIFIED_CORRIDOR_REFERENCE',
  },
  {
    id: 'ref-stop-suryapet-hosp',
    name: 'Government General Hospital, Suryapet (Ref)',
    type: 'HOSPITAL',
    lat: 17.1363,
    lng: 79.6226,
    highwayRef: 'NH 65',
    source: 'VERIFIED_CORRIDOR_REFERENCE',
  },
  {
    id: 'ref-stop-suryapet-fuel',
    name: 'Suryapet Bypass Fuel & Parking Bay (Ref)',
    type: 'PARKING',
    lat: 17.1492,
    lng: 79.591,
    highwayRef: 'NH 65',
    source: 'VERIFIED_CORRIDOR_REFERENCE',
  },
  {
    id: 'ref-stop-narketpally-fuel',
    name: 'Narketpally Highway Service Area (Ref)',
    type: 'FUEL',
    lat: 17.1945,
    lng: 79.198,
    highwayRef: 'NH 65',
    source: 'VERIFIED_CORRIDOR_REFERENCE',
  },
  {
    id: 'ref-stop-choutuppal-hosp',
    name: 'Area Hospital Choutuppal (Ref)',
    type: 'HOSPITAL',
    lat: 17.2535,
    lng: 78.8942,
    highwayRef: 'NH 65',
    source: 'VERIFIED_CORRIDOR_REFERENCE',
  },
  {
    id: 'ref-stop-vijayawada-hosp',
    name: 'GGH Vijayawada Emergency Wing (Ref)',
    type: 'HOSPITAL',
    lat: 16.5162,
    lng: 80.6695,
    highwayRef: 'NH 65',
    source: 'VERIFIED_CORRIDOR_REFERENCE',
  },
  {
    id: 'ref-stop-hyd-kamineni',
    name: 'LB Nagar Emergency Care Corridor (Ref)',
    type: 'HOSPITAL',
    lat: 17.3457,
    lng: 78.5522,
    highwayRef: 'NH 65',
    source: 'VERIFIED_CORRIDOR_REFERENCE',
  },
];

export const MAPTILER_KEY = import.meta.env.VITE_MAPTILER_KEY ?? '';
export const OSRM_BASE_URL = (import.meta.env.VITE_OSRM_BASE_URL ?? 'https://router.project-osrm.org').replace(/\/$/, '');
export const NOMINATIM_BASE_URL = (import.meta.env.VITE_NOMINATIM_BASE_URL ?? 'https://nominatim.openstreetmap.org').replace(/\/$/, '');
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api').replace(/\/$/, '');
export const MAPILLARY_TOKEN = import.meta.env.VITE_MAPILLARY_TOKEN ?? '';
