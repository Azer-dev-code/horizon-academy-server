import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { execute, getSetting, queryOne } from './db.js';

export type VerificationChannel = 'email' | 'phone';

export function normalizeDestination(
  channel: VerificationChannel,
  raw: string,
): string {
  const trimmed = raw.trim();
  if (channel === 'email') {
    return trimmed.toLowerCase();
  }
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/[^\d]/g, '');
  return hasPlus ? `+${digits}` : digits;
}

export function isValidDestination(
  channel: VerificationChannel,
  normalized: string,
): boolean {
  if (channel === 'email') {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
  }
  const digitCount = normalized.replace(/[^\d]/g, '').length;
  return digitCount >= 7 && digitCount <= 15;
}

export function isChannelConfigured(channel: VerificationChannel): boolean {
  if (channel === 'email') {
    const host = process.env.SMTP_HOST || getSetting('smtp_host', '');
    const user = process.env.SMTP_USER || getSetting('smtp_user', '');
    const pass = process.env.SMTP_PASS || getSetting('smtp_pass', '');
    return Boolean(host && user && pass);
  }
  const sid = process.env.TWILIO_ACCOUNT_SID || getSetting('twilio_account_sid', '');
  const token = process.env.TWILIO_AUTH_TOKEN || getSetting('twilio_auth_token', '');
  const from = process.env.TWILIO_FROM || getSetting('twilio_from', '');
  return Boolean(sid && token && from);
}

function hashCode(
  channel: VerificationChannel,
  destination: string,
  code: string,
): string {
  return crypto
    .createHash('sha256')
    .update(`${channel}:${destination}:${code}`)
    .digest('hex');
}

async function sendViaSmtp(to: string, code: string, academyName: string): Promise<boolean> {
  const host = process.env.SMTP_HOST || getSetting('smtp_host', '');
  const port = Number(process.env.SMTP_PORT || getSetting('smtp_port', '587'));
  const user = process.env.SMTP_USER || getSetting('smtp_user', '');
  const rawPass = process.env.SMTP_PASS || getSetting('smtp_pass', '');
  const pass = host.toLowerCase().includes('gmail.com')
    ? rawPass.replace(/\s+/g, '')
    : rawPass;
  const from =
    process.env.SMTP_FROM || getSetting('smtp_from', '') || user;

  if (!host || !user || !pass || !from) return false;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from: `"${academyName}" <${from}>`,
    to,
    subject: `${academyName} Verification Code: ${code}`,
    text: `Your ${academyName} verification code is ${code}. It expires in 10 minutes.`,
    html: `<p>Your <strong>${academyName}</strong> verification code is:</p><h2 style="letter-spacing:4px;">${code}</h2><p>This code expires in 10 minutes.</p>`,
  });
  return true;
}

async function sendViaTwilio(to: string, code: string, academyName: string): Promise<boolean> {
  const sid = process.env.TWILIO_ACCOUNT_SID || getSetting('twilio_account_sid', '');
  const token = process.env.TWILIO_AUTH_TOKEN || getSetting('twilio_auth_token', '');
  const from = process.env.TWILIO_FROM || getSetting('twilio_from', '');

  if (!sid || !token || !from) return false;

  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const body = new URLSearchParams({
    To: to,
    From: from,
    Body: `${academyName} verification code: ${code} (expires in 10 min)`,
  });

  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    },
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`SMS provider error (${res.status}): ${errText}`);
  }
  return true;
}

export async function issueVerificationCode(
  channel: VerificationChannel,
  rawDestination: string,
): Promise<{
  destination: string;
  deliveryMode: 'email' | 'sms' | 'local_preview';
  previewCode?: string;
  expiresInMinutes: number;
}> {
  const destination = normalizeDestination(channel, rawDestination);
  if (!isValidDestination(channel, destination)) {
    throw new Error(
      channel === 'email'
        ? 'Please enter a valid email address'
        : 'Please enter a valid phone number (at least 7 digits)',
    );
  }

  const strictReal = getSetting('strict_real_verification', 'false') === 'true';
  if (strictReal && !isChannelConfigured(channel)) {
    throw new Error(
      channel === 'phone'
        ? 'SMS verification is not configured yet. Please verify using Email Code.'
        : 'Email verification is not configured yet. Ask your academy admin to configure SMTP.',
    );
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashCode(channel, destination, code);
  const academyName = getSetting('academy_name', 'Horizon Scholars Academy');

  // Invalidate previous active codes for this destination
  execute(
    `UPDATE verification_codes
     SET consumed_at = datetime('now')
     WHERE channel = ? AND destination = ? AND consumed_at IS NULL`,
    [channel, destination],
  );

  execute(
    `INSERT INTO verification_codes (channel, destination, code_hash, expires_at)
     VALUES (?, ?, ?, datetime('now', '+10 minutes'))`,
    [channel, destination, codeHash],
  );

  if (channel === 'email') {
    const sent = await sendViaSmtp(destination, code, academyName);
    if (sent) {
      return { destination, deliveryMode: 'email', expiresInMinutes: 10 };
    }
  } else {
    const sent = await sendViaTwilio(destination, code, academyName);
    if (sent) {
      return { destination, deliveryMode: 'sms', expiresInMinutes: 10 };
    }
  }

  console.log(
    `[OTP Local Preview] ${channel.toUpperCase()} -> ${destination} | Code: ${code}`,
  );
  return {
    destination,
    deliveryMode: 'local_preview',
    previewCode: code,
    expiresInMinutes: 10,
  };
}

export function verifyAndConsumeCode(
  channel: VerificationChannel,
  rawDestination: string,
  rawCode: string,
): { ok: true; destination: string } | { ok: false; error: string } {
  const destination = normalizeDestination(channel, rawDestination);
  const code = rawCode.trim();
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, error: 'Enter the 6-digit verification code' };
  }

  const row = queryOne<{
    id: number;
    code_hash: string;
    attempts: number;
    expires_at: string;
  }>(
    `SELECT id, code_hash, attempts, expires_at
     FROM verification_codes
     WHERE channel = ? AND destination = ? AND consumed_at IS NULL
     ORDER BY id DESC
     LIMIT 1`,
    [channel, destination],
  );

  if (!row) {
    return {
      ok: false,
      error: 'No active verification code found. Please request a new code.',
    };
  }

  const notExpired = queryOne<{ valid: number }>(
    "SELECT CASE WHEN ? > datetime('now') THEN 1 ELSE 0 END AS valid",
    [row.expires_at],
  );
  if (!notExpired?.valid) {
    return {
      ok: false,
      error: 'Verification code has expired. Please request a new code.',
    };
  }

  if (Number(row.attempts) >= 5) {
    return {
      ok: false,
      error: 'Too many incorrect attempts. Please request a new code.',
    };
  }

  const actualHash = hashCode(channel, destination, code);
  const actualBuf = Buffer.from(actualHash, 'hex');
  const expectedBuf = Buffer.from(row.code_hash, 'hex');
  if (
    actualBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(actualBuf, expectedBuf)
  ) {
    execute('UPDATE verification_codes SET attempts = attempts + 1 WHERE id = ?', [
      Number(row.id),
    ]);
    return { ok: false, error: 'Incorrect verification code' };
  }

  execute(
    "UPDATE verification_codes SET consumed_at = datetime('now') WHERE id = ?",
    [Number(row.id)],
  );
  return { ok: true, destination };
}
