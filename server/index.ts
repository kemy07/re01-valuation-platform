import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { getDb } from './db/database.ts';
import { seedDatabase } from './db/seed.ts';
import { createAuthRouter } from './routes/auth.routes.ts';
import { createZonesRouter } from './routes/zones.routes.ts';
import { createValuationRouter } from './routes/valuation.routes.ts';
import { createGovernanceRouter } from './routes/governance.routes.ts';
import { createIntegrationRouter } from './routes/integration.routes.ts';
import { createSimulatorRouter } from './routes/simulator.routes.ts';
import { createUsersRouter } from './routes/users.routes.ts';
import { getAvmBundle, registerWsClient } from './state.ts';

export function createApp(customDbPath?: string) {
  const db = getDb(customDbPath);
  seedDatabase(db);
  // Pre-train AVM on startup so first valuation is instant (<20ms)
  getAvmBundle(db);

  const app = express();
  app.set('trust proxy', 1);
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));

  // Basic security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      mode: 'offline-ready',
      track: 'RE-01',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/v1', createZonesRouter(db));
  app.use('/api/v1', createValuationRouter(db));
  app.use('/api/v1', createGovernanceRouter(db));
  app.use('/api/v1', createIntegrationRouter(db));
  app.use('/api/v1', createSimulatorRouter(db));
  app.use('/api/v1', createUsersRouter(db));

  // Serve built static frontend in offline / production mode (no-cache on HTML so updates always load immediately!)
  const clientDist = path.resolve(process.cwd(), 'dist', 'client');
  if (fs.existsSync(clientDist)) {
    app.use(
      express.static(clientDist, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-store, must-revalidate');
          }
        },
      })
    );
    app.get(/^(?!\/api|\/ws).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, must-revalidate');
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  return { app, db };
}

const isMain =
  process.argv[1] &&
  (process.argv[1].endsWith('server\\index.ts') || process.argv[1].endsWith('server/index.ts'));

if (isMain) {
  const PORT = Number(process.env.PORT || 4100);
  const { app } = createApp();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    registerWsClient(ws);
    ws.send(
      JSON.stringify({
        type: 'CONNECTED',
        timestamp: new Date().toISOString(),
        payload: { message: 'متصل بالبث اللحظي لمنظومة رقيب للتقييم العقاري (RE-01)' },
      })
    );
  });

  const HOST = process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');
  server.listen(PORT, HOST, () => {
    console.log(`[RE-01] Raqeeb Real Estate Valuation Platform listening on http://${HOST}:${PORT}`);
  });
}
