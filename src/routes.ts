import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import {
  getAccessibleClassIds,
  getAccessibleStudentIds,
  hashPassword,
  isStaff,
  requireAuth,
  requireRole,
  signMediaToken,
  signToken,
  verifyPassword,
  verifyToken,
} from './auth.js';
import {
  execute,
  getSetting,
  queryAll,
  queryOne,
  withTransaction,
} from './db.js';
import { isSafeUploadFile } from './security.js';
import type { AuthUser, UserRole } from './types.js';
import {
  isChannelConfigured,
  issueVerificationCode,
  normalizeDestination,
  verifyAndConsumeCode,
  type VerificationChannel,
} from './verification.js';
import { UPLOADS_ROOT } from './storage.js';

const UPLOADS_DIR = path.join(UPLOADS_ROOT, 'documents');
const HOMEWORK_UPLOADS_DIR = path.join(UPLOADS_ROOT, 'homework');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(HOMEWORK_UPLOADS_DIR, { recursive: true });

const documentStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}-${safeName}`);
  },
});

const uploadDocument = multer({
  storage: documentStorage,
  limits: {
    fileSize: 500 * 1024 * 1024, // 500 MB max for large PDF books
  },
  fileFilter: (_req, file, cb) => {
    if (!isSafeUploadFile(file.originalname, file.mimetype)) {
      cb(new Error('File type blocked for security (executable/HTML/script files are not allowed)'));
      return;
    }
    cb(null, true);
  },
});

const homeworkStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(HOMEWORK_UPLOADS_DIR, { recursive: true });
    cb(null, HOMEWORK_UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}-${safeName}`);
  },
});

const uploadHomeworkMedia = multer({
  storage: homeworkStorage,
  limits: {
    fileSize: 200 * 1024 * 1024, // 200 MB max for homework photos & videos
  },
  fileFilter: (_req, file, cb) => {
    if (!isSafeUploadFile(file.originalname, file.mimetype)) {
      cb(new Error('File type blocked for security (executable/HTML/script files are not allowed)'));
      return;
    }
    cb(null, true);
  },
});

export const apiRouter = Router();

function inClause(ids: number[]): string {
  return ids.map(() => '?').join(', ');
}

const SECRET_SETTING_KEYS = new Set(['smtp_pass', 'twilio_auth_token', 'ai_api_key']);

function getAllSettingsMap(): Record<string, string> {
  const rows = queryAll<{ key: string; value: string }>(
    'SELECT key, value FROM academy_settings',
  );
  const map: Record<string, string> = {};
  for (const r of rows) {
    if (!SECRET_SETTING_KEYS.has(r.key)) {
      map[r.key] = r.value;
    }
  }
  map.email_delivery_configured = String(isChannelConfigured('email'));
  map.sms_delivery_configured = String(isChannelConfigured('phone'));
  map.ai_configured = String(Boolean(getSetting('ai_api_key', '').trim()));
  return map;
}

function canViewFinance(user: AuthUser): boolean {
  if (user.role === 'teacher') return false; // Fees & Notes are Admin-only (not visible to teachers)
  return user.role === 'admin' || user.role === 'student' || user.role === 'parent';
}

function assertStudentAccess(
  user: AuthUser,
  studentId: number,
  options: { allowSharedDirectory?: boolean } = {},
): boolean {
  const accessible = getAccessibleStudentIds(user, options);
  if (accessible === null) return true;
  return accessible.includes(studentId);
}

// ---------------------------------------------------------------------------
// Health & Auth
// ---------------------------------------------------------------------------

apiRouter.get('/health', (_req: Request, res: Response) => {
  const settings = getAllSettingsMap();
  res.json({
    ok: true,
    academyName: settings.academy_name ?? 'Academy Hub',
    academicTerm: settings.academic_term ?? 'Current Term',
    emailDeliveryConfigured: settings.email_delivery_configured === 'true',
    smsDeliveryConfigured: settings.sms_delivery_configured === 'true',
    strictRealVerification: settings.strict_real_verification === 'true',
    timestamp: new Date().toISOString(),
  });
});

apiRouter.get('/auth/demo-accounts', (_req: Request, res: Response) => {
  if (process.env.DISABLE_DEMO_ACCOUNTS === 'true') {
    res.json({ accounts: [], defaultDemoPassword: '' });
    return;
  }
  const users = queryAll<{
    id: number;
    name: string;
    email: string;
    role: UserRole;
    avatar_color: string;
  }>(
    `SELECT id, name, email, role, avatar_color
     FROM users
     WHERE is_active = 1
     ORDER BY CASE role
       WHEN 'admin' THEN 1
       WHEN 'teacher' THEN 2
       WHEN 'student' THEN 3
       WHEN 'parent' THEN 4
     END, id ASC`,
  );
  res.json({ accounts: users, defaultDemoPassword: 'academy123' });
});

apiRouter.post('/auth/media-token', requireAuth, (req: Request, res: Response) => {
  res.json({ mediaToken: signMediaToken(req.user!), expiresInSeconds: 300 });
});

apiRouter.post('/auth/login', (req: Request, res: Response) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  const clientIp =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket.remoteAddress ||
    '';

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }

  if (
    process.env.DISABLE_DEMO_ACCOUNTS === 'true' &&
    email.endsWith('@horizon.edu') &&
    password === 'academy123'
  ) {
    execute('INSERT INTO audit_logs (user_id, action, ip, detail) VALUES (?, ?, ?, ?)', [
      null,
      'auth.demo_blocked',
      clientIp,
      `Blocked default demo login for ${email}`,
    ]);
    res.status(403).json({
      error: 'Demo password logins are disabled in production. Please use your real account.',
    });
    return;
  }

  const row = queryOne<
    AuthUser & { password_hash: string; is_active: number }
  >(
    'SELECT id, name, email, password_hash, role, avatar_color, phone, is_active FROM users WHERE lower(email) = ?',
    [email],
  );

  if (!row || !row.is_active || !verifyPassword(password, row.password_hash)) {
    execute('INSERT INTO audit_logs (user_id, action, ip, detail) VALUES (?, ?, ?, ?)', [
      row?.id ?? null,
      'auth.login_failed',
      clientIp,
      `Failed login attempt for ${email}`,
    ]);
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  execute('INSERT INTO audit_logs (user_id, action, ip, detail) VALUES (?, ?, ?, ?)', [
    Number(row.id),
    'auth.login_success',
    clientIp,
    `${row.role} login (${email})`,
  ]);

  const user: AuthUser = {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    role: row.role,
    avatar_color: row.avatar_color,
    phone: row.phone,
  };
  const token = signToken(user);
  res.json({ token, user });
});

const VALID_ROLES: UserRole[] = ['admin', 'teacher', 'student', 'parent'];
const ROLE_COLORS: Record<UserRole, string> = {
  admin: '#1E3A8A',
  teacher: '#0F766E',
  student: '#2563EB',
  parent: '#DB2777',
};

