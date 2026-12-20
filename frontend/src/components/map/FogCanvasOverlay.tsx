import React, { useEffect, useRef } from 'react';
import type maplibregl from 'maplibre-gl';
import type { WeatherPoint } from '../../types/domain';

interface FogCanvasOverlayProps {
  mapRef: React.MutableRefObject<maplibregl.Map | null>;
  weatherPoints: WeatherPoint[];
  enabled: boolean;
}

interface MistPuff {
  pointIdx: number;
  offsetX: number;
  offsetY: number;
  phase: number;
  scale: number;
  speed: number;
}

/**
 * Projects realistic multi-layered drifting atmospheric fog directly over
 * geographic route coordinates with fogRiskScore >= 22.
 * Density, radius, and drift respond strictly to fogRiskScore, visibilityMeters, and wind.
 * Transparently layered — does NOT represent camera-detected fog.
 */
export const FogCanvasOverlay: React.FC<FogCanvasOverlayProps> = ({ mapRef, weatherPoints, enabled }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const puffsRef = useRef<MistPuff[]>([]);

  useEffect(() => {
    // Generate deterministic mist bank puffs anchored to each foggy weather coordinate
    const puffs: MistPuff[] = [];
    weatherPoints.forEach((pt, idx) => {
      if (pt.fogRiskScore < 22) return;
      const count = pt.fogRiskScore >= 72 ? 6 : pt.fogRiskScore >= 48 ? 4 : 3;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + idx * 0.7;
        const radius = 14 + (i % 3) * 18;
        puffs.push({
          pointIdx: idx,
          offsetX: Math.cos(angle) * radius,
          offsetY: Math.sin(angle) * radius * 0.72,
          phase: idx * 1.1 + i * 0.9,
          scale: 0.75 + (i % 3) * 0.28,
          speed: 0.3 + ((i + idx) % 4) * 0.14,
        });
      }
    });
    puffsRef.current = puffs;
  }, [weatherPoints]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = parent.clientWidth * dpr;
      canvas.height = parent.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = (timeMs: number) => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      ctx.clearRect(0, 0, w, h);

      const map = mapRef.current;
      if (enabled && map && weatherPoints.length > 0 && puffsRef.current.length > 0) {
        const t = timeMs / 1000;
        const zoom = map.getZoom();
        // Scale fog radius smoothly with zoom so it stays realistic over road corridors
        const zoomScale = Math.max(0.42, Math.min(2.4, Math.pow(2, (zoom - 8.2) * 0.52)));

        ctx.save();
        ctx.globalCompositeOperation = 'screen';

        for (const puff of puffsRef.current) {
          const pt = weatherPoints[puff.pointIdx];
          if (!pt) continue;
          const projected = map.project([pt.lng, pt.lat]);
          if (projected.x < -180 || projected.x > w + 180 || projected.y < -180 || projected.y > h + 180) {
            continue;
          }

          const intensity = Math.max(0.15, Math.min(1, (pt.fogRiskScore - 15) / 80));
          const windRad = (((pt.windDirectionDeg ?? 60) + 180) * Math.PI) / 180;
          const driftMag = Math.sin(t * puff.speed + puff.phase) * 14 * zoomScale;
          const cx = projected.x + puff.offsetX * zoomScale + Math.cos(windRad) * driftMag;
          const cy = projected.y + puff.offsetY * zoomScale + Math.sin(windRad) * driftMag * 0.65;
          const radius = (42 + intensity * 64) * puff.scale * zoomScale;

          const grad = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius);
          const alpha = (0.06 + intensity * 0.16) * (0.85 + 0.15 * Math.sin(t * 0.7 + puff.phase));

          if (pt.fogRiskLevel === 'SEVERE') {
            grad.addColorStop(0, `rgba(226, 232, 240, ${alpha * 1.45})`);
            grad.addColorStop(0.42, `rgba(248, 113, 113, ${alpha * 0.42})`);
            grad.addColorStop(0.72, `rgba(203, 213, 225, ${alpha * 0.35})`);
            grad.addColorStop(1, 'rgba(148, 163, 184, 0)');
          } else if (pt.fogRiskLevel === 'HIGH') {
            grad.addColorStop(0, `rgba(226, 232, 240, ${alpha * 1.15})`);
            grad.addColorStop(0.5, `rgba(251, 146, 60, ${alpha * 0.25})`);
            grad.addColorStop(1, 'rgba(148, 163, 184, 0)');
          } else {
            grad.addColorStop(0, `rgba(226, 232, 240, ${alpha * 0.9})`);
            grad.addColorStop(0.55, `rgba(251, 191, 36, ${alpha * 0.16})`);
            grad.addColorStop(1, 'rgba(148, 163, 184, 0)');
          }

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [mapRef, weatherPoints, enabled]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-10 h-full w-full"
      aria-hidden="true"
    />
  );
};
