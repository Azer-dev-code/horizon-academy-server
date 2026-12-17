import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import initSqlJs, { type Database, type SqlValue } from 'sql.js';
import { DB_FILE_PATH } from './storage.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = DB_FILE_PATH;
const DATA_DIR = path.dirname(DB_PATH);
const SCHEMA_PATH = path.resolve(__dirname, '../db/schema.sql');
const SEED_PATH = path.resolve(__dirname, '../db/seed.sql');

let dbInstance: Database | null = null;
let inTransaction = false;

export async function initDatabase(): Promise<Database> {
  if (dbInstance) return dbInstance;

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const SQL = await initSqlJs();

  const dbExists = fs.existsSync(DB_PATH);
  if (dbExists) {
    const buffer = fs.readFileSync(DB_PATH);
    dbInstance = new SQL.Database(buffer);
    dbInstance.run('PRAGMA foreign_keys = ON;');
  } else {
    dbInstance = new SQL.Database();
    dbInstance.run('PRAGMA foreign_keys = ON;');
    const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
    dbInstance.exec(schemaSql);
    const seedSql = fs.readFileSync(SEED_PATH, 'utf8');
    dbInstance.exec(seedSql);
    persistDatabase();
  }

  dbInstance.run(
    "INSERT OR IGNORE INTO academy_settings (key, value) VALUES ('staff_invite_code', 'ACADEMY-STAFF-2026');",
  );
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS verification_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel TEXT NOT NULL CHECK (channel IN ('email', 'phone')),
      destination TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      consumed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS teacher_salaries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      period_label TEXT NOT NULL,
      base_amount_cents INTEGER NOT NULL CHECK (base_amount_cents >= 0),
      bonus_cents INTEGER NOT NULL DEFAULT 0,
      deduction_cents INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
      paid_at TEXT,
      payment_method TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      recorded_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'book' CHECK (category IN ('book', 'study_material', 'syllabus', 'notice')),
      file_name TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      mime_type TEXT NOT NULL DEFAULT 'application/pdf',
      file_size_bytes INTEGER NOT NULL DEFAULT 0,
      uploaded_by INTEGER NOT NULL REFERENCES users(id),
      class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
      audience TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('teachers', 'students', 'all')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS document_targets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(document_id, user_id)
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS note_targets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      note_id INTEGER NOT NULL REFERENCES notes_announcements(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(note_id, user_id)
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS feed_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      media_name TEXT NOT NULL DEFAULT '',
      media_stored_name TEXT NOT NULL DEFAULT '',
      media_mime TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS feed_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      parent_comment_id INTEGER REFERENCES feed_comments(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS feed_likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(post_id, user_id)
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS stories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      caption TEXT NOT NULL DEFAULT '',
      bg_color TEXT NOT NULL DEFAULT '#2563EB',
      media_name TEXT NOT NULL DEFAULT '',
      media_stored_name TEXT NOT NULL DEFAULT '',
      media_mime TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL DEFAULT (datetime('now', '+24 hours'))
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS story_views (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      story_id INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
      viewer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      viewed_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(story_id, viewer_id)
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS live_streams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      host_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL DEFAULT 'Live Broadcast',
      status TEXT NOT NULL DEFAULT 'live',
      likes_count INTEGER NOT NULL DEFAULT 0,
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      ended_at TEXT
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS live_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stream_id INTEGER NOT NULL REFERENCES live_streams(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS live_signals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stream_id INTEGER NOT NULL REFERENCES live_streams(id) ON DELETE CASCADE,
      from_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      to_user_id INTEGER NOT NULL DEFAULT 0,
      signal_type TEXT NOT NULL,
      payload TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS meetings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
      host_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'active',
      board_snapshot TEXT NOT NULL DEFAULT '',
      board_active INTEGER NOT NULL DEFAULT 0,
      timer_ends_at TEXT,
      active_poll_json TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      ended_at TEXT
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS meeting_participants (
      meeting_id INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      hand_raised INTEGER NOT NULL DEFAULT 0,
      is_muted INTEGER NOT NULL DEFAULT 0,
      last_seen TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (meeting_id, user_id)
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS meeting_chat (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      meeting_id INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS meeting_signals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      meeting_id INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
      from_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      to_user_id INTEGER NOT NULL DEFAULT 0,
      signal_type TEXT NOT NULL,
      payload TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action TEXT NOT NULL,
      ip TEXT NOT NULL DEFAULT '',
      detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS language_progress (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      language_code TEXT NOT NULL,
      track TEXT NOT NULL DEFAULT 'conversational',
      xp INTEGER NOT NULL DEFAULT 0,
      lessons_completed INTEGER NOT NULL DEFAULT 0,
      streak_days INTEGER NOT NULL DEFAULT 0,
      last_practiced_date TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (user_id, language_code, track)
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS language_lesson_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      language_code TEXT NOT NULL,
      track TEXT NOT NULL,
      skill TEXT NOT NULL,
      unit_number INTEGER NOT NULL DEFAULT 1,
      score_percent INTEGER NOT NULL DEFAULT 100,
      xp_earned INTEGER NOT NULL DEFAULT 25,
      completed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS digital_book_units (
      skill TEXT NOT NULL,
      cefr_level TEXT NOT NULL,
      unit_number INTEGER NOT NULL,
      content_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (skill, cefr_level, unit_number)
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS digital_book_progress (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      skill TEXT NOT NULL,
      cefr_level TEXT NOT NULL,
      unit_number INTEGER NOT NULL,
      score_percent INTEGER NOT NULL DEFAULT 100,
      completed_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, skill, cefr_level, unit_number)
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      read_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS teacher_profiles (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      bank_name TEXT NOT NULL DEFAULT '',
      account_holder TEXT NOT NULL DEFAULT '',
      account_number TEXT NOT NULL DEFAULT '',
      iban_or_routing TEXT NOT NULL DEFAULT '',
      qr_file_name TEXT NOT NULL DEFAULT '',
      qr_stored_name TEXT NOT NULL DEFAULT '',
      qr_mime TEXT NOT NULL DEFAULT '',
      contact_phone TEXT NOT NULL DEFAULT '',
      contact_email TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS teacher_attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      work_date TEXT NOT NULL,
      check_in_time TEXT NOT NULL,
      check_out_time TEXT,
      note TEXT NOT NULL DEFAULT '',
      UNIQUE(teacher_id, work_date)
    );
  `);

  // Safe migrations for member profile columns on existing databases
  const userColsStmt = dbInstance.prepare('PRAGMA table_info(users)');
  const existingUserCols = new Set<string>();
  while (userColsStmt.step()) {
    const col = userColsStmt.getAsObject() as { name?: string };
    if (col.name) existingUserCols.add(col.name);
  }
  userColsStmt.free();

  const profileColumns: Array<[string, string]> = [
    ['bio', "TEXT NOT NULL DEFAULT ''"],
    ['headline', "TEXT NOT NULL DEFAULT ''"],
    ['location', "TEXT NOT NULL DEFAULT ''"],
    ['date_of_birth', "TEXT NOT NULL DEFAULT ''"],
    ['gender', "TEXT NOT NULL DEFAULT ''"],
    ['interests', "TEXT NOT NULL DEFAULT ''"],
    ['social_link', "TEXT NOT NULL DEFAULT ''"],
    ['avatar_stored_name', "TEXT NOT NULL DEFAULT ''"],
    ['avatar_mime', "TEXT NOT NULL DEFAULT ''"],
  ];
  for (const [colName, colDef] of profileColumns) {
    if (!existingUserCols.has(colName)) {
      dbInstance.run(`ALTER TABLE users ADD COLUMN ${colName} ${colDef};`);
    }
  }

  // Safe migrations for student age & specification columns on existing databases
  const studentColsStmt = dbInstance.prepare('PRAGMA table_info(students)');
  const existingStudentCols = new Set<string>();
  while (studentColsStmt.step()) {
    const col = studentColsStmt.getAsObject() as { name?: string };
    if (col.name) existingStudentCols.add(col.name);
  }
  studentColsStmt.free();

  const studentExtraCols: Array<[string, string]> = [
    ['age', "TEXT NOT NULL DEFAULT ''"],
    ['specification', "TEXT NOT NULL DEFAULT ''"],
  ];
  for (const [colName, colDef] of studentExtraCols) {
    if (!existingStudentCols.has(colName)) {
      dbInstance.run(`ALTER TABLE students ADD COLUMN ${colName} ${colDef};`);
    }
  }

  // Safe migrations for rich direct messaging (media, voice, GIF, view-once, delete-for-all)
  const msgColsStmt = dbInstance.prepare('PRAGMA table_info(messages)');
  const existingMsgCols = new Set<string>();
  while (msgColsStmt.step()) {
    const col = msgColsStmt.getAsObject() as { name?: string };
    if (col.name) existingMsgCols.add(col.name);
  }
  msgColsStmt.free();

  const messageExtraCols: Array<[string, string]> = [
    ['message_type', "TEXT NOT NULL DEFAULT 'text'"],
    ['media_name', "TEXT NOT NULL DEFAULT ''"],
    ['media_stored_name', "TEXT NOT NULL DEFAULT ''"],
    ['media_mime', "TEXT NOT NULL DEFAULT ''"],
    ['gif_url', "TEXT NOT NULL DEFAULT ''"],
    ['is_one_time', 'INTEGER NOT NULL DEFAULT 0'],
    ['viewed_at', 'TEXT'],
    ['deleted_for_all', 'INTEGER NOT NULL DEFAULT 0'],
  ];
  for (const [colName, colDef] of messageExtraCols) {
    if (!existingMsgCols.has(colName)) {
      dbInstance.run(`ALTER TABLE messages ADD COLUMN ${colName} ${colDef};`);
    }
  }

  // Safe migrations for library shelf category/level & CEFR skill columns on documents
  const docColsStmt = dbInstance.prepare('PRAGMA table_info(documents)');
  const existingDocCols = new Set<string>();
  while (docColsStmt.step()) {
    const col = docColsStmt.getAsObject() as { name?: string };
    if (col.name) existingDocCols.add(col.name);
  }
  docColsStmt.free();

  const docExtraCols: Array<[string, string]> = [
    ['library_level', "TEXT NOT NULL DEFAULT ''"],
    ['library_skill', "TEXT NOT NULL DEFAULT ''"],
  ];
  for (const [colName, colDef] of docExtraCols) {
    if (!existingDocCols.has(colName)) {
      dbInstance.run(`ALTER TABLE documents ADD COLUMN ${colName} ${colDef};`);
    }
  }

  // Safe migrations for scheduled / recurring permanent-link meetings
  const mtgColsStmt = dbInstance.prepare('PRAGMA table_info(meetings)');
  const existingMtgCols = new Set<string>();
  while (mtgColsStmt.step()) {
    const col = mtgColsStmt.getAsObject() as { name?: string };
    if (col.name) existingMtgCols.add(col.name);
  }
  mtgColsStmt.free();

  const mtgExtraCols: Array<[string, string]> = [
    ['scheduled_date', "TEXT NOT NULL DEFAULT ''"],
    ['scheduled_time', "TEXT NOT NULL DEFAULT ''"],
    ['is_recurring', 'INTEGER NOT NULL DEFAULT 1'],
  ];
  for (const [colName, colDef] of mtgExtraCols) {
    if (!existingMtgCols.has(colName)) {
      dbInstance.run(`ALTER TABLE meetings ADD COLUMN ${colName} ${colDef};`);
    }
  }

  // Safe migrations for teacher_attendance late & worked time tracking
  const taColsStmt = dbInstance.prepare('PRAGMA table_info(teacher_attendance)');
  const existingTaCols = new Set<string>();
  while (taColsStmt.step()) {
    const col = taColsStmt.getAsObject() as { name?: string };
    if (col.name) existingTaCols.add(col.name);
  }
  taColsStmt.free();
  const taExtraCols: Array<[string, string]> = [
    ['expected_start_time', "TEXT NOT NULL DEFAULT '09:00'"],
    ['late_minutes', 'INTEGER NOT NULL DEFAULT 0'],
    ['worked_minutes', 'INTEGER NOT NULL DEFAULT 0'],
  ];
  for (const [colName, colDef] of taExtraCols) {
    if (!existingTaCols.has(colName)) {
      dbInstance.run(`ALTER TABLE teacher_attendance ADD COLUMN ${colName} ${colDef};`);
    }
  }

  // Safe migration for homework.target_student_id (individual student homework)
  const hwColsStmt = dbInstance.prepare('PRAGMA table_info(homework)');
  const existingHwCols = new Set<string>();
  while (hwColsStmt.step()) {
    const col = hwColsStmt.getAsObject() as { name?: string };
    if (col.name) existingHwCols.add(col.name);
  }
  hwColsStmt.free();
  if (!existingHwCols.has('target_student_id')) {
    dbInstance.run(
      'ALTER TABLE homework ADD COLUMN target_student_id INTEGER REFERENCES students(id) ON DELETE SET NULL;',
    );
  }
  const hwMediaCols: Array<[string, string]> = [
    ['media_name', "TEXT NOT NULL DEFAULT ''"],
    ['media_stored_name', "TEXT NOT NULL DEFAULT ''"],
    ['media_mime', "TEXT NOT NULL DEFAULT ''"],
  ];
  for (const [colName, colDef] of hwMediaCols) {
    if (!existingHwCols.has(colName)) {
      dbInstance.run(`ALTER TABLE homework ADD COLUMN ${colName} ${colDef};`);
    }
  }

  dbInstance.run(
    "INSERT OR IGNORE INTO academy_settings (key, value) VALUES ('teacher_expected_start_time', '09:00');",
  );
  dbInstance.run(
    "INSERT OR IGNORE INTO academy_settings (key, value) VALUES ('teacher_expected_end_time', '18:30');",
  );
  dbInstance.run(
    "INSERT OR IGNORE INTO academy_settings (key, value) VALUES ('teacher_grace_minutes', '10');",
  );
  dbInstance.run(
    "INSERT OR IGNORE INTO academy_settings (key, value) VALUES ('working_days_per_month', '26');",
  );
  dbInstance.run(
    "INSERT OR IGNORE INTO academy_settings (key, value) VALUES ('late_deduction_per_hour_cents', '1500');",
  );

  // Safe migration for teacher_profiles.monthly_salary_cents
  const tpColsStmt = dbInstance.prepare('PRAGMA table_info(teacher_profiles)');
  const existingTpCols = new Set<string>();
  while (tpColsStmt.step()) {
    const col = tpColsStmt.getAsObject() as { name?: string };
    if (col.name) existingTpCols.add(col.name);
  }
  tpColsStmt.free();
  if (!existingTpCols.has('monthly_salary_cents')) {
    dbInstance.run(
      'ALTER TABLE teacher_profiles ADD COLUMN monthly_salary_cents INTEGER NOT NULL DEFAULT 0;',
    );
  }

  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS student_skill_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      category TEXT NOT NULL CHECK (category IN ('speaking', 'reading', 'writing', 'listening', 'vocabulary', 'homework', 'behaviour')),
      rating INTEGER NOT NULL DEFAULT 3 CHECK (rating >= 1 AND rating <= 6),
      comment TEXT NOT NULL DEFAULT '',
      updated_by INTEGER REFERENCES users(id),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, category)
    );
  `);

  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS student_progress_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      recorded_by INTEGER REFERENCES users(id),
      record_label TEXT NOT NULL DEFAULT '',
      overall_percent INTEGER NOT NULL DEFAULT 0,
      skills_json TEXT NOT NULL,
      summary_note TEXT NOT NULL DEFAULT '',
      recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Ensure standard 9 academy levels exist and are named properly
  const academyLevels: Array<[number, string, string, number, string, number, string]> = [
    [1, 'L1', 'Phonics', 1, 'Letter sounds, blending, pronunciation basics, and early reading.', 0, '#64748B'],
    [2, 'L2', 'Beginner', 2, 'Everyday vocabulary, simple sentences, and basic conversation.', 150, '#0284C7'],
    [3, 'L3', 'Beginner Plus', 3, 'Expanded elementary grammar, short paragraphs, and guided listening.', 300, '#0891B2'],
    [4, 'L4', 'Pre-Intermediate', 4, 'Everyday communication, structured writing, and reading comprehension.', 450, '#0D9488'],
    [5, 'L5', 'Pre-Intermediate Plus', 5, 'Stronger fluency, multi-paragraph writing, and broader vocabulary.', 600, '#059669'],
    [6, 'L6', 'Intermediate', 6, 'Independent discussion, analytical reading, and clear essay writing.', 800, '#2563EB'],
    [7, 'L7', 'Intermediate Plus', 7, 'Confident expression, complex grammar, and detailed listening tasks.', 1000, '#4F46E5'],
    [8, 'L8', 'Upper-Intermediate', 8, 'Academic writing, presentations, debate, and nuanced comprehension.', 1200, '#7C3AED'],
    [9, 'L9', 'Advanced', 9, 'Near-native fluency, critical analysis, and advanced academic mastery.', 1500, '#D97706'],
  ];
  for (const [id, code, name, orderIdx, desc, minPts, color] of academyLevels) {
    dbInstance.run(
      `INSERT INTO levels (id, code, name, order_index, description, min_points, color)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         code = excluded.code,
         name = excluded.name,
         order_index = excluded.order_index,
         description = excluded.description,
         min_points = excluded.min_points,
         color = excluded.color`,
      [id, code, name, orderIdx, desc, minPts, color],
    );
  }

  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS class_teachers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(class_id, teacher_id)
    );
  `);
  dbInstance.run(`
    INSERT OR IGNORE INTO class_teachers (class_id, teacher_id)
    SELECT id, teacher_id FROM classes WHERE teacher_id IS NOT NULL;
  `);

  persistDatabase();
  return dbInstance;
}

export function getDb(): Database {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return dbInstance;
}

export function persistDatabase(): void {
  if (!dbInstance || inTransaction) return;
  const data = dbInstance.export();
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, Buffer.from(data));
  fs.renameSync(tmpPath, DB_PATH);
}

export function queryAll<T = Record<string, unknown>>(
  sql: string,
  params: SqlValue[] = [],
): T[] {
  const db = getDb();
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows: T[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as unknown as T);
  }
  stmt.free();
  return rows;
}

export function queryOne<T = Record<string, unknown>>(
  sql: string,
  params: SqlValue[] = [],
): T | undefined {
  const rows = queryAll<T>(sql, params);
  return rows[0];
}

export function execute(
  sql: string,
  params: SqlValue[] = [],
): { lastInsertRowid: number; changes: number } {
  const db = getDb();
  const stmt = db.prepare(sql);
  stmt.run(params);
  stmt.free();

  const row = queryOne<{ id: number; changes: number }>(
    'SELECT last_insert_rowid() AS id, changes() AS changes',
  );
  persistDatabase();
  return {
    lastInsertRowid: Number(row?.id ?? 0),
    changes: Number(row?.changes ?? 0),
  };
}

export function withTransaction<T>(fn: () => T): T {
  const db = getDb();
  inTransaction = true;
  db.run('BEGIN TRANSACTION;');
  try {
    const result = fn();
    db.run('COMMIT;');
    inTransaction = false;
    persistDatabase();
    return result;
  } catch (err) {
    db.run('ROLLBACK;');
    inTransaction = false;
    throw err;
  }
}

export function getSetting(key: string, fallback = ''): string {
  const row = queryOne<{ value: string }>(
    'SELECT value FROM academy_settings WHERE key = ?',
    [key],
  );
  return row?.value ?? fallback;
}