function createUserAccount(input: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  phone?: string;
  levelId?: number;
  studentCodeToLink?: string;
}): AuthUser {
  const passwordHash = hashPassword(input.password);
  const avatarColor = ROLE_COLORS[input.role];

  const userId = withTransaction(() => {
    const inserted = execute(
      `INSERT INTO users (name, email, password_hash, role, phone, avatar_color)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        input.name,
        input.email,
        passwordHash,
        input.role,
        input.phone ?? '',
        avatarColor,
      ],
    );
    const newUserId = inserted.lastInsertRowid;

    if (input.role === 'student') {
      const countRow = queryOne<{ c: number }>('SELECT COUNT(*) AS c FROM students');
      const nextNum = Number(countRow?.c ?? 0) + 1;
      const code = `HSA-2026-${String(nextNum).padStart(3, '0')}`;
      const levelId = input.levelId && input.levelId >= 1 ? input.levelId : 1;
      execute(
        `INSERT INTO students (user_id, full_name, student_code, level_id, guardian_phone)
         VALUES (?, ?, ?, ?, ?)`,
        [newUserId, input.name, code, levelId, input.phone ?? ''],
      );
    }

    if (input.role === 'parent' && input.studentCodeToLink?.trim()) {
      execute(
        `UPDATE students
         SET parent_user_id = ?, guardian_name = CASE WHEN guardian_name = '' THEN ? ELSE guardian_name END
         WHERE lower(student_code) = lower(?)`,
        [newUserId, input.name, input.studentCodeToLink.trim()],
      );
    }

    return newUserId;
  });

  const created = queryOne<AuthUser>(
    'SELECT id, name, email, role, avatar_color, phone FROM users WHERE id = ?',
    [userId],
  )!;
  return {
    id: Number(created.id),
    name: created.name,
    email: created.email,
    role: created.role,
    avatar_color: created.avatar_color,
    phone: created.phone,
  };
}

apiRouter.post('/auth/request-verification', async (req: Request, res: Response) => {
  const channel = String(req.body?.channel ?? 'email') as VerificationChannel;
  const destination = String(req.body?.destination ?? '').trim();

  if (channel !== 'email' && channel !== 'phone') {
    res.status(400).json({ error: 'channel must be "email" or "phone"' });
    return;
  }
  if (!destination) {
    res.status(400).json({ error: 'destination email or phone number is required' });
    return;
  }

  if (channel === 'email') {
    const existing = queryOne<{ id: number }>(
      'SELECT id FROM users WHERE lower(email) = ?',
      [destination.toLowerCase()],
    );
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }
  }

  try {
    const issued = await issueVerificationCode(channel, destination);
    res.json({
      ok: true,
      channel,
      destination: issued.destination,
      deliveryMode: issued.deliveryMode,
      previewCode: issued.previewCode,
      expiresInMinutes: issued.expiresInMinutes,
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to send verification code',
    });
  }
});

apiRouter.post('/auth/register', (req: Request, res: Response) => {
  const name = String(req.body?.name ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  const role = String(req.body?.role ?? 'student') as UserRole;
  const phone = String(req.body?.phone ?? '').trim();
  const inviteCode = String(req.body?.invite_code ?? '').trim();
  const studentCode = String(req.body?.student_code ?? '').trim();
  const levelId = req.body?.level_id ? Number(req.body.level_id) : 1;
  const verificationChannel = String(
    req.body?.verification_channel ?? 'email',
  ) as VerificationChannel;
  const verificationCode = String(req.body?.verification_code ?? '').trim();

  if (!name || !email || password.length < 6) {
    res.status(400).json({
      error: 'Name, email, and a password of at least 6 characters are required',
    });
    return;
  }

  if (!VALID_ROLES.includes(role)) {
    res.status(400).json({ error: 'Invalid role' });
    return;
  }

  if (verificationChannel !== 'email' && verificationChannel !== 'phone') {
    res.status(400).json({ error: 'verification_channel must be email or phone' });
    return;
  }

  const verificationDestination =
    verificationChannel === 'email' ? email : phone;
  if (!verificationDestination) {
    res.status(400).json({
      error:
        verificationChannel === 'phone'
          ? 'Phone number is required for phone verification'
          : 'Email is required for email verification',
    });
    return;
  }

  if (role === 'admin' || role === 'teacher') {
    const expectedCode = getSetting('staff_invite_code', 'ACADEMY-STAFF-2026');
    if (!inviteCode || inviteCode !== expectedCode) {
      res.status(403).json({
        error: 'Valid academy staff invite code is required for Teacher or Admin accounts',
      });
      return;
    }
  }

  const existing = queryOne<{ id: number }>(
    'SELECT id FROM users WHERE lower(email) = ?',
    [email],
  );
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists' });
    return;
  }

  const check = verifyAndConsumeCode(
    verificationChannel,
    verificationDestination,
    verificationCode,
  );
  if (!check.ok) {
    res.status(400).json({ error: check.error });
    return;
  }

  const user = createUserAccount({
    name,
    email,
    password,
    role,
    phone,
    levelId,
    studentCodeToLink: studentCode,
  });
  const token = signToken(user);
  res.status(201).json({ token, user });
});

apiRouter.post('/auth/forgot-password/request', async (req: Request, res: Response) => {
  const channel = String(req.body?.channel ?? 'email') as VerificationChannel;
  const rawDest = String(req.body?.destination ?? '').trim();

  if (channel !== 'email' && channel !== 'phone') {
    res.status(400).json({ error: 'channel must be "email" or "phone"' });
    return;
  }
  if (!rawDest) {
    res.status(400).json({ error: 'Enter your account email or phone number' });
    return;
  }

  const normalized = normalizeDestination(channel, rawDest);
  const userRow =
    channel === 'email'
      ? queryOne<{ id: number; email: string }>(
          'SELECT id, email FROM users WHERE lower(email) = ? AND is_active = 1',
          [normalized],
        )
      : queryOne<{ id: number; email: string }>(
          "SELECT id, email FROM users WHERE replace(replace(replace(phone, ' ', ''), '-', ''), '(', '') LIKE ? AND is_active = 1",
          [`%${normalized.replace(/[^\d]/g, '')}`],
        );

  if (!userRow) {
    res.status(404).json({
      error:
        channel === 'email'
          ? 'No active account found with that email address'
          : 'No active account found with that phone number',
    });
    return;
  }

  try {
    const issued = await issueVerificationCode(channel, rawDest);
    res.json({
      ok: true,
      channel,
      destination: issued.destination,
      deliveryMode: issued.deliveryMode,
      previewCode: issued.previewCode,
      expiresInMinutes: issued.expiresInMinutes,
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to send reset code',
    });
  }
});

apiRouter.post('/auth/forgot-password/reset', (req: Request, res: Response) => {
  const channel = String(req.body?.channel ?? 'email') as VerificationChannel;
  const rawDest = String(req.body?.destination ?? '').trim();
  const code = String(req.body?.verification_code ?? '').trim();
  const newPassword = String(req.body?.new_password ?? '');

  if (channel !== 'email' && channel !== 'phone') {
    res.status(400).json({ error: 'channel must be "email" or "phone"' });
    return;
  }
  if (newPassword.length < 6) {
    res.status(400).json({ error: 'New password must be at least 6 characters' });
    return;
  }

  const normalized = normalizeDestination(channel, rawDest);
  const userRow =
    channel === 'email'
      ? queryOne<{ id: number }>(
          'SELECT id FROM users WHERE lower(email) = ? AND is_active = 1',
          [normalized],
        )
      : queryOne<{ id: number }>(
          "SELECT id FROM users WHERE replace(replace(replace(phone, ' ', ''), '-', ''), '(', '') LIKE ? AND is_active = 1",
          [`%${normalized.replace(/[^\d]/g, '')}`],
        );

  if (!userRow) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }

  const check = verifyAndConsumeCode(channel, rawDest, code);
  if (!check.ok) {
    res.status(400).json({ error: check.error });
    return;
  }

  execute('UPDATE users SET password_hash = ? WHERE id = ?', [
    hashPassword(newPassword),
    Number(userRow.id),
  ]);
  res.json({ ok: true });
});

apiRouter.get(
  '/teachers',
  requireAuth,
  requireRole('admin'),
  (_req: Request, res: Response) => {
    const teachers = queryAll(
      `SELECT id, name, email, role
       FROM users
       WHERE is_active = 1 AND role IN ('admin', 'teacher')
       ORDER BY name ASC`,
    );
    res.json({ teachers });
  },
);

apiRouter.get(
  '/parents',
  requireAuth,
  requireRole('admin'),
  (_req: Request, res: Response) => {
    const parents = queryAll(
      `SELECT id, name, email, phone
       FROM users
       WHERE is_active = 1 AND role = 'parent'
       ORDER BY name ASC`,
    );
    res.json({ parents });
  },
);

apiRouter.get(
  '/users',
  requireAuth,
  requireRole('admin'),
  (_req: Request, res: Response) => {
    const users = queryAll(
      `SELECT id, name, email, role, phone, avatar_color, is_active, created_at
       FROM users
       ORDER BY id DESC`,
    );
    res.json({ users });
  },
);

apiRouter.post(
  '/users',
  requireAuth,
  requireRole('admin'),
  (req: Request, res: Response) => {
    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const role = String(req.body?.role ?? 'student') as UserRole;
    const phone = String(req.body?.phone ?? '').trim();
    const studentCode = String(req.body?.student_code ?? '').trim();
    const levelId = req.body?.level_id ? Number(req.body.level_id) : 1;

    if (!name || !email || password.length < 6) {
      res.status(400).json({
        error: 'Name, email, and a password of at least 6 characters are required',
      });
      return;
    }
    if (!VALID_ROLES.includes(role)) {
      res.status(400).json({ error: 'Invalid role' });
      return;
    }
    const existing = queryOne<{ id: number }>(
      'SELECT id FROM users WHERE lower(email) = ?',
      [email],
    );
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }

    const user = createUserAccount({
      name,
      email,
      password,
      role,
      phone,
      levelId,
      studentCodeToLink: studentCode,
    });
    res.status(201).json({ user });
  },
);

apiRouter.get('/auth/me', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const accessible = getAccessibleStudentIds(user);
  res.json({
    user,
    linkedStudentIds: accessible,
    settings: getAllSettingsMap(),
  });
});

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

apiRouter.get('/dashboard', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const settings = getAllSettingsMap();
  const accessibleIds = getAccessibleStudentIds(user);
  const accessibleClassIds = getAccessibleClassIds(user);

  const studentFilter =
    accessibleIds === null
      ? ''
      : accessibleIds.length === 0
        ? 'WHERE s.id = -1'
        : `WHERE s.id IN (${inClause(accessibleIds)})`;
  const studentParams = accessibleIds ?? [];

  const studentSummary = queryOne<{
    total_students: number;
    avg_progress: number;
  }>(
    `SELECT COUNT(*) AS total_students, COALESCE(ROUND(AVG(s.progress_percent)), 0) AS avg_progress
     FROM students s ${studentFilter}`,
    studentParams,
  );

  const attendanceFilter =
    accessibleClassIds === null
      ? ''
      : accessibleClassIds.length === 0
        ? 'WHERE a.class_id = -1'
        : user.role === 'teacher'
          ? `WHERE a.class_id IN (${inClause(accessibleClassIds)})`
          : accessibleIds && accessibleIds.length > 0
            ? `WHERE a.student_id IN (${inClause(accessibleIds)})`
            : 'WHERE a.student_id = -1';
  const attendanceParams =
    accessibleClassIds === null
      ? []
      : accessibleClassIds.length === 0
        ? []
        : user.role === 'teacher'
          ? accessibleClassIds
          : (accessibleIds ?? []);

  const attendanceStats = queryOne<{
    total: number;
    present_like: number;
  }>(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(CASE WHEN a.status IN ('present', 'late') THEN 1 ELSE 0 END), 0) AS present_like
     FROM attendance a ${attendanceFilter}`,
    attendanceParams,
  );
  const attendanceRate =
    attendanceStats && Number(attendanceStats.total) > 0
      ? Math.round(
          (Number(attendanceStats.present_like) / Number(attendanceStats.total)) *
            100,
        )
      : 100;

  const submissionFilter =
    accessibleClassIds === null
      ? ''
      : accessibleClassIds.length === 0
        ? 'AND 1 = 0'
        : user.role === 'teacher'
          ? `AND h.class_id IN (${inClause(accessibleClassIds)})`
          : accessibleIds && accessibleIds.length > 0
            ? `AND hs.student_id IN (${inClause(accessibleIds)})`
            : 'AND 1 = 0';
  const submissionParams =
    accessibleClassIds === null
      ? []
      : accessibleClassIds.length === 0
        ? []
        : user.role === 'teacher'
          ? accessibleClassIds
          : (accessibleIds ?? []);

  const homeworkStats = queryOne<{
    pending_count: number;
    submitted_count: number;
    graded_count: number;
  }>(
    `SELECT
       COALESCE(SUM(CASE WHEN hs.status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_count,
       COALESCE(SUM(CASE WHEN hs.status = 'submitted' THEN 1 ELSE 0 END), 0) AS submitted_count,
       COALESCE(SUM(CASE WHEN hs.status = 'graded' THEN 1 ELSE 0 END), 0) AS graded_count
     FROM homework_submissions hs
     JOIN homework h ON h.id = hs.homework_id
     WHERE 1 = 1 ${submissionFilter}`,
    submissionParams,
  );

  let overdueInvoicesCount = 0;
  let pendingAmountCents = 0;
  if (user.role === 'admin' || user.role === 'student' || user.role === 'parent') {
    const invFilter =
      accessibleIds === null
        ? ''
        : accessibleIds.length === 0
          ? 'WHERE i.student_id = -1'
          : `WHERE i.student_id IN (${inClause(accessibleIds)})`;
    const invStats = queryOne<{
      overdue_count: number;
      outstanding_cents: number;
    }>(
      `SELECT
         COALESCE(SUM(CASE WHEN i.status = 'overdue' THEN 1 ELSE 0 END), 0) AS overdue_count,
         COALESCE(SUM(CASE WHEN i.status IN ('pending', 'overdue') THEN i.amount_cents ELSE 0 END), 0) AS outstanding_cents
       FROM invoices i ${invFilter}`,
      studentParams,
    );
    overdueInvoicesCount = Number(invStats?.overdue_count ?? 0);
    pendingAmountCents = Number(invStats?.outstanding_cents ?? 0);
  }

  const classes =
    accessibleClassIds === null
      ? queryAll(
          `SELECT c.*, l.code AS level_code, l.name AS level_name, l.color AS level_color,
                  u.name AS teacher_name,
                  (SELECT COUNT(*) FROM enrollments e WHERE e.class_id = c.id) AS enrolled_count
           FROM classes c
           JOIN levels l ON l.id = c.level_id
           JOIN users u ON u.id = c.teacher_id
           ORDER BY c.id ASC`,
        )
      : accessibleClassIds.length === 0
        ? []
        : queryAll(
            `SELECT c.*, l.code AS level_code, l.name AS level_name, l.color AS level_color,
                    u.name AS teacher_name,
                    (SELECT COUNT(*) FROM enrollments e2 WHERE e2.class_id = c.id) AS enrolled_count
             FROM classes c
             JOIN levels l ON l.id = c.level_id
             JOIN users u ON u.id = c.teacher_id
             WHERE c.id IN (${inClause(accessibleClassIds)})
             ORDER BY c.id ASC`,
            accessibleClassIds,
          );

  const recentNotes =
    user.role === 'admin'
      ? queryAll(
          `SELECT n.*, u.name AS author_name, u.role AS author_role, s.full_name AS student_name
           FROM notes_announcements n
           JOIN users u ON u.id = n.author_id
           LEFT JOIN students s ON s.id = n.student_id
           ORDER BY n.pinned DESC, n.created_at DESC
           LIMIT 6`,
        )
      : [];

  const upcomingHomework =
    user.role === 'admin'
      ? queryAll(
          `SELECT h.*, c.title AS class_title, c.subject,
                  (SELECT COUNT(*) FROM homework_submissions hs WHERE hs.homework_id = h.id AND hs.status = 'submitted') AS needs_grading_count,
                  (SELECT COUNT(*) FROM homework_submissions hs WHERE hs.homework_id = h.id AND hs.status = 'pending') AS pending_count
           FROM homework h
           JOIN classes c ON c.id = h.class_id
           ORDER BY h.due_date ASC
           LIMIT 5`,
        )
      : user.role === 'teacher'
        ? accessibleClassIds && accessibleClassIds.length > 0
          ? queryAll(
              `SELECT h.*, c.title AS class_title, c.subject,
                      (SELECT COUNT(*) FROM homework_submissions hs WHERE hs.homework_id = h.id AND hs.status = 'submitted') AS needs_grading_count,
                      (SELECT COUNT(*) FROM homework_submissions hs WHERE hs.homework_id = h.id AND hs.status = 'pending') AS pending_count
               FROM homework h
               JOIN classes c ON c.id = h.class_id
               WHERE h.class_id IN (${inClause(accessibleClassIds)})
               ORDER BY h.due_date ASC
               LIMIT 5`,
              accessibleClassIds,
            )
          : []
        : accessibleIds && accessibleIds.length > 0
          ? queryAll(
              `SELECT h.*, c.title AS class_title, c.subject,
                      hs.status AS my_status, hs.score AS my_score, hs.student_id
               FROM homework h
               JOIN classes c ON c.id = h.class_id
               JOIN homework_submissions hs ON hs.homework_id = h.id
               WHERE hs.student_id IN (${inClause(accessibleIds)})
               ORDER BY h.due_date ASC
               LIMIT 5`,
              accessibleIds,
            )
          : [];

  const salaryRow =
    user.role === 'teacher'
      ? queryOne<{ pending_cents: number; paid_cents: number }>(
          `SELECT
             COALESCE(SUM(CASE WHEN status = 'pending' THEN (base_amount_cents + bonus_cents - deduction_cents) ELSE 0 END), 0) AS pending_cents,
             COALESCE(SUM(CASE WHEN status = 'paid' THEN (base_amount_cents + bonus_cents - deduction_cents) ELSE 0 END), 0) AS paid_cents
           FROM teacher_salaries WHERE teacher_id = ?`,
          [user.id],
        )
      : undefined;

  const docsWhere =
    user.role === 'admin'
      ? ''
      : user.role === 'teacher'
        ? "WHERE d.audience IN ('teachers', 'all') OR d.uploaded_by = ?"
        : accessibleClassIds && accessibleClassIds.length > 0
          ? `WHERE d.audience IN ('students', 'all') AND (d.class_id IS NULL OR d.class_id IN (${inClause(accessibleClassIds)}))`
          : "WHERE d.audience IN ('students', 'all') AND d.class_id IS NULL";
  const docsParams =
    user.role === 'admin'
      ? []
      : user.role === 'teacher'
        ? [user.id]
        : (accessibleClassIds ?? []);

  const recentDocuments = queryAll(
    `SELECT d.*, u.name AS uploader_name, c.title AS class_title
     FROM documents d
     JOIN users u ON u.id = d.uploaded_by
     LEFT JOIN classes c ON c.id = d.class_id
     ${docsWhere}
     ORDER BY d.created_at DESC, d.id DESC
     LIMIT 5`,
    docsParams,
  );

  res.json({
    settings,
    stats: {
      activeStudents: Number(studentSummary?.total_students ?? 0),
      avgProgress: Number(studentSummary?.avg_progress ?? 0),
      attendanceRate,
      totalClasses: classes.length,
      pendingHomework: Number(homeworkStats?.pending_count ?? 0),
      awaitingGrading: Number(homeworkStats?.submitted_count ?? 0),
      gradedHomework: Number(homeworkStats?.graded_count ?? 0),
      overdueInvoicesCount,
      outstandingAmountCents: pendingAmountCents,
      mySalaryPendingCents: Number(salaryRow?.pending_cents ?? 0),
      mySalaryPaidCents: Number(salaryRow?.paid_cents ?? 0),
    },
    classes,
    recentNotes,
    upcomingHomework,
    recentDocuments,
  });
});

// ---------------------------------------------------------------------------
// Levels & Milestones
// ---------------------------------------------------------------------------

apiRouter.get('/levels', requireAuth, (_req: Request, res: Response) => {
  const levels = queryAll(
    `SELECT l.*,
            (SELECT COUNT(*) FROM students s WHERE s.level_id = l.id AND s.enrollment_status = 'active') AS student_count
     FROM levels l
     ORDER BY l.order_index ASC`,
  );
  const milestones = queryAll(
    'SELECT * FROM skill_milestones ORDER BY level_id ASC, id ASC',
  );
  res.json({ levels, milestones });
});

apiRouter.get('/milestones', requireAuth, (req: Request, res: Response) => {
  const levelId = req.query.levelId ? Number(req.query.levelId) : null;
  const rows = levelId
    ? queryAll(
        'SELECT m.*, l.code AS level_code, l.name AS level_name FROM skill_milestones m JOIN levels l ON l.id = m.level_id WHERE m.level_id = ? ORDER BY m.id ASC',
        [levelId],
      )
    : queryAll(
        'SELECT m.*, l.code AS level_code, l.name AS level_name FROM skill_milestones m JOIN levels l ON l.id = m.level_id ORDER BY l.order_index ASC, m.id ASC',
      );
  res.json({ milestones: rows });
});

// ---------------------------------------------------------------------------
// Students & 360-degree Student Dossier
// ---------------------------------------------------------------------------

apiRouter.get('/students', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const accessible = getAccessibleStudentIds(user, { allowSharedDirectory: true });
  const levelId = req.query.levelId ? Number(req.query.levelId) : null;
  const status = req.query.status ? String(req.query.status) : null;
  const search = req.query.search ? String(req.query.search).trim().toLowerCase() : '';

  const clauses: string[] = [];
  const params: (string | number)[] = [];

  if (accessible !== null) {
    if (accessible.length === 0) {
      res.json({ students: [] });
      return;
    }
    clauses.push(`s.id IN (${inClause(accessible)})`);
    params.push(...accessible);
  }
  if (levelId) {
    clauses.push('s.level_id = ?');
    params.push(levelId);
  }
  if (status) {
    clauses.push('s.enrollment_status = ?');
    params.push(status);
  }
  if (search) {
    clauses.push(
      '(lower(s.full_name) LIKE ? OR lower(s.student_code) LIKE ? OR lower(COALESCE(s.specification, \'\')) LIKE ? OR lower(COALESCE(u.email, \'\')) LIKE ? OR lower(COALESCE(u.phone, \'\')) LIKE ?)',
    );
    params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const students = queryAll(
    `SELECT s.*,
            l.code AS level_code, l.name AS level_name, l.color AS level_color,
            u.email AS account_email,
            u.phone AS account_phone,
            u.avatar_color AS account_avatar_color,
            CASE WHEN COALESCE(u.avatar_stored_name, '') != '' THEN 1 ELSE 0 END AS account_has_avatar,
            (SELECT COUNT(*) FROM enrollments e WHERE e.student_id = s.id) AS classes_count,
            (SELECT COUNT(*) FROM homework_submissions hs WHERE hs.student_id = s.id) AS homework_total,
            (SELECT COUNT(*) FROM homework_submissions hs WHERE hs.student_id = s.id AND hs.status IN ('submitted', 'graded')) AS homework_done,
            (SELECT COALESCE(ROUND(AVG(CASE WHEN a.status IN ('present','late') THEN 100.0 ELSE 0.0 END)), 100)
             FROM attendance a WHERE a.student_id = s.id) AS attendance_rate,
            (SELECT COALESCE(ROUND(AVG((asmt.score / asmt.max_score) * 100.0)), 0)
             FROM assessments asmt WHERE asmt.student_id = s.id) AS avg_score_percent,
            CASE WHEN ? = 'admin' THEN (SELECT COUNT(*) FROM invoices i WHERE i.student_id = s.id AND i.status = 'overdue') ELSE 0 END AS overdue_invoices
     FROM students s
     JOIN levels l ON l.id = s.level_id
     LEFT JOIN users u ON u.id = s.user_id
     ${where}
     ORDER BY l.order_index DESC, s.progress_percent DESC, s.full_name ASC`,
    [user.role, ...params],
  );

  res.json({ students });
});

apiRouter.post(
  '/students',
  requireAuth,
  requireRole('admin'),
  (req: Request, res: Response) => {
    const fullName = String(req.body?.full_name ?? '').trim();
    const levelId = Number(req.body?.level_id ?? 1);
    const guardianName = String(req.body?.guardian_name ?? '').trim();
    const guardianPhone = String(req.body?.guardian_phone ?? '').trim();
    const notes = String(req.body?.notes ?? '').trim();
    const classIds: number[] = Array.isArray(req.body?.class_ids)
      ? req.body.class_ids.map(Number).filter(Boolean)
      : [];

    if (!fullName) {
      res.status(400).json({ error: 'Student full_name is required' });
      return;
    }

    const level = queryOne('SELECT id FROM levels WHERE id = ?', [levelId]);
    if (!level) {
      res.status(400).json({ error: 'Invalid level_id' });
      return;
    }

    const studentId = withTransaction(() => {
      const countRow = queryOne<{ c: number }>('SELECT COUNT(*) AS c FROM students');
      const nextNum = Number(countRow?.c ?? 0) + 1;
      const code =
        String(req.body?.student_code ?? '').trim() ||
        `HSA-2026-${String(nextNum).padStart(3, '0')}`;

      const inserted = execute(
        `INSERT INTO students (full_name, student_code, level_id, guardian_name, guardian_phone, notes)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [fullName, code, levelId, guardianName, guardianPhone, notes],
      );

      for (const classId of classIds) {
        execute(
          'INSERT OR IGNORE INTO enrollments (student_id, class_id) VALUES (?, ?)',
          [inserted.lastInsertRowid, classId],
        );
        const homeworks = queryAll<{ id: number }>(
          'SELECT id FROM homework WHERE class_id = ?',
          [classId],
        );
        for (const hw of homeworks) {
          execute(
            `INSERT OR IGNORE INTO homework_submissions (homework_id, student_id, status)
             VALUES (?, ?, 'pending')`,
            [hw.id, inserted.lastInsertRowid],
          );
        }
      }
      return inserted.lastInsertRowid;
    });

    const created = queryOne(
      `SELECT s.*, l.code AS level_code, l.name AS level_name, l.color AS level_color
       FROM students s JOIN levels l ON l.id = s.level_id WHERE s.id = ?`,
      [studentId],
    );
    res.status(201).json({ student: created });
  },
);

const SKILL_CATEGORIES = [
  'speaking',
  'reading',
  'writing',
  'listening',
  'vocabulary',
  'homework',
  'behaviour',
] as const;

function getStudentSkillProgress(studentId: number) {
  const rows = queryAll<Record<string, unknown>>(
    `SELECT sp.*, u.name AS updated_by_name
     FROM student_skill_progress sp
     LEFT JOIN users u ON u.id = sp.updated_by
     WHERE sp.student_id = ?`,
    [studentId],
  );
  const byCategory = new Map<string, Record<string, unknown>>();
  for (const r of rows) {
    byCategory.set(String(r.category), r);
  }
  return SKILL_CATEGORIES.map((category) => {
    const existing = byCategory.get(category);
    return {
      category,
      rating: existing ? Number(existing.rating) : 0,
      comment: existing ? String(existing.comment ?? '') : '',
      updated_by_name: existing?.updated_by_name ? String(existing.updated_by_name) : null,
      updated_at: existing?.updated_at ? String(existing.updated_at) : null,
    };
  });
}

function getStudentProgressRecords(studentId: number) {
  const rows = queryAll<Record<string, unknown>>(
    `SELECT pr.*, u.name AS recorded_by_name
     FROM student_progress_records pr
     LEFT JOIN users u ON u.id = pr.recorded_by
     WHERE pr.student_id = ?
     ORDER BY pr.recorded_at DESC, pr.id DESC
     LIMIT 200`,
    [studentId],
  );
  return rows.map((r) => {
    let skills: Array<{ category: string; rating: number; comment: string }> = [];
    try {
      const parsed = JSON.parse(String(r.skills_json || '[]'));
      if (Array.isArray(parsed)) skills = parsed;
    } catch {
      skills = [];
    }
    return {
      id: Number(r.id),
      student_id: Number(r.student_id),
      recorded_by: r.recorded_by ? Number(r.recorded_by) : null,
      recorded_by_name: r.recorded_by_name ? String(r.recorded_by_name) : 'Staff',
      record_label: String(r.record_label ?? ''),
      overall_percent: Number(r.overall_percent ?? 0),
      summary_note: String(r.summary_note ?? ''),
      recorded_at: String(r.recorded_at ?? ''),
      skills,
    };
  });
}

apiRouter.get('/students/:id', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const studentId = Number(req.params.id);
  if (!assertStudentAccess(user, studentId, { allowSharedDirectory: true })) {
    res.status(403).json({ error: 'You do not have access to this student profile' });
    return;
  }

  const student = queryOne<Record<string, unknown>>(
    `SELECT s.*, l.code AS level_code, l.name AS level_name, l.color AS level_color,
            l.description AS level_description, l.order_index AS level_order,
            pu.name AS linked_parent_name, pu.email AS linked_parent_email
     FROM students s
     JOIN levels l ON l.id = s.level_id
     LEFT JOIN users pu ON pu.id = s.parent_user_id
     WHERE s.id = ?`,
    [studentId],
  );
  if (!student) {
    res.status(404).json({ error: 'Student not found' });
    return;
  }

  const classes = queryAll(
    `SELECT c.*, l.code AS level_code, l.name AS level_name, u.name AS teacher_name
     FROM enrollments e
     JOIN classes c ON c.id = e.class_id
     JOIN levels l ON l.id = c.level_id
     JOIN users u ON u.id = c.teacher_id
     WHERE e.student_id = ?
     ORDER BY c.id ASC`,
    [studentId],
  );

  const homework = queryAll(
    `SELECT h.*, c.title AS class_title, c.subject, u.name AS teacher_name,
            hs.id AS submission_id, hs.status, hs.submission_text, hs.submitted_at,
            hs.score, hs.feedback, hs.graded_at
     FROM homework_submissions hs
     JOIN homework h ON h.id = hs.homework_id
     JOIN classes c ON c.id = h.class_id
     JOIN users u ON u.id = h.teacher_id
     WHERE hs.student_id = ?
     ORDER BY h.due_date DESC`,
    [studentId],
  );

  const milestones = queryAll(
    `SELECT m.*,
            (SELECT ROUND(AVG((a.score / a.max_score) * 100.0))
             FROM assessments a
             WHERE a.student_id = ? AND a.milestone_id = m.id) AS achieved_percent
     FROM skill_milestones m
     WHERE m.level_id = ?
     ORDER BY m.id ASC`,
    [studentId, Number(student.level_id)],
  );

  const assessments = queryAll(
    `SELECT a.*, c.title AS class_title, u.name AS teacher_name, m.title AS milestone_title
     FROM assessments a
     JOIN classes c ON c.id = a.class_id
     JOIN users u ON u.id = a.teacher_id
     LEFT JOIN skill_milestones m ON m.id = a.milestone_id
     WHERE a.student_id = ?
     ORDER BY a.assessed_at DESC, a.id DESC`,
    [studentId],
  );

  const attendanceRecords = queryAll(
    `SELECT att.*, c.title AS class_title, u.name AS marked_by_name
     FROM attendance att
     JOIN classes c ON c.id = att.class_id
     JOIN users u ON u.id = att.marked_by
     WHERE att.student_id = ?
     ORDER BY att.session_date DESC, att.id DESC`,
    [studentId],
  );

  const ownAccess = assertStudentAccess(user, studentId, { allowSharedDirectory: false });
  const showFinance = user.role === 'admin' || (canViewFinance(user) && ownAccess);
  const invoices = showFinance
    ? queryAll(
        'SELECT * FROM invoices WHERE student_id = ? ORDER BY due_date DESC, id DESC',
        [studentId],
      )
    : [];

  const notes =
    user.role === 'admin'
      ? queryAll(
          `SELECT n.*, u.name AS author_name, u.role AS author_role
           FROM notes_announcements n
           JOIN users u ON u.id = n.author_id
           WHERE n.student_id = ?
           ORDER BY n.created_at DESC`,
          [studentId],
        )
      : [];

  const skillProgress = ownAccess ? getStudentSkillProgress(studentId) : [];
  const progressRecords = ownAccess ? getStudentProgressRecords(studentId) : [];

  res.json({
    student,
    classes,
    homework,
    milestones,
    assessments,
    attendance: attendanceRecords,
    invoices,
    notes,
    canViewSkillProgress: ownAccess,
    skillProgress,
    progressRecords,
  });
});

apiRouter.get('/students/:id/skill-progress', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const studentId = Number(req.params.id);
  if (!assertStudentAccess(user, studentId, { allowSharedDirectory: false })) {
    res.status(403).json({
      error:
        'Private progress: only the student, their linked parent, their teacher, and Admin can view this progress',
    });
    return;
  }
  res.json({
    skillProgress: getStudentSkillProgress(studentId),
    progressRecords: getStudentProgressRecords(studentId),
  });
});

apiRouter.put(
  '/students/:id/skill-progress',
  requireAuth,
  requireRole('admin', 'teacher'),
  (req: Request, res: Response) => {
    const user = req.user!;
    const studentId = Number(req.params.id);
    if (!assertStudentAccess(user, studentId, { allowSharedDirectory: false })) {
      res.status(403).json({ error: 'You can only update progress for your own students' });
      return;
    }

    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (items.length === 0) {
      res.status(400).json({ error: 'items array is required' });
      return;
    }

    const recordLabel = String(req.body?.record_label ?? '').trim();
    const summaryNote = String(req.body?.summary_note ?? '').trim();

    const validSet = new Set<string>(SKILL_CATEGORIES);
    const snapshotSkills: Array<{ category: string; rating: number; comment: string }> = [];

    withTransaction(() => {
      for (const raw of items) {
        const category = String(raw?.category ?? '').trim().toLowerCase();
        if (!validSet.has(category)) continue;
        const rating = Math.max(1, Math.min(6, Math.round(Number(raw?.rating ?? 3))));
        const comment = String(raw?.comment ?? '').trim();
        snapshotSkills.push({ category, rating, comment });
        execute(
          `INSERT INTO student_skill_progress (student_id, category, rating, comment, updated_by, updated_at)
           VALUES (?, ?, ?, ?, ?, datetime('now'))
           ON CONFLICT(student_id, category) DO UPDATE SET
             rating = excluded.rating,
             comment = excluded.comment,
             updated_by = excluded.updated_by,
             updated_at = datetime('now')`,
          [studentId, category, rating, comment, user.id],
        );
      }

      const avgRow = queryOne<{ avg_rating: number | null }>(
        'SELECT AVG(rating) AS avg_rating FROM student_skill_progress WHERE student_id = ?',
        [studentId],
      );
      const pct = avgRow?.avg_rating
        ? Math.max(0, Math.min(100, Math.round((Number(avgRow.avg_rating) / 6) * 100)))
        : 0;
      if (avgRow?.avg_rating) {
        execute('UPDATE students SET progress_percent = ? WHERE id = ?', [pct, studentId]);
      }

      // Permanently archive this progress check in student_progress_records
      if (snapshotSkills.length > 0) {
        execute(
          `INSERT INTO student_progress_records (student_id, recorded_by, record_label, overall_percent, skills_json, summary_note)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            studentId,
            user.id,
            recordLabel,
            pct,
            JSON.stringify(snapshotSkills),
            summaryNote,
          ],
        );
      }
    });

    const updatedStudent = queryOne<{ progress_percent: number }>(
      'SELECT progress_percent FROM students WHERE id = ?',
      [studentId],
    );
    res.json({
      skillProgress: getStudentSkillProgress(studentId),
      progressRecords: getStudentProgressRecords(studentId),
      progress_percent: Number(updatedStudent?.progress_percent ?? 0),
    });
  },
);

