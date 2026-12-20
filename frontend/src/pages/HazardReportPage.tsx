import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Camera,
  Crosshair,
  ThumbsUp,
  ThumbsDown,
  Send,
  CheckCircle2,
  MapPin,
  Mic,
  MicOff,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { api } from '../lib/api';
import { HAZARD_CATEGORY_META } from '../config/constants';
import { isSpeechRecognitionSupported, startListening } from '../lib/speech';
import { Button, Panel } from '../components/ui/Primitives';
import { StorageBadge, VerificationBadge } from '../components/layout/DataBadge';
import type { HazardCategory } from '../types/domain';

export const HazardReportPage: React.FC = () => {
  const {
    language,
    hazards,
    refreshHazards,
    storageMode,
    userLocation,
    locateUser,
    checkReroute,
    pushToast,
  } = useAppStore();
  const [dictating, setDictating] = useState(false);
  const navigate = useNavigate();

  // Default pin along NH 65 near Suryapet so demo testers can submit instantly OR attach real GPS
  const [lat, setLat] = useState<string>('17.1319');
  const [lng, setLng] = useState<string>('79.6228');
  const [locationLabel, setLocationLabel] = useState('NH 65 near Suryapet Bypass');
  const [highwayRef, setHighwayRef] = useState('NH 65');
  const [category, setCategory] = useState<HazardCategory>('POTHOLE');
  const [severity, setSeverity] = useState<number>(3);
  const [description, setDescription] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [lastSubmittedId, setLastSubmittedId] = useState<string | null>(null);
  const [filterCat, setFilterCat] = useState<string>('ALL');

  const handleAttachGps = async () => {
    const coords = await locateUser();
    if (coords) {
      setLat(coords.lat.toFixed(5));
      setLng(coords.lng.toFixed(5));
      setLocationLabel(`GPS Fix (${coords.lat.toFixed(3)}, ${coords.lng.toFixed(3)})`);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = () => setPhotoPreview(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      let photoUrl: string | undefined;
      let photoKey: string | undefined;
      let photoStorageType: 's3' | 'local' | 'none' = 'none';

      if (photoFile) {
        const mime = photoFile.type || 'image/jpeg';
        const ticket = await api.presignUpload(mime);
        await api.uploadFileToTicket(ticket, photoFile);
        photoUrl = ticket.publicUrl;
        photoKey = ticket.key;
        photoStorageType = ticket.storageType;
      }

      const res = await api.createHazard({
        lat: Number(lat),
        lng: Number(lng),
        locationLabel: locationLabel || undefined,
        highwayRef: highwayRef || undefined,
        category,
        severity,
        description,
        photoUrl,
        photoKey,
        photoStorageType,
        reporterLat: userLocation?.lat,
        reporterLng: userLocation?.lng,
      });

      setLastSubmittedId(res.hazard.id);
      setDescription('');
      setPhotoFile(null);
      setPhotoPreview(null);
      await refreshHazards();
      pushToast(
        `Hazard ${res.hazard.id} saved to ${res.storageMode === 'dynamodb' ? 'AWS DynamoDB' : 'Local Dev Store'} (${res.hazard.verificationStatus}).`,
        'success'
      );
      // Dynamically re-evaluate route risk against the newly submitted report!
      await checkReroute([res.hazard.id]);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to submit report.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredHazards = hazards.filter(
    (h) => filterCat === 'ALL' || h.category === filterCat
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <AlertTriangle className="h-6 w-6 text-amber-400" />
            Road Hazard Reporting &amp; Credibility Feed
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            New user reports start as <strong>UNVERIFIED</strong> — never auto-verified — and are scored by our credibility engine.
          </p>
        </div>
        <StorageBadge mode={storageMode} />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Report Submission Form */}
        <Panel className="lg:col-span-5 p-5 space-y-4">
          <h2 className="text-sm font-bold text-white">Submit a Road Hazard</h2>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Hazard Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as HazardCategory)}
                className="w-full rounded-xl border border-[#243658] bg-[#0a1222] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              >
                {Object.entries(HAZARD_CATEGORY_META).map(([k, meta]) => (
                  <option key={k} value={k}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Latitude</label>
                <input
                  required
                  type="number"
                  step="any"
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  className="w-full rounded-xl border border-[#243658] bg-[#0a1222] px-3 py-2 text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Longitude</label>
                <input
                  required
                  type="number"
                  step="any"
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  className="w-full rounded-xl border border-[#243658] bg-[#0a1222] px-3 py-2 text-xs font-mono text-white"
                />
              </div>
            </div>

            <Button type="button" variant="secondary" size="sm" className="w-full" onClick={() => void handleAttachGps()}>
              <Crosshair className="h-4 w-4 text-cyan-400" />
              Attach My Live GPS Coordinates
            </Button>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label className="mb-1 block text-xs text-slate-400">Landmark / Location</label>
                <input
                  value={locationLabel}
                  onChange={(e) => setLocationLabel(e.target.value)}
                  placeholder="Near Suryapet Toll"
                  className="w-full rounded-xl border border-[#243658] bg-[#0a1222] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Highway</label>
                <input
                  value={highwayRef}
                  onChange={(e) => setHighwayRef(e.target.value)}
                  placeholder="NH 65"
                  className="w-full rounded-xl border border-[#243658] bg-[#0a1222] px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 flex items-center justify-between text-xs text-slate-400">
                <span>Severity (1 minor – 5 critical)</span>
                <span className="font-bold text-amber-300">{severity} / 5</span>
              </label>
              <input
                type="range"
                min={1}
                max={5}
                value={severity}
                onChange={(e) => setSeverity(Number(e.target.value))}
                className="w-full accent-amber-400"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block text-xs text-slate-400">Short Description (type or speak)</label>
                {isSpeechRecognitionSupported() && (
                  <button
                    type="button"
                    onClick={() => {
                      if (dictating) return;
                      setDictating(true);
                      startListening(
                        language,
                        (spoken) => {
                          setDescription((prev) => (prev ? `${prev} ${spoken}` : spoken));
                          pushToast('Voice note added to report.', 'success');
                        },
                        (err) => pushToast(err, 'warning'),
                        () => setDictating(false)
                      );
                    }}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer ${
                      dictating
                        ? 'border-red-400 bg-red-500/20 text-red-300'
                        : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20'
                    }`}
                  >
                    {dictating ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
                    {dictating ? 'Listening…' : 'Speak'}
                  </button>
                )}
              </div>
              <textarea
                required
                minLength={3}
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe lane impact, depth, or visibility distance..."
                className="w-full rounded-xl border border-[#243658] bg-[#0a1222] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-400">Upload Road Photo (optional, max 8 MB)</label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#304975] bg-[#0a1324] px-3 py-3 text-xs text-slate-300 hover:border-cyan-400">
                <Camera className="h-4 w-4 text-cyan-400" />
                <span>{photoFile ? photoFile.name : 'Choose JPEG / PNG / WebP photo'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              {photoPreview && (
                <img
                  src={photoPreview}
                  alt="Preview"
                  className="mt-2 h-32 w-full rounded-xl object-cover border border-[#243658]"
                />
              )}
            </div>

            <Button type="submit" loading={submitting} className="w-full">
              <Send className="h-4 w-4" /> Submit Report &amp; Re-Evaluate Route
            </Button>
          </form>

          {lastSubmittedId && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/35 p-3 text-xs text-emerald-200 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Saved ID: <code className="font-mono font-bold">{lastSubmittedId}</code>
              </span>
              <button onClick={() => navigate('/navigate')} className="underline font-semibold cursor-pointer">
                View on Map
              </button>
            </div>
          )}
        </Panel>

        {/* Live Reports Feed */}
        <div className="lg:col-span-7 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">
              Active Reports ({filteredHazards.length})
            </h2>
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
              className="rounded-lg border border-[#243658] bg-[#0a1222] px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="ALL">All Categories</option>
              {Object.entries(HAZARD_CATEGORY_META).map(([k, m]) => (
                <option key={k} value={k}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-3">
            {filteredHazards.map((h) => {
              const meta = HAZARD_CATEGORY_META[h.category];
              return (
                <Panel key={h.id} className="p-4 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="flex h-8 w-8 items-center justify-center rounded-xl text-[10px] font-extrabold text-white"
                        style={{ backgroundColor: meta.color }}
                      >
                        {meta.shortCode}
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-white">{meta.label}</span>
                          <VerificationBadge status={h.verificationStatus} />
                          {h.source === 'DEMO_SEED' && (
                            <span className="rounded bg-fuchsia-500/15 border border-fuchsia-500/35 px-1.5 py-0.5 text-[9px] text-fuchsia-300 font-semibold">
                              DEMO SEED
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                          <MapPin className="h-3 w-3" />
                          {h.locationLabel || `${h.lat.toFixed(3)}, ${h.lng.toFixed(3)}`} · {h.highwayRef || 'Road'} ·{' '}
                          <span className="font-mono">{h.id}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-xs font-bold text-cyan-300">Conf: {h.confidenceScore}%</div>
                      <div className="text-[10px] text-slate-400">Severity {h.severity}/5</div>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-300">{h.description}</p>

                  {h.photoUrl && (
                    <img
                      src={h.photoUrl}
                      alt={meta.label}
                      className="h-36 w-full max-w-sm rounded-xl object-cover border border-[#243658]"
                    />
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] text-slate-400">
                    <span>
                      Reported {new Date(h.timestamp).toLocaleString('en-IN')} · Expires{' '}
                      {new Date(h.expiresAt).toLocaleDateString('en-IN')}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={async () => {
                          await api.confirmHazard(h.id, userLocation ?? undefined);
                          await refreshHazards();
                          await checkReroute([h.id]);
                          pushToast(`Confirmed ${h.id}`, 'success');
                        }}
                      >
                        <ThumbsUp className="h-3 w-3 text-emerald-400" /> Confirm ({h.confirmations.length})
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await api.disputeHazard(h.id, 'Disputed from reports list');
                          await refreshHazards();
                          pushToast(`Disputed ${h.id}`, 'info');
                        }}
                      >
                        <ThumbsDown className="h-3 w-3 text-amber-400" /> Dispute ({h.disputes.length})
                      </Button>
                    </div>
                  </div>
                </Panel>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
