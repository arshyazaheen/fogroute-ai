import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { dispatchApiRequest } from './handlers/router.js';
import { readLocalUpload, saveLocalUpload } from './services/s3Service.js';
import { getRepository } from './repositories/index.js';
import { log } from './services/logger.js';

const app = express();

app.use(
  cors({
    origin: env.allowedOrigin === '*' ? true : env.allowedOrigin.split(',').map((s) => s.trim()),
    credentials: true,
  })
);

// Raw binary upload endpoint for local dev S3 fallback
app.put(
  '/api/uploads/local/:key',
  express.raw({ type: ['image/jpeg', 'image/png', 'image/webp', 'application/octet-stream'], limit: '8mb' }),
  async (req, res) => {
    try {
      const key = decodeURIComponent(String(req.params.key));
      const contentType = String(req.headers['content-type'] ?? 'image/jpeg').split(';')[0];
      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body ?? '');
      if (buffer.byteLength === 0) {
        res.status(400).json({ error: 'Empty image upload.' });
        return;
      }
      await saveLocalUpload(key, buffer, contentType === 'application/octet-stream' ? 'image/jpeg' : contentType);
      res.status(200).json({ ok: true, key, storageType: 'local' });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
    }
  }
);

app.get('/api/uploads/local/:key', async (req, res) => {
  const key = decodeURIComponent(String(req.params.key));
  const file = await readLocalUpload(key);
  if (!file) {
    res.status(404).json({ error: 'Uploaded image not found.' });
    return;
  }
  res.setHeader('Content-Type', file.contentType);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(file.data);
});

// JSON body parser for API routes (allows up to 10 MB for base64 image analysis)
app.use(express.json({ limit: '10mb' }));

// Route all /api/* requests through the exact same handler dispatcher as AWS Lambda
app.all('/api/*', async (req, res) => {
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const query: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(req.query)) {
    query[k] = typeof v === 'string' ? v : undefined;
  }
  const headers: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(req.headers)) {
    headers[k] = Array.isArray(v) ? v.join(',') : v;
  }

  const out = await dispatchApiRequest({
    method: req.method,
    path: req.path,
    query,
    body: req.body,
    headers,
    baseUrl,
    clientIp: req.ip ?? req.socket.remoteAddress ?? '127.0.0.1',
  });

  if (out.headers) {
    for (const [k, v] of Object.entries(out.headers)) res.setHeader(k, v);
  }
  if (out.body === null) {
    res.status(out.statusCode).end();
  } else {
    res.status(out.statusCode).json(out.body);
  }
});

// Ensure repository initializes cleanly on boot
const repo = getRepository();

app.listen(env.port, () => {
  log('INFO', `FogRoute AI backend listening on http://localhost:${env.port}`, {
    storageMode: repo.mode,
    geminiConfigured: Boolean(env.geminiApiKey),
    weatherProvider: 'Open-Meteo',
  });
});