apiRouter.delete(
  '/students/:id/progress-records/:recordId',
  requireAuth,
  requireRole('admin', 'teacher'),
  (req: Request, res: Response) => {
    const user = req.user!;
    const studentId = Number(req.params.id);
    const recordId = Number(req.params.recordId);
    const rec = queryOne<{ id: number; recorded_by: number | null }>(
      'SELECT id, recorded_by FROM student_progress_records WHERE id = ? AND student_id = ?',
      [recordId, studentId],
    );
    if (!rec) {
      res.status(404).json({ error: 'Progress record not found' });
      return;
    }
    if (user.role !== 'admin' && Number(rec.recorded_by) !== user.id) {
      res.status(403).json({ error: 'Only Admin or the teacher who saved this record can delete it' });
      return;
    }
    execute('DELETE FROM student_progress_records WHERE id = ?', [recordId]);
    res.json({ ok: true });
  },
);

apiRouter.post(
  '/parents/link-student',
  requireAuth,
  requireRole('parent'),
  (req: Request, res: Response) => {
    const code = String(req.body?.student_code ?? '').trim().toUpperCase();
    if (!code) {
      res.status(400).json({ error: 'Please enter the student code (e.g., STU-1001)' });
      return;
    }

    const student = queryOne<{
      id: number;
      full_name: string;
      student_code: string;
      parent_user_id: number | null;
    }>(
      'SELECT id, full_name, student_code, parent_user_id FROM students WHERE upper(student_code) = ?',
      [code],
    );
    if (!student) {
      res.status(404).json({ error: `No student found with code "${code}"` });
      return;
    }
    if (student.parent_user_id && Number(student.parent_user_id) !== req.user!.id) {
      res.status(409).json({
        error: 'This student is already linked to another parent account. Please contact Admin.',
      });
      return;
    }

    execute(
      `UPDATE students
       SET parent_user_id = ?,
           guardian_name = CASE WHEN guardian_name = '' THEN ? ELSE guardian_name END,
           guardian_phone = CASE WHEN guardian_phone = '' THEN ? ELSE guardian_phone END
       WHERE id = ?`,
      [req.user!.id, req.user!.name, req.user!.phone || '', Number(student.id)],
    );

    res.json({
      ok: true,
      student: {
        id: Number(student.id),
        full_name: student.full_name,
        student_code: student.student_code,
      },
    });
  },
);

