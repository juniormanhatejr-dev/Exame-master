import type { IncomingMessage, ServerResponse } from 'node:http';
import { createAdminApiHandler } from './_lib/adminAuth.js';

const { handleApiRequest } = createAdminApiHandler();

export default async function handler(
  req: IncomingMessage & { url?: string; body?: unknown },
  res: ServerResponse
) {
  if (req.url && req.url.startsWith('/api/index')) {
    const parsed = new URL(req.url, 'http://localhost');
    const subPath = parsed.searchParams.get('__path');
    if (subPath !== null) {
      parsed.searchParams.delete('__path');
      const qs = parsed.searchParams.toString();
      req.url = `/api/${subPath}${qs ? `?${qs}` : ''}`;
    }
  }
  try {
    const handled = await handleApiRequest(req, res);
    if (!handled && !res.headersSent) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Rota API não encontrada.' }));
    }
  } catch (err) {
    if (!res.headersSent) {
      res.statusCode = err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Erro interno no servidor de autenticação.' }));
    }
  }
}
