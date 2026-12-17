import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';

// Fields that must NEVER be modified by text sanitization (secrets, passwords, base64 media)
const SKIP_SANITIZE_KEYS = new Set([
  'password',
  'new_password',
  'smtp_pass',
  'twilio_auth_token',
  'ai_api_key',
  'base64',
]);

// Dangerous executable/scriptable file extensions blocked from all uploads
const BLOCKED_UPLOAD_EXTENSIONS = new Set([
  '.html',
  '.htm',
  '.xhtml',
  '.svg',
  '.svgz',
  '.js',
  '.mjs',
  '.cjs',
  '.jsx',
  '.ts',
  '.tsx',
  '.php',
  '.phtml',
  '.asp',
  '.aspx',
  '.jsp',
  '.exe',
  '.dll',
  '.msi',
  '.bat',
  '.cmd',
  '.sh',
  '.bash',
  '.zsh',
  '.ps1',
  '.vbs',
  '.jar',
  '.app',
  '.dmg',
  '.pkg',
  '.scr',
]);

const BLOCKED_UPLOAD_MIMES = new Set([
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'application/javascript',
  'text/javascript',
  'application/x-msdownload',
  'application/x-sh',
  'application/x-httpd-php',
]);

export function isSafeUploadFile(originalName: string, mimeType: string): boolean {
  const ext = path.extname(originalName || '').toLowerCase();
  const mime = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (ext && BLOCKED_UPLOAD_EXTENSIONS.has(ext)) return false;
  if (mime && BLOCKED_UPLOAD_MIMES.has(mime)) return false;
  return true;
}

export function sanitizeText(value: string, maxLen = 10_000): string {
  const cleaned = value
    // Remove null bytes and non-printable control chars except newline/tab
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    // Strip <script>...</script> blocks
    .replace(/<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '')
    // Strip <iframe>, <object>, <embed> tags
    .replace(/<\s*\/?\s*(iframe|object|embed|form)\b[^>]*>/gi, '')
    // Strip inline JS event handlers like onclick= / onerror=
    .replace(/\bon[a-z]+\s*=\s*(['"]).*?\1/gi, '');

  return cleaned.length > maxLen ? cleaned.slice(0, maxLen) : cleaned;
}

export function sanitizeUrl(raw: string): string {
  const trimmed = sanitizeText(raw, 500).trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  // Reject javascript:, data:, vbscript:, file: URLs
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return '';
  return `https://${trimmed}`;
}

function deepSanitize(value: unknown, key = ''): unknown {
  if (SKIP_SANITIZE_KEYS.has(key)) return value;
  if (typeof value === 'string') {
    return sanitizeText(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => deepSanitize(item));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      // Prevent prototype pollution keys
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[k] = deepSanitize(v, k);
    }
    return out;
  }
  return value;
}

export function sanitizeRequestMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (req.body && typeof req.body === 'object') {
    req.body = deepSanitize(req.body);
  }
  next();
}

export function securityHeadersMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader(
    'Permissions-Policy',
    'geolocation=(), camera=(self), microphone=(self), display-capture=(self), payment=()',
  );
  res.removeHeader('X-Powered-By');
  next();
}

// Lightweight in-memory sliding-window rate limiter
interface RateBucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message: string;
}) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    if (process.env.ACADEMY_DISABLE_RATE_LIMIT === 'true') {
      next();
      return;
    }
    const ip =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      'local';
    const now = Date.now();
    const existing = buckets.get(ip);

    if (!existing || now > existing.resetAt) {
      buckets.set(ip, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    existing.count += 1;
    if (existing.count > options.maxRequests) {
      const retrySeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retrySeconds));
      res.status(429).json({ error: options.message });
      return;
    }
    next();
  };
}

// Automated daily SQLite backup (keeps last 14 daily snapshots)
export function runDailyDatabaseBackup(dbPath: string): void {
  try {
    if (!fs.existsSync(dbPath)) return;
    const backupDir = path.join(path.dirname(dbPath), 'backups');
    fs.mkdirSync(backupDir, { recursive: true });

    const today = new Date().toISOString().slice(0, 10);
    const target = path.join(backupDir, `academy-${today}.db`);
    if (!fs.existsSync(target)) {
      fs.copyFileSync(dbPath, target);
    }

    const files = fs
      .readdirSync(backupDir)
      .filter((f) => /^academy-\d{4}-\d{2}-\d{2}\.db$/.test(f))
      .sort();
    while (files.length > 14) {
      const oldest = files.shift();
      if (oldest) fs.rmSync(path.join(backupDir, oldest), { force: true });
    }
  } catch {
    // Non-fatal: never interrupt server startup if backup fails
  }
}
