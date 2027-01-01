import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.ts';
import { getDb } from '../db/database.ts';
import { ensureDemoAccount } from '../db/seed.ts';
import {
  clearAuthCookie,
  rateLimit,
  requireAuth,
  setAuthCookie,
  signUserToken,
  type AuthedRequest,
} from '../middleware/auth.ts';
import { getUserProfile, getUserSettings } from '../services/userContext.ts';

const router = Router();

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your full name').max(100),
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  confirmPassword: z.string(),
}).refine((d) => d.password === d.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

router.post('/register', rateLimit(60_000, 15), async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const db = getDb();

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(data.email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Try signing in instead.' });
      return;
    }

    const userId = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(data.password, 10);

    db.prepare(`
      INSERT INTO users (id, email, password_hash, full_name, role, is_demo, onboarding_completed)
      VALUES (?, ?, ?, ?, 'user', 0, 0)
    `).run(userId, data.email, passwordHash, data.fullName);

    db.prepare('INSERT INTO user_profiles (id, user_id, full_name) VALUES (?, ?, ?)').run(
      crypto.randomUUID(),
      userId,
      data.fullName
    );
    db.prepare('INSERT INTO dietary_preferences (id, user_id, preferences_json) VALUES (?, ?, ?)').run(
      crypto.randomUUID(),
      userId,
      '[]'
    );
    db.prepare('INSERT INTO health_preferences (id, user_id) VALUES (?, ?)').run(crypto.randomUUID(), userId);
    db.prepare('INSERT INTO user_settings (id, user_id, ai_provider, ai_fallback_enabled) VALUES (?, ?, ?, ?)').run(
      crypto.randomUUID(),
      userId,
      config.aiProvider,
      config.aiFallbackEnabled ? 1 : 0
    );

    const token = signUserToken({ id: userId, email: data.email, role: 'user' });
    setAuthCookie(res, token);

    res.status(201).json({
      token,
      user: {
        id: userId,
        email: data.email,
        fullName: data.fullName,
        role: 'user',
        isDemo: false,
        onboardingCompleted: false,
      },
      profile: getUserProfile(userId),
      settings: getUserSettings(userId),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', rateLimit(60_000, 20), async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const db = getDb();

    const row = db
      .prepare('SELECT id, email, password_hash, full_name, role, is_demo, onboarding_completed FROM users WHERE email = ?')
      .get(data.email) as
      | {
          id: string;
          email: string;
          password_hash: string;
          full_name: string;
          role: string;
          is_demo: number;
          onboarding_completed: number;
        }
      | undefined;

    if (!row) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const ok = await bcrypt.compare(data.password, row.password_hash);
    if (!ok) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signUserToken({ id: row.id, email: row.email, role: row.role });
    setAuthCookie(res, token);

    res.json({
      token,
      user: {
        id: row.id,
        email: row.email,
        fullName: row.full_name,
        role: row.role,
        isDemo: Boolean(row.is_demo),
        onboardingCompleted: Boolean(row.onboarding_completed),
      },
      profile: getUserProfile(row.id),
      settings: getUserSettings(row.id),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/demo', rateLimit(60_000, 20), (_req, res, next) => {
  try {
    const demo = ensureDemoAccount();
    const db = getDb();
    const row = db
      .prepare('SELECT id, email, full_name, role, is_demo, onboarding_completed FROM users WHERE id = ?')
      .get(demo.id) as {
      id: string;
      email: string;
      full_name: string;
      role: string;
      is_demo: number;
      onboarding_completed: number;
    };

    const token = signUserToken({ id: row.id, email: row.email, role: row.role });
    setAuthCookie(res, token);

    res.json({
      token,
      user: {
        id: row.id,
        email: row.email,
        fullName: row.full_name,
        role: row.role,
        isDemo: true,
        onboardingCompleted: true,
      },
      profile: getUserProfile(row.id),
      settings: getUserSettings(row.id),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  res.json({
    user,
    profile: getUserProfile(user.id),
    settings: getUserSettings(user.id),
  });
});

export default router;
