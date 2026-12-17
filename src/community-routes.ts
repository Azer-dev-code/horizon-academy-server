import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import { requireAuth, requireRole, verifyToken } from './auth.js';
import { execute, getSetting, queryAll, queryOne } from './db.js';
import { isSafeUploadFile, sanitizeUrl } from './security.js';
import { UPLOADS_ROOT } from './storage.js';
import type { AuthUser } from './types.js';

const FEED_UPLOADS_DIR = path.join(UPLOADS_ROOT, 'feed');
const QR_UPLOADS_DIR = path.join(UPLOADS_ROOT, 'qr');
const AVATAR_UPLOADS_DIR = path.join(UPLOADS_ROOT, 'avatars');
const CHAT_UPLOADS_DIR = path.join(UPLOADS_ROOT, 'chat');
const STORY_UPLOADS_DIR = path.join(UPLOADS_ROOT, 'stories');
fs.mkdirSync(FEED_UPLOADS_DIR, { recursive: true });
fs.mkdirSync(QR_UPLOADS_DIR, { recursive: true });
fs.mkdirSync(AVATAR_UPLOADS_DIR, { recursive: true });
fs.mkdirSync(CHAT_UPLOADS_DIR, { recursive: true });
fs.mkdirSync(STORY_UPLOADS_DIR, { recursive: true });

function makeUploader(dir: string, maxMb: number) {
  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => {
        fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
      },
      filename: (_req, file, cb) => {
        const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
        cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}-${safe}`);
      },
    }),
    limits: { fileSize: maxMb * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      if (!isSafeUploadFile(file.originalname, file.mimetype)) {
        cb(new Error('File type blocked for security (executable/HTML/script files are not allowed)'));
        return;
      }
      cb(null, true);
    },
  });
}

const uploadFeedMedia = makeUploader(FEED_UPLOADS_DIR, 200);
const uploadQrImage = makeUploader(QR_UPLOADS_DIR, 10);
const uploadAvatarImage = makeUploader(AVATAR_UPLOADS_DIR, 10);
const uploadChatMedia = makeUploader(CHAT_UPLOADS_DIR, 50);
const uploadStoryMedia = makeUploader(STORY_UPLOADS_DIR, 100);

function resolveTokenUser(req: Request): AuthUser | null {
  const headerToken = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice('Bearer '.length).trim()
    : '';
  const queryToken = req.query.token ? String(req.query.token) : '';
  const raw = headerToken || queryToken;
  const payload = raw ? verifyToken(raw) : null;
  if (!payload) return null;

  const row = queryOne<AuthUser & { is_active: number }>(
    'SELECT id, name, email, role, avatar_color, phone, is_active FROM users WHERE id = ?',
    [payload.sub],
  );
  if (!row || !row.is_active) return null;
  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    role: row.role,
    avatar_color: row.avatar_color,
    phone: row.phone,
  };
}

export const communityRouter = Router();

// ---------------------------------------------------------------------------
// Student News Feed (Posts, Media, Comments & Replies)
// ---------------------------------------------------------------------------

communityRouter.get('/feed', requireAuth, (req: Request, res: Response) => {
  const userId = req.user!.id;
  const posts = queryAll<Record<string, unknown>>(
    `SELECT p.*, u.name AS author_name, u.role AS author_role, u.avatar_color AS author_color,
            CASE WHEN COALESCE(u.avatar_stored_name, '') != '' THEN 1 ELSE 0 END AS author_has_avatar,
            (SELECT COUNT(*) FROM feed_likes fl WHERE fl.post_id = p.id) AS likes_count,
            EXISTS(SELECT 1 FROM feed_likes fl WHERE fl.post_id = p.id AND fl.user_id = ?) AS liked_by_me
     FROM feed_posts p
     JOIN users u ON u.id = p.author_id
     ORDER BY p.created_at DESC, p.id DESC
     LIMIT 60`,
    [userId],
  );

  const comments = queryAll<Record<string, unknown>>(
    `SELECT c.*, u.name AS author_name, u.role AS author_role, u.avatar_color AS author_color,
            CASE WHEN COALESCE(u.avatar_stored_name, '') != '' THEN 1 ELSE 0 END AS author_has_avatar
     FROM feed_comments c
     JOIN users u ON u.id = c.author_id
     ORDER BY c.created_at ASC, c.id ASC`,
  );

  const byPost = new Map<number, Record<string, unknown>[]>();
  for (const c of comments) {
    const pid = Number(c.post_id);
    if (!byPost.has(pid)) byPost.set(pid, []);
    byPost.get(pid)!.push(c);
  }

  res.json({
    posts: posts.map((p) => ({
      ...p,
      likes_count: Number(p.likes_count ?? 0),
      liked_by_me: Boolean(p.liked_by_me),
      comments: byPost.get(Number(p.id)) ?? [],
    })),
  });
});

communityRouter.post('/feed/:id/like', requireAuth, (req: Request, res: Response) => {
  const postId = Number(req.params.id);
  const userId = req.user!.id;
  const post = queryOne<{ id: number }>('SELECT id FROM feed_posts WHERE id = ?', [postId]);
  if (!post) {
    res.status(404).json({ error: 'Post not found' });
    return;
  }

  const existing = queryOne<{ id: number }>(
    'SELECT id FROM feed_likes WHERE post_id = ? AND user_id = ?',
    [postId, userId],
  );
  let liked: boolean;
  if (existing) {
    execute('DELETE FROM feed_likes WHERE id = ?', [Number(existing.id)]);
    liked = false;
  } else {
    execute('INSERT OR IGNORE INTO feed_likes (post_id, user_id) VALUES (?, ?)', [
      postId,
      userId,
    ]);
    liked = true;
  }

  const countRow = queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM feed_likes WHERE post_id = ?',
    [postId],
  );
  res.json({ liked, likes_count: Number(countRow?.cnt ?? 0) });
});

communityRouter.post(
  '/feed',
  requireAuth,
  uploadFeedMedia.single('media'),
  (req: Request, res: Response) => {
    const content = String(req.body?.content ?? '').trim();
    const file = req.file;
    if (!content && !file) {
      res.status(400).json({ error: 'Post text or media attachment is required' });
      return;
    }

    const result = execute(
      `INSERT INTO feed_posts (author_id, content, media_name, media_stored_name, media_mime)
       VALUES (?, ?, ?, ?, ?)`,
      [
        req.user!.id,
        content || file?.originalname || '',
        file?.originalname ?? '',
        file?.filename ?? '',
        file?.mimetype ?? '',
      ],
    );

    const created = queryOne(
      `SELECT p.*, u.name AS author_name, u.role AS author_role, u.avatar_color AS author_color
       FROM feed_posts p JOIN users u ON u.id = p.author_id
       WHERE p.id = ?`,
      [result.lastInsertRowid],
    );
    res.status(201).json({
      post: { ...created, likes_count: 0, liked_by_me: false, comments: [] },
    });
  },
);

communityRouter.get('/feed/:id/media', (req: Request, res: Response) => {
  const user = resolveTokenUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const post = queryOne<{
    media_name: string;
    media_stored_name: string;
    media_mime: string;
  }>('SELECT media_name, media_stored_name, media_mime FROM feed_posts WHERE id = ?', [
    Number(req.params.id),
  ]);
  if (!post || !post.media_stored_name) {
    res.status(404).json({ error: 'Media not found' });
    return;
  }
  const filePath = path.join(FEED_UPLOADS_DIR, post.media_stored_name);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Media file missing' });
    return;
  }
  res.setHeader('Content-Type', post.media_mime || 'application/octet-stream');
  res.sendFile(filePath);
});

communityRouter.post('/feed/:id/comments', requireAuth, (req: Request, res: Response) => {
  const postId = Number(req.params.id);
  const body = String(req.body?.body ?? '').trim();
  const parentCommentId = req.body?.parent_comment_id
    ? Number(req.body.parent_comment_id)
    : null;

  if (!body) {
    res.status(400).json({ error: 'Comment text is required' });
    return;
  }
  const post = queryOne<{ id: number }>('SELECT id FROM feed_posts WHERE id = ?', [postId]);
  if (!post) {
    res.status(404).json({ error: 'Post not found' });
    return;
  }

  const result = execute(
    `INSERT INTO feed_comments (post_id, author_id, parent_comment_id, body)
     VALUES (?, ?, ?, ?)`,
    [postId, req.user!.id, parentCommentId, body],
  );
  const created = queryOne(
    `SELECT c.*, u.name AS author_name, u.role AS author_role, u.avatar_color AS author_color
     FROM feed_comments c JOIN users u ON u.id = c.author_id
     WHERE c.id = ?`,
    [result.lastInsertRowid],
  );
  res.status(201).json({ comment: created });
});

communityRouter.delete('/feed/:id', requireAuth, (req: Request, res: Response) => {
  const postId = Number(req.params.id);
  const post = queryOne<{ id: number; author_id: number; media_stored_name: string }>(
    'SELECT id, author_id, media_stored_name FROM feed_posts WHERE id = ?',
    [postId],
  );
  if (!post) {
    res.status(404).json({ error: 'Post not found' });
    return;
  }
  if (req.user!.role !== 'admin' && Number(post.author_id) !== req.user!.id) {
    res.status(403).json({ error: 'Only the author or Admin can delete this post' });
    return;
  }
  if (post.media_stored_name) {
    fs.rmSync(path.join(FEED_UPLOADS_DIR, post.media_stored_name), { force: true });
  }
  execute('DELETE FROM feed_posts WHERE id = ?', [postId]);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Direct Messaging System
// ---------------------------------------------------------------------------

communityRouter.get('/messages/contacts', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const contacts = queryAll<Record<string, unknown>>(
    `SELECT id, name, email, role, avatar_color, headline,
            CASE WHEN COALESCE(avatar_stored_name, '') != '' THEN 1 ELSE 0 END AS has_avatar
     FROM users
     WHERE is_active = 1 AND id != ?
     ORDER BY CASE role WHEN 'admin' THEN 1 WHEN 'teacher' THEN 2 WHEN 'student' THEN 3 ELSE 4 END, name ASC`,
    [user.id],
  );
  res.json({
    contacts: contacts.map((c) => ({ ...c, has_avatar: Boolean(c.has_avatar) })),
  });
});

communityRouter.get('/messages/threads', requireAuth, (req: Request, res: Response) => {
  const myId = req.user!.id;
  const rows = queryAll<Record<string, unknown>>(
    `SELECT m.*,
            CASE WHEN m.sender_id = ? THEN m.recipient_id ELSE m.sender_id END AS peer_id,
            u.name AS peer_name, u.role AS peer_role, u.avatar_color AS peer_color,
            CASE WHEN COALESCE(u.avatar_stored_name, '') != '' THEN 1 ELSE 0 END AS peer_has_avatar
     FROM messages m
     JOIN users u ON u.id = CASE WHEN m.sender_id = ? THEN m.recipient_id ELSE m.sender_id END
     WHERE m.sender_id = ? OR m.recipient_id = ?
     ORDER BY m.created_at DESC, m.id DESC`,
    [myId, myId, myId, myId],
  );

  const map = new Map<
    number,
    {
      peer_id: number;
      peer_name: string;
      peer_role: string;
      peer_color: string;
      peer_has_avatar: boolean;
      last_body: string;
      last_at: string;
      unread_count: number;
    }
  >();

  for (const r of rows) {
    const pid = Number(r.peer_id);
    if (!map.has(pid)) {
      let preview = String(r.body || '');
      if (Number(r.deleted_for_all)) {
        preview = 'This message was deleted';
      } else if (Number(r.is_one_time)) {
        preview = r.viewed_at ? 'Opened view-once message' : 'View-once message';
      } else if (r.message_type === 'image') {
        preview = preview || 'Photo';
      } else if (r.message_type === 'voice') {
        preview = 'Voice message';
      } else if (r.message_type === 'gif') {
        preview = 'GIF';
      }
      map.set(pid, {
        peer_id: pid,
        peer_name: String(r.peer_name),
        peer_role: String(r.peer_role),
        peer_color: String(r.peer_color),
        peer_has_avatar: Boolean(r.peer_has_avatar),
        last_body: preview,
        last_at: String(r.created_at),
        unread_count: 0,
      });
    }
    if (Number(r.recipient_id) === myId && !r.read_at && !Number(r.deleted_for_all)) {
      map.get(pid)!.unread_count += 1;
    }
  }

  res.json({ threads: Array.from(map.values()) });
});

communityRouter.get('/messages/unread-count', requireAuth, (req: Request, res: Response) => {
  const row = queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM messages WHERE recipient_id = ? AND read_at IS NULL AND COALESCE(deleted_for_all, 0) = 0',
    [req.user!.id],
  );
  res.json({ unreadCount: Number(row?.cnt ?? 0) });
});

communityRouter.get('/messages', requireAuth, (req: Request, res: Response) => {
  const myId = req.user!.id;
  const withUserId = Number(req.query.withUserId);
  if (!withUserId) {
    res.status(400).json({ error: 'withUserId query param is required' });
    return;
  }

  execute(
    `UPDATE messages
     SET read_at = datetime('now')
     WHERE sender_id = ? AND recipient_id = ? AND read_at IS NULL`,
    [withUserId, myId],
  );

  const rawMessages = queryAll<Record<string, unknown>>(
    `SELECT m.*, u.name AS sender_name, u.role AS sender_role
     FROM messages m
     JOIN users u ON u.id = m.sender_id
     WHERE (m.sender_id = ? AND m.recipient_id = ?)
        OR (m.sender_id = ? AND m.recipient_id = ?)
     ORDER BY m.created_at ASC, m.id ASC`,
    [myId, withUserId, withUserId, myId],
  );

  const messages = rawMessages.map((m) => {
    const deleted = Boolean(Number(m.deleted_for_all));
    const oneTime = Boolean(Number(m.is_one_time));
    const isRecipient = Number(m.recipient_id) === myId;
    if (deleted) {
      return {
        ...m,
        body: '',
        gif_url: '',
        media_name: '',
        media_stored_name: '',
        media_mime: '',
        is_one_time: oneTime,
        deleted_for_all: true,
      };
    }
    if (oneTime && isRecipient) {
      return {
        ...m,
        body: '',
        gif_url: '',
        media_stored_name: '',
        is_one_time: true,
        deleted_for_all: false,
      };
    }
    return {
      ...m,
      is_one_time: oneTime,
      deleted_for_all: false,
    };
  });

  res.json({ messages });
});

communityRouter.post(
  '/messages',
  requireAuth,
  (req: Request, res: Response, next) => {
    const ct = String(req.headers['content-type'] || '');
    if (ct.includes('multipart/form-data')) {
      uploadChatMedia.single('media')(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed' });
          return;
        }
        next();
      });
    } else {
      next();
    }
  },
  (req: Request, res: Response) => {
    const recipientId = Number(req.body?.recipient_id);
    const body = String(req.body?.body ?? '').trim();
    const rawGifUrl = String(req.body?.gif_url ?? '').trim();
    const gifUrl = rawGifUrl ? sanitizeUrl(rawGifUrl) : '';
    const isOneTime =
      req.body?.is_one_time === true ||
      req.body?.is_one_time === 'true' ||
      req.body?.is_one_time === '1' ||
      req.body?.is_one_time === 1
        ? 1
        : 0;
    const file = req.file;

    if (!recipientId || (!body && !file && !gifUrl)) {
      res.status(400).json({ error: 'recipient_id and message content (text, photo, voice, or GIF) are required' });
      return;
    }
    if (recipientId === req.user!.id) {
      res.status(400).json({ error: 'Cannot send a message to yourself' });
      return;
    }

    const recipient = queryOne<{ id: number }>(
      'SELECT id FROM users WHERE id = ? AND is_active = 1',
      [recipientId],
    );
    if (!recipient) {
      res.status(404).json({ error: 'Recipient not found' });
      return;
    }

    let messageType = String(req.body?.message_type || 'text').toLowerCase();
    if (file) {
      if (file.mimetype.startsWith('audio/')) {
        messageType = 'voice';
      } else if (file.mimetype.startsWith('image/')) {
        messageType = 'image';
      } else if (!['image', 'voice'].includes(messageType)) {
        messageType = 'image';
      }
    } else if (gifUrl) {
      messageType = 'gif';
    } else {
      messageType = 'text';
    }

    const result = execute(
      `INSERT INTO messages (
         sender_id, recipient_id, body, message_type,
         media_name, media_stored_name, media_mime, gif_url, is_one_time
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user!.id,
        recipientId,
        body,
        messageType,
        file?.originalname || '',
        file?.filename || '',
        file?.mimetype || '',
        gifUrl,
        isOneTime,
      ],
    );
    const created = queryOne<Record<string, unknown>>(
      `SELECT m.*, u.name AS sender_name, u.role AS sender_role
       FROM messages m JOIN users u ON u.id = m.sender_id
       WHERE m.id = ?`,
      [result.lastInsertRowid],
    );
    res.status(201).json({
      message: created
        ? {
            ...created,
            is_one_time: Boolean(Number(created.is_one_time)),
            deleted_for_all: Boolean(Number(created.deleted_for_all)),
          }
        : null,
    });
  },
);