apiRouter.patch(
  '/students/:id',
  requireAuth,
  requireRole('admin', 'teacher'),
  (req: Request, res: Response) => {
    const user = req.user!;
    const studentId = Number(req.params.id);
    if (!assertStudentAccess(user, studentId, { allowSharedDirectory: false })) {
      res.status(403).json({ error: 'You do not have access to this student' });
      return;
    }

    const existing = queryOne<Record<string, unknown>>(
      'SELECT * FROM students WHERE id = ?',
      [studentId],
    );
    if (!existing) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }

    // Student affairs (level promotion, enrollment status) are strictly Admin-only.
    // Teachers can write academic progress_percent, points, and progress notes.
    const levelId =
      user.role === 'admin' && req.body?.level_id !== undefined
        ? Number(req.body.level_id)
        : Number(existing.level_id);
    const enrollmentStatus =
      user.role === 'admin' && req.body?.enrollment_status !== undefined
        ? String(req.body.enrollment_status)
        : String(existing.enrollment_status);
    const progressPercent =
      req.body?.progress_percent !== undefined
        ? Math.max(0, Math.min(100, Number(req.body.progress_percent)))
        : Number(existing.progress_percent);
    const points =
      req.body?.points !== undefined ? Math.max(0, Number(req.body.points)) : Number(existing.points);
    const notes =
      req.body?.notes !== undefined ? String(req.body.notes) : String(existing.notes);

    execute(
      `UPDATE students
       SET level_id = ?, progress_percent = ?, points = ?, enrollment_status = ?, notes = ?
       WHERE id = ?`,
      [levelId, progressPercent, points, enrollmentStatus, notes, studentId],
    );

    const updated = queryOne(
      `SELECT s.*, l.code AS level_code, l.name AS level_name, l.color AS level_color
       FROM students s JOIN levels l ON l.id = s.level_id WHERE s.id = ?`,
      [studentId],
    );
    res.json({ student: updated });
  },
);

apiRouter.post(
  '/students/:id/link-parent',
  requireAuth,
  requireRole('admin'),
  (req: Request, res: Response) => {
    const studentId = Number(req.params.id);
    const parentEmail = String(req.body?.parent_email ?? '').trim().toLowerCase();
    const parentUserId = req.body?.parent_user_id ? Number(req.body.parent_user_id) : 0;

    const student = queryOne<{ id: number }>('SELECT id FROM students WHERE id = ?', [
      studentId,
    ]);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }

    const parent = parentUserId
      ? queryOne<{ id: number; name: string; phone: string }>(
          "SELECT id, name, phone FROM users WHERE id = ? AND role = 'parent'",
          [parentUserId],
        )
      : queryOne<{ id: number; name: string; phone: string }>(
          "SELECT id, name, phone FROM users WHERE lower(email) = ? AND role = 'parent'",
          [parentEmail],
        );

    if (!parent) {
      res.status(404).json({
        error: 'Parent account not found. Ask the parent to register with the Parent role first.',
      });
      return;
    }

    execute(
      `UPDATE students
       SET parent_user_id = ?,
           guardian_name = CASE WHEN guardian_name = '' THEN ? ELSE guardian_name END,
           guardian_phone = CASE WHEN guardian_phone = '' THEN ? ELSE guardian_phone END
       WHERE id = ?`,
      [Number(parent.id), parent.name, parent.phone, studentId],
    );

    res.json({ ok: true, studentId, parent });
  },
);

// ---------------------------------------------------------------------------
// Classes & Enrollments
// ---------------------------------------------------------------------------

function attachClassTeachers<T extends Record<string, unknown>>(rows: T[]) {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => Number(r.id));
  const ctRows = queryAll<{ class_id: number; teacher_id: number; name: string }>(
    `SELECT ct.class_id, ct.teacher_id, u.name
     FROM class_teachers ct
     JOIN users u ON u.id = ct.teacher_id
     WHERE ct.class_id IN (${inClause(ids)})
     ORDER BY ct.id ASC`,
    ids,
  );
  const byClass = new Map<number, Array<{ id: number; name: string }>>();
  for (const r of ctRows) {
    const cid = Number(r.class_id);
    if (!byClass.has(cid)) byClass.set(cid, []);
    byClass.get(cid)!.push({ id: Number(r.teacher_id), name: r.name });
  }
  return rows.map((row) => {
    const cid = Number(row.id);
    const list = byClass.get(cid) ?? [
      { id: Number(row.teacher_id), name: String(row.teacher_name ?? '') },
    ];
    return {
      ...row,
      teachers: list,
      teacher_ids: list.map((t) => t.id),
      teacher_name: list.map((t) => t.name).join(', '),
    };
  });
}

function parseTeacherIds(body: Record<string, unknown> | undefined, fallbackId: number): number[] {
  const raw = body?.teacher_ids;
  let parsed: number[] = [];
  if (Array.isArray(raw)) {
    parsed = raw.map(Number).filter((n) => Number.isInteger(n) && n > 0);
  }
  if (parsed.length === 0 && body?.teacher_id !== undefined) {
    const single = Number(body.teacher_id);
    if (Number.isInteger(single) && single > 0) parsed = [single];
  }
  if (parsed.length === 0 && fallbackId > 0) {
    parsed = [fallbackId];
  }
  return Array.from(new Set(parsed));
}

apiRouter.get('/classes', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const classIds = getAccessibleClassIds(user);

  const rawClasses =
    classIds === null
      ? queryAll<Record<string, unknown>>(
          `SELECT c.*, l.code AS level_code, l.name AS level_name, l.color AS level_color,
                  u.name AS teacher_name,
                  (SELECT COUNT(*) FROM enrollments e WHERE e.class_id = c.id) AS enrolled_count,
                  (SELECT COUNT(*) FROM documents d WHERE d.class_id = c.id) AS books_count
           FROM classes c
           JOIN levels l ON l.id = c.level_id
           JOIN users u ON u.id = c.teacher_id
           ORDER BY c.id ASC`,
        )
      : classIds.length === 0
        ? []
        : queryAll<Record<string, unknown>>(
            `SELECT c.*, l.code AS level_code, l.name AS level_name, l.color AS level_color,
                    u.name AS teacher_name,
                    (SELECT COUNT(*) FROM enrollments e2 WHERE e2.class_id = c.id) AS enrolled_count,
                    (SELECT COUNT(*) FROM documents d WHERE d.class_id = c.id) AS books_count
             FROM classes c
             JOIN levels l ON l.id = c.level_id
             JOIN users u ON u.id = c.teacher_id
             WHERE c.id IN (${inClause(classIds)})
             ORDER BY c.id ASC`,
            classIds,
          );

  res.json({ classes: attachClassTeachers(rawClasses) });
});

