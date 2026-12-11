import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { authRouter } from './src/server/routes/authRoutes.ts';
import { menuRouter } from './src/server/routes/menuRoutes.ts';
import { orderRouter } from './src/server/routes/orderRoutes.ts';
import { reservationRouter } from './src/server/routes/reservationRoutes.ts';
import { adminRouter } from './src/server/routes/adminRoutes.ts';

export async function createApp() {
  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // Serve uploaded dish photos safely
  const uploadsDir = path.resolve(process.cwd(), 'public', 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.use('/uploads', express.static(uploadsDir));

  // Health probe (lightweight, does not eagerly open DB connection)
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'dinedesk' });
  });

  // REST API routes
  app.use('/api/auth', authRouter);
  app.use('/api', menuRouter);
  app.use('/api', orderRouter);
  app.use('/api', reservationRouter);
  app.use('/api/admin', adminRouter);

  // Unknown API routes return structured JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const isProd = process.env['NODE_ENV'] === 'production';
  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  return { app, httpServer };
}

const isMain = process.argv[1]?.endsWith('server.ts');
if (isMain) {
  const port = Number(process.env['PORT'] || 3000);
  createApp()
    .then(({ httpServer }) => {
      httpServer.listen(port, '0.0.0.0', () => {
        console.log(`DineDesk server listening on http://0.0.0.0:${port}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start DineDesk server:', err);
      process.exit(1);
    });
}