communityRouter.get('/messages/:id/media', (req: Request, res: Response) => {
  const header = req.headers.authorization;
  const queryToken = typeof req.query.token === 'string' ? req.query.token : '';
  const rawToken =
    header && header.startsWith('Bearer ') ? header.slice(7).trim() : queryToken.trim();
  const payload = rawToken ? verifyToken(rawToken) : null;
  if (!payload) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const msgId = Number(req.params.id);
  const msg = queryOne<{
    id: number;
    sender_id: number;
    recipient_id: number;
    media_name: string;
    media_stored_name: string;
    media_mime: string;
    is_one_time: number;
    viewed_at: string | null;
    deleted_for_all: number;
  }>('SELECT * FROM messages WHERE id = ?', [msgId]);

  if (!msg || !msg.media_stored_name) {
    res.status(404).json({ error: 'Media not found' });
    return;
  }
  const callerId = Number(payload.sub);
  if (msg.sender_id !== callerId && msg.recipient_id !== callerId) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  if (msg.deleted_for_all) {
    res.status(410).json({ error: 'Message was deleted' });
    return;
  }
  if (msg.is_one_time && msg.recipient_id === callerId && msg.viewed_at) {
    res.status(410).json({ error: 'One-time message has already been viewed' });
    return;
  }

  const fullPath = path.resolve(CHAT_UPLOADS_DIR, path.basename(msg.media_stored_name));
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Media file missing on server' });
    return;
  }

  const stat = fs.statSync(fullPath);
  const mime = msg.media_mime || 'application/octet-stream';
  const range = req.headers.range;
  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': mime,
    });
    fs.createReadStream(fullPath, { start, end }).pipe(res);
    return;
  }

  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Length', stat.size);
  res.setHeader('Accept-Ranges', 'bytes');
  fs.createReadStream(fullPath).pipe(res);
});

communityRouter.post('/messages/:id/view', requireAuth, (req: Request, res: Response) => {
  const myId = req.user!.id;
  const msgId = Number(req.params.id);
  const msg = queryOne<{
    id: number;
    sender_id: number;
    recipient_id: number;
    body: string;
    message_type: string;
    media_stored_name: string;
    media_mime: string;
    gif_url: string;
    is_one_time: number;
    viewed_at: string | null;
    deleted_for_all: number;
  }>('SELECT * FROM messages WHERE id = ?', [msgId]);

  if (!msg) {
    res.status(404).json({ error: 'Message not found' });
    return;
  }
  if (msg.sender_id !== myId && msg.recipient_id !== myId) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  if (msg.deleted_for_all) {
    res.status(410).json({ error: 'This message was deleted' });
    return;
  }
  if (!msg.is_one_time) {
    res.status(400).json({ error: 'Not a one-time message' });
    return;
  }
  if (msg.recipient_id === myId && msg.viewed_at) {
    res.json({ expired: true });
    return;
  }

  let mediaDataUrl = '';
  if (msg.media_stored_name) {
    const fullPath = path.resolve(CHAT_UPLOADS_DIR, path.basename(msg.media_stored_name));
    if (fs.existsSync(fullPath)) {
      const buf = fs.readFileSync(fullPath);
      mediaDataUrl = `data:${msg.media_mime || 'application/octet-stream'};base64,${buf.toString('base64')}`;
    }
  }

  if (msg.recipient_id === myId) {
    execute("UPDATE messages SET viewed_at = datetime('now') WHERE id = ?", [msgId]);
  }

  res.json({
    expired: false,
    revealed: {
      id: msg.id,
      body: msg.body,
      message_type: msg.message_type,
      gif_url: msg.gif_url,
      media_data_url: mediaDataUrl,
      media_mime: msg.media_mime,
    },
  });
});

communityRouter.delete('/messages/:id', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const msgId = Number(req.params.id);
  const msg = queryOne<{
    id: number;
    sender_id: number;
    recipient_id: number;
    media_stored_name: string;
  }>('SELECT id, sender_id, recipient_id, media_stored_name FROM messages WHERE id = ?', [msgId]);

  if (!msg) {
    res.status(404).json({ error: 'Message not found' });
    return;
  }
  if (msg.sender_id !== user.id && user.role !== 'admin') {
    res.status(403).json({ error: 'Only the sender or Admin can delete a message for both sides' });
    return;
  }

  if (msg.media_stored_name) {
    const fullPath = path.resolve(CHAT_UPLOADS_DIR, path.basename(msg.media_stored_name));
    if (fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch {
        // ignore
      }
    }
  }

  execute(
    `UPDATE messages
     SET deleted_for_all = 1,
         body = '',
         gif_url = '',
         media_name = '',
         media_stored_name = '',
         media_mime = ''
     WHERE id = ?`,
    [msgId],
  );
  res.json({ ok: true, id: msgId });
});

// ---------------------------------------------------------------------------
// Teacher Management Profile (Bank Account, QR Code, Phone, Email)
// ---------------------------------------------------------------------------

communityRouter.get(
  '/teacher-profile',
  requireAuth,
  requireRole('admin', 'teacher'),
  (req: Request, res: Response) => {
    const user = req.user!;
    const targetId =
      user.role === 'admin' && req.query.teacherId
        ? Number(req.query.teacherId)
        : user.id;

    const u = queryOne<{ id: number; name: string; email: string; phone: string }>(
      'SELECT id, name, email, phone FROM users WHERE id = ?',
      [targetId],
    );
    const prof = queryOne<Record<string, unknown>>(
      'SELECT * FROM teacher_profiles WHERE user_id = ?',
      [targetId],
    );

    res.json({
      profile: {
        user_id: targetId,
        name: u?.name ?? '',
        bank_name: String(prof?.bank_name ?? ''),
        account_holder: String(prof?.account_holder ?? u?.name ?? ''),
        account_number: String(prof?.account_number ?? ''),
        iban_or_routing: String(prof?.iban_or_routing ?? ''),
        qr_file_name: String(prof?.qr_file_name ?? ''),
        has_qr: Boolean(prof?.qr_stored_name),
        contact_phone: String(prof?.contact_phone || u?.phone || ''),
        contact_email: String(prof?.contact_email || u?.email || ''),
        bio: String(prof?.bio ?? ''),
        updated_at: prof?.updated_at ?? null,
      },
    });
  },
);

communityRouter.get(
  '/teacher-profiles',
  requireAuth,
  requireRole('admin'),
  (_req: Request, res: Response) => {
    const profiles = queryAll(
      `SELECT u.id AS user_id, u.name, u.email, u.phone,
              COALESCE(tp.bank_name, '') AS bank_name,
              COALESCE(tp.account_holder, u.name) AS account_holder,
              COALESCE(tp.account_number, '') AS account_number,
              COALESCE(tp.iban_or_routing, '') AS iban_or_routing,
              COALESCE(tp.qr_file_name, '') AS qr_file_name,
              CASE WHEN COALESCE(tp.qr_stored_name, '') != '' THEN 1 ELSE 0 END AS has_qr,
              COALESCE(NULLIF(tp.contact_phone, ''), u.phone) AS contact_phone,
              COALESCE(NULLIF(tp.contact_email, ''), u.email) AS contact_email,
              COALESCE(tp.bio, '') AS bio
       FROM users u
       LEFT JOIN teacher_profiles tp ON tp.user_id = u.id
       WHERE u.is_active = 1 AND u.role = 'teacher'
       ORDER BY u.name ASC`,
    );
    res.json({ profiles });
  },
);

