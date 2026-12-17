import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { communityRouter } from './community-routes.js';
import { initDatabase } from './db.js';
import { digitalAcademyRouter } from './digital-academy-routes.js';
import { languageRouter } from './language-routes.js';
import { apiRouter } from './routes.js';
import { DB_FILE_PATH } from './storage.js';
import {
  createRateLimiter,
  runDailyDatabaseBackup,
  sanitizeRequestMiddleware,
  securityHeadersMiddleware,
} from './security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 4000);
const HOST = process.env.HOST ?? '0.0.0.0';
const LIVE_DB_PATH = DB_FILE_PATH;

function getLocalNetworkIps(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const list of Object.values(nets)) {
    if (!list) continue;
    for (const info of list) {
      if (info.family === 'IPv4' && !info.internal) {
        ips.push(info.address);
      }
    }
  }
  return ips;
}

export async function createApp() {
  await initDatabase();
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware);

  // Restrict CORS to ALLOWED_ORIGINS in production; allow local dev seamlessly when unset
  const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
          cb(null, true);
        } else {
          cb(new Error('Origin not allowed by CORS'));
        }
      },
    }),
  );

  app.use(express.json({ limit: '25mb' }));
  app.use(sanitizeRequestMiddleware);

  // Smart rate limiters (generous for academy Wi-Fi, stops brute-force & spam)
  const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 40,
    message: 'Too many authentication attempts. Please wait a few minutes and try again.',
  });
  const aiLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 60,
    message: 'AI rate limit reached. Please wait a few minutes before sending more AI requests.',
  });
  const generalLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 800,
    message: 'Too many requests. Please slow down briefly.',
  });

  app.use('/api/auth', authLimiter);
  app.use('/api/ai', aiLimiter);
  app.use('/api', generalLimiter);

  app.use('/api', apiRouter);
  app.use('/api', communityRouter);
  app.use('/api', languageRouter);
  app.use('/api', digitalAcademyRouter);

  // In production self-hosting, serve the built Expo Web app from the same HTTPS origin
  const webDistDir = path.resolve(__dirname, '../../mobile/dist');
  if (fs.existsSync(webDistDir)) {
    app.use(express.static(webDistDir));
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(webDistDir, 'index.html'));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('blocked for security') || msg.includes('File type not allowed')) {
      res.status(400).json({ error: msg });
      return;
    }
    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

const isMain =
  process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));

if (isMain) {
  createApp()
    .then((app) => {
      runDailyDatabaseBackup(LIVE_DB_PATH);
      setInterval(() => runDailyDatabaseBackup(LIVE_DB_PATH), 24 * 60 * 60 * 1000).unref();

      app.listen(PORT, HOST, () => {
        console.log(`\nAcademy Hub API running on http://localhost:${PORT}`);
        for (const ip of getLocalNetworkIps()) {
          console.log(`  LAN address for mobile devices: http://${ip}:${PORT}`);
        }
        console.log(`  SQLite database: ${LIVE_DB_PATH}`);
        console.log(`  Daily backups: ${path.join(path.dirname(LIVE_DB_PATH), 'backups')}\n`);
      });
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}
