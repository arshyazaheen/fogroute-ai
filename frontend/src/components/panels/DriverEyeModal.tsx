import React, { useEffect } from 'react';
import { Eye, ExternalLink, VideoOff, X } from 'lucide-react';
import type { EvaluatedRoute, HazardReport } from '../../types/domain';
import { formatVisibility } from '../../lib/geo';
import { ProvenanceBadge, RiskPill } from '../layout/DataBadge';

interface DriverEyeModalProps {
  route: EvaluatedRoute | undefined;
  hazards: HazardReport[];
  onClose: () => void;
}

/**
 * Driver-Eye Road View modal.
 * Strictly honest: displays explicit notice when live road camera feeds are unavailable,
 * shows authorized uploaded hazard photographs (if any) and deep-links to real Street View / Mapillary.
 */
export const DriverEyeModal: React.FC<DriverEyeModalProps> = ({ route, hazards, onClose }) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const midPt = route?.weatherPoints[Math.floor((route.weatherPoints.length ?? 1) / 2)];
  const lat = midPt?.lat ?? 17.1319;
  const lng = midPt?.lng ?? 79.6228;
  const photos = hazards.filter((h) => Boolean(h.photoUrl));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Driver-Eye Road View"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[#243658] bg-[#0b1324] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#1d2d4a] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Eye className="h-5 w-5 text-cyan-400" />
            <h2 className="text-base font-bold text-white">Driver-Eye Road View</h2>
          </div>
          <button
            type="button"
            aria-label="Close Driver-Eye view"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Honest Live Camera Status Banner */}
          <div className="rounded-xl border border-amber-500/40 bg-amber-950/35 p-4 flex items-start gap-3">
            <VideoOff className="h-6 w-6 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-amber-200">
                Live Road Camera Feed Unavailable
              </div>
              <p className="mt-1 text-xs leading-relaxed text-amber-100/80">
                Real-time CCTV highway feeds are not connected for this corridor. FogRoute AI never
                fabricates simulated video or pretends static images are live footage. Use the
                verified street-level imagery links and atmospheric risk indicators below.
              </p>
            </div>
          </div>

          {midPt && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl border border-[#1e2d4a] bg-[#0f192e] p-3">
                <div className="text-[10px] uppercase text-slate-400">Visibility</div>
                <div className="mt-1 text-lg font-bold text-white">{formatVisibility(midPt.visibilityMeters)}</div>
              </div>
              <div className="rounded-xl border border-[#1e2d4a] bg-[#0f192e] p-3">
                <div className="text-[10px] uppercase text-slate-400">Fog Risk</div>
                <div className="mt-1"><RiskPill level={midPt.fogRiskLevel} score={midPt.fogRiskScore} /></div>
              </div>
              <div className="rounded-xl border border-[#1e2d4a] bg-[#0f192e] p-3">
                <div className="text-[10px] uppercase text-slate-400">Humidity</div>
                <div className="mt-1 text-lg font-bold text-cyan-300">{midPt.humidityPct ?? '—'}%</div>
              </div>
              <div className="rounded-xl border border-[#1e2d4a] bg-[#0f192e] p-3">
                <div className="text-[10px] uppercase text-slate-400">Source</div>
                <div className="mt-1"><ProvenanceBadge provenance={midPt.provenance} compact /></div>
              </div>
            </div>
          )}

          {/* External legitimate street-level links */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <a
              href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between rounded-xl border border-[#243658] bg-[#101c33] px-4 py-3 text-xs font-semibold text-cyan-300 hover:border-cyan-400"
            >
              Open Google Street View ({lat.toFixed(3)}, {lng.toFixed(3)})
              <ExternalLink className="h-4 w-4" />
            </a>
            <a
              href={`https://www.mapillary.com/app/?lat=${lat}&lng=${lng}&z=15`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between rounded-xl border border-[#243658] bg-[#101c33] px-4 py-3 text-xs font-semibold text-emerald-300 hover:border-emerald-400"
            >
              Open Mapillary Open Street Imagery
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>

          {/* Authorized uploaded road photographs */}
          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Authorized User-Uploaded Road Photographs ({photos.length})
            </div>
            {photos.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#243658] py-6 text-center text-xs text-slate-400">
                No uploaded road photographs on this route yet. Submit a hazard report with a photo to inspect it here.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-48 overflow-y-auto">
                {photos.map((p) => (
                  <div key={p.id} className="overflow-hidden rounded-xl border border-[#243658] bg-[#0f192e]">
                    <img src={p.photoUrl} alt={p.category} className="h-24 w-full object-cover" />
                    <div className="p-1.5 text-[10px] text-slate-300 truncate">{p.category} · {p.locationLabel || p.id}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