communityRouter.put(
  '/teacher-profile',
  requireAuth,
  requireRole('admin', 'teacher'),
  uploadQrImage.single('qr'),
  (req: Request, res: Response) => {
    const user = req.user!;
    const targetId =
      user.role === 'admin' && req.body?.teacher_id
        ? Number(req.body.teacher_id)
        : user.id;

    const existing = queryOne<{
      qr_file_name: string;
      qr_stored_name: string;
      qr_mime: string;
    }>('SELECT qr_file_name, qr_stored_name, qr_mime FROM teacher_profiles WHERE user_id = ?', [
      targetId,
    ]);

    const file = req.file;
    if (file && existing?.qr_stored_name) {
      fs.rmSync(path.join(QR_UPLOADS_DIR, existing.qr_stored_name), { force: true });
    }

    const bankName = String(req.body?.bank_name ?? '').trim();
    const accountHolder = String(req.body?.account_holder ?? '').trim();
    const accountNumber = String(req.body?.account_number ?? '').trim();
    const ibanOrRouting = String(req.body?.iban_or_routing ?? '').trim();
    const contactPhone = String(req.body?.contact_phone ?? '').trim();
    const contactEmail = String(req.body?.contact_email ?? '').trim();
    const bio = String(req.body?.bio ?? '').trim();

    const qrFileName = file ? file.originalname : (existing?.qr_file_name ?? '');
    const qrStoredName = file ? file.filename : (existing?.qr_stored_name ?? '');
    const qrMime = file ? file.mimetype : (existing?.qr_mime ?? '');

    execute(
      `INSERT INTO teacher_profiles
       (user_id, bank_name, account_holder, account_number, iban_or_routing, qr_file_name, qr_stored_name, qr_mime, contact_phone, contact_email, bio, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET
         bank_name = excluded.bank_name,
         account_holder = excluded.account_holder,
         account_number = excluded.account_number,
         iban_or_routing = excluded.iban_or_routing,
         qr_file_name = excluded.qr_file_name,
         qr_stored_name = excluded.qr_stored_name,
         qr_mime = excluded.qr_mime,
         contact_phone = excluded.contact_phone,
         contact_email = excluded.contact_email,
         bio = excluded.bio,
         updated_at = datetime('now')`,
      [
        targetId,
        bankName,
        accountHolder,
        accountNumber,
        ibanOrRouting,
        qrFileName,
        qrStoredName,
        qrMime,
        contactPhone,
        contactEmail,
        bio,
      ],
    );

    if (contactPhone) {
      execute('UPDATE users SET phone = ? WHERE id = ?', [contactPhone, targetId]);
    }

    res.json({
      ok: true,
      has_qr: Boolean(qrStoredName),
      qr_file_name: qrFileName,
    });
  },
);

communityRouter.get('/teacher-profile/:userId/qr', (req: Request, res: Response) => {
  const user = resolveTokenUser(req);
  const targetId = Number(req.params.userId);
  if (!user || (user.role !== 'admin' && user.id !== targetId)) {
    res.status(403).json({ error: 'Only Admin or the teacher can view this QR code' });
    return;
  }

  const prof = queryOne<{ qr_stored_name: string; qr_mime: string }>(
    'SELECT qr_stored_name, qr_mime FROM teacher_profiles WHERE user_id = ?',
    [targetId],
  );
  if (!prof || !prof.qr_stored_name) {
    res.status(404).json({ error: 'QR code not uploaded' });
    return;
  }
  const filePath = path.join(QR_UPLOADS_DIR, prof.qr_stored_name);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'QR file missing' });
    return;
  }
  res.setHeader('Content-Type', prof.qr_mime || 'image/png');
  res.sendFile(filePath);
});

// ---------------------------------------------------------------------------
// Teacher Daily Attendance (Check-In & Leaving Time Check-Out)
// ---------------------------------------------------------------------------

