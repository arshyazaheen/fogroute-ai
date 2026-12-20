import React, { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import {
  Crosshair,
  Layers,
  CloudFog,
  Fuel,
  Plus,
  Minus,
  Compass,
  Maximize2,
} from 'lucide-react';
import { HAZARD_CATEGORY_META, MAPTILER_KEY } from '../../config/constants';
import { computeBounds, formatVisibility, riskColor } from '../../lib/geo';
import type {
  EvaluatedRoute,
  HazardReport,
  LatLng,
  MapStyleMode,
  RawRouteOption,
  SafeStopFacility,
} from '../../types/domain';
import { FogCanvasOverlay } from './FogCanvasOverlay';

interface NavigationMapProps {
  origin: LatLng;
  originName: string;
  destination: LatLng;
  destinationName: string;
  userLocation: LatLng | null;
  rawRoutes: RawRouteOption[];
  evaluatedRoutes: EvaluatedRoute[];
  selectedRouteId: string | null;
  onSelectRoute: (id: string) => void;
  hazards: HazardReport[];
  safeStops: SafeStopFacility[];
  focusedStopId?: string | null;
  mapStyle: MapStyleMode;
  onChangeMapStyle: (style: MapStyleMode) => void;
  onLocateUser: () => void;
  onConfirmHazard?: (id: string) => void;
  onDisputeHazard?: (id: string) => void;
  showControls?: boolean;
  className?: string;
}

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeImageUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw) || raw.startsWith('/api/uploads/local/')) {
    return escapeHtml(raw);
  }
  return null;
}

function getStyleSpec(mode: MapStyleMode): string | maplibregl.StyleSpecification {
  if (mode === 'maptiler' && MAPTILER_KEY) {
    return `https://api.maptiler.com/maps/streets-v2-dark/style.json?key=${MAPTILER_KEY}`;
  }
  if (mode === 'dark') {
    return 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
  }
  if (mode === 'streets') {
    return {
      version: 8,
      sources: {
        osm: {
          type: 'raster',
          tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
          attribution: '© OpenStreetMap contributors',
        },
      },
      layers: [{ id: 'osm-layer', type: 'raster', source: 'osm' }],
    };
  }
  // satellite (Esri World Imagery + Esri Reference Boundaries & Places — no API key watermark)
  return {
    version: 8,
    sources: {
      esri: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        attribution: 'Imagery © Esri, Maxar, Earthstar Geographics | Boundaries © Esri',
      },
      esriPlaces: {
        type: 'raster',
        tiles: [
          'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
      },
    },
    layers: [
      { id: 'esri-sat', type: 'raster', source: 'esri' },
      { id: 'esri-places', type: 'raster', source: 'esriPlaces', paint: { 'raster-opacity': 0.92 } },
    ],
  };
}