apiRouter.get('/classes/:id', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const classId = Number(req.params.id);
  const classIds = getAccessibleClassIds(user);
  if (classIds !== null && !classIds.includes(classId)) {
    res.status(403).json({
      error: 'Access denied: only the appointed teacher(s) and Admin can view this class',
    });
    return;
  }

  const rawClassItem = queryOne<Record<string, unknown>>(
    `SELECT c.*, l.code AS level_code, l.name AS level_name, l.color AS level_color,
            u.name AS teacher_name, u.email AS teacher_email,
            (SELECT COUNT(*) FROM enrollments e WHERE e.class_id = c.id) AS enrolled_count,
            (SELECT COUNT(*) FROM documents d WHERE d.class_id = c.id) AS books_count
     FROM classes c
     JOIN levels l ON l.id = c.level_id
     JOIN users u ON u.id = c.teacher_id
     WHERE c.id = ?`,
    [classId],
  );
  if (!rawClassItem) {
    res.status(404).json({ error: 'Class not found' });
    return;
  }
  const [classItem] = attachClassTeachers([rawClassItem]);

  const students = queryAll(
    `SELECT s.*, l.code AS level_code, l.name AS level_name, l.color AS level_color,
            u.email AS account_email,
            u.phone AS account_phone,
            u.avatar_color AS account_avatar_color,
            CASE WHEN COALESCE(u.avatar_stored_name, '') != '' THEN 1 ELSE 0 END AS account_has_avatar,
            e.enrolled_at AS class_enrolled_at
     FROM enrollments e
     JOIN students s ON s.id = e.student_id
     JOIN levels l ON l.id = s.level_id
     LEFT JOIN users u ON u.id = s.user_id
     WHERE e.class_id = ?
     ORDER BY s.full_name ASC`,
    [classId],
  );

  const books = queryAll<Record<string, unknown>>(
    `SELECT d.*, u.name AS uploader_name, u.role AS uploader_role, c.title AS class_title
     FROM documents d
     JOIN users u ON u.id = d.uploaded_by
     LEFT JOIN classes c ON c.id = d.class_id
     WHERE d.class_id = ?
     ORDER BY d.created_at DESC, d.id DESC`,
    [classId],
  ).filter((doc) => canAccessDocument(user, doc));

  res.json({ classItem, students, books });
});

apiRouter.patch(
  '/classes/:id',
  requireAuth,
  requireRole('admin'),
  (req: Request, res: Response) => {
    const classId = Number(req.params.id);
    const existing = queryOne<Record<string, unknown>>(
      'SELECT * FROM classes WHERE id = ?',
      [classId],
    );
    if (!existing) {
      res.status(404).json({ error: 'Class not found' });
      return;
    }

    const title =
      req.body?.title !== undefined ? String(req.body.title).trim() : String(existing.title);
    const subject =
      req.body?.subject !== undefined
        ? String(req.body.subject).trim()
        : String(existing.subject);
    const levelId =
      req.body?.level_id !== undefined ? Number(req.body.level_id) : Number(existing.level_id);
    const hasTeacherUpdate =
      req.body?.teacher_ids !== undefined || req.body?.teacher_id !== undefined;
    const teacherIds = hasTeacherUpdate
      ? parseTeacherIds(req.body, Number(existing.teacher_id))
      : [];
    const primaryTeacherId =
      teacherIds.length > 0 ? teacherIds[0] : Number(existing.teacher_id);
    const scheduleDays =
      req.body?.schedule_days !== undefined
        ? String(req.body.schedule_days).trim()
        : String(existing.schedule_days);
    const startTime =
      req.body?.start_time !== undefined
        ? String(req.body.start_time).trim()
        : String(existing.start_time);
    const endTime =
      req.body?.end_time !== undefined
        ? String(req.body.end_time).trim()
        : String(existing.end_time);
    const room =
      req.body?.room !== undefined ? String(req.body.room).trim() : String(existing.room);
    const capacity =
      req.body?.capacity !== undefined
        ? Math.max(1, Number(req.body.capacity))
        : Number(existing.capacity);

    if (!title || !subject) {
      res.status(400).json({ error: 'title and subject are required' });
      return;
    }

    withTransaction(() => {
      execute(
        `UPDATE classes
         SET title = ?, subject = ?, level_id = ?, teacher_id = ?,
             schedule_days = ?, start_time = ?, end_time = ?, room = ?, capacity = ?
         WHERE id = ?`,
        [
          title,
          subject,
          levelId,
          primaryTeacherId,
          scheduleDays,
          startTime,
          endTime,
          room,
          capacity,
          classId,
        ],
      );
      if (hasTeacherUpdate && teacherIds.length > 0) {
        execute('DELETE FROM class_teachers WHERE class_id = ?', [classId]);
        for (const tid of teacherIds) {
          execute(
            'INSERT OR IGNORE INTO class_teachers (class_id, teacher_id) VALUES (?, ?)',
            [classId, tid],
          );
        }
      }
    });

    const rawUpdated = queryOne<Record<string, unknown>>(
      `SELECT c.*, l.code AS level_code, l.name AS level_name, l.color AS level_color,
              u.name AS teacher_name,
              (SELECT COUNT(*) FROM enrollments e WHERE e.class_id = c.id) AS enrolled_count,
              (SELECT COUNT(*) FROM documents d WHERE d.class_id = c.id) AS books_count
       FROM classes c
       JOIN levels l ON l.id = c.level_id
       JOIN users u ON u.id = c.teacher_id
       WHERE c.id = ?`,
      [classId],
    );
    const updated = rawUpdated ? attachClassTeachers([rawUpdated])[0] : null;
    res.json({ classItem: updated });
  },
);

apiRouter.post(
  '/classes/:id/students',
  requireAuth,
  requireRole('admin'),
  (req: Request, res: Response) => {
    const classId = Number(req.params.id);
    const cls = queryOne<{ id: number; level_id: number }>(
      'SELECT id, level_id FROM classes WHERE id = ?',
      [classId],
    );
    if (!cls) {
      res.status(404).json({ error: 'Class not found' });
      return;
    }

    const fullName = String(req.body?.full_name ?? '').trim();
    if (!fullName) {
      res.status(400).json({ error: 'Student name is required' });
      return;
    }

    const age = String(req.body?.age ?? '').trim();
    const specification = String(req.body?.specification ?? '').trim();
    const levelId = Number(req.body?.level_id ?? cls.level_id);
    const guardianName = String(req.body?.guardian_name ?? '').trim();
    const guardianPhone = String(req.body?.guardian_phone ?? '').trim();
    const notes = String(req.body?.notes ?? '').trim();

    const maxIdRow = queryOne<{ m: number }>('SELECT COALESCE(MAX(id), 0) AS m FROM students');
    const studentCode = `STU-${1001 + Number(maxIdRow?.m ?? 0) + Math.floor(Math.random() * 90)}`;

    let newStudentId = 0;
    withTransaction(() => {
      const inserted = execute(
        `INSERT INTO students (full_name, student_code, level_id, age, specification, guardian_name, guardian_phone, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [fullName, studentCode, levelId, age, specification, guardianName, guardianPhone, notes],
      );
      newStudentId = Number(inserted.lastInsertRowid);
      execute('INSERT OR IGNORE INTO enrollments (student_id, class_id) VALUES (?, ?)', [
        newStudentId,
        classId,
      ]);
      const homeworks = queryAll<{ id: number }>(
        'SELECT id FROM homework WHERE class_id = ? AND target_student_id IS NULL',
        [classId],
      );
      for (const hw of homeworks) {
        execute(
          `INSERT OR IGNORE INTO homework_submissions (homework_id, student_id, status)
           VALUES (?, ?, 'pending')`,
          [hw.id, newStudentId],
        );
      }
    });

    const student = queryOne(
      `SELECT s.*, l.code AS level_code, l.name AS level_name, l.color AS level_color
       FROM students s JOIN levels l ON l.id = s.level_id WHERE s.id = ?`,
      [newStudentId],
    );
    res.status(201).json({ student });
  },
);

apiRouter.post(
  '/classes',
  requireAuth,
  requireRole('admin'),
  (req: Request, res: Response) => {
    const title = String(req.body?.title ?? '').trim();
    const subject = String(req.body?.subject ?? '').trim();
    const levelId = Number(req.body?.level_id ?? 1);
    const teacherIds = parseTeacherIds(req.body, req.user!.id);
    const teacherId = teacherIds[0];
    const scheduleDays = String(req.body?.schedule_days ?? 'Mon, Wed').trim();
    const startTime = String(req.body?.start_time ?? '09:00').trim();
    const endTime = String(req.body?.end_time ?? '10:30').trim();
    const room = String(req.body?.room ?? 'Room 101').trim();
    const capacity = Math.max(1, Number(req.body?.capacity ?? 20));

    if (!title || !subject) {
      res.status(400).json({ error: 'title and subject are required' });
      return;
    }

    const createdId = withTransaction(() => {
      const result = execute(
        `INSERT INTO classes (title, subject, level_id, teacher_id, schedule_days, start_time, end_time, room, capacity)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [title, subject, levelId, teacherId, scheduleDays, startTime, endTime, room, capacity],
      );
      const cid = Number(result.lastInsertRowid);
      for (const tid of teacherIds) {
        execute(
          'INSERT OR IGNORE INTO class_teachers (class_id, teacher_id) VALUES (?, ?)',
          [cid, tid],
        );
      }
      return cid;
    });
    const rawCreated = queryOne<Record<string, unknown>>(
      `SELECT c.*, l.code AS level_code, l.name AS level_name, l.color AS level_color, u.name AS teacher_name
       FROM classes c
       JOIN levels l ON l.id = c.level_id
       JOIN users u ON u.id = c.teacher_id
       WHERE c.id = ?`,
      [createdId],
    );
    const created = rawCreated ? attachClassTeachers([rawCreated])[0] : null;
    res.status(201).json({ classItem: created });
  },
);

apiRouter.post(
  '/classes/:id/enroll',
  requireAuth,
  requireRole('admin'),
  (req: Request, res: Response) => {
    const classId = Number(req.params.id);
    const studentId = Number(req.body?.student_id);
    if (!studentId) {
      res.status(400).json({ error: 'student_id is required' });
      return;
    }

    withTransaction(() => {
      execute(
        'INSERT OR IGNORE INTO enrollments (student_id, class_id) VALUES (?, ?)',
        [studentId, classId],
      );
      const homeworks = queryAll<{ id: number }>(
        'SELECT id FROM homework WHERE class_id = ? AND target_student_id IS NULL',
        [classId],
      );
      for (const hw of homeworks) {
        execute(
          `INSERT OR IGNORE INTO homework_submissions (homework_id, student_id, status)
           VALUES (?, ?, 'pending')`,
          [hw.id, studentId],
        );
      }
    });

    res.json({ ok: true, classId, studentId });
  },
);

apiRouter.delete(
  '/classes/:id/enroll/:studentId',
  requireAuth,
  requireRole('admin'),
  (req: Request, res: Response) => {
    const classId = Number(req.params.id);
    const studentId = Number(req.params.studentId);
    execute('DELETE FROM enrollments WHERE class_id = ? AND student_id = ?', [
      classId,
      studentId,
    ]);
    res.json({ ok: true, classId, studentId });
  },
);

// ---------------------------------------------------------------------------
// Homework & Submissions
// ---------------------------------------------------------------------------

apiRouter.get('/homework', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const classId = req.query.classId ? Number(req.query.classId) : null;
  const accessible = getAccessibleStudentIds(user);
  const classIds = getAccessibleClassIds(user);

  const classFilter = classId ? 'AND h.class_id = ?' : '';
  const classParams = classId ? [classId] : [];

  if (user.role === 'admin' || user.role === 'teacher') {
    if (user.role === 'teacher' && (!classIds || classIds.length === 0)) {
      res.json({ homework: [] });
      return;
    }
    const teacherClassFilter =
      user.role === 'teacher' && classIds
        ? `AND h.class_id IN (${inClause(classIds)})`
        : '';
    const teacherClassParams = user.role === 'teacher' && classIds ? classIds : [];

    const items = queryAll<Record<string, unknown>>(
      `SELECT h.*, c.title AS class_title, c.subject, l.code AS level_code, l.color AS level_color,
              u.name AS teacher_name, ts.full_name AS target_student_name,
              (SELECT COUNT(*) FROM homework_submissions hs WHERE hs.homework_id = h.id) AS total_assigned,
              (SELECT COUNT(*) FROM homework_submissions hs WHERE hs.homework_id = h.id AND hs.status = 'submitted') AS submitted_count,
              (SELECT COUNT(*) FROM homework_submissions hs WHERE hs.homework_id = h.id AND hs.status = 'graded') AS graded_count,
              (SELECT COUNT(*) FROM homework_submissions hs WHERE hs.homework_id = h.id AND hs.status = 'pending') AS pending_count
       FROM homework h
       JOIN classes c ON c.id = h.class_id
       JOIN levels l ON l.id = c.level_id
       JOIN users u ON u.id = h.teacher_id
       LEFT JOIN students ts ON ts.id = h.target_student_id
       WHERE 1 = 1 ${teacherClassFilter} ${classFilter}
       ORDER BY h.due_date ASC, h.id DESC`,
      [...teacherClassParams, ...classParams],
    );

    const submissions = queryAll<Record<string, unknown>>(
      `SELECT hs.*, s.full_name AS student_name, s.student_code
       FROM homework_submissions hs
       JOIN students s ON s.id = hs.student_id
       ORDER BY hs.homework_id ASC, s.full_name ASC`,
    );

    const byHomework = new Map<number, Record<string, unknown>[]>();
    for (const sub of submissions) {
      const hwId = Number(sub.homework_id);
      if (!byHomework.has(hwId)) byHomework.set(hwId, []);
      byHomework.get(hwId)!.push(sub);
    }

    const enriched = items.map((item) => ({
      ...item,
      submissions: byHomework.get(Number(item.id)) ?? [],
    }));
    res.json({ homework: enriched });
    return;
  }

  if (!accessible || accessible.length === 0) {
    res.json({ homework: [] });
    return;
  }

  const items = queryAll<Record<string, unknown>>(
    `SELECT h.*, c.title AS class_title, c.subject, l.code AS level_code, l.color AS level_color,
            u.name AS teacher_name, ts.full_name AS target_student_name
     FROM homework h
     JOIN classes c ON c.id = h.class_id
     JOIN levels l ON l.id = c.level_id
     JOIN users u ON u.id = h.teacher_id
     LEFT JOIN students ts ON ts.id = h.target_student_id
     WHERE EXISTS (
       SELECT 1 FROM homework_submissions hs
       WHERE hs.homework_id = h.id AND hs.student_id IN (${inClause(accessible)})
     ) ${classFilter}
     ORDER BY h.due_date ASC, h.id DESC`,
    [...accessible, ...classParams],
  );

  const submissions = queryAll<Record<string, unknown>>(
    `SELECT hs.*, s.full_name AS student_name, s.student_code
     FROM homework_submissions hs
     JOIN students s ON s.id = hs.student_id
     WHERE hs.student_id IN (${inClause(accessible)})
     ORDER BY hs.homework_id ASC, s.full_name ASC`,
    accessible,
  );

  const byHomework = new Map<number, Record<string, unknown>[]>();
  for (const sub of submissions) {
    const hwId = Number(sub.homework_id);
    if (!byHomework.has(hwId)) byHomework.set(hwId, []);
    byHomework.get(hwId)!.push(sub);
  }

  res.json({
    homework: items.map((item) => ({
      ...item,
      submissions: byHomework.get(Number(item.id)) ?? [],
    })),
  });
});