function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function nowTimeStr(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

communityRouter.get(
  '/teacher-attendance',
  requireAuth,
  requireRole('admin', 'teacher'),
  (req: Request, res: Response) => {
    const user = req.user!;
    const teacherId =
      user.role === 'teacher'
        ? user.id
        : req.query.teacherId
          ? Number(req.query.teacherId)
          : null;
    const workDate = req.query.workDate ? String(req.query.workDate) : null;

    const clauses: string[] = [];
    const params: (string | number)[] = [];
    if (teacherId) {
      clauses.push('ta.teacher_id = ?');
      params.push(teacherId);
    }
    if (workDate) {
      clauses.push('ta.work_date = ?');
      params.push(workDate);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const records = queryAll(
      `SELECT ta.*, u.name AS teacher_name, u.email AS teacher_email
       FROM teacher_attendance ta
       JOIN users u ON u.id = ta.teacher_id
       ${where}
       ORDER BY ta.work_date DESC, ta.id DESC
       LIMIT 100`,
      params,
    );

    const today = todayIsoDate();
    const todayRecord =
      user.role === 'teacher'
        ? queryOne(
            'SELECT * FROM teacher_attendance WHERE teacher_id = ? AND work_date = ?',
            [user.id, today],
          ) ?? null
        : null;

    res.json({ records, today, todayRecord });
  },
);

function parseTimeToMinutes(hhmm: string): number | null {
  const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (Number.isNaN(h) || Number.isNaN(min) || h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function getTeacherExpectedStart(): string {
  return getSetting('teacher_expected_start_time', '09:00');
}

function getTeacherExpectedEnd(): string {
  return getSetting('teacher_expected_end_time', '18:30');
}

function getGraceMinutes(): number {
  const n = Number(getSetting('teacher_grace_minutes', '10'));
  return Number.isNaN(n) || n < 0 ? 10 : n;
}

function computeLateMinutes(
  checkIn: string,
  expectedStart: string,
  graceMinutes = getGraceMinutes(),
): number {
  const inMin = parseTimeToMinutes(checkIn);
  const expMin = parseTimeToMinutes(expectedStart);
  if (inMin === null || expMin === null) return 0;
  // Until expectedStart + graceMinutes (e.g. 09:10) is NOT late; 09:11+ IS late
  if (inMin <= expMin + graceMinutes) return 0;
  return inMin - expMin;
}

function computeWorkedMinutes(checkIn: string, checkOut: string | null): number {
  if (!checkOut) return 0;
  const inMin = parseTimeToMinutes(checkIn);
  const outMin = parseTimeToMinutes(checkOut);
  if (inMin === null || outMin === null) return 0;
  return Math.max(0, outMin - inMin);
}

communityRouter.put(
  '/teacher-attendance/teacher/:teacherId/salary-rate',
  requireAuth,
  requireRole('admin'),
  (req: Request, res: Response) => {
    const teacherId = Number(req.params.teacherId);
    const monthlySalaryCents = Math.max(
      0,
      Math.round(Number(req.body?.monthly_salary_cents ?? 0)),
    );
    const teacher = queryOne<{ id: number }>(
      "SELECT id FROM users WHERE id = ? AND role = 'teacher'",
      [teacherId],
    );
    if (!teacher) {
      res.status(404).json({ error: 'Teacher not found' });
      return;
    }

    execute(
      `INSERT INTO teacher_profiles (user_id, monthly_salary_cents, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET
         monthly_salary_cents = excluded.monthly_salary_cents,
         updated_at = datetime('now')`,
      [teacherId, monthlySalaryCents],
    );
    res.json({ ok: true, teacher_id: teacherId, monthly_salary_cents: monthlySalaryCents });
  },
);

communityRouter.get(
  '/teacher-attendance/monthly-summary',
  requireAuth,
  requireRole('admin', 'teacher'),
  (req: Request, res: Response) => {
    const user = req.user!;
    const month =
      String(req.query.month ?? '').trim() || todayIsoDate().slice(0, 7); // YYYY-MM
    const teacherIdFilter =
      user.role === 'teacher'
        ? user.id
        : req.query.teacherId
          ? Number(req.query.teacherId)
          : null;

    const defaultExpectedStart = getTeacherExpectedStart();
    const defaultExpectedEnd = getTeacherExpectedEnd();
    const graceMinutes = getGraceMinutes();
    const startMin = parseTimeToMinutes(defaultExpectedStart) ?? 540; // 09:00
    const endMin = parseTimeToMinutes(defaultExpectedEnd) ?? 1110; // 18:30
    const shiftMinutes = Math.max(60, endMin - startMin); // 570 min = 9.5 hrs
    const shiftHours = Math.round((shiftMinutes / 60) * 100) / 100;

    const workingDaysParam = req.query.workingDays ? Number(req.query.workingDays) : 0;
    const defaultWorkingDays = Math.max(
      1,
      Math.min(31, Number(getSetting('working_days_per_month', '26')) || 26),
    );
    const workingDays =
      workingDaysParam >= 1 && workingDaysParam <= 31 ? workingDaysParam : defaultWorkingDays;

    const fallbackHourlyDeductionCents = Math.max(
      0,
      Number(getSetting('late_deduction_per_hour_cents', '1500')) || 1500,
    );

    const teachers = teacherIdFilter
      ? queryAll<{
          id: number;
          name: string;
          email: string;
          avatar_color: string;
          has_avatar: number;
          monthly_salary_cents: number;
        }>(
          `SELECT u.id, u.name, u.email, u.avatar_color,
                  CASE WHEN COALESCE(u.avatar_stored_name, '') != '' THEN 1 ELSE 0 END AS has_avatar,
                  COALESCE(tp.monthly_salary_cents, 0) AS monthly_salary_cents
           FROM users u
           LEFT JOIN teacher_profiles tp ON tp.user_id = u.id
           WHERE u.id = ?`,
          [teacherIdFilter],
        )
      : queryAll<{
          id: number;
          name: string;
          email: string;
          avatar_color: string;
          has_avatar: number;
          monthly_salary_cents: number;
        }>(
          `SELECT u.id, u.name, u.email, u.avatar_color,
                  CASE WHEN COALESCE(u.avatar_stored_name, '') != '' THEN 1 ELSE 0 END AS has_avatar,
                  COALESCE(tp.monthly_salary_cents, 0) AS monthly_salary_cents
           FROM users u
           LEFT JOIN teacher_profiles tp ON tp.user_id = u.id
           WHERE u.is_active = 1 AND u.role = 'teacher'
           ORDER BY u.name ASC`,
        );

    const records = queryAll<Record<string, unknown>>(
      `SELECT ta.*, u.name AS teacher_name, u.email AS teacher_email
       FROM teacher_attendance ta
       JOIN users u ON u.id = ta.teacher_id
       WHERE substr(ta.work_date, 1, 7) = ?
       ${teacherIdFilter ? 'AND ta.teacher_id = ?' : ''}
       ORDER BY ta.work_date DESC, ta.id DESC`,
      teacherIdFilter ? [month, teacherIdFilter] : [month],
    );

    const byTeacher = new Map<number, Record<string, unknown>[]>();
    for (const r of records) {
      const tid = Number(r.teacher_id);
      if (!byTeacher.has(tid)) byTeacher.set(tid, []);
      const expStart = String(r.expected_start_time || defaultExpectedStart);
      const lateMin = computeLateMinutes(
        String(r.check_in_time || ''),
        expStart,
        graceMinutes,
      );
      const workedMin =
        Number(r.worked_minutes || 0) ||
        computeWorkedMinutes(
          String(r.check_in_time || ''),
          r.check_out_time ? String(r.check_out_time) : null,
        );
      byTeacher.get(tid)!.push({
        ...r,
        expected_start_time: expStart,
        late_minutes: lateMin,
        is_late: lateMin > 0,
        worked_minutes: workedMin,
      });
    }

    const summaries = teachers.map((t) => {
      const recs = byTeacher.get(Number(t.id)) ?? [];
      const daysPresent = recs.length;
      const daysAbsent = Math.max(0, workingDays - daysPresent);
      const daysLate = recs.filter((r) => Number(r.late_minutes) > 0).length;
      const daysOnTime = Math.max(0, daysPresent - daysLate);
      const totalLateMinutes = recs.reduce((s, r) => s + Number(r.late_minutes || 0), 0);
      const totalWorkedMinutes = recs.reduce((s, r) => s + Number(r.worked_minutes || 0), 0);
      const totalLateHours = Math.round((totalLateMinutes / 60) * 100) / 100;
      const totalWorkedHours = Math.round((totalWorkedMinutes / 60) * 100) / 100;

      const monthlySalaryCents = Number(t.monthly_salary_cents || 0);
      const dailyRateCents =
        monthlySalaryCents > 0 ? Math.round(monthlySalaryCents / workingDays) : 0;
      const hourlyRateCents =
        monthlySalaryCents > 0
          ? Math.round(monthlySalaryCents / (workingDays * shiftHours))
          : fallbackHourlyDeductionCents;

      const earnedByDaysCents =
        monthlySalaryCents > 0
          ? Math.round((monthlySalaryCents / workingDays) * daysPresent)
          : 0;
      const absentDeductionCents =
        monthlySalaryCents > 0
          ? Math.max(0, monthlySalaryCents - earnedByDaysCents)
          : 0;
      const lateDeductionCents = Math.round(
        (totalLateMinutes / 60) * hourlyRateCents,
      );
      const earnedByHoursCents =
        monthlySalaryCents > 0
          ? Math.round((totalWorkedMinutes / 60) * hourlyRateCents)
          : 0;
      const netCalculatedSalaryCents =
        monthlySalaryCents > 0
          ? Math.max(0, earnedByDaysCents - lateDeductionCents)
          : 0;

      return {
        teacher_id: Number(t.id),
        teacher_name: t.name,
        teacher_email: t.email,
        avatar_color: t.avatar_color,
        has_avatar: Boolean(t.has_avatar),
        monthly_salary_cents: monthlySalaryCents,
        working_days: workingDays,
        shift_hours: shiftHours,
        expected_start_time: defaultExpectedStart,
        expected_end_time: defaultExpectedEnd,
        grace_minutes: graceMinutes,
        days_present: daysPresent,
        days_absent: daysAbsent,
        days_late: daysLate,
        days_on_time: daysOnTime,
        total_late_minutes: totalLateMinutes,
        total_late_hours: totalLateHours,
        total_worked_minutes: totalWorkedMinutes,
        total_worked_hours: totalWorkedHours,
        daily_rate_cents: dailyRateCents,
        hourly_rate_cents: hourlyRateCents,
        earned_by_days_cents: earnedByDaysCents,
        earned_by_hours_cents: earnedByHoursCents,
        absent_deduction_cents: absentDeductionCents,
        late_deduction_cents: lateDeductionCents,
        net_calculated_salary_cents: netCalculatedSalaryCents,
        suggested_deduction_cents: lateDeductionCents,
        records: recs,
      };
    });

    res.json({
      month,
      expectedStartTime: defaultExpectedStart,
      expectedEndTime: defaultExpectedEnd,
      graceMinutes,
      workingDays,
      shiftHours,
      hourlyDeductionCents: fallbackHourlyDeductionCents,
      summaries,
    });
  },
);

communityRouter.post(
  '/teacher-attendance/check-in',
  requireAuth,
  requireRole('teacher', 'admin'),
  (req: Request, res: Response) => {
    const workDate = String(req.body?.work_date ?? '').trim() || todayIsoDate();
    const checkInTime = String(req.body?.check_in_time ?? '').trim() || nowTimeStr();
    const note = String(req.body?.note ?? '').trim();

    const existing = queryOne<{ id: number }>(
      'SELECT id FROM teacher_attendance WHERE teacher_id = ? AND work_date = ?',
      [req.user!.id, workDate],
    );
    if (existing) {
      res.status(409).json({ error: 'You have already checked in for today' });
      return;
    }

    const expectedStart =
      String(req.body?.expected_start_time ?? '').trim() ||
      getTeacherExpectedStart();
    const lateMinutes = computeLateMinutes(checkInTime, expectedStart);

    execute(
      `INSERT INTO teacher_attendance (teacher_id, work_date, check_in_time, expected_start_time, late_minutes, note)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [req.user!.id, workDate, checkInTime, expectedStart, lateMinutes, note],
    );
    const record = queryOne(
      'SELECT * FROM teacher_attendance WHERE teacher_id = ? AND work_date = ?',
      [req.user!.id, workDate],
    );
    res.status(201).json({ record });
  },
);

communityRouter.post(
  '/teacher-attendance/check-out',
  requireAuth,
  requireRole('teacher', 'admin'),
  (req: Request, res: Response) => {
    const workDate = String(req.body?.work_date ?? '').trim() || todayIsoDate();
    const checkOutTime = String(req.body?.check_out_time ?? '').trim() || nowTimeStr();
    const note = req.body?.note !== undefined ? String(req.body.note).trim() : null;

    const existing = queryOne<{
      id: number;
      check_in_time: string;
      check_out_time: string | null;
    }>(
      'SELECT id, check_in_time, check_out_time FROM teacher_attendance WHERE teacher_id = ? AND work_date = ?',
      [req.user!.id, workDate],
    );
    if (!existing) {
      res.status(400).json({ error: 'Please tick your arrival check-in first before recording leaving time' });
      return;
    }

    const workedMinutes = computeWorkedMinutes(existing.check_in_time, checkOutTime);

    execute(
      `UPDATE teacher_attendance
       SET check_out_time = ?, worked_minutes = ?, note = COALESCE(?, note)
       WHERE id = ?`,
      [checkOutTime, workedMinutes, note, Number(existing.id)],
    );
    const record = queryOne('SELECT * FROM teacher_attendance WHERE id = ?', [
      Number(existing.id),
    ]);
    res.json({ record });
  },
);

// ---------------------------------------------------------------------------
// Member Profiles (All Members: Photo, Bio, Headline, Location, Interests, etc.)
// ---------------------------------------------------------------------------

function formatMemberProfile(row: Record<string, unknown>, includePrivate: boolean) {
  return {
    id: Number(row.id),
    name: String(row.name ?? ''),
    email: includePrivate ? String(row.email ?? '') : '',
    phone: includePrivate ? String(row.phone ?? '') : '',
    role: String(row.role ?? 'student'),
    avatar_color: String(row.avatar_color ?? '#2563EB'),
    bio: String(row.bio ?? ''),
    headline: String(row.headline ?? ''),
    location: String(row.location ?? ''),
    date_of_birth: includePrivate ? String(row.date_of_birth ?? '') : '',
    gender: String(row.gender ?? ''),
    interests: String(row.interests ?? ''),
    social_link: String(row.social_link ?? ''),
    has_avatar: Boolean(row.avatar_stored_name),
    posts_count: Number(row.posts_count ?? 0),
    created_at: String(row.created_at ?? ''),
  };
}

communityRouter.get('/profiles/me', requireAuth, (req: Request, res: Response) => {
  const row = queryOne<Record<string, unknown>>(
    `SELECT u.*, (SELECT COUNT(*) FROM feed_posts p WHERE p.author_id = u.id) AS posts_count
     FROM users u WHERE u.id = ?`,
    [req.user!.id],
  );
  if (!row) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }
  res.json({ profile: formatMemberProfile(row, true) });
});

communityRouter.put('/profiles/me', requireAuth, (req: Request, res: Response) => {
  const name = String(req.body?.name ?? req.user!.name).trim();
  if (!name) {
    res.status(400).json({ error: 'Display name is required' });
    return;
  }
  const phone = String(req.body?.phone ?? '').trim();
  const bio = String(req.body?.bio ?? '').trim();
  const headline = String(req.body?.headline ?? '').trim();
  const location = String(req.body?.location ?? '').trim();
  const dateOfBirth = String(req.body?.date_of_birth ?? '').trim();
  const gender = String(req.body?.gender ?? '').trim();
  const interests = String(req.body?.interests ?? '').trim();
  const socialLink = sanitizeUrl(String(req.body?.social_link ?? ''));
  const avatarColor = String(req.body?.avatar_color ?? req.user!.avatar_color).trim() || '#2563EB';

  execute(
    `UPDATE users
     SET name = ?, phone = ?, bio = ?, headline = ?, location = ?,
         date_of_birth = ?, gender = ?, interests = ?, social_link = ?, avatar_color = ?
     WHERE id = ?`,
    [
      name,
      phone,
      bio,
      headline,
      location,
      dateOfBirth,
      gender,
      interests,
      socialLink,
      avatarColor,
      req.user!.id,
    ],
  );

  const row = queryOne<Record<string, unknown>>(
    `SELECT u.*, (SELECT COUNT(*) FROM feed_posts p WHERE p.author_id = u.id) AS posts_count
     FROM users u WHERE u.id = ?`,
    [req.user!.id],
  );
  res.json({ profile: row ? formatMemberProfile(row, true) : null });
});

communityRouter.post(
  '/profiles/me/avatar',
  requireAuth,
  uploadAvatarImage.single('photo'),
  (req: Request, res: Response) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please select a profile photo image' });
      return;
    }
    if (!file.mimetype.startsWith('image/')) {
      fs.rmSync(path.join(AVATAR_UPLOADS_DIR, file.filename), { force: true });
      res.status(400).json({ error: 'Profile photo must be an image file' });
      return;
    }

    const existing = queryOne<{ avatar_stored_name?: string }>(
      'SELECT avatar_stored_name FROM users WHERE id = ?',
      [req.user!.id],
    );
    if (existing?.avatar_stored_name) {
      fs.rmSync(path.join(AVATAR_UPLOADS_DIR, existing.avatar_stored_name), { force: true });
    }

    execute(
      'UPDATE users SET avatar_stored_name = ?, avatar_mime = ? WHERE id = ?',
      [file.filename, file.mimetype, req.user!.id],
    );
    res.json({ ok: true, has_avatar: true });
  },
);

communityRouter.delete('/profiles/me/avatar', requireAuth, (req: Request, res: Response) => {
  const existing = queryOne<{ avatar_stored_name?: string }>(
    'SELECT avatar_stored_name FROM users WHERE id = ?',
    [req.user!.id],
  );
  if (existing?.avatar_stored_name) {
    fs.rmSync(path.join(AVATAR_UPLOADS_DIR, existing.avatar_stored_name), { force: true });
  }
  execute("UPDATE users SET avatar_stored_name = '', avatar_mime = '' WHERE id = ?", [
    req.user!.id,
  ]);
  res.json({ ok: true, has_avatar: false });
});

communityRouter.get('/profiles/:userId', requireAuth, (req: Request, res: Response) => {
  const targetId = Number(req.params.userId);
  const row = queryOne<Record<string, unknown>>(
    `SELECT u.*, (SELECT COUNT(*) FROM feed_posts p WHERE p.author_id = u.id) AS posts_count
     FROM users u WHERE u.id = ? AND u.is_active = 1`,
    [targetId],
  );
  if (!row) {
    res.status(404).json({ error: 'Member profile not found' });
    return;
  }
  const includePrivate =
    req.user!.id === targetId || req.user!.role === 'admin' || req.user!.role === 'teacher';
  res.json({ profile: formatMemberProfile(row, includePrivate) });
});

communityRouter.get('/profiles/:userId/avatar', (req: Request, res: Response) => {
  const user = resolveTokenUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const targetId = Number(req.params.userId);
  const row = queryOne<{ avatar_stored_name?: string; avatar_mime?: string }>(
    'SELECT avatar_stored_name, avatar_mime FROM users WHERE id = ?',
    [targetId],
  );
  if (!row?.avatar_stored_name) {
    res.status(404).json({ error: 'No profile photo uploaded' });
    return;
  }
  const filePath = path.join(AVATAR_UPLOADS_DIR, row.avatar_stored_name);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Profile photo file missing' });
    return;
  }
  res.setHeader('Content-Type', row.avatar_mime || 'image/jpeg');
  res.setHeader('Cache-Control', 'no-cache');
  fs.createReadStream(filePath).pipe(res);
});

// ---------------------------------------------------------------------------
// AI Chatbot Assistant (Google Gemini & OpenAI ChatGPT)
// ---------------------------------------------------------------------------

function cleanAiReply(raw: string): string {
  return raw
    // Remove markdown headings like #, ##, ###
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    // Remove bold/italic markers **text**, __text__, *text*
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1$2')
    // Convert markdown bullets (* item or - item) to clean bullets
    .replace(/^\s*[-*]\s+/gm, '• ')
    // Remove fenced code block markers and inline backticks
    .replace(/```[a-zA-Z0-9_-]*\n?/g, '')
    .replace(/`([^`]+)`/g, '$1')
    // Remove horizontal rule lines
    .replace(/^\s*[-*_]{3,}\s*$/gm, '')
    // Collapse excess blank lines
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

interface AiIncomingMessage {
  role: 'user' | 'assistant';
  content: string;
  image?: { base64: string; mimeType: string };
  audio?: { base64: string; mimeType: string };
}

communityRouter.post('/ai/chat', requireAuth, async (req: Request, res: Response) => {
  const user = req.user!;
  const apiKey = getSetting('ai_api_key', '').trim();
  if (!apiKey) {
    res.status(400).json({
      error:
        'AI Chatbot is not configured yet. Admin: go to Account → AI Chatbot Settings and paste your Gemini or OpenAI API key.',
    });
    return;
  }

  if (
    user.role === 'student' &&
    getSetting('ai_enabled_for_students', 'true') === 'false'
  ) {
    res.status(403).json({
      error: 'AI Assistant is currently disabled for students by Admin.',
    });
    return;
  }

  const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages : [];
  const history: AiIncomingMessage[] = rawMessages
    .slice(-16)
    .map(
      (m: {
        role?: string;
        content?: string;
        image?: { base64?: string; mimeType?: string };
        audio?: { base64?: string; mimeType?: string };
      }) => ({
        role: m?.role === 'assistant' ? 'assistant' : 'user',
        content: String(m?.content ?? '').trim(),
        image:
          m?.image?.base64 && m?.image?.mimeType
            ? { base64: String(m.image.base64), mimeType: String(m.image.mimeType) }
            : undefined,
        audio:
          m?.audio?.base64 && m?.audio?.mimeType
            ? { base64: String(m.audio.base64), mimeType: String(m.audio.mimeType) }
            : undefined,
      }),
    )
    .filter((m: AiIncomingMessage) => m.content.length > 0 || Boolean(m.image) || Boolean(m.audio));

  if (history.length === 0) {
    res.status(400).json({ error: 'Please type a message, paste an image, or record a voice note.' });
    return;
  }

  const academyName = getSetting('academy_name', 'Horizon Scholars Academy');
  const plainTextStyleRule =
    ' IMPORTANT FORMATTING RULE: Always write in clean, natural plain text. Never use markdown symbols like #, ##, ###, *, **, _, or backticks. Use simple numbered lists (1., 2., 3.) or clean short paragraphs instead.';
  const rolePrompt =
    (user.role === 'student'
      ? `You are a friendly, encouraging AI study & English tutor for ${academyName}. Explain concepts clearly with simple examples, help with grammar, vocabulary, speaking, reading, writing, and uploaded homework photos or voice notes.`
      : user.role === 'teacher'
        ? `You are an expert AI teaching assistant for ${academyName}. Help teachers create engaging lesson plans, quizzes, homework exercises, rubrics, and constructive student progress comments.`
        : user.role === 'parent'
          ? `You are a helpful AI education advisor for parents at ${academyName}. Offer clear tips to support their child's learning, reading habits, and homework routines.`
          : `You are an intelligent AI academy management assistant for the Admin of ${academyName}. Help draft announcements, parent messages, class schedules, and academy policies clearly and professionally.`) +
    plainTextStyleRule;

  const provider = (getSetting('ai_provider', 'gemini') || 'gemini').toLowerCase();
  const customModel = getSetting('ai_model', '').trim();

  try {
    if (provider === 'openai') {
      const model = customModel || 'gpt-4o-mini';
      const openAiMessages = history.map((m) => {
        if (m.image) {
          return {
            role: m.role,
            content: [
              { type: 'text', text: m.content || 'Please help me with this image.' },
              {
                type: 'image_url',
                image_url: { url: `data:${m.image.mimeType};base64,${m.image.base64}` },
              },
            ],
          };
        }
        return { role: m.role, content: m.content || 'Please respond to my message.' };
      });

      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'system', content: rolePrompt }, ...openAiMessages],
          temperature: 0.7,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        choices?: Array<{ message?: { content?: string } }>;
        error?: { message?: string };
      };
      if (!response.ok) {
        res.status(502).json({
          error: data.error?.message || `OpenAI API error (${response.status})`,
        });
        return;
      }
      const rawReply = data.choices?.[0]?.message?.content?.trim() || '';
      res.json({ reply: cleanAiReply(rawReply), provider: 'openai', model });
      return;
    }

    // Default: Google Gemini API (supports text, pasted/uploaded images, and voice audio!)
    const model = customModel || 'gemini-3.5-flash-lite';
    const contents = history.map((m) => {
      const parts: Array<Record<string, unknown>> = [];
      if (m.content) {
        parts.push({ text: m.content });
      } else if (m.image && !m.audio) {
        parts.push({ text: 'Please examine this image and help me understand or solve it.' });
      } else if (m.audio && !m.image) {
        parts.push({ text: 'Please listen to this voice message and reply clearly.' });
      }
      if (m.image) {
        parts.push({
          inline_data: { mime_type: m.image.mimeType, data: m.image.base64 },
        });
      }
      if (m.audio) {
        parts.push({
          inline_data: { mime_type: m.audio.mimeType, data: m.audio.base64 },
        });
      }
      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    });

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: rolePrompt }] },
          contents,
        }),
      },
    );
    const data = (await response.json().catch(() => ({}))) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      error?: { message?: string };
    };
    if (!response.ok) {
      res.status(502).json({
        error: data.error?.message || `Gemini API error (${response.status})`,
      });
      return;
    }
    const rawReply =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        .trim() || '';
    res.json({ reply: cleanAiReply(rawReply), provider: 'gemini', model });
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? `Could not reach AI provider: ${err.message}`
          : 'AI request failed',
    });
  }
});

