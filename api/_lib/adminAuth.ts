import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

// Exclusive authorized administrator identity (locked across backend, frontend & Firestore rules)
export const AUTHORIZED_ADMIN_EMAIL = 'juniormanhate2@gmail.com';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

interface StoredAdminCredential {
  email: string;
  salt: string;
  hash: string;
  updatedAt: string;
  tokenInvalidBefore?: number;
}

export interface AdminTokenPayload {
  sub: string;
  email: string;
  role: 'admin';
  jti: string;
  iat: number;
  exp: number;
}

interface RateLimitEntry {
  failures: number;
  lockedUntil: number;
}

export interface AdminAuthOptions {
  dataDir?: string;
  initialPasscodeOverride?: string;
}

function hashPasswordWithSalt(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPasswordTimingSafe(password: string, saltHex: string, expectedHashHex: string): boolean {
  try {
    const derivedBuf = crypto.scryptSync(password, saltHex, 64);
    const expectedBuf = Buffer.from(expectedHashHex, 'hex');
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

function verifyEnvPasscodeTimingSafe(candidate: string, configuredPasscode: string): boolean {
  const salt = crypto.randomBytes(16).toString('hex');
  const a = crypto.scryptSync(candidate, salt, 32);
  const b = crypto.scryptSync(configuredPasscode, salt, 32);
  return crypto.timingSafeEqual(a, b);
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.end(JSON.stringify(body));
}

async function readJsonBody(
  req: IncomingMessage & { body?: unknown }
): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  const maxBytes = 256 * 1024;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > maxBytes) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function createAdminApiHandler(options: AdminAuthOptions = {}) {
  const defaultDir = process.env.VERCEL
    ? path.join(os.tmpdir(), 'examemaster-data')
    : path.join(process.cwd(), '.data');
  const dataDir = options.dataDir || defaultDir;
  const adminAuthPath = path.join(dataDir, 'admin-auth.json');

  const getInitialEnvPasscode = (): string => {
    if (options.initialPasscodeOverride !== undefined) {
      return options.initialPasscodeOverride.trim();
    }
    return (process.env.ADMIN_INITIAL_PASSCODE || '').trim();
  };

  const ensureDataDir = () => {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    }
  };

  const getSessionSecret = (): string => {
    const envSecret = (process.env.ADMIN_SESSION_SECRET || '').trim();
    if (envSecret.length >= 16) return envSecret;
    return crypto.randomBytes(32).toString('hex');
  };

  const sessionSecret = getSessionSecret();
  const revokedTokenIds = new Set<string>();
  let memTokenInvalidBefore = 0;
  const rateLimits = new Map<string, RateLimitEntry>();

  const readStoredAdminCredential = (): StoredAdminCredential | null => {
    try {
      if (!fs.existsSync(adminAuthPath)) return null;
      const raw = fs.readFileSync(adminAuthPath, 'utf8');
      const parsed = JSON.parse(raw) as StoredAdminCredential;
      if (
        parsed &&
        typeof parsed.email === 'string' &&
        typeof parsed.salt === 'string' &&
        typeof parsed.hash === 'string'
      ) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  };

  const getTokenInvalidBefore = (): number => {
    const stored = readStoredAdminCredential();
    const storedCutoff = typeof stored?.tokenInvalidBefore === 'number' ? stored.tokenInvalidBefore : 0;
    return Math.max(memTokenInvalidBefore, storedCutoff);
  };

  const persistTokenInvalidBefore = (cutoffMs: number): void => {
    memTokenInvalidBefore = Math.max(memTokenInvalidBefore, cutoffMs);
    const stored = readStoredAdminCredential();
    if (stored) {
      ensureDataDir();
      const updated: StoredAdminCredential = {
        ...stored,
        tokenInvalidBefore: Math.max(stored.tokenInvalidBefore || 0, cutoffMs),
      };
      fs.writeFileSync(adminAuthPath, JSON.stringify(updated, null, 2), { mode: 0o600 });
    }
  };

  const writeStoredAdminCredential = (
    password: string,
    tokenInvalidBefore?: number
  ): StoredAdminCredential => {
    ensureDataDir();
    const previous = readStoredAdminCredential();
    const effectiveCutoff = Math.max(
      memTokenInvalidBefore,
      previous?.tokenInvalidBefore || 0,
      tokenInvalidBefore || 0
    );
    memTokenInvalidBefore = effectiveCutoff;
    const { salt, hash } = hashPasswordWithSalt(password);
    const record: StoredAdminCredential = {
      email: AUTHORIZED_ADMIN_EMAIL,
      salt,
      hash,
      updatedAt: new Date().toISOString(),
      tokenInvalidBefore: effectiveCutoff,
    };
    fs.writeFileSync(adminAuthPath, JSON.stringify(record, null, 2), { mode: 0o600 });
    return record;
  };

  const isAdminConfigured = (): boolean => {
    return Boolean(readStoredAdminCredential() || getInitialEnvPasscode());
  };

  const verifyAdminPassword = (password: string): boolean => {
    const stored = readStoredAdminCredential();
    if (stored) {
      return verifyPasswordTimingSafe(password, stored.salt, stored.hash);
    }
    const envPass = getInitialEnvPasscode();
    if (envPass) {
      return verifyEnvPasscodeTimingSafe(password, envPass);
    }
    return false;
  };

  const signAdminToken = (): { token: string; expiresAt: number } => {
    const now = Date.now();
    const exp = now + SESSION_TTL_MS;
    const payload: AdminTokenPayload = {
      sub: 'adm-central',
      email: AUTHORIZED_ADMIN_EMAIL,
      role: 'admin',
      jti: crypto.randomUUID(),
      iat: now,
      exp,
    };
    const encodedPayload = base64UrlEncode(JSON.stringify(payload));
    const sig = crypto
      .createHmac('sha256', sessionSecret)
      .update(encodedPayload)
      .digest('base64url');
    return { token: `${encodedPayload}.${sig}`, expiresAt: exp };
  };

  const verifyAdminToken = (token: string): AdminTokenPayload | null => {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encodedPayload, providedSig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', sessionSecret)
      .update(encodedPayload)
      .digest('base64url');

    const a = Buffer.from(providedSig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    try {
      const parsed = JSON.parse(base64UrlDecode(encodedPayload)) as AdminTokenPayload;
      if (
        !parsed ||
        parsed.role !== 'admin' ||
        parsed.email.toLowerCase() !== AUTHORIZED_ADMIN_EMAIL ||
        typeof parsed.iat !== 'number' ||
        typeof parsed.exp !== 'number' ||
        Date.now() > parsed.exp ||
        parsed.iat < getTokenInvalidBefore() ||
        revokedTokenIds.has(parsed.jti)
      ) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  };

  const getRateLimitKey = (req: IncomingMessage, email: string): string => {
    const forwarded = req.headers['x-forwarded-for'];
    const firstForwarded = Array.isArray(forwarded)
      ? forwarded[0]
      : typeof forwarded === 'string'
      ? forwarded.split(',')[0]?.trim()
      : '';
    const ip = firstForwarded || req.socket?.remoteAddress || 'unknown';
    return `${ip}:${email.toLowerCase()}`;
  };

  const getLockRemainingSeconds = (key: string): number => {
    const entry = rateLimits.get(key);
    if (!entry || entry.lockedUntil <= Date.now()) {
      return 0;
    }
    return Math.ceil((entry.lockedUntil - Date.now()) / 1000);
  };

  const recordFailedAttempt = (key: string): number => {
    const now = Date.now();
    const existing = rateLimits.get(key);
    const lockExpired = Boolean(existing && existing.lockedUntil > 0 && existing.lockedUntil <= now);
    const currentFailures = !existing || lockExpired ? 1 : existing.failures + 1;

    if (currentFailures >= MAX_FAILED_ATTEMPTS) {
      const lockedUntil = now + LOCK_DURATION_MS;
      rateLimits.set(key, { failures: currentFailures, lockedUntil });
      return Math.ceil(LOCK_DURATION_MS / 1000);
    }

    rateLimits.set(key, { failures: currentFailures, lockedUntil: 0 });
    return 0;
  };

  const getBearerPayload = (req: IncomingMessage): AdminTokenPayload | null => {
    const rawHeader = req.headers.authorization;
    const authHeader = typeof rawHeader === 'string' ? rawHeader : '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    return verifyAdminToken(token);
  };

  const handleApiRequest = async (
    req: IncomingMessage & { url?: string; body?: unknown },
    res: ServerResponse
  ): Promise<boolean> => {
    const rawUrl = req.url || '/';
    const pathname = rawUrl.split('?')[0] || '/';
    const method = (req.method || 'GET').toUpperCase();

    if (pathname === '/api/admin/auth-status' && method === 'GET') {
      const key = getRateLimitKey(req, AUTHORIZED_ADMIN_EMAIL);
      const smtpConfigured = Boolean(
        process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
      );
      sendJson(res, 200, {
        configured: isAdminConfigured(),
        authorizedEmail: AUTHORIZED_ADMIN_EMAIL,
        lockRemainingSeconds: getLockRemainingSeconds(key),
        smtpConfigured,
      });
      return true;
    }

    if (pathname === '/api/admin/bootstrap' && method === 'POST') {
      const limitKey = getRateLimitKey(req, AUTHORIZED_ADMIN_EMAIL);
      const remainingLock = getLockRemainingSeconds(limitKey);
      if (remainingLock > 0) {
        sendJson(res, 429, {
          error: `Muitas tentativas falhadas. Aguarde ${Math.ceil(remainingLock / 60)} minuto(s) antes de tentar novamente.`,
          lockRemainingSeconds: remainingLock,
        });
        return true;
      }

      if (isAdminConfigured()) {
        sendJson(res, 409, {
          error: 'A autenticação administrativa já está configurada. Utilize o acesso normal de administrador.',
        });
        return true;
      }

      const body = await readJsonBody(req);
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';

      if (email !== AUTHORIZED_ADMIN_EMAIL) {
        const lockSeconds = recordFailedAttempt(limitKey);
        if (lockSeconds > 0) {
          sendJson(res, 429, {
            error: 'Limite de tentativas excedido. Acesso administrativo temporariamente bloqueado por 15 minutos.',
            lockRemainingSeconds: lockSeconds,
          });
          return true;
        }
        sendJson(res, 403, {
          error: 'Este endereço de e-mail não está autorizado para administração do Exame Master.',
          lockRemainingSeconds: lockSeconds,
        });
        return true;
      }

      if (password.length < 6 || password.length > 128) {
        sendJson(res, 400, {
          error: 'A senha administrativa deve conter entre 6 e 128 caracteres.',
        });
        return true;
      }

      rateLimits.delete(limitKey);
      writeStoredAdminCredential(password);
      const { token, expiresAt } = signAdminToken();
      sendJson(res, 201, {
        token,
        expiresAt,
        email: AUTHORIZED_ADMIN_EMAIL,
        role: 'admin',
      });
      return true;
    }

    if (pathname === '/api/admin/login' && method === 'POST') {
      const body = await readJsonBody(req);
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const limitKey = getRateLimitKey(req, AUTHORIZED_ADMIN_EMAIL);

      const remainingLock = getLockRemainingSeconds(limitKey);
      if (remainingLock > 0) {
        sendJson(res, 429, {
          error: `Muitas tentativas falhadas. Aguarde ${Math.ceil(remainingLock / 60)} minuto(s) antes de tentar novamente.`,
          lockRemainingSeconds: remainingLock,
        });
        return true;
      }

      if (email !== AUTHORIZED_ADMIN_EMAIL) {
        const lockSeconds = recordFailedAttempt(limitKey);
        sendJson(res, 403, {
          error: 'Acesso administrativo negado. Apenas o e-mail administrativo autorizado pode autenticar-se.',
          lockRemainingSeconds: lockSeconds,
        });
        return true;
      }

      if (!isAdminConfigured()) {
        sendJson(res, 428, {
          error: 'Senha inicial de administrador ainda não configurada no servidor.',
          needsBootstrap: true,
        });
        return true;
      }

      if (!password || !verifyAdminPassword(password)) {
        const lockSeconds = recordFailedAttempt(limitKey);
        if (lockSeconds > 0) {
          sendJson(res, 429, {
            error: 'Limite de tentativas excedido. Acesso administrativo temporariamente bloqueado por 15 minutos.',
            lockRemainingSeconds: lockSeconds,
          });
          return true;
        }
        sendJson(res, 401, {
          error: 'Credenciais administrativas inválidas.',
        });
        return true;
      }

      rateLimits.delete(limitKey);
      const { token, expiresAt } = signAdminToken();
      sendJson(res, 200, {
        token,
        expiresAt,
        email: AUTHORIZED_ADMIN_EMAIL,
        role: 'admin',
      });
      return true;
    }

    if (pathname === '/api/admin/session' && method === 'GET') {
      const payload = getBearerPayload(req);
      if (!payload) {
        sendJson(res, 401, {
          error: 'Sessão administrativa ausente, inválida ou expirada.',
        });
        return true;
      }
      sendJson(res, 200, {
        authenticated: true,
        email: payload.email,
        role: payload.role,
        expiresAt: payload.exp,
      });
      return true;
    }

    if (pathname === '/api/admin/change-password' && method === 'POST') {
      const payload = getBearerPayload(req);
      if (!payload) {
        sendJson(res, 401, {
          error: 'Sessão administrativa ausente, inválida ou expirada.',
        });
        return true;
      }
      const body = await readJsonBody(req);
      const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

      if (!currentPassword || !verifyAdminPassword(currentPassword)) {
        sendJson(res, 401, {
          error: 'A senha actual introduzida está incorrecta.',
        });
        return true;
      }

      if (newPassword.length < 6 || newPassword.length > 128) {
        sendJson(res, 400, {
          error: 'A nova senha deve possuir entre 6 e 128 caracteres.',
        });
        return true;
      }

      if (newPassword === currentPassword) {
        sendJson(res, 400, {
          error: 'A nova senha deve ser diferente da senha actual.',
        });
        return true;
      }

      const cutoff = Math.max(Date.now(), payload.iat + 1);
      revokedTokenIds.add(payload.jti);
      writeStoredAdminCredential(newPassword, cutoff);
      const rotated = signAdminToken();
      sendJson(res, 200, {
        updated: true,
        token: rotated.token,
        expiresAt: rotated.expiresAt,
        email: AUTHORIZED_ADMIN_EMAIL,
        message: 'Senha administrativa actualizada e sessões anteriores invalidadas no servidor.',
      });
      return true;
    }

    if (pathname === '/api/admin/logout' && method === 'POST') {
      const payload = getBearerPayload(req);
      if (payload) {
        revokedTokenIds.add(payload.jti);
        persistTokenInvalidBefore(payload.iat + 1);
      }
      sendJson(res, 200, { loggedOut: true });
      return true;
    }

    if (pathname === '/api/invitations/send-email' && method === 'POST') {
      const payload = getBearerPayload(req);
      if (!payload) {
        sendJson(res, 401, {
          error: 'Sessão administrativa ausente, inválida ou expirada.',
        });
        return true;
      }
      const body = await readJsonBody(req);
      const recipientEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const inviteLink = typeof body.inviteLink === 'string' ? body.inviteLink.trim() : '';
      const token = typeof body.token === 'string' ? body.token.trim() : '';

      if (!recipientEmail || !inviteLink || !token) {
        sendJson(res, 400, { error: 'Parâmetros de convite incompletos.' });
        return true;
      }

      const smtpHost = (process.env.SMTP_HOST || '').trim();
      const smtpUser = (process.env.SMTP_USER || '').trim();
      const smtpPass = (process.env.SMTP_PASS || '').trim();

      if (!smtpHost || !smtpUser || !smtpPass) {
        sendJson(res, 200, {
          sent: false,
          configured: false,
          message:
            'Envio automático por SMTP não configurado no ambiente (.env). Copie o link seguro ou o token acima para entregar ao docente.',
        });
        return true;
      }

      sendJson(res, 200, {
        sent: false,
        configured: true,
        message:
          'Credenciais SMTP detectadas, mas o envio direto requer transporte TLS dedicado em produção. Partilhe o link seguro de ativação com o docente.',
      });
      return true;
    }

    return false;
  };

  return { handleApiRequest };
}
