# FogRoute AI — Security & Production Scalability Architecture

> **Honest Capacity Statement**: This prototype has **not** been load-tested for millions of concurrent users. It is built on stateless cloud-native primitives so it can evolve cleanly toward national-scale traffic once provisioned with the upgrades outlined below.

## Current Prototype Safeguards
- **Stateless Backend**: All request handlers are pure async functions over DynamoDB/S3 with zero sticky session state.
- **No Frontend Secrets**: AWS credentials, `GEMINI_API_KEY`, `OPENWEATHER_API_KEY`, and `JWT_SECRET` live exclusively server-side.
- **Password Security**: `scrypt` per-user salted hashing with constant-time comparison (`crypto.timingSafeEqual`).
- **RBAC**: Self-registration always assigns `DRIVER`; admin verification routes require `ADMIN` or `AUTHORITY` role.
- **Input Validation**: Every endpoint validates payloads with `zod` (bounds checking India coordinates, image MIME types, string lengths).
- **Safe File Uploads**: Private S3 bucket (`AES256`), presigned PUT URLs (5 min TTL), local fallback blocks path traversal and enforces 8 MB cap.
- **Rate Limiting**: Per-IP in-memory sliding window limiter in local dev; API Gateway throttling (`100 req/s`) in SAM template.
- **Privacy Controls**: Family journey sharing uses random unguessable tokens, 12-hour TTL expiry, and an instant "Stop Sharing" kill-switch.

## Scaling Roadmap (Prototype → Multi-Million Drivers)

| Bottleneck | Prototype Implementation | Production Target Architecture |
| --- | --- | --- |
| **Geospatial Hazard Queries** | DynamoDB `Scan` (cap 500 items) | DynamoDB **Geohash Partition Key** (precision-5 cells, ~5 km) + time-sorted GSI, or **Amazon Aurora PostgreSQL / PostGIS** read replicas |
| **Routing Engine** | Public OSRM demo server (polite rate) | Self-hosted **OSRM / Valhalla / GraphHopper** fleet on ECS Fargate / EKS with India OSM extract + NLB auto-scaling |
| **Weather Grid Caching** | In-memory Map (10 min TTL) | **Amazon ElastiCache (Redis)** keyed by rounded lat/lng grid cells + scheduled EventBridge Lambda warmers across NH corridors |
| **Edge Rate Limiting & DDoS** | In-memory limiter + API Gateway burst | **AWS WAF** rate-based rules + CloudFront edge caching for public tile/weather tiles |
| **Hazard Ingestion Spikes** | Direct synchronous Lambda → DynamoDB | **API Gateway → SQS → Lambda** async credibility scorer + DynamoDB Streams → SNS/WebSocket push alerts to drivers |
| **Image Analysis Pipeline** | Direct `/api/ai/analyze-image` | **S3 Event Notification → SQS → Worker Lambda** running Gemini Vision + Rekognition moderation, writing tags back to DynamoDB |
| **Observability** | CloudWatch JSON logs + error alarm | **AWS X-Ray** distributed tracing, OpenTelemetry metrics, SLO burn-rate alerts, Canary deployments via SAM/CodeDeploy |