communityRouter.post(
  '/ai/generate-image',
  requireAuth,
  async (req: Request, res: Response) => {
    const user = req.user!;
    const apiKey = getSetting('ai_api_key', '').trim();
    if (!apiKey) {
      res.status(400).json({
        error:
          'AI Chatbot is not configured yet. Admin: go to Account → AI Chatbot Settings and paste your Gemini or OpenAI API key.',
      });
      return;
    }

    if (
      user.role === 'student' &&
      getSetting('ai_enabled_for_students', 'true') === 'false'
    ) {
      res.status(403).json({
        error: 'AI Assistant is currently disabled for students by Admin.',
      });
      return;
    }

    const prompt = String(req.body?.prompt ?? '').trim();
    if (!prompt) {
      res.status(400).json({ error: 'Please describe the photo you want to generate.' });
      return;
    }

    const provider = (getSetting('ai_provider', 'gemini') || 'gemini').toLowerCase();

    try {
      if (provider === 'openai') {
        const response = await fetch('https://api.openai.com/v1/images/generations', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: 'gpt-image-1',
            prompt,
            size: '1024x1024',
          }),
        });
        const data = (await response.json().catch(() => ({}))) as {
          data?: Array<{ b64_json?: string; url?: string }>;
          error?: { message?: string };
        };
        if (!response.ok) {
          res.status(502).json({
            error: data.error?.message || `OpenAI image generation failed (${response.status})`,
          });
          return;
        }
        const b64 = data.data?.[0]?.b64_json;
        if (b64) {
          res.json({
            imageBase64: b64,
            mimeType: 'image/png',
            caption: `Generated photo for: ${prompt}`,
            provider: 'openai',
          });
          return;
        }
        res.status(502).json({ error: 'No image data returned by OpenAI.' });
        return;
      }

      // Dynamically discover image-capable models available on this exact Gemini API key
      const listRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}&pageSize=100`,
      );
      const listData = (await listRes.json().catch(() => ({}))) as {
        models?: Array<{
          name?: string;
          supportedGenerationMethods?: string[];
        }>;
      };

      const discoveredModels = listData.models || [];
      const discoveredGeminiImage = discoveredModels
        .filter((m) => {
          const n = (m.name || '').toLowerCase();
          const methods = m.supportedGenerationMethods || [];
          return n.includes('image') && methods.includes('generateContent');
        })
        .map((m) => (m.name || '').replace(/^models\//, ''))
        .sort()
        .reverse();

      const discoveredImagen = discoveredModels
        .filter((m) => {
          const n = (m.name || '').toLowerCase();
          const methods = m.supportedGenerationMethods || [];
          return n.includes('imagen') && methods.includes('predict');
        })
        .map((m) => (m.name || '').replace(/^models\//, ''))
        .sort()
        .reverse();

      const geminiImageModels = Array.from(
        new Set([
          ...discoveredGeminiImage,
          'gemini-2.5-flash-image',
          'gemini-2.5-flash-image-preview',
          'gemini-2.0-flash-preview-image-generation',
        ]),
      );

      let lastError = 'No image generation model succeeded on this API key.';
      let quotaOrBillingError: string | null = null;

      for (const model of geminiImageModels) {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              generationConfig: {
                responseModalities: ['TEXT', 'IMAGE'],
              },
            }),
          },
        );
        const data = (await response.json().catch(() => ({}))) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{
                text?: string;
                inlineData?: { mimeType?: string; data?: string };
                inline_data?: { mime_type?: string; data?: string };
              }>;
            };
          }>;
          error?: { message?: string };
        };

        if (!response.ok) {
          const msg = data.error?.message || `Gemini image error (${response.status})`;
          if (/quota|billing|limit:\s*0|resource_exhausted/i.test(msg)) {
            quotaOrBillingError = msg;
          }
          lastError = msg;
          continue;
        }

        const parts = data.candidates?.[0]?.content?.parts || [];
        const imgPart = parts.find((p) => p.inlineData?.data || p.inline_data?.data);
        const textCaption = parts
          .map((p) => p.text || '')
          .join(' ')
          .trim();

        const b64 = imgPart?.inlineData?.data || imgPart?.inline_data?.data;
        const mime =
          imgPart?.inlineData?.mimeType ||
          imgPart?.inline_data?.mime_type ||
          'image/png';

        if (b64) {
          res.json({
            imageBase64: b64,
            mimeType: mime,
            caption: textCaption ? cleanAiReply(textCaption) : `Generated photo for: ${prompt}`,
            provider: 'gemini',
            model,
          });
          return;
        }
        lastError = 'The model returned text instead of an image. Try describing a visual scene.';
      }

      // Try any discovered Imagen predict models
      for (const imagenModel of discoveredImagen) {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(imagenModel)}:predict?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              instances: [{ prompt }],
              parameters: { sampleCount: 1 },
            }),
          },
        );
        const data = (await response.json().catch(() => ({}))) as {
          predictions?: Array<{ bytesBase64Encoded?: string; mimeType?: string }>;
          error?: { message?: string };
        };
        if (response.ok && data.predictions?.[0]?.bytesBase64Encoded) {
          res.json({
            imageBase64: data.predictions[0].bytesBase64Encoded,
            mimeType: data.predictions[0].mimeType || 'image/png',
            caption: `Generated photo for: ${prompt}`,
            provider: 'gemini',
            model: imagenModel,
          });
          return;
        }
        if (data.error?.message) {
          if (/quota|billing|limit:\s*0|resource_exhausted/i.test(data.error.message)) {
            quotaOrBillingError = data.error.message;
          }
          lastError = data.error.message;
        }
      }

      // Free automatic fallback (no credit card / billing required) when Gemini free tier has 0 image quota
      try {
        const seed = Math.floor(Math.random() * 1_000_000);
        const freeUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1024&height=1024&nologo=true&seed=${seed}`;
        const freeRes = await fetch(freeUrl, {
          headers: { Accept: 'image/*' },
        });
        const contentType = freeRes.headers.get('content-type') || '';
        if (freeRes.ok && contentType.startsWith('image/')) {
          const arrayBuf = await freeRes.arrayBuffer();
          const b64 = Buffer.from(arrayBuf).toString('base64');
          if (b64.length > 500) {
            res.json({
              imageBase64: b64,
              mimeType: contentType.split(';')[0] || 'image/jpeg',
              caption: `Generated photo for: ${prompt}`,
              provider: 'free-image-fallback',
              model: 'pollinations',
            });
            return;
          }
        }
      } catch {
        // fall through to clear billing explanation below
      }

      if (quotaOrBillingError) {
        res.status(402).json({
          error:
            'Your Google Gemini free-tier key has 0 image-generation quota, and the free image service is temporarily busy. Try again in a moment, or enable billing in Google AI Studio (aistudio.google.com).',
        });
        return;
      }

      res.status(502).json({
        error: `${lastError} (Discovered image models on your key: ${[...discoveredGeminiImage, ...discoveredImagen].join(', ') || 'none'})`,
      });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? `Image generation failed: ${err.message}`
            : 'Image generation failed',
      });
    }
  },
);

// ---------------------------------------------------------------------------
// FlipBook Interactive Word / Sentence Translation, Dictionary & Live Photo
// ---------------------------------------------------------------------------

const LANG_CODE_MAP: Record<string, string> = {
  chinese: 'zh-CN',
  mandarin: 'zh-CN',
  japanese: 'ja',
  korean: 'ko',
  persian: 'fa',
  farsi: 'fa',
  arabic: 'ar',
  turkish: 'tr',
  malay: 'ms',
  indonesian: 'id',
  spanish: 'es',
  french: 'fr',
  german: 'de',
  russian: 'ru',
  urdu: 'ur',
  hindi: 'hi',
  portuguese: 'pt',
  italian: 'it',
  vietnamese: 'vi',
  thai: 'th',
};

