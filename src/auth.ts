import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextFunction, Request, Response } from 'express';
import { getSetting, queryAll, queryOne } from './db.js';
import { DATA_ROOT } from './storage.js';
import type { AuthUser, UserRole } from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadOrCreateTokenSecret(): string {
  if (process.env.ACADEMY_JWT_SECRET && process.env.ACADEMY_JWT_SECRET.trim().length >= 32) {
    return process.env.ACADEMY_JWT_SECRET.trim();
  }
  const secretFile = path.join(DATA_ROOT, '.jwt-secret');
  try {
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    fs.mkdirSync(path.dirname(secretFile), { recursive: true });
    const generated = crypto.randomBytes(64).toString('hex');
    fs.writeFileSync(secretFile, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(64).toString('hex');
  }
}

const TOKEN_SECRET = loadOrCreateTokenSecret();
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7;

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (storedHash.startsWith('sha256:')) {
    const expected = storedHash.slice('sha256:'.length);
    const actual = crypto.createHash('sha256').update(password).digest('hex');
    const expectedBuf = Buffer.from(expected, 'hex');
    const actualBuf = Buffer.from(actual, 'hex');
    if (expectedBuf.length !== actualBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  }

  if (storedHash.startsWith('scrypt:')) {
    const [, salt, expected] = storedHash.split(':');
    if (!salt || !expected) return false;
    const actualBuf = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expected, 'hex');
    if (expectedBuf.length !== actualBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  }

  return false;
}

interface TokenPayload {
  sub: number;
  role: UserRole;
  exp: number;
  purpose?: 'auth' | 'media';
}

const MEDIA_TOKEN_TTL_SECONDS = 60 * 5; // 5-minute short-lived signed media token

export function signToken(user: AuthUser): string {
  const payload: TokenPayload = {
    sub: user.id,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
    purpose: 'auth',
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function signMediaToken(user: AuthUser): string {
  const payload: TokenPayload = {
    sub: user.id,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + MEDIA_TOKEN_TTL_SECONDS,
    purpose: 'media',
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as TokenPayload;
    if (!payload.sub || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  const payload = verifyToken(token);
  if (!payload || payload.purpose === 'media') {
    res.status(401).json({ error: 'Invalid or expired session token' });
    return;
  }

  const user = queryOne<
    AuthUser & { is_active: number; avatar_stored_name?: string }
  >(
    `SELECT id, name, email, role, avatar_color, phone, bio, headline, location,
            date_of_birth, gender, interests, social_link, avatar_stored_name,
            created_at, is_active
     FROM users WHERE id = ?`,
    [payload.sub],
  );
  if (!user || !user.is_active) {
    res.status(401).json({ error: 'Account unavailable' });
    return;
  }

  req.user = {
    id: Number(user.id),
    name: user.name,
    email: user.email,
    role: user.role,
    avatar_color: user.avatar_color,
    phone: user.phone || '',
    bio: user.bio || '',
    headline: user.headline || '',
    location: user.location || '',
    date_of_birth: user.date_of_birth || '',
    gender: user.gender || '',
    interests: user.interests || '',
    social_link: user.social_link || '',
    has_avatar: Boolean(user.avatar_stored_name),
    created_at: user.created_at || '',
  };
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this action' });
      return;
    }
    next();
  };
}

export function isStaff(user: AuthUser): boolean {
  return user.role === 'admin' || user.role === 'teacher';
}

/**
 * Returns null if the user can view all students (admin or shared directory for read),
 * teacher sees students enrolled in classes they teach,
 * student/parent see only their own / linked children.
 */
export function getAccessibleStudentIds(
  user: AuthUser,
  options: { allowSharedDirectory?: boolean } = {},
): number[] | null {
  if (user.role === 'admin') {
    return null;
  }

  if (user.role === 'teacher') {
    const rows = queryAll<{ student_id: number }>(
      `SELECT DISTINCT e.student_id
       FROM enrollments e
       JOIN classes c ON c.id = e.class_id
       LEFT JOIN class_teachers ct ON ct.class_id = c.id
       WHERE c.teacher_id = ? OR ct.teacher_id = ?`,
      [user.id, user.id],
    );
    return rows.map((r) => Number(r.student_id));
  }

  if (
    options.allowSharedDirectory &&
    getSetting('shared_student_directory', 'false') === 'true'
  ) {
    return null;
  }

  if (user.role === 'student') {
    const rows = queryAll<{ id: number }>(
      'SELECT id FROM students WHERE user_id = ?',
      [user.id],
    );
    return rows.map((r) => Number(r.id));
  }

  if (user.role === 'parent') {
    const rows = queryAll<{ id: number }>(
      'SELECT id FROM students WHERE parent_user_id = ?',
      [user.id],
    );
    return rows.map((r) => Number(r.id));
  }

  return [];
}

export function getAccessibleClassIds(user: AuthUser): number[] | null {
  if (user.role === 'admin') return null;

  if (user.role === 'teacher') {
    const rows = queryAll<{ id: number }>(
      `SELECT DISTINCT c.id
       FROM classes c
       LEFT JOIN class_teachers ct ON ct.class_id = c.id
       WHERE c.teacher_id = ? OR ct.teacher_id = ?`,
      [user.id, user.id],
    );
    return rows.map((r) => Number(r.id));
  }

  const studentIds = getAccessibleStudentIds(user);
  if (!studentIds || studentIds.length === 0) return [];
  const placeholders = studentIds.map(() => '?').join(', ');
  const rows = queryAll<{ class_id: number }>(
    `SELECT DISTINCT class_id FROM enrollments WHERE student_id IN (${placeholders})`,
    studentIds,
  );
  return rows.map((r) => Number(r.class_id));
}
