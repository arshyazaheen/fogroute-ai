# FogRoute AI — REST API Reference

Base URL:
- Local Dev: `http://localhost:4000/api`
- AWS API Gateway: `https://<api-id>.execute-api.ap-south-1.amazonaws.com/api`

Authentication: Pass `Authorization: Bearer <JWT>` for protected/role-gated routes (`GET /auth/me`, `PATCH /hazards/:id/verify`). Hazard submission, viewing, confirmation, and evaluation work both signed-in and as guest traveller (attributing to guest IP hash when unauthenticated).

## Health
- `GET /health` — Reports live DB mode (`dynamodb` vs `local`), S3 status, Open-Meteo status, Gemini AI status, CloudWatch log group.

## Authentication
- `POST /auth/register` — `{ name, email, password, phone?, preferredLanguage }` → Always creates `DRIVER` role (never grants `ADMIN` via self-signup). Returns `{ user, token }`.
- `POST /auth/login` — `{ email, password }` → Returns `{ user, token }`.
- `GET /auth/me` *(Bearer)* — Returns `{ user }`.

## Hazard Reports & AWS S3 Uploads
- `GET /hazards?status=&category=&lat=&lng=&radiusKm=&includeExpired=false` — Lists active hazards from DynamoDB (or local dev store).
- `POST /hazards` — Creates a hazard report and runs the AI credibility scorer (`UNVERIFIED` by default for user submissions; never auto-`VERIFIED`).
- `POST /hazards/by-route` — `{ coordinates: [lng,lat][], bufferKm?: 1.5 }` → Returns hazards within corridor buffer.
- `POST /hazards/:id/confirm` — `{ lat?, lng? }` → Adds independent confirmation and recalculates confidence.
- `POST /hazards/:id/dispute` — `{ reason? }` → Records dispute and recalculates confidence.
- `PATCH /hazards/:id/verify` *(Bearer, ADMIN/AUTHORITY)* — `{ action: 'VERIFY' | 'REJECT' | 'EXPIRE' | 'REOPEN', adminNotes? }`.
- `POST /uploads/presign` — `{ contentType: 'image/jpeg' | 'image/png' | 'image/webp' }` → Returns presigned S3 PUT URL (or local dev upload URL when AWS credentials aren't configured).

## Fog, Weather & Route Intelligence
- `POST /intelligence/weather-points` — `{ points: [{ lat, lng, label? }], simulateFog?: boolean }` → Batched Open-Meteo fetch + fog risk calculation.
- `POST /intelligence/evaluate-routes` — `{ originName, destinationName, routes[], simulateFog?, language }` → Evaluates route fog risk, corridor hazards, segment slices, `FASTEST`/`SHORTEST`/`LOWER_RISK` tags, and AI/rule-based explanation.
- `POST /intelligence/reroute-check` — `{ currentRouteId, routes[], newHazardIds?, simulateFog? }` → Refuses to reroute solely on unverified reports; recommends alternative only for credible hazards or substantial fog risk reduction.
- `POST /intelligence/departure-advisor` — `{ points[], journeyDurationMin, simulateFog? }` → Returns 6 departure windows (`+0h` to `+12h`).

## AI Assistance & Image Analysis
- `POST /ai/analyze-image` — `{ imageBase64, mimeType, userHint? }` → Gemini multimodal vision analysis (or clearly-labelled heuristic fallback when `GEMINI_API_KEY` is unset).
- `POST /ai/voice-query` — `{ query, language: 'en' | 'hi' | 'te', context }` → Concise spoken-friendly driving safety reply.

## Journeys & Family Sharing
- `GET /journeys` — User's saved trip risk history.
- `POST /journeys` — Records a new active/completed trip.
- `PATCH /journeys/:id/complete` — Marks trip complete.
- `GET /shares` — User's sharing sessions.
- `POST /shares` — Creates a time-limited share token with live coords, ETA & trusted contacts.
- `GET /shares/:token` — Public privacy-scoped live trip view.
- `PATCH /shares/:token` — Updates coordinates, ETA, or stops sharing (`active: false`).

## Analytics
- `GET /analytics/summary` — Returns category/status/highway breakdown, grid-clustered repeated hotspots, and journey risk averages strictly from stored DB records.
