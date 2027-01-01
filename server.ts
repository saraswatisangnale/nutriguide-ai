import path from 'path';
import fs from 'fs';
import express from 'express';
import cors from 'cors';
import { createServer as createViteServer } from 'vite';
import { config } from './server/config.ts';
import { getDb } from './server/db/database.ts';
import { ensureDemoAccount } from './server/db/seed.ts';
import { errorHandler } from './server/middleware/error.ts';
import authRoutes from './server/routes/auth.ts';
import profileRoutes from './server/routes/profile.ts';
import nutritionRoutes from './server/routes/nutrition.ts';
import foodsRoutes from './server/routes/foods.ts';
import planningRoutes from './server/routes/planning.ts';
import trackingRoutes from './server/routes/tracking.ts';
import aiRoutes from './server/routes/ai.ts';

async function bootstrap() {
  // Initialize SQLite database schema, curated Indian foods, and demo account
  getDb();
  ensureDemoAccount();

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow same-origin requests and AI Studio preview domains without wildcard credentials
        if (!origin) return callback(null, true);
        callback(null, origin);
      },
      credentials: true,
    })
  );

  // Larger JSON limit specifically for base64 food photographs in /api/ai/analyze-food
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'NutriGuide AI', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/profile', profileRoutes);
  app.use('/api/nutrition', nutritionRoutes);
  app.use('/api/foods', foodsRoutes);
  app.use('/api/planning', planningRoutes);
  app.use('/api/tracking', trackingRoutes);
  app.use('/api/ai', aiRoutes);

  // Catch unmatched /api routes with JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(errorHandler);

  const distDir = path.resolve(process.cwd(), 'dist');
  const useProdStatic = config.isProd && fs.existsSync(distDir);

  if (useProdStatic) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(config.port, '0.0.0.0', () => {
    console.log(`NutriGuide AI server running on http://localhost:${config.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start NutriGuide AI server:', err);
  process.exit(1);
});
