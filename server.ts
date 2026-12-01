import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AUTHORIZED_ADMIN_EMAIL, createAdminApiHandler, AdminAuthOptions } from './api/_lib/adminAuth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export { AUTHORIZED_ADMIN_EMAIL };

export interface ServerOptions extends AdminAuthOptions {
  enableVite?: boolean;
}

export function createApp(options: ServerOptions = {}) {
  const app = express();
  const dataDir = options.dataDir || path.join(__dirname, '.data');
  const { handleApiRequest } = createAdminApiHandler({
    dataDir,
    initialPasscodeOverride: options.initialPasscodeOverride,
  });

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use('/api', (req, res, next) => {
    // Restore original /api/... path for the shared Node handler
    req.url = req.originalUrl || `/api${req.url}`;
    void handleApiRequest(req, res)
      .then((handled) => {
        if (!handled && !res.headersSent) next();
      })
      .catch(next);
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

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectExecution) {
  void startServer();
}