communityRouter.post(
  '/ai/lookup-word',
  requireAuth,
  async (req: Request, res: Response) => {
    let rawText = String(req.body?.text ?? '').trim().slice(0, 600);
    const contextSentence = String(req.body?.context ?? '').trim().slice(0, 600);
    const imageBase64 = String(req.body?.imageBase64 ?? '').trim();
    const targetLanguage = String(req.body?.targetLanguage ?? 'Chinese').trim() || 'Chinese';
    if (!rawText && !imageBase64) {
      res.status(400).json({ error: 'text or imageBase64 is required' });
      return;
    }

    const aiProvider = (getSetting('ai_provider') || 'gemini').toLowerCase();
    const aiApiKey = (getSetting('ai_api_key') || '').trim();
    const aiModel =
      (getSetting('ai_model') || '').trim() ||
      (aiProvider === 'openai' ? 'gpt-4o-mini' : 'gemini-3.5-flash-lite');

    // If student dragged a box on a scanned image PDF page, extract the text via AI Vision first
    if (!rawText && imageBase64) {
      if (!aiApiKey) {
        res.status(400).json({
          error:
            'This PDF page is a scanned image. Add your Gemini/OpenAI API key in Account → AI Chatbot Settings to read text from scanned pages, or type the word in the Translator box.',
        });
        return;
      }
      try {
        const ocrPrompt =
          'Read and transcribe ONLY the exact English word or sentence visible inside this cropped book image. Return plain text only, no quotes or extra commentary.';
        if (aiProvider === 'openai') {
          const r = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${aiApiKey}`,
            },
            body: JSON.stringify({
              model: aiModel,
              messages: [
                {
                  role: 'user',
                  content: [
                    { type: 'text', text: ocrPrompt },
                    {
                      type: 'image_url',
                      image_url: { url: `data:image/jpeg;base64,${imageBase64}` },
                    },
                  ],
                },
              ],
            }),
          });
          if (r.ok) {
            const d = (await r.json()) as { choices?: Array<{ message?: { content?: string } }> };
            rawText = (d.choices?.[0]?.message?.content || '').trim();
          }
        } else {
          const r = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(aiModel)}:generateContent?key=${encodeURIComponent(aiApiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [
                  {
                    role: 'user',
                    parts: [
                      { text: ocrPrompt },
                      { inline_data: { mime_type: 'image/jpeg', data: imageBase64 } },
                    ],
                  },
                ],
              }),
            },
          );
          if (r.ok) {
            const d = (await r.json()) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            };
            rawText = (d.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
          }
        }
      } catch {
        // handled below
      }
      if (!rawText) {
        res.status(400).json({ error: 'Could not read text from the selected area. Try dragging a clearer box around the word.' });
        return;
      }
    }

    const cleanWord = rawText.replace(/^[^a-zA-Z0-9\u00C0-\u024F]+|[^a-zA-Z0-9\u00C0-\u024F]+$/g, '');
    const isSingleWord = cleanWord.length > 0 && !/\s/.test(cleanWord) && cleanWord.length <= 40;
    const langKey = targetLanguage.toLowerCase().split(' ')[0];
    const langCode = LANG_CODE_MAP[langKey] || 'zh-CN';

    let phonetic = '';
    let partOfSpeech = '';
    let definition = '';
    let example = '';
    let audioUrl = '';
    let imageUrl = '';
    let wikiExtract = '';
    let translation = '';
    let alternatives: string[] = [];
    let simpleExplanation = '';

    // 1. Parallel open-internet lookups: Dictionary + Wikipedia Photo + MyMemory Translation
    const tasks: Array<Promise<void>> = [];

    if (isSingleWord) {
      // Open Dictionary API
      tasks.push(
        fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleanWord.toLowerCase())}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (!Array.isArray(data) || !data[0]) return;
            const entry = data[0];
            phonetic = entry.phonetic || entry.phonetics?.find((p: { text?: string }) => p.text)?.text || '';
            const aud = entry.phonetics?.find((p: { audio?: string }) => p.audio)?.audio || '';
            if (aud) audioUrl = aud.startsWith('//') ? `https:${aud}` : aud;
            const firstMeaning = entry.meanings?.[0];
            if (firstMeaning) {
              partOfSpeech = firstMeaning.partOfSpeech || '';
              definition = firstMeaning.definitions?.[0]?.definition || '';
              example = firstMeaning.definitions?.[0]?.example || '';
            }
          })
          .catch(() => {}),
      );

      // Open Wikipedia / Wikimedia REST Summary for instant visual photo + simple summary
      tasks.push(
        fetch(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanWord)}`,
          { headers: { 'User-Agent': 'HorizonAcademyHub/1.0' } },
        )
          .then((r) => (r.ok ? r.json() : null))
          .then((wiki: { thumbnail?: { source?: string }; originalimage?: { source?: string }; extract?: string } | null) => {
            if (!wiki) return;
            imageUrl = wiki.thumbnail?.source || wiki.originalimage?.source || '';
            if (wiki.extract) {
              wikiExtract = wiki.extract.split('. ').slice(0, 2).join('. ').trim();
            }
          })
          .catch(() => {}),
      );
    }

    // Free MyMemory Translation API (instant reliable fallback even without AI key)
    tasks.push(
      fetch(
        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(rawText)}&langpair=en|${encodeURIComponent(langCode)}`,
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((tr: { responseData?: { translatedText?: string } } | null) => {
          const txt = tr?.responseData?.translatedText?.trim() || '';
          if (txt && !txt.toUpperCase().includes('MYMEMORY WARNING')) {
            translation = txt;
          }
        })
        .catch(() => {}),
    );

    await Promise.all(tasks);

    // 2. Enhance with configured AI (Gemini or OpenAI) for exact, idiomatic, non-literal native equivalents
    if (aiApiKey) {
      const ctxNote =
        contextSentence && contextSentence.toLowerCase() !== rawText.toLowerCase()
          ? ` Context sentence from the book: "${contextSentence}".`
          : '';
      const prompt = isSingleWord
        ? `You are a professional bilingual lexicographer and native ${targetLanguage} translator. For the English word "${cleanWord}"${ctxNote}, give the EXACT, most natural, idiomatic ${targetLanguage} equivalent (NEVER a literal or awkward word-for-word translation). Match the exact sense used in the context if provided. Return ONLY valid JSON (no markdown fences) with keys: "translation" (the single best natural ${targetLanguage} equivalent), "alternatives" (array of 1-2 other natural ${targetLanguage} equivalents if helpful), "simpleExplanation" (1 short, easy plain-English sentence explaining the exact meaning for a student), "example" (1 short natural English example sentence).`
        : `You are a professional native ${targetLanguage} translator and English tutor. Translate the following English sentence/phrase into the most natural, accurate, idiomatic ${targetLanguage} equivalent that a native speaker would actually use. STRICT RULE: NEVER translate word-for-word or literally — capture the exact real meaning, tone, and idioms.${ctxNote} Return ONLY valid JSON (no markdown fences) with keys: "translation" (the natural, idiomatic ${targetLanguage} equivalent), "alternatives" (array of 0-1 alternative natural phrasing in ${targetLanguage}), "simpleExplanation" (1-2 simple plain-English sentences explaining the real meaning or idiom clearly). Text: "${rawText}"`;

      try {
        let rawAi = '';
        if (aiProvider === 'openai') {
          const r = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${aiApiKey}`,
            },
            body: JSON.stringify({
              model: aiModel,
              messages: [{ role: 'user', content: prompt }],
              temperature: 0.2,
            }),
          });
          if (r.ok) {
            const d = (await r.json()) as { choices?: Array<{ message?: { content?: string } }> };
            rawAi = d.choices?.[0]?.message?.content || '';
          }
        } else {
          const r = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(aiModel)}:generateContent?key=${encodeURIComponent(aiApiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
                generationConfig: { temperature: 0.2 },
              }),
            },
          );
          if (r.ok) {
            const d = (await r.json()) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            };
            rawAi = d.candidates?.[0]?.content?.parts?.[0]?.text || '';
          }
        }

        const cleanedJson = rawAi
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/```$/i, '')
          .trim();
        if (cleanedJson.startsWith('{')) {
          const parsed = JSON.parse(cleanedJson) as {
            translation?: string;
            alternatives?: string[];
            simpleExplanation?: string;
            example?: string;
          };
          if (parsed.translation) translation = parsed.translation;
          if (Array.isArray(parsed.alternatives)) {
            alternatives = parsed.alternatives
              .map((a) => String(a || '').trim())
              .filter((a) => a && a !== translation)
              .slice(0, 2);
          }
          if (parsed.simpleExplanation) simpleExplanation = parsed.simpleExplanation;
          if (parsed.example && !example) example = parsed.example;
        }
      } catch {
        // Keep open dictionary + MyMemory results seamlessly
      }
    }

    res.json({
      text: rawText,
      isSingleWord,
      targetLanguage,
      translation: translation || rawText,
      alternatives,
      phonetic,
      partOfSpeech,
      definition: simpleExplanation || definition || wikiExtract || '',
      dictionaryDefinition: definition,
      example,
      audioUrl,
      imageUrl,
    });
  },
);

// ---------------------------------------------------------------------------
// 24-Hour Academy Stories (Instagram / WhatsApp Style)
// ---------------------------------------------------------------------------

communityRouter.get('/stories', requireAuth, (req: Request, res: Response) => {
  const myId = req.user!.id;
  const rows = queryAll<Record<string, unknown>>(
    `SELECT s.*,
            u.name AS author_name,
            u.role AS author_role,
            u.avatar_color AS author_color,
            CASE WHEN COALESCE(u.avatar_stored_name, '') != '' THEN 1 ELSE 0 END AS author_has_avatar,
            (SELECT COUNT(*) FROM story_views sv WHERE sv.story_id = s.id) AS views_count,
            EXISTS(SELECT 1 FROM story_views sv WHERE sv.story_id = s.id AND sv.viewer_id = ?) AS viewed_by_me
     FROM stories s
     JOIN users u ON u.id = s.author_id
     WHERE datetime(s.expires_at) > datetime('now')
     ORDER BY s.created_at ASC, s.id ASC`,
    [myId],
  );

  const stories = rows.map((r) => ({
    ...r,
    author_has_avatar: Boolean(r.author_has_avatar),
    views_count: Number(r.views_count || 0),
    viewed_by_me: Boolean(r.viewed_by_me),
  }));

  res.json({ stories });
});

communityRouter.post(
  '/stories',
  requireAuth,
  (req: Request, res: Response, next) => {
    const ct = String(req.headers['content-type'] || '');
    if (ct.includes('multipart/form-data')) {
      uploadStoryMedia.single('media')(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Story upload failed' });
          return;
        }
        next();
      });
    } else {
      next();
    }
  },
  (req: Request, res: Response) => {
    const caption = String(req.body?.caption ?? '').trim().slice(0, 400);
    const bgColor = String(req.body?.bg_color ?? '#2563EB').trim().slice(0, 60) || '#2563EB';
    const file = req.file;

    if (!caption && !file) {
      res.status(400).json({ error: 'Add a caption, photo, or video to share a story.' });
      return;
    }

    const result = execute(
      `INSERT INTO stories (author_id, caption, bg_color, media_name, media_stored_name, media_mime, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now', '+24 hours'))`,
      [
        req.user!.id,
        caption,
        bgColor,
        file?.originalname || '',
        file?.filename || '',
        file?.mimetype || '',
      ],
    );

    const created = queryOne<Record<string, unknown>>(
      `SELECT s.*, u.name AS author_name, u.role AS author_role, u.avatar_color AS author_color,
              CASE WHEN COALESCE(u.avatar_stored_name, '') != '' THEN 1 ELSE 0 END AS author_has_avatar
       FROM stories s JOIN users u ON u.id = s.author_id
       WHERE s.id = ?`,
      [result.lastInsertRowid],
    );

    res.status(201).json({
      story: created
        ? {
            ...created,
            author_has_avatar: Boolean(created.author_has_avatar),
            views_count: 0,
            viewed_by_me: true,
          }
        : null,
    });
  },
);

communityRouter.get('/stories/:id/media', (req: Request, res: Response) => {
  const header = req.headers.authorization;
  const queryToken = typeof req.query.token === 'string' ? req.query.token : '';
  const rawToken =
    header && header.startsWith('Bearer ') ? header.slice(7).trim() : queryToken.trim();
  const payload = rawToken ? verifyToken(rawToken) : null;
  if (!payload) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const storyId = Number(req.params.id);
  const story = queryOne<{ media_stored_name: string; media_mime: string }>(
    'SELECT media_stored_name, media_mime FROM stories WHERE id = ?',
    [storyId],
  );
  if (!story || !story.media_stored_name) {
    res.status(404).json({ error: 'Story media not found' });
    return;
  }

  const fullPath = path.resolve(STORY_UPLOADS_DIR, path.basename(story.media_stored_name));
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Media file missing' });
    return;
  }

  const stat = fs.statSync(fullPath);
  const mime = story.media_mime || 'application/octet-stream';
  const range = req.headers.range;
  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': mime,
    });
    fs.createReadStream(fullPath, { start, end }).pipe(res);
    return;
  }

  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Length', stat.size);
  res.setHeader('Accept-Ranges', 'bytes');
  fs.createReadStream(fullPath).pipe(res);
});

communityRouter.post('/stories/:id/view', requireAuth, (req: Request, res: Response) => {
  const storyId = Number(req.params.id);
  execute(
    'INSERT OR IGNORE INTO story_views (story_id, viewer_id) VALUES (?, ?)',
    [storyId, req.user!.id],
  );
  const cnt = queryOne<{ c: number }>('SELECT COUNT(*) AS c FROM story_views WHERE story_id = ?', [
    storyId,
  ]);
  res.json({ ok: true, views_count: Number(cnt?.c ?? 0) });
});

communityRouter.delete('/stories/:id', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const storyId = Number(req.params.id);
  const story = queryOne<{ id: number; author_id: number; media_stored_name: string }>(
    'SELECT id, author_id, media_stored_name FROM stories WHERE id = ?',
    [storyId],
  );
  if (!story) {
    res.status(404).json({ error: 'Story not found' });
    return;
  }
  if (story.author_id !== user.id && user.role !== 'admin') {
    res.status(403).json({ error: 'Only the story author or Admin can delete this story' });
    return;
  }
  if (story.media_stored_name) {
    const fullPath = path.resolve(STORY_UPLOADS_DIR, path.basename(story.media_stored_name));
    if (fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch {
        // ignore
      }
    }
  }
  execute('DELETE FROM stories WHERE id = ?', [storyId]);
  res.json({ ok: true, id: storyId });
});

