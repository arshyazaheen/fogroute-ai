import crypto from 'node:crypto';
import { getRepository } from '../repositories/index.js';
import { loginSchema, registerSchema } from '../middleware/validation.js';
import { hashPassword, signToken, toPublicUser, verifyPassword } from '../services/authService.js';
import { log } from '../services/logger.js';
import { fail, ok, type ApiRequest, type ApiResponse } from './httpTypes.js';

export async function handleRegister(req: ApiRequest): Promise<ApiResponse> {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return fail(400, 'Invalid registration details.', parsed.error.flatten());
  }

  const repo = getRepository();
  const existing = await repo.getUserByEmail(parsed.data.email);
  if (existing) {
    return fail(409, 'An account with this email already exists.');
  }

  const user = {
    id: `usr-${crypto.randomUUID()}`,
    email: parsed.data.email.toLowerCase(),
    name: parsed.data.name,
    phone: parsed.data.phone,
    role: 'DRIVER' as const, // Never let self-registration grant ADMIN privileges
    preferredLanguage: parsed.data.preferredLanguage,
    passwordHash: hashPassword(parsed.data.password),
    createdAt: new Date().toISOString(),
  };

  await repo.saveUser(user);
  const token = signToken(user);
  log('INFO', 'User registered', { userId: user.id, role: user.role });
  return ok({ user: toPublicUser(user), token }, 201);
}

export async function handleLogin(req: ApiRequest): Promise<ApiResponse> {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return fail(400, 'Please enter a valid email and password.', parsed.error.flatten());
  }

  const repo = getRepository();
  const user = await repo.getUserByEmail(parsed.data.email);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    return fail(401, 'Invalid email or password.');
  }

  const token = signToken(user);
  log('INFO', 'User logged in', { userId: user.id, role: user.role });
  return ok({ user: toPublicUser(user), token });
}

export async function handleMe(req: ApiRequest): Promise<ApiResponse> {
  if (!req.user) return fail(401, 'Authentication required.');
  const repo = getRepository();
  const user = await repo.getUserById(req.user.sub);
  if (!user) return fail(404, 'Account not found.');
  return ok({ user: toPublicUser(user) });
}