apiRouter.post(
  '/homework',
  requireAuth,
  requireRole('admin', 'teacher'),
  uploadHomeworkMedia.single('media'),
  (req: Request, res: Response) => {
    const classId = Number(req.body?.class_id);
    const targetStudentId = req.body?.target_student_id
      ? Number(req.body.target_student_id)
      : null;
    const title = String(req.body?.title ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const dueDate = String(req.body?.due_date ?? '').trim();
    const maxScore = Number(req.body?.max_score ?? 100);
    const attachmentNote = String(req.body?.attachment_note ?? '').trim();
    const mediaFile = req.file;
    const mediaName = mediaFile ? mediaFile.originalname : '';
    const mediaStoredName = mediaFile ? mediaFile.filename : '';
    const mediaMime = mediaFile ? mediaFile.mimetype : '';

    if (!classId || !title || !dueDate) {
      if (mediaStoredName) {
        fs.rmSync(path.join(HOMEWORK_UPLOADS_DIR, mediaStoredName), { force: true });
      }
      res.status(400).json({ error: 'class_id, title, and due_date are required' });
      return;
    }

    if (req.user!.role === 'teacher') {
      const accessibleClasses = getAccessibleClassIds(req.user!);
      if (!accessibleClasses || !accessibleClasses.includes(classId)) {
        if (mediaStoredName) {
          fs.rmSync(path.join(HOMEWORK_UPLOADS_DIR, mediaStoredName), { force: true });
        }
        res.status(403).json({ error: 'You can only assign homework to your own classes' });
        return;
      }
      if (targetStudentId) {
        const accessibleStudents = getAccessibleStudentIds(req.user!);
        if (accessibleStudents && !accessibleStudents.includes(targetStudentId)) {
          if (mediaStoredName) {
            fs.rmSync(path.join(HOMEWORK_UPLOADS_DIR, mediaStoredName), { force: true });
          }
          res.status(403).json({
            error: 'You can only assign individual homework to students in your classes',
          });
          return;
        }
      }
    }

    const hwId = withTransaction(() => {
      const inserted = execute(
        `INSERT INTO homework (
           class_id, teacher_id, target_student_id, title, description,
           due_date, max_score, attachment_note, media_name, media_stored_name, media_mime
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          classId,
          req.user!.id,
          targetStudentId,
          title,
          description,
          dueDate,
          maxScore,
          attachmentNote,
          mediaName,
          mediaStoredName,
          mediaMime,
        ],
      );

      if (targetStudentId) {
        execute(
          `INSERT OR IGNORE INTO homework_submissions (homework_id, student_id, status)
           VALUES (?, ?, 'pending')`,
          [inserted.lastInsertRowid, targetStudentId],
        );
      } else {
        const enrolled = queryAll<{ student_id: number }>(
          'SELECT student_id FROM enrollments WHERE class_id = ?',
          [classId],
        );
        for (const row of enrolled) {
          execute(
            `INSERT OR IGNORE INTO homework_submissions (homework_id, student_id, status)
             VALUES (?, ?, 'pending')`,
            [inserted.lastInsertRowid, row.student_id],
          );
        }
      }
      return inserted.lastInsertRowid;
    });

    const created = queryOne('SELECT * FROM homework WHERE id = ?', [hwId]);
    res.status(201).json({ homework: created });
  },
);

apiRouter.get('/homework/:id/media', (req: Request, res: Response) => {
  const headerToken = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice('Bearer '.length).trim()
    : '';
  const queryToken = req.query.token ? String(req.query.token) : '';
  const rawToken = headerToken || queryToken;
  const payload = rawToken ? verifyToken(rawToken) : null;
  if (!payload) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const hwId = Number(req.params.id);
  const hw = queryOne<{
    id: number;
    class_id: number;
    media_name: string;
    media_stored_name: string;
    media_mime: string;
  }>('SELECT id, class_id, media_name, media_stored_name, media_mime FROM homework WHERE id = ?', [
    hwId,
  ]);
  if (!hw || !hw.media_stored_name) {
    res.status(404).json({ error: 'Homework attachment not found' });
    return;
  }

  const filePath = path.join(HOMEWORK_UPLOADS_DIR, hw.media_stored_name);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Attachment file missing' });
    return;
  }

  res.setHeader('Content-Type', hw.media_mime || 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(filePath);
});

apiRouter.post('/homework/:id/submit', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const homeworkId = Number(req.params.id);
  const submissionText = String(req.body?.submission_text ?? '').trim();

  if (!submissionText) {
    res.status(400).json({ error: 'submission_text is required' });
    return;
  }

  let studentId = req.body?.student_id ? Number(req.body.student_id) : 0;
  if (user.role === 'student') {
    const own = queryOne<{ id: number }>(
      'SELECT id FROM students WHERE user_id = ?',
      [user.id],
    );
    if (!own) {
      res.status(404).json({ error: 'Linked student profile not found' });
      return;
    }
    studentId = Number(own.id);
  } else if (!studentId || !assertStudentAccess(user, studentId)) {
    res.status(403).json({ error: 'Cannot submit for this student' });
    return;
  }

  const existing = queryOne<{ id: number }>(
    'SELECT id FROM homework_submissions WHERE homework_id = ? AND student_id = ?',
    [homeworkId, studentId],
  );

  if (existing) {
    execute(
      `UPDATE homework_submissions
       SET status = 'submitted', submission_text = ?, submitted_at = datetime('now')
       WHERE homework_id = ? AND student_id = ?`,
      [submissionText, homeworkId, studentId],
    );
  } else {
    execute(
      `INSERT INTO homework_submissions (homework_id, student_id, status, submission_text, submitted_at)
       VALUES (?, ?, 'submitted', ?, datetime('now'))`,
      [homeworkId, studentId, submissionText],
    );
  }

  const updated = queryOne(
    'SELECT * FROM homework_submissions WHERE homework_id = ? AND student_id = ?',
    [homeworkId, studentId],
  );
  res.json({ submission: updated });
});

apiRouter.post(
  '/homework/:id/grade',
  requireAuth,
  requireRole('admin', 'teacher'),
  (req: Request, res: Response) => {
    const homeworkId = Number(req.params.id);
    const studentId = Number(req.body?.student_id);
    const score = Number(req.body?.score);
    const feedback = String(req.body?.feedback ?? '').trim();

    if (!studentId || Number.isNaN(score)) {
      res.status(400).json({ error: 'student_id and numeric score are required' });
      return;
    }

    if (req.user!.role === 'teacher') {
      const owns = queryOne<{ id: number }>(
        `SELECT h.id FROM homework h
         JOIN classes c ON c.id = h.class_id
         WHERE h.id = ? AND c.teacher_id = ?`,
        [homeworkId, req.user!.id],
      );
      if (!owns) {
        res.status(403).json({ error: 'You can only grade homework for your own classes' });
        return;
      }
    }

    withTransaction(() => {
      const existing = queryOne<{ id: number }>(
        'SELECT id FROM homework_submissions WHERE homework_id = ? AND student_id = ?',
        [homeworkId, studentId],
      );
      if (existing) {
        execute(
          `UPDATE homework_submissions
           SET status = 'graded', score = ?, feedback = ?, graded_by = ?, graded_at = datetime('now')
           WHERE homework_id = ? AND student_id = ?`,
          [score, feedback, req.user!.id, homeworkId, studentId],
        );
      } else {
        execute(
          `INSERT INTO homework_submissions
           (homework_id, student_id, status, score, feedback, graded_by, graded_at)
           VALUES (?, ?, 'graded', ?, ?, ?, datetime('now'))`,
          [homeworkId, studentId, score, feedback, req.user!.id],
        );
      }
      execute('UPDATE students SET points = points + 15 WHERE id = ?', [studentId]);
    });

    const updated = queryOne(
      'SELECT * FROM homework_submissions WHERE homework_id = ? AND student_id = ?',
      [homeworkId, studentId],
    );
    res.json({ submission: updated });
  },
);

// ---------------------------------------------------------------------------
// Assessments
// ---------------------------------------------------------------------------

apiRouter.get('/assessments', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const accessible = getAccessibleStudentIds(user, { allowSharedDirectory: true });
  const classIds = getAccessibleClassIds(user);
  const studentId = req.query.studentId ? Number(req.query.studentId) : null;

  const clauses: string[] = [];
  const params: number[] = [];
  if (user.role === 'teacher') {
    if (!classIds || classIds.length === 0) {
      res.json({ assessments: [] });
      return;
    }
    clauses.push(`a.class_id IN (${inClause(classIds)})`);
    params.push(...classIds);
  } else if (accessible !== null) {
    if (accessible.length === 0) {
      res.json({ assessments: [] });
      return;
    }
    clauses.push(`a.student_id IN (${inClause(accessible)})`);
    params.push(...accessible);
  }
  if (studentId) {
    clauses.push('a.student_id = ?');
    params.push(studentId);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const assessments = queryAll(
    `SELECT a.*, s.full_name AS student_name, s.student_code,
            c.title AS class_title, u.name AS teacher_name, m.title AS milestone_title
     FROM assessments a
     JOIN students s ON s.id = a.student_id
     JOIN classes c ON c.id = a.class_id
     JOIN users u ON u.id = a.teacher_id
     LEFT JOIN skill_milestones m ON m.id = a.milestone_id
     ${where}
     ORDER BY a.assessed_at DESC, a.id DESC`,
    params,
  );
  res.json({ assessments });
});

apiRouter.post(
  '/assessments',
  requireAuth,
  requireRole('admin', 'teacher'),
  (req: Request, res: Response) => {
    const studentId = Number(req.body?.student_id);
    const classId = Number(req.body?.class_id);
    const milestoneId = req.body?.milestone_id ? Number(req.body.milestone_id) : null;
    const title = String(req.body?.title ?? '').trim();
    const assessmentType = String(req.body?.assessment_type ?? 'quiz');
    const score = Number(req.body?.score);
    const maxScore = Number(req.body?.max_score ?? 100);
    const assessedAt =
      String(req.body?.assessed_at ?? '').trim() ||
      new Date().toISOString().slice(0, 10);
    const remarks = String(req.body?.remarks ?? '').trim();

    if (!studentId || !classId || !title || Number.isNaN(score) || maxScore <= 0) {
      res.status(400).json({ error: 'student_id, class_id, title, score, and max_score are required' });
      return;
    }

    if (req.user!.role === 'teacher') {
      const owns = queryOne<{ id: number }>(
        'SELECT id FROM classes WHERE id = ? AND teacher_id = ?',
        [classId, req.user!.id],
      );
      if (!owns) {
        res.status(403).json({ error: 'You can only log assessments for your own classes' });
        return;
      }
    }

    const assessmentId = withTransaction(() => {
      const inserted = execute(
        `INSERT INTO assessments
         (student_id, class_id, teacher_id, milestone_id, title, assessment_type, score, max_score, assessed_at, remarks)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          studentId,
          classId,
          req.user!.id,
          milestoneId,
          title,
          assessmentType,
          score,
          maxScore,
          assessedAt,
          remarks,
        ],
      );

      const pct = Math.round((score / maxScore) * 100);
      const avgRow = queryOne<{ avg_pct: number }>(
        'SELECT COALESCE(ROUND(AVG((score / max_score) * 100.0)), ?) AS avg_pct FROM assessments WHERE student_id = ?',
        [pct, studentId],
      );
      const earnedPoints = Math.max(10, Math.round(pct / 4));
      execute(
        'UPDATE students SET progress_percent = ?, points = points + ? WHERE id = ?',
        [Math.min(100, Number(avgRow?.avg_pct ?? pct)), earnedPoints, studentId],
      );

      return inserted.lastInsertRowid;
    });

    const created = queryOne('SELECT * FROM assessments WHERE id = ?', [assessmentId]);
    res.status(201).json({ assessment: created });
  },
);