// ---------------------------------------------------------------------------
// Live Video Streaming (Go Live + WebRTC Signaling + Live Chat + Hearts)
// ---------------------------------------------------------------------------

communityRouter.get('/live', requireAuth, (_req: Request, res: Response) => {
  const rows = queryAll<Record<string, unknown>>(
    `SELECT ls.*,
            u.name AS host_name,
            u.role AS host_role,
            u.avatar_color AS host_color,
            CASE WHEN COALESCE(u.avatar_stored_name, '') != '' THEN 1 ELSE 0 END AS host_has_avatar,
            (SELECT COUNT(DISTINCT from_user_id)
             FROM live_signals sig
             WHERE sig.stream_id = ls.id
               AND sig.signal_type = 'join'
               AND datetime(sig.created_at) >= datetime('now', '-2 hours')) AS viewers_count
     FROM live_streams ls
     JOIN users u ON u.id = ls.host_id
     WHERE ls.status = 'live'
     ORDER BY ls.started_at DESC, ls.id DESC`,
  );
  res.json({
    streams: rows.map((r) => ({
      ...r,
      host_has_avatar: Boolean(r.host_has_avatar),
      viewers_count: Number(r.viewers_count || 0),
      likes_count: Number(r.likes_count || 0),
    })),
  });
});

communityRouter.post('/live', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const title = String(req.body?.title ?? '').trim().slice(0, 120) || `${user.name} is Live!`;

  // End any previous active stream by this host
  execute(
    "UPDATE live_streams SET status = 'ended', ended_at = datetime('now') WHERE host_id = ? AND status = 'live'",
    [user.id],
  );

  const result = execute(
    "INSERT INTO live_streams (host_id, title, status) VALUES (?, ?, 'live')",
    [user.id, title],
  );

  const created = queryOne<Record<string, unknown>>(
    `SELECT ls.*, u.name AS host_name, u.role AS host_role, u.avatar_color AS host_color,
            CASE WHEN COALESCE(u.avatar_stored_name, '') != '' THEN 1 ELSE 0 END AS host_has_avatar
     FROM live_streams ls JOIN users u ON u.id = ls.host_id
     WHERE ls.id = ?`,
    [result.lastInsertRowid],
  );

  res.status(201).json({
    stream: created
      ? {
          ...created,
          host_has_avatar: Boolean(created.host_has_avatar),
          viewers_count: 0,
          likes_count: 0,
        }
      : null,
  });
});

communityRouter.post('/live/:id/end', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const streamId = Number(req.params.id);
  const stream = queryOne<{ id: number; host_id: number }>(
    'SELECT id, host_id FROM live_streams WHERE id = ?',
    [streamId],
  );
  if (!stream) {
    res.status(404).json({ error: 'Live stream not found' });
    return;
  }
  if (stream.host_id !== user.id && user.role !== 'admin') {
    res.status(403).json({ error: 'Only the host or Admin can end this live stream' });
    return;
  }
  execute(
    "UPDATE live_streams SET status = 'ended', ended_at = datetime('now') WHERE id = ?",
    [streamId],
  );
  res.json({ ok: true, id: streamId });
});

communityRouter.get('/live/:id', requireAuth, (req: Request, res: Response) => {
  const streamId = Number(req.params.id);
  const stream = queryOne<Record<string, unknown>>(
    `SELECT ls.*, u.name AS host_name, u.role AS host_role, u.avatar_color AS host_color,
            CASE WHEN COALESCE(u.avatar_stored_name, '') != '' THEN 1 ELSE 0 END AS host_has_avatar,
            (SELECT COUNT(DISTINCT from_user_id)
             FROM live_signals sig
             WHERE sig.stream_id = ls.id AND sig.signal_type = 'join') AS viewers_count
     FROM live_streams ls JOIN users u ON u.id = ls.host_id
     WHERE ls.id = ?`,
    [streamId],
  );
  if (!stream) {
    res.status(404).json({ error: 'Live stream not found' });
    return;
  }

  const comments = queryAll(
    `SELECT lc.*, u.name AS author_name, u.role AS author_role, u.avatar_color AS author_color
     FROM live_comments lc
     JOIN users u ON u.id = lc.author_id
     WHERE lc.stream_id = ?
     ORDER BY lc.id DESC
     LIMIT 60`,
    [streamId],
  ).reverse();

  res.json({
    stream: {
      ...stream,
      host_has_avatar: Boolean(stream.host_has_avatar),
      viewers_count: Number(stream.viewers_count || 0),
      likes_count: Number(stream.likes_count || 0),
    },
    comments,
  });
});

communityRouter.post('/live/:id/comments', requireAuth, (req: Request, res: Response) => {
  const streamId = Number(req.params.id);
  const body = String(req.body?.body ?? '').trim().slice(0, 300);
  if (!body) {
    res.status(400).json({ error: 'Comment text is required' });
    return;
  }
  const result = execute(
    'INSERT INTO live_comments (stream_id, author_id, body) VALUES (?, ?, ?)',
    [streamId, req.user!.id, body],
  );
  const created = queryOne(
    `SELECT lc.*, u.name AS author_name, u.role AS author_role, u.avatar_color AS author_color
     FROM live_comments lc JOIN users u ON u.id = lc.author_id
     WHERE lc.id = ?`,
    [result.lastInsertRowid],
  );
  res.status(201).json({ comment: created });
});

communityRouter.post('/live/:id/like', requireAuth, (req: Request, res: Response) => {
  const streamId = Number(req.params.id);
  execute('UPDATE live_streams SET likes_count = likes_count + 1 WHERE id = ?', [streamId]);
  const row = queryOne<{ likes_count: number }>(
    'SELECT likes_count FROM live_streams WHERE id = ?',
    [streamId],
  );
  res.json({ ok: true, likes_count: Number(row?.likes_count ?? 0) });
});

communityRouter.post('/live/:id/signal', requireAuth, (req: Request, res: Response) => {
  const streamId = Number(req.params.id);
  const toUserId = Number(req.body?.to_user_id ?? 0);
  const signalType = String(req.body?.signal_type ?? '').trim();
  const payload =
    typeof req.body?.payload === 'string'
      ? req.body.payload
      : JSON.stringify(req.body?.payload ?? {});

  if (!['join', 'offer', 'answer', 'ice', 'leave'].includes(signalType)) {
    res.status(400).json({ error: 'Invalid signal_type' });
    return;
  }

  const result = execute(
    'INSERT INTO live_signals (stream_id, from_user_id, to_user_id, signal_type, payload) VALUES (?, ?, ?, ?, ?)',
    [streamId, req.user!.id, toUserId, signalType, payload],
  );
  res.status(201).json({ ok: true, id: result.lastInsertRowid });
});

communityRouter.get('/live/:id/signals', requireAuth, (req: Request, res: Response) => {
  const streamId = Number(req.params.id);
  const afterId = Number(req.query.afterId ?? 0);
  const myId = req.user!.id;

  const signals = queryAll<Record<string, unknown>>(
    `SELECT * FROM live_signals
     WHERE stream_id = ?
       AND id > ?
       AND from_user_id != ?
       AND (to_user_id = ? OR to_user_id = 0)
     ORDER BY id ASC
     LIMIT 80`,
    [streamId, afterId, myId, myId],
  );

  res.json({
    signals: signals.map((s) => ({
      ...s,
      payload: (() => {
        try {
          return JSON.parse(String(s.payload || '{}'));
        } catch {
          return {};
        }
      })(),
    })),
  });
});

// ---------------------------------------------------------------------------
// Virtual Classroom Meetings (Zoom / VooV / Google Meet Style + Live Board)
// ---------------------------------------------------------------------------

communityRouter.get('/meetings', requireAuth, (_req: Request, res: Response) => {
  const rows = queryAll<Record<string, unknown>>(
    `SELECT m.id, m.code, m.title, m.class_id, m.host_id, m.status, m.board_active,
            m.scheduled_date, m.scheduled_time, m.is_recurring, m.created_at,
            u.name AS host_name, u.role AS host_role, u.avatar_color AS host_color,
            c.title AS class_title,
            (SELECT COUNT(*) FROM meeting_participants mp
             WHERE mp.meeting_id = m.id AND datetime(mp.last_seen) >= datetime('now', '-45 seconds')) AS participant_count
     FROM meetings m
     JOIN users u ON u.id = m.host_id
     LEFT JOIN classes c ON c.id = m.class_id
     WHERE m.status IN ('active', 'scheduled') OR COALESCE(m.is_recurring, 0) = 1
     ORDER BY CASE m.status WHEN 'active' THEN 1 WHEN 'scheduled' THEN 2 ELSE 3 END, m.created_at DESC, m.id DESC`,
  );
  res.json({
    meetings: rows.map((r) => ({
      ...r,
      board_active: Boolean(Number(r.board_active)),
      is_recurring: Boolean(Number(r.is_recurring)),
      participant_count: Number(r.participant_count || 0),
    })),
  });
});