export const NavigationMap: React.FC<NavigationMapProps> = ({
  origin,
  originName,
  destination,
  destinationName,
  userLocation,
  rawRoutes,
  evaluatedRoutes,
  selectedRouteId,
  onSelectRoute,
  hazards,
  safeStops,
  focusedStopId,
  mapStyle,
  onChangeMapStyle,
  onLocateUser,
  onConfirmHazard,
  onDisputeHazard,
  showControls = true,
  className = 'h-full w-full',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const stopMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const lastStyleModeRef = useRef<MapStyleMode>(mapStyle);
  const drawRouteLayersRef = useRef<() => void>(() => {});
  const onSelectRouteRef = useRef(onSelectRoute);
  onSelectRouteRef.current = onSelectRoute;
  const [mapReady, setMapReady] = useState(false);
  const [styleRevision, setStyleRevision] = useState(0);
  const [showFogOverlay, setShowFogOverlay] = useState(true);
  const [showSafeStops, setShowSafeStops] = useState(true);
  const [showLayersMenu, setShowLayersMenu] = useState(false);

  const selectedEval = evaluatedRoutes.find((r) => r.id === selectedRouteId) ?? evaluatedRoutes[0];
  const selectedRaw = rawRoutes.find((r) => r.id === selectedRouteId) ?? rawRoutes[0];

  // Initialize MapLibre GL JS instance once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: getStyleSpec(mapStyle),
      center: [79.58, 16.96], // Andhra Pradesh / Telangana corridor (Vijayawada ↔ Hyderabad)
      zoom: 7.4,
      pitch: 18,
      attributionControl: { compact: true },
    });

    map.on('load', () => {
      setMapReady(true);
      drawRouteLayersRef.current();
      setStyleRevision((r) => r + 1);
    });

    map.on('style.load', () => {
      drawRouteLayersRef.current();
      setStyleRevision((r) => r + 1);
    });

    // Self-heal if MapLibre finishes replacing a style after switching basemaps
    map.on('idle', () => {
      if (!map.getLayer('active-route-segments')) {
        drawRouteLayersRef.current();
      }
    });

    mapRef.current = map;
    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch tile provider cleanly (diff: false ensures MapLibre cleanly replaces style and fires style.load)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || lastStyleModeRef.current === mapStyle) return;
    lastStyleModeRef.current = mapStyle;
    map.once('style.load', () => {
      drawRouteLayersRef.current();
      setStyleRevision((r) => r + 1);
    });
    map.setStyle(getStyleSpec(mapStyle), { diff: false });
  }, [mapStyle]);

  // Draw route geometry + soft-edge corridor fog halo layers
  useEffect(() => {
    const drawRouteLayers = () => {
      const map = mapRef.current;
      if (!map || !map.getStyle()) return;

      try {
        // Clean previous custom layers/sources
        const layerIds = [
          'active-route-fog-halo',
          'active-route-segments',
          'active-route-casing',
          'alt-routes-line',
        ];
        for (const lid of layerIds) {
          if (map.getLayer(lid)) map.removeLayer(lid);
        }
        ['active-route-segments-src', 'alt-routes-src'].forEach((sid) => {
          if (map.getSource(sid)) map.removeSource(sid);
        });

        if (rawRoutes.length === 0) return;

        // Alternative routes
        const altFeatures = rawRoutes
          .filter((r) => r.id !== selectedRouteId)
          .map((r) => ({
            type: 'Feature' as const,
            properties: { id: r.id, name: r.name },
            geometry: { type: 'LineString' as const, coordinates: r.coordinates },
          }));

        map.addSource('alt-routes-src', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: altFeatures },
        });

        map.addLayer({
          id: 'alt-routes-line',
          type: 'line',
          source: 'alt-routes-src',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': mapStyle === 'streets' ? '#334155' : '#94a3b8',
            'line-width': 5,
            'line-opacity': mapStyle === 'streets' ? 0.65 : 0.6,
            'line-dasharray': [2, 1.5],
          },
        });

        // Active route segmented risk polylines
        const segFeatures =
          selectedEval && selectedEval.segments.length > 0
            ? selectedEval.segments.map((seg) => ({
                type: 'Feature' as const,
                properties: {
                  color: riskColor(seg.fogRiskLevel),
                  fogScore: seg.fogRiskScore,
                  level: seg.fogRiskLevel,
                },
                geometry: { type: 'LineString' as const, coordinates: seg.coordinates },
              }))
            : selectedRaw
              ? [
                  {
                    type: 'Feature' as const,
                    properties: { color: '#22d3ee', fogScore: 0, level: 'LOW' },
                    geometry: { type: 'LineString' as const, coordinates: selectedRaw.coordinates },
                  },
                ]
              : [];

        map.addSource('active-route-segments-src', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: segFeatures },
        });

        // Outer blurred fog band along road corridor for moderate/high/severe stretches
        if (showFogOverlay) {
          map.addLayer({
            id: 'active-route-fog-halo',
            type: 'line',
            source: 'active-route-segments-src',
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: {
              'line-color': [
                'match',
                ['get', 'level'],
                'SEVERE', '#cbd5e1',
                'HIGH', '#e2e8f0',
                'MODERATE', '#cbd5e1',
                'transparent',
              ],
              'line-width': [
                'match',
                ['get', 'level'],
                'SEVERE', 38,
                'HIGH', 28,
                'MODERATE', 18,
                0,
              ],
              'line-blur': 16,
              'line-opacity': [
                'match',
                ['get', 'level'],
                'SEVERE', 0.45,
                'HIGH', 0.3,
                'MODERATE', 0.16,
                0,
              ],
            },
          });
        }

        // Crisp dark road casing for contrast over dark, street, or satellite maps
        map.addLayer({
          id: 'active-route-casing',
          type: 'line',
          source: 'active-route-segments-src',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#020617',
            'line-width': 10,
            'line-opacity': 0.85,
          },
        });

        // Core risk-tinted highway geometry
        map.addLayer({
          id: 'active-route-segments',
          type: 'line',
          source: 'active-route-segments-src',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': ['get', 'color'],
            'line-width': 5.5,
            'line-opacity': 0.96,
          },
        });
      } catch {
        // Style is still mid-transition; style.load / idle listeners will re-invoke drawRouteLayersRef.current()
      }
    };

    drawRouteLayersRef.current = drawRouteLayers;
    if (mapReady) {
      drawRouteLayers();
    }

    const map = mapRef.current;
    if (!map) return;

    const handleAltClick = (e: maplibregl.MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.id;
      if (id) onSelectRouteRef.current(String(id));
    };
    const handleAltEnter = () => {
      map.getCanvas().style.cursor = 'pointer';
    };
    const handleAltLeave = () => {
      map.getCanvas().style.cursor = '';
    };

    map.on('click', 'alt-routes-line', handleAltClick);
    map.on('mouseenter', 'alt-routes-line', handleAltEnter);
    map.on('mouseleave', 'alt-routes-line', handleAltLeave);

    return () => {
      map.off('click', 'alt-routes-line', handleAltClick);
      map.off('mouseenter', 'alt-routes-line', handleAltEnter);
      map.off('mouseleave', 'alt-routes-line', handleAltLeave);
    };
  }, [mapReady, mapStyle, styleRevision, rawRoutes, evaluatedRoutes, selectedRouteId, selectedEval, selectedRaw, showFogOverlay]);

  // Fit bounds when route changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !selectedRaw) return;
    const bounds = computeBounds(selectedRaw.coordinates);
    if (bounds) {
      map.fitBounds(bounds, { padding: { top: 82, bottom: 96, left: 78, right: 86 }, maxZoom: 12, duration: 700 });
    }
  }, [mapReady, selectedRaw?.id, selectedRaw?.coordinates.length]);

  // Render interactive DOM markers (origin, destination, GPS, visibility warnings, hazards, safe stops)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    stopMarkersRef.current.clear();

    // Origin marker
    const origEl = document.createElement('div');
    origEl.className = 'flex items-center justify-center w-7 h-7 rounded-full bg-cyan-400 text-slate-950 font-bold text-xs border-2 border-slate-950 shadow-lg shadow-cyan-500/40';
    origEl.textContent = 'A';
    markersRef.current.push(
      new maplibregl.Marker({ element: origEl })
        .setLngLat([origin.lng, origin.lat])
        .setPopup(new maplibregl.Popup({ offset: 18 }).setHTML(`<div class="text-xs font-semibold">Origin: ${escapeHtml(originName)}</div>`))
        .addTo(map)
    );

    // Destination marker
    const destEl = document.createElement('div');
    destEl.className = 'flex items-center justify-center w-7 h-7 rounded-full bg-emerald-400 text-slate-950 font-bold text-xs border-2 border-slate-950 shadow-lg shadow-emerald-500/40';
    destEl.textContent = 'B';
    markersRef.current.push(
      new maplibregl.Marker({ element: destEl })
        .setLngLat([destination.lng, destination.lat])
        .setPopup(new maplibregl.Popup({ offset: 18 }).setHTML(`<div class="text-xs font-semibold">Destination: ${escapeHtml(destinationName)}</div>`))
        .addTo(map)
    );

    // Live user GPS marker
    if (userLocation) {
      const gpsEl = document.createElement('div');
      gpsEl.className = 'w-4 h-4 rounded-full bg-blue-400 border-2 border-white shadow-lg pulse-hazard';
      markersRef.current.push(
        new maplibregl.Marker({ element: gpsEl })
          .setLngLat([userLocation.lng, userLocation.lat])
          .setPopup(new maplibregl.Popup({ offset: 12 }).setHTML('<div class="text-xs">Your GPS Location</div>'))
          .addTo(map)
      );
    }

    // Fog / visibility warning badges along active route
    if (showFogOverlay && selectedEval) {
      selectedEval.weatherPoints.forEach((wp) => {
        if (wp.fogRiskScore < 25) return;
        const badge = document.createElement('div');
        const bg =
          wp.fogRiskLevel === 'SEVERE'
            ? 'bg-red-600/95 border-red-300/60 pulse-severe'
            : wp.fogRiskLevel === 'HIGH'
              ? 'bg-orange-600/95 border-orange-300/60'
              : 'bg-amber-600/90 border-amber-300/60';
        badge.className = `px-1.5 py-0.5 rounded-full border text-[10px] font-bold text-white shadow-lg cursor-pointer whitespace-nowrap ${bg}`;
        const visLabel = wp.visibilityMeters !== null && wp.visibilityMeters <= 4000 ? 'Fog' : 'Mist';
        badge.textContent = `${visLabel} ${formatVisibility(wp.visibilityMeters)}`;

        const popupHtml = `
          <div class="space-y-1 text-xs">
            <div class="font-bold text-white">${escapeHtml(wp.label || 'Route Segment')} — ${escapeHtml(wp.fogRiskLevel)} (${wp.fogRiskScore}/100)</div>
            <div class="text-slate-300">${escapeHtml(wp.weatherDescription)}</div>
            <div class="grid grid-cols-2 gap-1 pt-1 text-[11px] text-slate-300">
              <span>Vis: <b>${formatVisibility(wp.visibilityMeters)}</b></span>
              <span>RH: <b>${wp.humidityPct ?? '—'}%</b></span>
              <span>Temp: <b>${wp.temperatureC ?? '—'}°C</b></span>
              <span>Wind: <b>${wp.windSpeedKmh ?? '—'} km/h</b></span>
            </div>
            <div class="pt-1 text-[10px] text-cyan-300">Source: ${escapeHtml(wp.provenance.replace(/_/g, ' '))}</div>
          </div>
        `;
        markersRef.current.push(
          new maplibregl.Marker({ element: badge })
            .setLngLat([wp.lng, wp.lat])
            .setPopup(new maplibregl.Popup({ offset: 14 }).setHTML(popupHtml))
            .addTo(map)
        );
      });
    }

    // Hazard report pins
    hazards.forEach((h) => {
      if (h.verificationStatus === 'EXPIRED' || h.verificationStatus === 'REJECTED') return;
      const meta = HAZARD_CATEGORY_META[h.category];
      const pin = document.createElement('div');
      pin.className = `flex items-center justify-center w-6 h-6 rounded-full border-2 border-white/90 text-[9px] font-extrabold text-white shadow-xl cursor-pointer ${
        h.severity >= 4 ? 'pulse-hazard' : ''
      }`;
      pin.style.backgroundColor = meta.color;
      pin.textContent = meta.shortCode;

      const safePhoto = safeImageUrl(h.photoUrl);
      const locText = escapeHtml(h.locationLabel || h.highwayRef || `${h.lat.toFixed(3)}, ${h.lng.toFixed(3)}`);
      const popupContainer = document.createElement('div');
      popupContainer.className = 'space-y-1.5 text-xs';
      const sourceLabel =
        h.source === 'DEMO_SEED'
          ? 'DEMO SEED'
          : h.source === 'AUTHORITY_ENTRY'
            ? 'OFFICIAL'
            : 'COMMUNITY REPORTED';
      popupContainer.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <span class="font-bold text-white">${escapeHtml(meta.label)}</span>
          <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300">${escapeHtml(h.verificationStatus.replace(/_/g, ' '))}</span>
        </div>
        <div class="text-slate-300">${escapeHtml(h.description)}</div>
        <div class="text-[10px] text-slate-400">
          ${locText} · Conf: <b>${h.confidenceScore}%</b> · Sev: <b>${h.severity}/5</b>
        </div>
        ${safePhoto ? `<img src="${safePhoto}" alt="Hazard photo" class="w-full h-24 object-cover rounded-lg border border-slate-700" />` : ''}
        <div class="flex items-center gap-2 pt-1">
          <button data-action="confirm" class="flex-1 px-2 py-1 rounded bg-emerald-600/85 hover:bg-emerald-500 text-white text-[10px] font-semibold cursor-pointer">Confirm (${h.confirmations.length})</button>
          <button data-action="dispute" class="flex-1 px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 text-slate-100 text-[10px] font-semibold cursor-pointer">Dispute (${h.disputes.length})</button>
        </div>
        <div class="text-[9px] text-slate-500">${escapeHtml(h.id)} · ${escapeHtml(sourceLabel)}</div>
      `;

      popupContainer.querySelector('[data-action="confirm"]')?.addEventListener('click', () => {
        onConfirmHazard?.(h.id);
      });
      popupContainer.querySelector('[data-action="dispute"]')?.addEventListener('click', () => {
        onDisputeHazard?.(h.id);
      });

      markersRef.current.push(
        new maplibregl.Marker({ element: pin })
          .setLngLat([h.lng, h.lat])
          .setPopup(new maplibregl.Popup({ offset: 14 }).setDOMContent(popupContainer))
          .addTo(map)
      );
    });

    // Safe stopping facility pins
    if (showSafeStops) {
      safeStops.slice(0, 12).forEach((s) => {
        const stopEl = document.createElement('div');
        const color =
          s.type === 'HOSPITAL'
            ? 'bg-rose-500'
            : s.type === 'FUEL'
              ? 'bg-sky-500'
              : s.type === 'POLICE'
                ? 'bg-indigo-500'
                : 'bg-teal-500';
        stopEl.className = `flex items-center justify-center w-5 h-5 rounded-md ${color} text-[9px] font-bold text-white border border-white/70 shadow cursor-pointer`;
        stopEl.textContent = s.type === 'HOSPITAL' ? 'H' : s.type === 'FUEL' ? 'F' : s.type === 'POLICE' ? 'P' : 'R';
        const stopMarker = new maplibregl.Marker({ element: stopEl })
          .setLngLat([s.lng, s.lat])
          .setPopup(
            new maplibregl.Popup({ offset: 12 }).setHTML(
              `<div class="text-xs"><div class="font-semibold text-white">${escapeHtml(s.name)}</div><div class="text-[10px] text-slate-300">${escapeHtml(s.type.replace('_', ' '))}${s.distanceKm ? ` · ${s.distanceKm} km` : ''}</div><div class="text-[9px] text-cyan-300">${escapeHtml(s.source)}</div></div>`
            )
          )
          .addTo(map);
        markersRef.current.push(stopMarker);
        stopMarkersRef.current.set(s.id, stopMarker);
      });
    }
  }, [
    mapReady,
    origin,
    originName,
    destination,
    destinationName,
    userLocation,
    selectedEval,
    hazards,
    safeStops,
    showFogOverlay,
    showSafeStops,
    onConfirmHazard,
    onDisputeHazard,
  ]);

  // Pan smoothly and open popup when voice assistant or chip selects a specific safe stop
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !focusedStopId) return;
    const target = safeStops.find((s) => s.id === focusedStopId);
    if (!target) return;
    setShowSafeStops(true);
    map.flyTo({ center: [target.lng, target.lat], zoom: Math.max(map.getZoom(), 11.5), duration: 750 });
    setTimeout(() => {
      stopMarkersRef.current.get(focusedStopId)?.togglePopup();
    }, 450);
  }, [mapReady, focusedStopId, safeStops]);

  const handleFitRoute = () => {
    const map = mapRef.current;
    if (!map || !selectedRaw) return;
    const bounds = computeBounds(selectedRaw.coordinates);
    if (bounds) map.fitBounds(bounds, { padding: 70, maxZoom: 12, duration: 500 });
  };

  return (
    <div className={`relative overflow-hidden ${mapStyle === 'streets' ? 'bg-slate-200' : 'bg-[#060b14]'} ${className}`}>
      <div ref={containerRef} className="h-full w-full" />

      {/* Realistic drifting atmospheric fog projection synchronized to route weather */}
      <FogCanvasOverlay
        mapRef={mapRef}
        weatherPoints={selectedEval?.weatherPoints ?? []}
        enabled={showFogOverlay}
      />

      {/* Map Floating Controls */}
      {showControls && (
        <div className="pointer-events-auto absolute right-3 top-3 z-20 flex flex-col gap-2">
          <div className="flex flex-col overflow-hidden rounded-xl border border-[#243658] bg-[#0a1222]/90 shadow-xl backdrop-blur-md">
            <button
              title="Zoom in"
              onClick={() => mapRef.current?.zoomIn()}
              className="p-2 text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
            </button>
            <div className="h-px bg-[#1f2f4e]" />
            <button
              title="Zoom out"
              onClick={() => mapRef.current?.zoomOut()}
              className="p-2 text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              <Minus className="h-4 w-4" />
            </button>
            <div className="h-px bg-[#1f2f4e]" />
            <button
              title="Reset north"
              onClick={() => mapRef.current?.resetNorthPitch({ duration: 400 })}
              className="p-2 text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              <Compass className="h-4 w-4" />
            </button>
            <div className="h-px bg-[#1f2f4e]" />
            <button
              title="Fit active route"
              onClick={handleFitRoute}
              className="p-2 text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>

          <button
            title="Use my GPS location"
            onClick={onLocateUser}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#243658] bg-[#0a1222]/90 text-cyan-300 shadow-xl backdrop-blur-md hover:bg-[#13203b] cursor-pointer"
          >
            <Crosshair className="h-4 w-4" />
          </button>

          <button
            title="Toggle fog overlay"
            onClick={() => setShowFogOverlay((v) => !v)}
            className={`flex h-9 w-9 items-center justify-center rounded-xl border shadow-xl backdrop-blur-md cursor-pointer ${
              showFogOverlay
                ? 'border-cyan-500/50 bg-cyan-500/20 text-cyan-200'
                : 'border-[#243658] bg-[#0a1222]/90 text-slate-400'
            }`}
          >
            <CloudFog className="h-4 w-4" />
          </button>

          <button
            title="Toggle safe stopping markers"
            onClick={() => setShowSafeStops((v) => !v)}
            className={`flex h-9 w-9 items-center justify-center rounded-xl border shadow-xl backdrop-blur-md cursor-pointer ${
              showSafeStops
                ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200'
                : 'border-[#243658] bg-[#0a1222]/90 text-slate-400'
            }`}
          >
            <Fuel className="h-4 w-4" />
          </button>

          <div className="relative">
            <button
              title="Switch map layer"
              onClick={() => setShowLayersMenu((v) => !v)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#243658] bg-[#0a1222]/90 text-slate-200 shadow-xl backdrop-blur-md hover:bg-[#13203b] cursor-pointer"
            >
              <Layers className="h-4 w-4" />
            </button>
            {showLayersMenu && (
              <div className="absolute right-11 top-0 w-36 rounded-xl border border-[#243658] bg-[#0a1222]/95 p-1.5 shadow-2xl backdrop-blur-md space-y-1">
                {(
                  [
                    { id: 'dark', label: 'Dark Nav' },
                    { id: 'streets', label: 'OSM Streets' },
                    { id: 'satellite', label: 'Satellite' },
                    ...(MAPTILER_KEY ? [{ id: 'maptiler', label: 'MapTiler Dark' }] : []),
                  ] as Array<{ id: MapStyleMode; label: string }>
                ).map((layer) => (
                  <button
                    key={layer.id}
                    onClick={() => {
                      onChangeMapStyle(layer.id);
                      setShowLayersMenu(false);
                    }}
                    className={`w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-medium cursor-pointer ${
                      mapStyle === layer.id
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    {layer.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Subtle Risk Legend */}
      <div className="pointer-events-none absolute bottom-8 right-3 z-20 hidden sm:flex items-center gap-2.5 rounded-full border border-[#243658] bg-[#0a1222]/85 px-3 py-1 text-[10px] font-medium text-slate-300 backdrop-blur-md">
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-400" />Low</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400" />Mod</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-orange-500" />High</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-red-500" />Severe</span>
      </div>
    </div>
  );
};