// ---------------------------------------------------------------------------
// Attendance
// ---------------------------------------------------------------------------

apiRouter.get('/attendance', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const accessible = getAccessibleStudentIds(user);
  const classIds = getAccessibleClassIds(user);
  const classId = req.query.classId ? Number(req.query.classId) : null;
  const sessionDate = req.query.sessionDate ? String(req.query.sessionDate) : null;

  const clauses: string[] = [];
  const params: (string | number)[] = [];

  if (user.role === 'teacher') {
    if (!classIds || classIds.length === 0) {
      res.json({ attendance: [], roster: [] });
      return;
    }
    clauses.push(`att.class_id IN (${inClause(classIds)})`);
    params.push(...classIds);
  } else if (accessible !== null) {
    if (accessible.length === 0) {
      res.json({ attendance: [], roster: [] });
      return;
    }
    clauses.push(`att.student_id IN (${inClause(accessible)})`);
    params.push(...accessible);
  }
  if (classId) {
    clauses.push('att.class_id = ?');
    params.push(classId);
  }
  if (sessionDate) {
    clauses.push('att.session_date = ?');
    params.push(sessionDate);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const attendance = queryAll(
    `SELECT att.*, s.full_name AS student_name, s.student_code,
            c.title AS class_title, u.name AS marked_by_name
     FROM attendance att
     JOIN students s ON s.id = att.student_id
     JOIN classes c ON c.id = att.class_id
     JOIN users u ON u.id = att.marked_by
     ${where}
     ORDER BY att.session_date DESC, s.full_name ASC`,
    params,
  );

  // If staff requested a specific class + date, also return the enrolled roster for roll-call
  let roster: Record<string, unknown>[] = [];
  if (
    isStaff(user) &&
    classId &&
    (user.role === 'admin' || (classIds && classIds.includes(classId)))
  ) {
    const dateVal = sessionDate || new Date().toISOString().slice(0, 10);
    roster = queryAll(
      `SELECT s.id AS student_id, s.full_name, s.student_code, l.code AS level_code,
              COALESCE(att.status, 'present') AS status, COALESCE(att.note, '') AS note,
              CASE WHEN att.id IS NULL THEN 0 ELSE 1 END AS is_marked
       FROM enrollments e
       JOIN students s ON s.id = e.student_id
       JOIN levels l ON l.id = s.level_id
       LEFT JOIN attendance att ON att.class_id = e.class_id AND att.student_id = e.student_id AND att.session_date = ?
       WHERE e.class_id = ?
       ORDER BY s.full_name ASC`,
      [dateVal, classId],
    );
  }

  res.json({ attendance, roster });
});

apiRouter.post(
  '/attendance/batch',
  requireAuth,
  requireRole('admin', 'teacher'),
  (req: Request, res: Response) => {
    const classId = Number(req.body?.class_id);
    const sessionDate =
      String(req.body?.session_date ?? '').trim() ||
      new Date().toISOString().slice(0, 10);
    const records: Array<{ student_id: number; status: string; note?: string }> =
      Array.isArray(req.body?.records) ? req.body.records : [];

    if (!classId || records.length === 0) {
      res.status(400).json({ error: 'class_id and records[] are required' });
      return;
    }

    if (req.user!.role === 'teacher') {
      const owns = queryOne<{ id: number }>(
        'SELECT id FROM classes WHERE id = ? AND teacher_id = ?',
        [classId, req.user!.id],
      );
      if (!owns) {
        res.status(403).json({ error: 'You can only record attendance for your own classes' });
        return;
      }
    }

    withTransaction(() => {
      for (const rec of records) {
        execute(
          `INSERT INTO attendance (class_id, student_id, session_date, status, marked_by, note)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(class_id, student_id, session_date)
           DO UPDATE SET status = excluded.status, marked_by = excluded.marked_by, note = excluded.note`,
          [
            classId,
            Number(rec.student_id),
            sessionDate,
            String(rec.status || 'present'),
            req.user!.id,
            String(rec.note ?? ''),
          ],
        );
      }
    });

    res.json({ ok: true, classId, sessionDate, count: records.length });
  },
);

// ---------------------------------------------------------------------------
// Tuition & Invoices
// ---------------------------------------------------------------------------

apiRouter.get('/invoices', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  if (!canViewFinance(user)) {
    res.status(403).json({ error: 'Financial records are restricted by academy settings' });
    return;
  }

  const accessible = getAccessibleStudentIds(user);
  const statusFilter = req.query.status ? String(req.query.status) : null;
  const clauses: string[] = [];
  const params: (string | number)[] = [];

  if (accessible !== null) {
    if (accessible.length === 0) {
      res.json({ invoices: [], summary: { paidCents: 0, pendingCents: 0, overdueCents: 0 } });
      return;
    }
    clauses.push(`i.student_id IN (${inClause(accessible)})`);
    params.push(...accessible);
  }
  if (statusFilter) {
    clauses.push('i.status = ?');
    params.push(statusFilter);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const invoices = queryAll<Record<string, unknown>>(
    `SELECT i.*, s.full_name AS student_name, s.student_code, s.guardian_name
     FROM invoices i
     JOIN students s ON s.id = i.student_id
     ${where}
     ORDER BY CASE i.status WHEN 'overdue' THEN 1 WHEN 'pending' THEN 2 ELSE 3 END, i.due_date DESC`,
    params,
  );

  let paidCents = 0;
  let pendingCents = 0;
  let overdueCents = 0;
  for (const inv of invoices) {
    const amt = Number(inv.amount_cents ?? 0);
    if (inv.status === 'paid') paidCents += amt;
    else if (inv.status === 'overdue') overdueCents += amt;
    else pendingCents += amt;
  }

  res.json({
    invoices,
    summary: { paidCents, pendingCents, overdueCents },
  });
});

apiRouter.post(
  '/invoices',
  requireAuth,
  requireRole('admin'),
  (req: Request, res: Response) => {
    const studentId = Number(req.body?.student_id);
    const title = String(req.body?.title ?? '').trim();
    const amountCents = Number(req.body?.amount_cents);
    const dueDate = String(req.body?.due_date ?? '').trim();

    if (!studentId || !title || Number.isNaN(amountCents) || amountCents < 0 || !dueDate) {
      res.status(400).json({ error: 'student_id, title, amount_cents, and due_date are required' });
      return;
    }

    const result = execute(
      `INSERT INTO invoices (student_id, title, amount_cents, due_date, status, recorded_by)
       VALUES (?, ?, ?, ?, 'pending', ?)`,
      [studentId, title, amountCents, dueDate, req.user!.id],
    );
    const created = queryOne('SELECT * FROM invoices WHERE id = ?', [result.lastInsertRowid]);
    res.status(201).json({ invoice: created });
  },
);

apiRouter.patch(
  '/invoices/:id/pay',
  requireAuth,
  requireRole('admin'),
  (req: Request, res: Response) => {
    const invoiceId = Number(req.params.id);
    const paymentMethod = String(req.body?.payment_method ?? 'Card').trim();
    const existing = queryOne('SELECT id FROM invoices WHERE id = ?', [invoiceId]);
    if (!existing) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }

    execute(
      `UPDATE invoices
       SET status = 'paid', paid_at = datetime('now'), payment_method = ?, recorded_by = ?
       WHERE id = ?`,
      [paymentMethod, req.user!.id, invoiceId],
    );
    const updated = queryOne('SELECT * FROM invoices WHERE id = ?', [invoiceId]);
    res.json({ invoice: updated });
  },
);

// ---------------------------------------------------------------------------
// Notes & Announcements (Admin Only)
// ---------------------------------------------------------------------------

function parseIdList(raw: unknown): number[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map(Number).filter((n) => Number.isInteger(n) && n > 0);
  }
  const str = String(raw).trim();
  if (!str) return [];
  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) {
        return parsed.map(Number).filter((n) => Number.isInteger(n) && n > 0);
      }
    } catch {
      // fall through
    }
  }
  return str
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
}

apiRouter.get(
  '/directory/recipients',
  requireAuth,
  requireRole('admin'),
  (_req: Request, res: Response) => {
    const teachers = queryAll(
      `SELECT id, name, email, phone, role
       FROM users
       WHERE is_active = 1 AND role = 'teacher'
       ORDER BY name ASC`,
    );
    const students = queryAll(
      `SELECT s.id AS student_id, s.user_id, s.full_name, s.student_code,
              u.email, u.phone
       FROM students s
       LEFT JOIN users u ON u.id = s.user_id
       ORDER BY s.full_name ASC`,
    );
    const parents = queryAll(
      `SELECT id, name, email, phone, role
       FROM users
       WHERE is_active = 1 AND role = 'parent'
       ORDER BY name ASC`,
    );
    res.json({ teachers, students, parents });
  },
);

apiRouter.get(
  '/notes',
  requireAuth,
  requireRole('admin'),
  (req: Request, res: Response) => {
    const scope = req.query.scope ? String(req.query.scope) : null;
    const clauses: string[] = [];
    if (scope === 'announcements') clauses.push('n.student_id IS NULL');
    if (scope === 'student_notes') clauses.push('n.student_id IS NOT NULL');

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const notes = queryAll<Record<string, unknown>>(
      `SELECT n.*, u.name AS author_name, u.role AS author_role,
              s.full_name AS student_name, c.title AS class_title
       FROM notes_announcements n
       JOIN users u ON u.id = n.author_id
       LEFT JOIN students s ON s.id = n.student_id
       LEFT JOIN classes c ON c.id = n.class_id
       ${where}
       ORDER BY n.pinned DESC, n.created_at DESC, n.id DESC`,
    );
    const targetRows = queryAll<{ note_id: number; user_id: number; name: string; role: string }>(
      `SELECT nt.note_id, nt.user_id, u.name, u.role
       FROM note_targets nt
       JOIN users u ON u.id = nt.user_id`,
    );
    const byNote = new Map<number, Array<{ id: number; name: string; role: string }>>();
    for (const t of targetRows) {
      const nid = Number(t.note_id);
      if (!byNote.has(nid)) byNote.set(nid, []);
      byNote.get(nid)!.push({ id: Number(t.user_id), name: t.name, role: t.role });
    }
    res.json({
      notes: notes.map((n) => ({ ...n, target_users: byNote.get(Number(n.id)) ?? [] })),
    });
  },
);

apiRouter.get('/notes/inbox', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const notes = queryAll(
    `SELECT n.*, u.name AS author_name, u.role AS author_role
     FROM notes_announcements n
     JOIN note_targets nt ON nt.note_id = n.id
     JOIN users u ON u.id = n.author_id
     WHERE nt.user_id = ?
     ORDER BY n.pinned DESC, n.created_at DESC, n.id DESC`,
    [user.id],
  );
  res.json({ notes });
});