communityRouter.post('/meetings', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const title = String(req.body?.title ?? '').trim().slice(0, 120) || `${user.name}'s Live Class`;
  const classId = req.body?.class_id ? Number(req.body.class_id) : null;
  const scheduledDate = String(req.body?.scheduled_date ?? '').trim().slice(0, 40);
  const scheduledTime = String(req.body?.scheduled_time ?? '').trim().slice(0, 40);
  const isRecurring = req.body?.is_recurring === false ? 0 : 1;
  const startNow = req.body?.start_now !== false;
  const status = startNow ? 'active' : 'scheduled';
  const code = `CLS-${Math.floor(1000 + Math.random() * 9000)}`;

  const result = execute(
    `INSERT INTO meetings (code, title, class_id, host_id, status, scheduled_date, scheduled_time, is_recurring)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [code, title, classId, user.id, status, scheduledDate, scheduledTime, isRecurring],
  );
  const meetingId = Number(result.lastInsertRowid);
  if (startNow) {
    execute(
      "INSERT OR REPLACE INTO meeting_participants (meeting_id, user_id, hand_raised, last_seen) VALUES (?, ?, 0, datetime('now'))",
      [meetingId, user.id],
    );
  }

  const created = queryOne<Record<string, unknown>>(
    `SELECT m.*, u.name AS host_name, u.role AS host_role, u.avatar_color AS host_color,
            c.title AS class_title
     FROM meetings m
     JOIN users u ON u.id = m.host_id
     LEFT JOIN classes c ON c.id = m.class_id
     WHERE m.id = ?`,
    [meetingId],
  );
  res.status(201).json({
    meeting: created
      ? {
          ...created,
          board_active: Boolean(Number(created.board_active)),
          is_recurring: Boolean(Number(created.is_recurring)),
          participant_count: startNow ? 1 : 0,
        }
      : null,
  });
});

communityRouter.post('/meetings/:id/start', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const meetingId = Number(req.params.id);
  const m = queryOne<Record<string, unknown>>(
    `SELECT m.*, u.name AS host_name, u.role AS host_role, u.avatar_color AS host_color,
            c.title AS class_title
     FROM meetings m
     JOIN users u ON u.id = m.host_id
     LEFT JOIN classes c ON c.id = m.class_id
     WHERE m.id = ?`,
    [meetingId],
  );
  if (!m) {
    res.status(404).json({ error: 'Meeting not found' });
    return;
  }
  if (Number(m.host_id) !== user.id && user.role !== 'admin') {
    res.status(403).json({ error: 'Only Admin or the host teacher can start this scheduled meeting first.' });
    return;
  }

  execute("UPDATE meetings SET status = 'active', ended_at = NULL WHERE id = ?", [meetingId]);
  execute(
    "INSERT OR REPLACE INTO meeting_participants (meeting_id, user_id, hand_raised, last_seen) VALUES (?, ?, 0, datetime('now'))",
    [meetingId, user.id],
  );
  res.json({
    meeting: {
      ...m,
      status: 'active',
      board_active: Boolean(Number(m.board_active)),
      is_recurring: Boolean(Number(m.is_recurring)),
      participant_count: 1,
    },
  });
});

communityRouter.post('/meetings/join-by-code', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const code = String(req.body?.code ?? '').trim().toUpperCase();
  const meeting = queryOne<Record<string, unknown>>(
    `SELECT m.*, u.name AS host_name, u.role AS host_role, u.avatar_color AS host_color,
            c.title AS class_title
     FROM meetings m
     JOIN users u ON u.id = m.host_id
     LEFT JOIN classes c ON c.id = m.class_id
     WHERE upper(m.code) = ?`,
    [code],
  );
  if (!meeting) {
    res.status(404).json({ error: `No meeting found with code "${code}"` });
    return;
  }
  const canStart = user.role === 'admin' || Number(meeting.host_id) === user.id;
  if (meeting.status !== 'active') {
    if (canStart) {
      execute("UPDATE meetings SET status = 'active', ended_at = NULL WHERE id = ?", [
        Number(meeting.id),
      ]);
      meeting.status = 'active';
    } else {
      res.status(403).json({
        error: 'Waiting for host: Admin or the teacher needs to start this scheduled meeting link first.',
      });
      return;
    }
  }
  execute(
    "INSERT OR REPLACE INTO meeting_participants (meeting_id, user_id, hand_raised, last_seen) VALUES (?, ?, 0, datetime('now'))",
    [Number(meeting.id), user.id],
  );
  res.json({
    meeting: {
      ...meeting,
      board_active: Boolean(Number(meeting.board_active)),
      is_recurring: Boolean(Number(meeting.is_recurring)),
    },
  });
});

communityRouter.get('/meetings/:id', requireAuth, (req: Request, res: Response) => {
  const meetingId = Number(req.params.id);
  const myId = req.user!.id;

  // Heartbeat current user presence
  execute(
    `INSERT INTO meeting_participants (meeting_id, user_id, last_seen)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(meeting_id, user_id) DO UPDATE SET last_seen = datetime('now')`,
    [meetingId, myId],
  );

  const meeting = queryOne<Record<string, unknown>>(
    `SELECT m.*, u.name AS host_name, u.role AS host_role, u.avatar_color AS host_color,
            c.title AS class_title
     FROM meetings m
     JOIN users u ON u.id = m.host_id
     LEFT JOIN classes c ON c.id = m.class_id
     WHERE m.id = ?`,
    [meetingId],
  );
  if (!meeting) {
    res.status(404).json({ error: 'Meeting not found' });
    return;
  }

  const participants = queryAll<Record<string, unknown>>(
    `SELECT mp.user_id, mp.hand_raised, mp.is_muted, mp.last_seen,
            u.name, u.role, u.avatar_color,
            CASE WHEN COALESCE(u.avatar_stored_name, '') != '' THEN 1 ELSE 0 END AS has_avatar
     FROM meeting_participants mp
     JOIN users u ON u.id = mp.user_id
     WHERE mp.meeting_id = ? AND datetime(mp.last_seen) >= datetime('now', '-45 seconds')
     ORDER BY mp.hand_raised DESC, u.name ASC`,
    [meetingId],
  ).map((p) => ({
    ...p,
    hand_raised: Boolean(Number(p.hand_raised)),
    is_muted: Boolean(Number(p.is_muted)),
    has_avatar: Boolean(p.has_avatar),
  }));

  const chat = queryAll(
    `SELECT mc.*, u.name AS author_name, u.role AS author_role
     FROM meeting_chat mc JOIN users u ON u.id = mc.author_id
     WHERE mc.meeting_id = ?
     ORDER BY mc.id DESC
     LIMIT 80`,
    [meetingId],
  ).reverse();

  let activePoll = null;
  if (meeting.active_poll_json) {
    try {
      activePoll = JSON.parse(String(meeting.active_poll_json));
    } catch {
      activePoll = null;
    }
  }

  res.json({
    meeting: {
      ...meeting,
      board_active: Boolean(Number(meeting.board_active)),
      active_poll: activePoll,
    },
    participants,
    chat,
  });
});

communityRouter.post('/meetings/:id/hand', requireAuth, (req: Request, res: Response) => {
  const meetingId = Number(req.params.id);
  const raised = req.body?.raised ? 1 : 0;
  execute(
    `INSERT INTO meeting_participants (meeting_id, user_id, hand_raised, last_seen)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(meeting_id, user_id) DO UPDATE SET hand_raised = ?, last_seen = datetime('now')`,
    [meetingId, req.user!.id, raised, raised],
  );
  res.json({ ok: true, hand_raised: Boolean(raised) });
});

communityRouter.post('/meetings/:id/board', requireAuth, (req: Request, res: Response) => {
  const meetingId = Number(req.params.id);
  const boardActive = req.body?.board_active ? 1 : 0;
  const snapshot = typeof req.body?.board_snapshot === 'string' ? req.body.board_snapshot : null;

  if (snapshot !== null) {
    execute(
      'UPDATE meetings SET board_active = ?, board_snapshot = ? WHERE id = ?',
      [boardActive, snapshot, meetingId],
    );
  } else {
    execute('UPDATE meetings SET board_active = ? WHERE id = ?', [boardActive, meetingId]);
  }
  res.json({ ok: true });
});

communityRouter.post('/meetings/:id/timer', requireAuth, (req: Request, res: Response) => {
  const meetingId = Number(req.params.id);
  const seconds = Number(req.body?.seconds ?? 0);
  if (seconds <= 0) {
    execute('UPDATE meetings SET timer_ends_at = NULL WHERE id = ?', [meetingId]);
    res.json({ ok: true, timer_ends_at: null });
    return;
  }
  const endsAt = new Date(Date.now() + seconds * 1000).toISOString();
  execute('UPDATE meetings SET timer_ends_at = ? WHERE id = ?', [endsAt, meetingId]);
  res.json({ ok: true, timer_ends_at: endsAt });
});

communityRouter.post('/meetings/:id/poll', requireAuth, (req: Request, res: Response) => {
  const meetingId = Number(req.params.id);
  const action = String(req.body?.action ?? 'create');

  if (action === 'clear') {
    execute("UPDATE meetings SET active_poll_json = '' WHERE id = ?", [meetingId]);
    res.json({ ok: true, poll: null });
    return;
  }

  if (action === 'vote') {
    const optionIndex = Number(req.body?.optionIndex);
    const row = queryOne<{ active_poll_json: string }>(
      'SELECT active_poll_json FROM meetings WHERE id = ?',
      [meetingId],
    );
    if (!row?.active_poll_json) {
      res.status(404).json({ error: 'No active poll' });
      return;
    }
    const poll = JSON.parse(row.active_poll_json) as {
      question: string;
      options: string[];
      votes: Record<string, number>;
    };
    poll.votes = poll.votes || {};
    poll.votes[String(req.user!.id)] = optionIndex;
    execute('UPDATE meetings SET active_poll_json = ? WHERE id = ?', [
      JSON.stringify(poll),
      meetingId,
    ]);
    res.json({ ok: true, poll });
    return;
  }

  const question = String(req.body?.question ?? '').trim().slice(0, 200);
  const options: string[] = Array.isArray(req.body?.options)
    ? req.body.options.map((o: unknown) => String(o || '').trim()).filter(Boolean).slice(0, 6)
    : ['A', 'B', 'C', 'D'];
  if (!question || options.length < 2) {
    res.status(400).json({ error: 'Poll question and at least 2 options are required' });
    return;
  }
  const poll = { question, options, votes: {} as Record<string, number> };
  execute('UPDATE meetings SET active_poll_json = ? WHERE id = ?', [
    JSON.stringify(poll),
    meetingId,
  ]);
  res.status(201).json({ ok: true, poll });
});

communityRouter.post('/meetings/:id/chat', requireAuth, (req: Request, res: Response) => {
  const meetingId = Number(req.params.id);
  const body = String(req.body?.body ?? '').trim().slice(0, 500);
  if (!body) {
    res.status(400).json({ error: 'Message body required' });
    return;
  }
  const result = execute(
    'INSERT INTO meeting_chat (meeting_id, author_id, body) VALUES (?, ?, ?)',
    [meetingId, req.user!.id, body],
  );
  const created = queryOne(
    'SELECT mc.*, u.name AS author_name, u.role AS author_role FROM meeting_chat mc JOIN users u ON u.id = mc.author_id WHERE mc.id = ?',
    [result.lastInsertRowid],
  );
  res.status(201).json({ message: created });
});

communityRouter.post('/meetings/:id/signal', requireAuth, (req: Request, res: Response) => {
  const meetingId = Number(req.params.id);
  const toUserId = Number(req.body?.to_user_id ?? 0);
  const signalType = String(req.body?.signal_type ?? '').trim();
  const payload =
    typeof req.body?.payload === 'string'
      ? req.body.payload
      : JSON.stringify(req.body?.payload ?? {});
  if (!['join', 'offer', 'answer', 'ice', 'leave'].includes(signalType)) {
    res.status(400).json({ error: 'Invalid signal_type' });
    return;
  }
  const result = execute(
    'INSERT INTO meeting_signals (meeting_id, from_user_id, to_user_id, signal_type, payload) VALUES (?, ?, ?, ?, ?)',
    [meetingId, req.user!.id, toUserId, signalType, payload],
  );
  res.status(201).json({ ok: true, id: result.lastInsertRowid });
});

communityRouter.get('/meetings/:id/signals', requireAuth, (req: Request, res: Response) => {
  const meetingId = Number(req.params.id);
  const afterId = Number(req.query.afterId ?? 0);
  const myId = req.user!.id;
  const rows = queryAll<Record<string, unknown>>(
    `SELECT * FROM meeting_signals
     WHERE meeting_id = ? AND id > ? AND from_user_id != ? AND (to_user_id = ? OR to_user_id = 0)
     ORDER BY id ASC LIMIT 100`,
    [meetingId, afterId, myId, myId],
  );
  res.json({
    signals: rows.map((s) => ({
      ...s,
      payload: (() => {
        try {
          return JSON.parse(String(s.payload || '{}'));
        } catch {
          return {};
        }
      })(),
    })),
  });
});

communityRouter.post('/meetings/:id/leave', requireAuth, (req: Request, res: Response) => {
  const meetingId = Number(req.params.id);
  execute('DELETE FROM meeting_participants WHERE meeting_id = ? AND user_id = ?', [
    meetingId,
    req.user!.id,
  ]);
  res.json({ ok: true });
});

communityRouter.post('/meetings/:id/end', requireAuth, (req: Request, res: Response) => {
  const meetingId = Number(req.params.id);
  const m = queryOne<{ id: number; host_id: number }>('SELECT id, host_id FROM meetings WHERE id = ?', [
    meetingId,
  ]);
  if (!m) {
    res.status(404).json({ error: 'Meeting not found' });
    return;
  }
  if (m.host_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Only the host or Admin can end this meeting' });
    return;
  }
  execute("UPDATE meetings SET status = 'ended', ended_at = datetime('now') WHERE id = ?", [
    meetingId,
  ]);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// WebRTC STUN / TURN Network Configuration (4G/5G & Strict Wi-Fi Reliability)
// ---------------------------------------------------------------------------

communityRouter.get('/rtc-config', requireAuth, (_req: Request, res: Response) => {
  const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];

  const turnUrlsRaw = (getSetting('turn_urls') || process.env.TURN_URLS || '').trim();
  const turnUsername = (getSetting('turn_username') || process.env.TURN_USERNAME || '').trim();
  const turnCredential = (getSetting('turn_credential') || process.env.TURN_CREDENTIAL || '').trim();

  if (turnUrlsRaw) {
    const urls = turnUrlsRaw
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      iceServers.push({
        urls: urls.length === 1 ? urls[0] : urls,
        ...(turnUsername ? { username: turnUsername } : {}),
        ...(turnCredential ? { credential: turnCredential } : {}),
      });
    }
  }

  res.json({
    iceServers,
    turnConfigured: Boolean(turnUrlsRaw),
  });
});

communityRouter.get(
  '/admin/rtc-settings',
  requireAuth,
  requireRole('admin'),
  (_req: Request, res: Response) => {
    const turnUrls = (getSetting('turn_urls') || process.env.TURN_URLS || '').trim();
    const turnUsername = (getSetting('turn_username') || process.env.TURN_USERNAME || '').trim();
    const hasCredential = Boolean((getSetting('turn_credential') || process.env.TURN_CREDENTIAL || '').trim());
    res.json({
      turnUrls,
      turnUsername,
      hasCredential,
    });
  },
);

communityRouter.put(
  '/admin/rtc-settings',
  requireAuth,
  requireRole('admin'),
  (req: Request, res: Response) => {
    const turnUrls = String(req.body?.turnUrls ?? '').trim();
    const turnUsername = String(req.body?.turnUsername ?? '').trim();
    const turnCredential = String(req.body?.turnCredential ?? '').trim();

    const saveSetting = (k: string, v: string) => {
      execute(
        'INSERT INTO academy_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        [k, v],
      );
    };

    saveSetting('turn_urls', turnUrls);
    saveSetting('turn_username', turnUsername);
    if (turnCredential) {
      saveSetting('turn_credential', turnCredential);
    }

    res.json({
      ok: true,
      turnConfigured: Boolean(turnUrls),
    });
  },
);

communityRouter.get(
  '/admin/audit-logs',
  requireAuth,
  requireRole('admin'),
  (_req: Request, res: Response) => {
    const logs = queryAll(
      `SELECT al.*, u.name AS user_name, u.email AS user_email
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.user_id
       ORDER BY al.id DESC
       LIMIT 100`,
    );
    res.json({ logs });
  },
);
