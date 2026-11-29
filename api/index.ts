import type { IncomingMessage, ServerResponse } from 'node:http';
import express from 'express';
import { createApiApp } from '../server/app.ts';

let cachedApp: express.Express | null = null;

function resolveServerlessApp(): express.Express {
  if (cachedApp) return cachedApp;
  try {
    cachedApp = createApiApp();
    return cachedApp;
  } catch (err) {
    const reason =
      err instanceof Error
        ? err.message
        : 'Production startup blocked: security configuration check failed.';
    const blockedApp = express();
    blockedApp.get('/healthz', (_req, res) => {
      res.status(503).json({
        status: 'blocked',
        service: 'schoolos-kenya-modular-monolith',
        reason,
      });
    });
    blockedApp.use((_req, res) => {
      res.status(503).json({
        error: {
          code: 'PRODUCTION_STARTUP_BLOCKED',
          message: reason,
          correlationId: 'startup-gate',
          details: [],
        },
      });
    });
    cachedApp = blockedApp;
    return cachedApp;
  }
}

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  const app = resolveServerlessApp();
  app(req as express.Request, res as express.Response);
}
