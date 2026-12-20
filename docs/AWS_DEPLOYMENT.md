# FogRoute AI — AWS Serverless Deployment Guide

This application is wired for a complete serverless AWS deployment in `ap-south-1` (Mumbai) using **AWS SAM** (`infrastructure/template.yaml`).

## AWS Services Provisioned
- **Amazon API Gateway HTTP API (v2)** — HTTPS endpoint with CORS and rate throttling (`100 req/s`, burst `200`).
- **AWS Lambda (Node.js 20, ARM64)** — Runs the exact handlers in `backend/src/handlers/*` via `backend/dist/lambda.handler`.
- **Amazon DynamoDB** (`PAY_PER_REQUEST`, SSE enabled):
  - `fogroute-hazards-<stage>` (TTL on `expiryEpoch`, GSI `status-timestamp-index`)
  - `fogroute-users-<stage>` (GSI `email-index`)
  - `fogroute-journeys-<stage>` (PK `userId`, SK `sortKey`)
  - `fogroute-shares-<stage>` (TTL on `expiryEpoch`, GSI `userId-index`)
- **Amazon S3** — Private encrypted bucket (`AES256`, Block Public Access ON, 90-day lifecycle expiry for `hazards/`). Direct browser uploads use 5-minute presigned PUT URLs.
- **Amazon CloudWatch** — Structured JSON logs (`/aws/lambda/fogroute-ai-api-<stage>`, 30-day retention), error-spike alarm, and ready-to-import dashboard (`infrastructure/cloudwatch-dashboard.json`).
- **AWS IAM** — Least-privilege execution role scoped strictly to those four tables, the `hazards/*` S3 prefix, and CloudWatch log stream writes.

## Prerequisites
1. Install **AWS CLI v2** and **AWS SAM CLI**.
2. Authenticate via `aws configure` (or SSO profile) with deploy permissions in `ap-south-1`.
3. Never hardcode AWS keys inside `.env` committed to Git or any frontend `VITE_*` variable.

## Deployment Steps

```bash
# 1. Build backend TypeScript AND create self-contained Lambda bundle (backend/lambda-bundle/index.mjs)
cd fogroute-ai
npm install
npm run package:lambda

# 2. Generate a strong JWT secret (store safely in AWS Secrets Manager / SSM)
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"

# 3. Validate and deploy via AWS SAM (only after configuring AWS CLI / SSO)
cd infrastructure
sam validate --template-file template.yaml
sam deploy --guided \
  --stack-name fogroute-ai-prod \
  --region ap-south-1 \
  --capabilities CAPABILITY_IAM
```

During `sam deploy --guided`, supply:
- `StageName`: `prod`
- `AllowedOrigin`: your deployed frontend HTTPS URL (e.g. `https://fogroute.yourdomain.in`)
- `JwtSecret`: the random 32+ byte secret
- `GeminiApiKey`: optional Google Gemini API key

## Post-Deploy Verification
1. Note the `ApiEndpoint` output from CloudFormation.
2. Probe health:
   ```bash
   curl https://<api-id>.execute-api.ap-south-1.amazonaws.com/api/health
   ```
   Confirm `integrations.database.mode === "dynamodb"` and `integrations.storage.mode === "s3"`.
3. Import the CloudWatch dashboard:
   ```bash
   aws cloudwatch put-dashboard \
     --dashboard-name FogRouteAI-Prod \
     --dashboard-body file://cloudwatch-dashboard.json \
     --region ap-south-1
   ```
4. Build and host the frontend (`frontend/dist/`) on **Amazon S3 + CloudFront** (or Vercel/Amplify) with:
   ```
   VITE_API_BASE_URL=https://<api-id>.execute-api.ap-south-1.amazonaws.com/api
   ```
5. Optionally apply `s3-cors-policy.json` if adding extra frontend origins.

> **Local Note**: If AWS CLI / credentials are not present on your machine, the backend automatically switches to its local JSON datastore (`backend/.data/fogroute-store.json`) and local upload endpoint so the entire workflow remains testable offline.
