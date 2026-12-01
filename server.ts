import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

interface AdminTokenPayload {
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

export interface ServerOptions {
  dataDir?: string;
  initialPasscodeOverride?: string;
  enableVite?: boolean;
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

export function createApp(options: ServerOptions = {}) {
  const app = express();
  const dataDir =
    options.dataDir ||
    (process.env.VERCEL
      ? path.join(os.tmpdir(), 'examemaster-data')
      : path.join(__dirname, '.data'));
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

    // Ephemeral in-memory signing secret when ADMIN_SESSION_SECRET is unset:
    // restarts intentionally invalidate previously issued admin sessions.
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

  const getRateLimitKey = (req: Request, email: string): string => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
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

  const requireAdminBearer = (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const payload = verifyAdminToken(token);
    if (!payload) {
      res.status(401).json({
        error: 'Sessão administrativa ausente, inválida ou expirada.',
      });
      return;
    }
    (req as Request & { adminPayload?: AdminTokenPayload }).adminPayload = payload;
    next();
  };

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store');
    }
    if (req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0) {
      (req as Request & { _body?: boolean })._body = true;
    }
    next();
  });
  app.use(express.json({ limit: '256kb' }));

  // 1. Auth configuration status (no secrets leaked)
  app.get('/api/admin/auth-status', (req, res) => {
    const key = getRateLimitKey(req, AUTHORIZED_ADMIN_EMAIL);
    const smtpConfigured = Boolean(
      process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
    );
    res.json({
      configured: isAdminConfigured(),
      authorizedEmail: AUTHORIZED_ADMIN_EMAIL,
      lockRemainingSeconds: getLockRemainingSeconds(key),
      smtpConfigured,
    });
  });

  // 2. One-time Admin initial password setup (only when neither env passcode nor stored credential exists)
  app.post('/api/admin/bootstrap', (req, res) => {
    const limitKey = getRateLimitKey(req, AUTHORIZED_ADMIN_EMAIL);
    const remainingLock = getLockRemainingSeconds(limitKey);
    if (remainingLock > 0) {
      res.status(429).json({
        error: `Muitas tentativas falhadas. Aguarde ${Math.ceil(remainingLock / 60)} minuto(s) antes de tentar novamente.`,
        lockRemainingSeconds: remainingLock,
      });
      return;
    }

    if (isAdminConfigured()) {
      res.status(409).json({
        error: 'A autenticação administrativa já está configurada. Utilize o acesso normal de administrador.',
      });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (email !== AUTHORIZED_ADMIN_EMAIL) {
      const lockSeconds = recordFailedAttempt(limitKey);
      if (lockSeconds > 0) {
        res.status(429).json({
          error: 'Limite de tentativas excedido. Acesso administrativo temporariamente bloqueado por 15 minutos.',
          lockRemainingSeconds: lockSeconds,
        });
        return;
      }
      res.status(403).json({
        error: 'Este endereço de e-mail não está autorizado para administração do Exame Master.',
        lockRemainingSeconds: lockSeconds,
      });
      return;
    }

    if (password.length < 6 || password.length > 128) {
      res.status(400).json({
        error: 'A senha administrativa deve conter entre 6 e 128 caracteres.',
      });
      return;
    }

    rateLimits.delete(limitKey);
    writeStoredAdminCredential(password);
    const { token, expiresAt } = signAdminToken();
    res.status(201).json({
      token,
      expiresAt,
      email: AUTHORIZED_ADMIN_EMAIL,
      role: 'admin',
    });
  });

  // 3. Exclusive Admin Login (strict email + rate limiting + scrypt timing-safe verification)
  app.post('/api/admin/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const limitKey = getRateLimitKey(req, AUTHORIZED_ADMIN_EMAIL);

    const remainingLock = getLockRemainingSeconds(limitKey);
    if (remainingLock > 0) {
      res.status(429).json({
        error: `Muitas tentativas falhadas. Aguarde ${Math.ceil(remainingLock / 60)} minuto(s) antes de tentar novamente.`,
        lockRemainingSeconds: remainingLock,
      });
      return;
    }

    if (email !== AUTHORIZED_ADMIN_EMAIL) {
      const lockSeconds = recordFailedAttempt(limitKey);
      res.status(403).json({
        error: 'Acesso administrativo negado. Apenas o e-mail administrativo autorizado pode autenticar-se.',
        lockRemainingSeconds: lockSeconds,
      });
      return;
    }

    if (!isAdminConfigured()) {
      res.status(428).json({
        error: 'Senha inicial de administrador ainda não configurada no servidor.',
        needsBootstrap: true,
      });
      return;
    }

    if (!password || !verifyAdminPassword(password)) {
      const lockSeconds = recordFailedAttempt(limitKey);
      if (lockSeconds > 0) {
        res.status(429).json({
          error: 'Limite de tentativas excedido. Acesso administrativo temporariamente bloqueado por 15 minutos.',
          lockRemainingSeconds: lockSeconds,
        });
        return;
      }
      res.status(401).json({
        error: 'Credenciais administrativas inválidas.',
      });
      return;
    }

    rateLimits.delete(limitKey);
    const { token, expiresAt } = signAdminToken();
    res.json({
      token,
      expiresAt,
      email: AUTHORIZED_ADMIN_EMAIL,
      role: 'admin',
    });
  });

  // 4. Verify active Admin Bearer session
  app.get('/api/admin/session', requireAdminBearer, (req, res) => {
    const payload = (req as Request & { adminPayload?: AdminTokenPayload }).adminPayload!;
    res.json({
      authenticated: true,
      email: payload.email,
      role: payload.role,
      expiresAt: payload.exp,
    });
  });

  // 5. Change Admin password securely (requires active Bearer session + current password)
  app.post('/api/admin/change-password', requireAdminBearer, (req, res) => {
    const payload = (req as Request & { adminPayload?: AdminTokenPayload }).adminPayload!;
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword || !verifyAdminPassword(currentPassword)) {
      res.status(401).json({
        error: 'A senha actual introduzida está incorrecta.',
      });
      return;
    }

    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({
        error: 'A nova senha deve possuir entre 6 e 128 caracteres.',
      });
      return;
    }

    if (newPassword === currentPassword) {
      res.status(400).json({
        error: 'A nova senha deve ser diferente da senha actual.',
      });
      return;
    }

    // Revoke all previously issued Bearer tokens across restarts, then issue a rotated token
    const cutoff = Math.max(Date.now(), payload.iat + 1);
    revokedTokenIds.add(payload.jti);
    writeStoredAdminCredential(newPassword, cutoff);
    const rotated = signAdminToken();
    res.json({
      updated: true,
      token: rotated.token,
      expiresAt: rotated.expiresAt,
      email: AUTHORIZED_ADMIN_EMAIL,
      message: 'Senha administrativa actualizada e sessões anteriores invalidadas no servidor.',
    });
  });

  // 6. Logout & revoke Admin session token (persists revocation across server restarts)
  app.post('/api/admin/logout', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const payload = verifyAdminToken(token);
    if (payload) {
      revokedTokenIds.add(payload.jti);
      persistTokenInvalidBefore(payload.iat + 1);
    }
    res.json({ loggedOut: true });
  });

  // 7. Honest Teacher Invitation Email Dispatch Check (no fake email claims)
  app.post('/api/invitations/send-email', requireAdminBearer, (req, res) => {
    const recipientEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const inviteLink = typeof req.body?.inviteLink === 'string' ? req.body.inviteLink.trim() : '';
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';

    if (!recipientEmail || !inviteLink || !token) {
      res.status(400).json({ error: 'Parâmetros de convite incompletos.' });
      return;
    }

    const smtpHost = (process.env.SMTP_HOST || '').trim();
    const smtpUser = (process.env.SMTP_USER || '').trim();
    const smtpPass = (process.env.SMTP_PASS || '').trim();

    if (!smtpHost || !smtpUser || !smtpPass) {
      res.json({
        sent: false,
        configured: false,
        message:
          'Envio automático por SMTP não configurado no ambiente (.env). Copie o link seguro ou o token acima para entregar ao docente.',
      });
      return;
    }

    // Even when env vars are supplied, if no external mailer transport is bound, report cleanly
    res.json({
      sent: false,
      configured: true,
      message:
        'Credenciais SMTP detectadas, mas o envio direto requer transporte TLS dedicado em produção. Partilhe o link seguro de ativação com o docente.',
    });
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Exame Master server listening on http://0.0.0.0:${PORT}`);
  });
}

// Start HTTP server only when invoked directly (not when imported by node --test)
const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectExecution) {
  void startServer();
}
