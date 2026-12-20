import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env, isS3Configured } from '../config/env.js';
import { log } from './logger.js';

const ALLOWED_CONTENT_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

let s3Client: S3Client | null = null;
function getS3(): S3Client {
  if (!s3Client) {
    s3Client = new S3Client({ region: env.awsRegion });
  }
  return s3Client;
}

export const LOCAL_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');

export interface UploadTicket {
  storageType: 's3' | 'local';
  key: string;
  uploadUrl: string;
  publicUrl: string;
  expiresInSeconds: number;
  note: string;
}

export async function createPhotoUploadTicket(
  contentType: string,
  baseUrl = ''
): Promise<UploadTicket> {
  if (!ALLOWED_CONTENT_TYPES.has(contentType)) {
    throw new Error('Unsupported image type. Allowed: image/jpeg, image/png, image/webp.');
  }

  const ext = EXT_BY_MIME[contentType] ?? 'jpg';
  const key = `hazards/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;

  if (isS3Configured()) {
    const command = new PutObjectCommand({
      Bucket: env.s3UploadsBucket,
      Key: key,
      ContentType: contentType,
      ServerSideEncryption: 'AES256',
      Metadata: { source: 'fogroute-ai-hazard-report' },
    });
    const uploadUrl = await getSignedUrl(getS3(), command, { expiresIn: 300 });
    const getCmd = new GetObjectCommand({ Bucket: env.s3UploadsBucket, Key: key });
    const readUrl = await getSignedUrl(getS3(), getCmd, { expiresIn: 3600 * 24 * 7 });
    log('INFO', 'Generated S3 presigned upload URL', { bucket: env.s3UploadsBucket, key });
    return {
      storageType: 's3',
      key,
      uploadUrl,
      publicUrl: readUrl,
      expiresInSeconds: 300,
      note: `Direct encrypted upload to Amazon S3 (${env.s3UploadsBucket}).`,
    };
  }

  // Local fallback for dev without AWS credentials
  const safeId = encodeURIComponent(key);
  return {
    storageType: 'local',
    key,
    uploadUrl: `${baseUrl}/api/uploads/local/${safeId}`,
    publicUrl: `${baseUrl}/api/uploads/local/${safeId}`,
    expiresInSeconds: 300,
    note: 'Local dev upload mode (Amazon S3 credentials not active).',
  };
}

export async function saveLocalUpload(key: string, data: Buffer, contentType: string): Promise<string> {
  if (!ALLOWED_CONTENT_TYPES.has(contentType)) {
    throw new Error('Unsupported image type.');
  }
  if (data.byteLength > 8 * 1024 * 1024) {
    throw new Error('Image exceeds 8 MB limit.');
  }
  // Prevent path traversal
  const normalized = path.normalize(key).replace(/^(\.\.(\/|\\|$))+/, '').replace(/[\\/:*?"<>|]/g, '_');
  await fs.mkdir(LOCAL_UPLOAD_DIR, { recursive: true });
  const target = path.join(LOCAL_UPLOAD_DIR, normalized);
  await fs.writeFile(target, data);
  return normalized;
}

export async function readLocalUpload(key: string): Promise<{ data: Buffer; contentType: string } | null> {
  const normalized = path.normalize(key).replace(/^(\.\.(\/|\\|$))+/, '').replace(/[\\/:*?"<>|]/g, '_');
  const target = path.join(LOCAL_UPLOAD_DIR, normalized);
  try {
    const data = await fs.readFile(target);
    const ext = path.extname(normalized).toLowerCase();
    const contentType =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return { data, contentType };
  } catch {
    return null;
  }
}

export function getS3Status(): { configured: boolean; bucket: string; region: string } {
  return {
    configured: isS3Configured(),
    bucket: env.s3UploadsBucket || 'not-configured (local dev store)',
    region: env.awsRegion,
  };
}
