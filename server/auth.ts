import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ADMIN_FILE = path.resolve(process.cwd(), 'data', 'admin.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface StoredAdmin {
  salt: string;
  hash: string;
  createdAt: number;
}

// Active in-memory admin tokens -> expiry timestamp
const activeSessions = new Map<string, number>();
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function readStoredAdmin(): StoredAdmin | null {
  try {
    if (!fs.existsSync(ADMIN_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(ADMIN_FILE, 'utf8'));
    if (raw && typeof raw.salt === 'string' && typeof raw.hash === 'string') {
      return raw as StoredAdmin;
    }
    return null;
  } catch {
    return null;
  }
}

function hashPasscode(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString('hex');
}

export function getAdminAuthStatus(): { mode: 'env' | 'claimed' | 'unclaimed' } {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return { mode: 'env' };
  }
  const stored = readStoredAdmin();
  return { mode: stored ? 'claimed' : 'unclaimed' };
}

export function claimInitialAdminPasscode(passcode: string): { ok: boolean; error?: string; token?: string } {
  const status = getAdminAuthStatus();
  if (status.mode !== 'unclaimed') {
    return { ok: false, error: 'تم إعداد رمز الإدارة مسبقاً.' };
  }
  const clean = passcode.trim();
  if (clean.length < 6) {
    return { ok: false, error: 'يجب أن يتكون رمز الإدارة من 6 أحرف أو أرقام على الأقل.' };
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPasscode(clean, salt);
  fs.mkdirSync(path.dirname(ADMIN_FILE), { recursive: true });
  fs.writeFileSync(
    ADMIN_FILE,
    JSON.stringify({ salt, hash, createdAt: Date.now() }, null, 2),
    { encoding: 'utf8', flag: 'wx' },
  );
  return { ok: true, token: issueAdminToken() };
}

export function verifyAdminPasscode(passcode: string): boolean {
  const clean = passcode.trim();
  if (!clean) return false;

  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    const a = Buffer.from(clean, 'utf8');
    const b = Buffer.from(envPass, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  const stored = readStoredAdmin();
  if (!stored) return false;
  const computed = Buffer.from(hashPasscode(clean, stored.salt), 'hex');
  const expected = Buffer.from(stored.hash, 'hex');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

export function issueAdminToken(): string {
  const raw = crypto.randomBytes(24).toString('hex');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(raw).digest('hex');
  const token = `${raw}.${sig}`;
  activeSessions.set(token, Date.now() + SESSION_TTL_MS);
  return token;
}

export function verifyAdminToken(authHeader: string | undefined): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  const exp = activeSessions.get(token);
  if (!exp) return false;
  if (Date.now() > exp) {
    activeSessions.delete(token);
    return false;
  }
  return true;
}