apiRouter.post(
  '/notes',
  requireAuth,
  requireRole('admin'),
  (req: Request, res: Response) => {
    const title = String(req.body?.title ?? '').trim();
    const body = String(req.body?.body ?? '').trim();
    const studentId = req.body?.student_id ? Number(req.body.student_id) : null;
    const classId = req.body?.class_id ? Number(req.body.class_id) : null;
    const visibility = String(req.body?.visibility ?? 'all');
    const pinned = req.body?.pinned ? 1 : 0;
    const targetUserIds = parseIdList(req.body?.target_user_ids);

    if (!title || !body) {
      res.status(400).json({ error: 'title and body are required' });
      return;
    }

    const noteId = withTransaction(() => {
      const result = execute(
        `INSERT INTO notes_announcements (author_id, student_id, class_id, title, body, visibility, pinned)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [req.user!.id, studentId, classId, title, body, visibility, pinned],
      );
      for (const uid of targetUserIds) {
        execute(
          'INSERT OR IGNORE INTO note_targets (note_id, user_id) VALUES (?, ?)',
          [result.lastInsertRowid, uid],
        );
      }
      return result.lastInsertRowid;
    });

    const created = queryOne(
      `SELECT n.*, u.name AS author_name, u.role AS author_role
       FROM notes_announcements n JOIN users u ON u.id = n.author_id
       WHERE n.id = ?`,
      [noteId],
    );
    res.status(201).json({ note: created });
  },
);

// ---------------------------------------------------------------------------
// Teacher Salaries (Admin manages all; Teachers view their own only)
// ---------------------------------------------------------------------------

apiRouter.get(
  '/salaries',
  requireAuth,
  requireRole('admin', 'teacher'),
  (req: Request, res: Response) => {
    const user = req.user!;
    const teacherFilter =
      user.role === 'teacher'
        ? user.id
        : req.query.teacherId
          ? Number(req.query.teacherId)
          : null;

    const where = teacherFilter ? 'WHERE ts.teacher_id = ?' : '';
    const params = teacherFilter ? [teacherFilter] : [];

    const salaries = queryAll<Record<string, unknown>>(
      `SELECT ts.*, u.name AS teacher_name, u.email AS teacher_email,
              (ts.base_amount_cents + ts.bonus_cents - ts.deduction_cents) AS net_amount_cents
       FROM teacher_salaries ts
       JOIN users u ON u.id = ts.teacher_id
       ${where}
       ORDER BY CASE ts.status WHEN 'pending' THEN 1 ELSE 2 END, ts.id DESC`,
      params,
    );

    let paidCents = 0;
    let pendingCents = 0;
    for (const s of salaries) {
      const net = Number(s.net_amount_cents ?? 0);
      if (s.status === 'paid') paidCents += net;
      else pendingCents += net;
    }

    res.json({ salaries, summary: { paidCents, pendingCents } });
  },
);

apiRouter.post(
  '/salaries',
  requireAuth,
  requireRole('admin'),
  (req: Request, res: Response) => {
    const teacherId = Number(req.body?.teacher_id);
    const periodLabel = String(req.body?.period_label ?? '').trim();
    const baseCents = Number(req.body?.base_amount_cents);
    const bonusCents = Number(req.body?.bonus_cents ?? 0);
    const deductionCents = Number(req.body?.deduction_cents ?? 0);
    const note = String(req.body?.note ?? '').trim();

    if (!teacherId || !periodLabel || Number.isNaN(baseCents) || baseCents < 0) {
      res.status(400).json({
        error: 'teacher_id, period_label, and base_amount_cents are required',
      });
      return;
    }

    const result = execute(
      `INSERT INTO teacher_salaries
       (teacher_id, period_label, base_amount_cents, bonus_cents, deduction_cents, status, note, recorded_by)
       VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`,
      [teacherId, periodLabel, baseCents, bonusCents, deductionCents, note, req.user!.id],
    );
    const created = queryOne('SELECT * FROM teacher_salaries WHERE id = ?', [
      result.lastInsertRowid,
    ]);
    res.status(201).json({ salary: created });
  },
);

apiRouter.patch(
  '/salaries/:id/pay',
  requireAuth,
  requireRole('admin'),
  (req: Request, res: Response) => {
    const salaryId = Number(req.params.id);
    const paymentMethod = String(req.body?.payment_method ?? 'Bank Transfer').trim();
    const existing = queryOne('SELECT id FROM teacher_salaries WHERE id = ?', [salaryId]);
    if (!existing) {
      res.status(404).json({ error: 'Salary record not found' });
      return;
    }

    execute(
      `UPDATE teacher_salaries
       SET status = 'paid', paid_at = datetime('now'), payment_method = ?, recorded_by = ?
       WHERE id = ?`,
      [paymentMethod, req.user!.id, salaryId],
    );
    const updated = queryOne('SELECT * FROM teacher_salaries WHERE id = ?', [salaryId]);
    res.json({ salary: updated });
  },
);

// ---------------------------------------------------------------------------
// PDF Books & Study Documents (Large File Streaming Upload / Download)
// ---------------------------------------------------------------------------

function canAccessDocument(user: AuthUser, doc: Record<string, unknown>): boolean {
  if (user.role === 'admin') return true;
  if (Number(doc.uploaded_by) === user.id) return true;

  // If the document has explicit target recipients, ONLY those recipients can view/download it
  const targetRows = queryAll<{ user_id: number }>(
    'SELECT user_id FROM document_targets WHERE document_id = ?',
    [Number(doc.id)],
  );
  if (targetRows.length > 0) {
    return targetRows.some((t) => Number(t.user_id) === user.id);
  }

  const audience = String(doc.audience);
  if (user.role === 'teacher') {
    if (audience !== 'teachers' && audience !== 'all') return false;
    if (!doc.class_id) return true;
    const classIds = getAccessibleClassIds(user);
    return Boolean(classIds && classIds.includes(Number(doc.class_id)));
  }
  if (audience !== 'students' && audience !== 'all') return false;
  if (!doc.class_id) return true;
  const classIds = getAccessibleClassIds(user);
  return Boolean(classIds && classIds.includes(Number(doc.class_id)));
}

apiRouter.get('/documents', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const allDocs = queryAll<Record<string, unknown>>(
    `SELECT d.*, u.name AS uploader_name, u.role AS uploader_role, c.title AS class_title
     FROM documents d
     JOIN users u ON u.id = d.uploaded_by
     LEFT JOIN classes c ON c.id = d.class_id
     ORDER BY d.created_at DESC, d.id DESC`,
  );

  const targetRows = queryAll<{
    document_id: number;
    user_id: number;
    name: string;
    role: string;
  }>(
    `SELECT dt.document_id, dt.user_id, u.name, u.role
     FROM document_targets dt
     JOIN users u ON u.id = dt.user_id`,
  );
  const targetsByDoc = new Map<
    number,
    Array<{ id: number; name: string; role: string }>
  >();
  for (const t of targetRows) {
    const did = Number(t.document_id);
    if (!targetsByDoc.has(did)) targetsByDoc.set(did, []);
    targetsByDoc.get(did)!.push({ id: Number(t.user_id), name: t.name, role: t.role });
  }

  const visible = allDocs
    .filter((doc) => canAccessDocument(user, doc))
    .map((doc) => ({
      ...doc,
      target_users: targetsByDoc.get(Number(doc.id)) ?? [],
    }));

  res.json({ documents: visible });
});

apiRouter.post(
  '/documents',
  requireAuth,
  requireRole('admin', 'teacher'),
  uploadDocument.single('file'),
  (req: Request, res: Response) => {
    const user = req.user!;
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please select a PDF or document file to upload' });
      return;
    }

    const title = String(req.body?.title ?? '').trim() || file.originalname;
    const description = String(req.body?.description ?? '').trim();
    const category = String(req.body?.category ?? 'book');
    const libraryLevel = String(req.body?.library_level ?? '').trim();
    const librarySkill = String(req.body?.library_skill ?? '').trim();
    const classId = req.body?.class_id ? Number(req.body.class_id) : null;
    const requestedAudience = String(req.body?.audience ?? 'all');
    const targetUserIds =
      user.role === 'admin' ? parseIdList(req.body?.target_user_ids) : [];

    // Teachers post study materials for students; Admins can publish to specific users, teachers, students, or all.
    const audience =
      user.role === 'admin'
        ? ['teachers', 'students', 'all'].includes(requestedAudience)
          ? requestedAudience
          : 'all'
        : 'students';

    if (user.role === 'teacher' && classId) {
      const owns = queryOne<{ id: number }>(
        'SELECT id FROM classes WHERE id = ? AND teacher_id = ?',
        [classId, user.id],
      );
      if (!owns) {
        fs.rmSync(file.path, { force: true });
        res.status(403).json({ error: 'You can only attach documents to your own classes' });
        return;
      }
    }

    const docId = withTransaction(() => {
      const result = execute(
        `INSERT INTO documents
         (title, description, category, library_level, library_skill, file_name, stored_name, mime_type, file_size_bytes, uploaded_by, class_id, audience)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          title,
          description,
          ['book', 'study_material', 'syllabus', 'notice'].includes(category)
            ? category
            : 'book',
          libraryLevel,
          librarySkill,
          file.originalname,
          file.filename,
          file.mimetype || 'application/pdf',
          file.size,
          user.id,
          classId,
          audience,
        ],
      );
      for (const uid of targetUserIds) {
        execute(
          'INSERT OR IGNORE INTO document_targets (document_id, user_id) VALUES (?, ?)',
          [result.lastInsertRowid, uid],
        );
      }
      return result.lastInsertRowid;
    });

    const created = queryOne(
      `SELECT d.*, u.name AS uploader_name, u.role AS uploader_role, c.title AS class_title
       FROM documents d
       JOIN users u ON u.id = d.uploaded_by
       LEFT JOIN classes c ON c.id = d.class_id
       WHERE d.id = ?`,
      [docId],
    );
    res.status(201).json({ document: created });
  },
);

apiRouter.get('/documents/:id/download', (req: Request, res: Response) => {
  const headerToken = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice('Bearer '.length).trim()
    : '';
  const queryToken = req.query.token ? String(req.query.token) : '';
  const rawToken = headerToken || queryToken;
  const payload = rawToken ? verifyToken(rawToken) : null;

  if (!payload) {
    res.status(401).json({ error: 'Authentication required to download document' });
    return;
  }

  const user = queryOne<AuthUser & { is_active: number }>(
    'SELECT id, name, email, role, avatar_color, phone, is_active FROM users WHERE id = ?',
    [payload.sub],
  );
  if (!user || !user.is_active) {
    res.status(401).json({ error: 'Account unavailable' });
    return;
  }

  const doc = queryOne<Record<string, unknown>>(
    'SELECT * FROM documents WHERE id = ?',
    [Number(req.params.id)],
  );
  if (!doc) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }

  const authUser: AuthUser = {
    id: Number(user.id),
    name: user.name,
    email: user.email,
    role: user.role,
    avatar_color: user.avatar_color,
    phone: user.phone,
  };
  if (!canAccessDocument(authUser, doc)) {
    res.status(403).json({ error: 'You do not have access to this document' });
    return;
  }

  const filePath = path.join(UPLOADS_DIR, String(doc.stored_name));
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'File missing on server storage' });
    return;
  }

  res.setHeader('Content-Type', String(doc.mime_type || 'application/pdf'));
  res.download(filePath, String(doc.file_name));
});

apiRouter.delete('/documents/:id', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const docId = Number(req.params.id);
  const doc = queryOne<{ id: number; stored_name: string; uploaded_by: number }>(
    'SELECT id, stored_name, uploaded_by FROM documents WHERE id = ?',
    [docId],
  );
  if (!doc) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }
  if (user.role !== 'admin' && Number(doc.uploaded_by) !== user.id) {
    res.status(403).json({ error: 'Only Admin or the uploader can delete this document' });
    return;
  }

  const filePath = path.join(UPLOADS_DIR, doc.stored_name);
  fs.rmSync(filePath, { force: true });
  execute('DELETE FROM documents WHERE id = ?', [docId]);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Academy Settings
// ---------------------------------------------------------------------------

apiRouter.get('/settings', requireAuth, (_req: Request, res: Response) => {
  res.json({ settings: getAllSettingsMap() });
});

apiRouter.patch(
  '/settings',
  requireAuth,
  requireRole('admin'),
  (req: Request, res: Response) => {
    const allowedKeys = [
      'academy_name',
      'academic_term',
      'shared_student_directory',
      'teachers_can_view_finance',
      'staff_invite_code',
      'strict_real_verification',
      'smtp_host',
      'smtp_port',
      'smtp_user',
      'smtp_pass',
      'smtp_from',
      'twilio_account_sid',
      'twilio_auth_token',
      'twilio_from',
      'teacher_expected_start_time',
      'teacher_expected_end_time',
      'teacher_grace_minutes',
      'working_days_per_month',
      'late_deduction_per_hour_cents',
      'ai_provider',
      'ai_api_key',
      'ai_model',
      'ai_enabled_for_students',
    ];
    withTransaction(() => {
      for (const key of allowedKeys) {
        if (req.body?.[key] !== undefined) {
          execute(
            `INSERT INTO academy_settings (key, value, updated_at)
             VALUES (?, ?, datetime('now'))
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
            [key, String(req.body[key])],
          );
        }
      }
      if (
        req.body?.strict_real_verification === undefined &&
        (req.body?.smtp_host || req.body?.twilio_account_sid)
      ) {
        execute(
          `INSERT INTO academy_settings (key, value, updated_at)
           VALUES ('strict_real_verification', 'true', datetime('now'))
           ON CONFLICT(key) DO UPDATE SET value = 'true', updated_at = datetime('now')`,
        );
      }
    });
    res.json({ settings: getAllSettingsMap() });
  },
);

apiRouter.post(
  '/admin/reset-demo-data',
  requireAuth,
  requireRole('admin'),
  (req: Request, res: Response) => {
    const currentAdminId = req.user!.id;
    withTransaction(() => {
      // Remove all operational demo records while keeping levels, milestones, settings,
      // and non-demo (@academy.edu excluded) user accounts plus the signed-in admin.
      execute('DELETE FROM homework_submissions');
      execute('DELETE FROM homework');
      execute('DELETE FROM assessments');
      execute('DELETE FROM attendance');
      execute('DELETE FROM invoices');
      execute('DELETE FROM teacher_salaries');
      execute('DELETE FROM notes_announcements');
      execute('DELETE FROM enrollments');
      execute('DELETE FROM classes');
      execute('DELETE FROM verification_codes');

      // Delete seeded demo students (@academy.edu linked or HSA-2026-001..006 with demo users)
      execute(
        `DELETE FROM students
         WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@academy.edu' AND id != ?)
            OR (user_id IS NULL AND student_code IN ('HSA-2026-001','HSA-2026-002','HSA-2026-003','HSA-2026-004','HSA-2026-005','HSA-2026-006'))`,
        [currentAdminId],
      );
      execute(
        `DELETE FROM users
         WHERE email LIKE '%@academy.edu' AND id != ?`,
        [currentAdminId],
      );
    });
    res.json({ ok: true });
  },
);
