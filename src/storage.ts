import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(__dirname, '..');

/**
 * Root directory for all persistent server files (SQLite database, JWT secret,
 * TTS audio cache, and user uploads).
 *
 * - Local Mac default: `<project>/server`
 * - Cloud (e.g. Render Persistent Disk): set `STORAGE_ROOT=/var/data`
 */
export const STORAGE_ROOT = process.env.STORAGE_ROOT?.trim()
  ? path.resolve(process.env.STORAGE_ROOT.trim())
  : DEFAULT_ROOT;

export const DATA_ROOT = path.join(STORAGE_ROOT, 'data');
export const UPLOADS_ROOT = path.join(STORAGE_ROOT, 'uploads');

export const DB_FILE_PATH = process.env.ACADEMY_DB_PATH?.trim()
  ? path.resolve(process.env.ACADEMY_DB_PATH.trim())
  : path.join(DATA_ROOT, 'academy.db');
