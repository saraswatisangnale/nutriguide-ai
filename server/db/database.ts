import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.ts';
import { CURATED_INDIAN_FOODS } from './indianFoods.ts';

let dbInstance: DatabaseSync | null = null;

function resolveDbPath(): string {
  const raw = config.databaseUrl.replace(/^file:/, '').trim();
  const abs = path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  return abs;
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  const dbPath = resolveDbPath();
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  initSchema(db);
  seedCuratedFoods(db);
  dbInstance = db;
  return db;
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      is_demo INTEGER NOT NULL DEFAULT 0,
      onboarding_completed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_profiles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL DEFAULT '',
      age INTEGER,
      height_cm REAL,
      weight_kg REAL,
      target_weight_kg REAL,
      sex TEXT DEFAULT 'unspecified',
      activity_level TEXT DEFAULT 'moderately_active',
      occupation_type TEXT DEFAULT '',
      exercise_frequency TEXT DEFAULT '3-4 days/week',
      fitness_goal TEXT DEFAULT 'improved_nutrition',
      preferred_cuisines TEXT DEFAULT '[]',
      meals_per_day INTEGER DEFAULT 4,
      daily_budget_inr REAL DEFAULT 200,
      cooking_time_mins INTEGER DEFAULT 30,
      favorite_foods TEXT DEFAULT '',
      disliked_foods TEXT DEFAULT '',
      fluid_restriction INTEGER NOT NULL DEFAULT 0,
      custom_water_target_ml INTEGER,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS dietary_preferences (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE,
      preferences_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS health_preferences (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE,
      allergies_json TEXT NOT NULL DEFAULT '[]',
      intolerances_json TEXT NOT NULL DEFAULT '[]',
      medical_notes TEXT NOT NULL DEFAULT '',
      foods_to_avoid TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_settings (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE,
      theme TEXT NOT NULL DEFAULT 'light',
      ai_provider TEXT NOT NULL DEFAULT '${config.aiProvider}',
      ai_fallback_enabled INTEGER NOT NULL DEFAULT ${config.aiFallbackEnabled ? 1 : 0},
      ai_data_consent INTEGER NOT NULL DEFAULT 0,
      reminders_json TEXT NOT NULL DEFAULT '{"breakfast":{"enabled":true,"time":"08:30"},"lunch":{"enabled":true,"time":"13:00"},"dinner":{"enabled":true,"time":"20:00"},"water":{"enabled":true,"intervalHours":2},"pantryExpiry":{"enabled":true,"time":"09:00"},"weeklyPlan":{"enabled":false,"time":"18:00"}}',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS food_items (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      cuisine TEXT NOT NULL DEFAULT 'General',
      serving_label TEXT NOT NULL DEFAULT '100g',
      serving_grams REAL NOT NULL DEFAULT 100,
      calories REAL NOT NULL DEFAULT 0,
      protein REAL NOT NULL DEFAULT 0,
      carbs REAL NOT NULL DEFAULT 0,
      fat REAL NOT NULL DEFAULT 0,
      fiber REAL NOT NULL DEFAULT 0,
      sugar REAL NOT NULL DEFAULT 0,
      sodium REAL NOT NULL DEFAULT 0,
      estimated_cost_inr REAL NOT NULL DEFAULT 0,
      dietary_tags_json TEXT NOT NULL DEFAULT '[]',
      allergens_json TEXT NOT NULL DEFAULT '[]',
      barcode TEXT,
      brand TEXT,
      source TEXT NOT NULL DEFAULT 'Curated IFCT Reference',
      is_verified INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_food_items_name ON food_items(name);
    CREATE INDEX IF NOT EXISTS idx_food_items_barcode ON food_items(barcode);

    CREATE TABLE IF NOT EXISTS food_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      log_date TEXT NOT NULL,
      meal_type TEXT NOT NULL,
      food_name TEXT NOT NULL,
      serving_label TEXT NOT NULL DEFAULT '1 serving',
      quantity REAL NOT NULL DEFAULT 1,
      calories REAL NOT NULL DEFAULT 0,
      protein REAL NOT NULL DEFAULT 0,
      carbs REAL NOT NULL DEFAULT 0,
      fat REAL NOT NULL DEFAULT 0,
      fiber REAL NOT NULL DEFAULT 0,
      estimated_cost_inr REAL NOT NULL DEFAULT 0,
      data_source TEXT NOT NULL DEFAULT 'Verified Database',
      is_favorite INTEGER NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_food_logs_user_date ON food_logs(user_id, log_date);

    CREATE TABLE IF NOT EXISTS chat_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT 'New Conversation',
      provider TEXT NOT NULL DEFAULT 'gemini',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      provider TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_chat_messages_session ON chat_messages(session_id, created_at);

    CREATE TABLE IF NOT EXISTS meal_plans (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      plan_type TEXT NOT NULL DEFAULT '1-day',
      target_calories REAL NOT NULL DEFAULT 0,
      daily_budget_inr REAL,
      total_estimated_cost_inr REAL NOT NULL DEFAULT 0,
      dietary_summary TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS meal_plan_items (
      id TEXT PRIMARY KEY,
      meal_plan_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      day_number INTEGER NOT NULL DEFAULT 1,
      meal_category TEXT NOT NULL,
      meal_name TEXT NOT NULL,
      food_items_json TEXT NOT NULL DEFAULT '[]',
      portion_size TEXT NOT NULL DEFAULT '',
      calories REAL NOT NULL DEFAULT 0,
      protein REAL NOT NULL DEFAULT 0,
      carbs REAL NOT NULL DEFAULT 0,
      fat REAL NOT NULL DEFAULT 0,
      fiber REAL NOT NULL DEFAULT 0,
      estimated_cost_inr REAL NOT NULL DEFAULT 0,
      instructions TEXT NOT NULL DEFAULT '',
      alternatives_json TEXT NOT NULL DEFAULT '[]',
      is_consumed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (meal_plan_id) REFERENCES meal_plans(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS recipes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      cuisine TEXT NOT NULL DEFAULT 'Indian',
      servings INTEGER NOT NULL DEFAULT 2,
      prep_time_mins INTEGER NOT NULL DEFAULT 10,
      cook_time_mins INTEGER NOT NULL DEFAULT 20,
      ingredients_json TEXT NOT NULL DEFAULT '[]',
      instructions_json TEXT NOT NULL DEFAULT '[]',
      substitutions_json TEXT NOT NULL DEFAULT '[]',
      calories_per_serving REAL NOT NULL DEFAULT 0,
      protein_g REAL NOT NULL DEFAULT 0,
      carbs_g REAL NOT NULL DEFAULT 0,
      fat_g REAL NOT NULL DEFAULT 0,
      fiber_g REAL NOT NULL DEFAULT 0,
      estimated_cost_inr REAL NOT NULL DEFAULT 0,
      is_saved INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'AI Generated Estimate',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS water_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      log_date TEXT NOT NULL,
      amount_ml INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_water_logs_user_date ON water_logs(user_id, log_date);

    CREATE TABLE IF NOT EXISTS weight_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      log_date TEXT NOT NULL,
      weight_kg REAL NOT NULL,
      waist_cm REAL,
      body_fat_pct REAL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_weight_logs_user_date ON weight_logs(user_id, log_date);

    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      log_date TEXT NOT NULL,
      activity_name TEXT NOT NULL,
      duration_mins INTEGER NOT NULL,
      calories_burned REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS pantry_items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Other',
      quantity REAL NOT NULL DEFAULT 1,
      unit TEXT NOT NULL DEFAULT 'unit',
      purchase_date TEXT,
      expiry_date TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS grocery_lists (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS grocery_items (
      id TEXT PRIMARY KEY,
      list_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Other',
      quantity REAL NOT NULL DEFAULT 1,
      unit TEXT NOT NULL DEFAULT 'unit',
      estimated_price_inr REAL NOT NULL DEFAULT 0,
      is_purchased INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (list_id) REFERENCES grocery_lists(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS nutrition_insights (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      scope TEXT NOT NULL DEFAULT 'weekly',
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'reminder',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);
}

function seedCuratedFoods(db: DatabaseSync) {
  const upsert = db.prepare(`
    INSERT OR IGNORE INTO food_items (
      id, name, category, cuisine, serving_label, serving_grams,
      calories, protein, carbs, fat, fiber, sugar, sodium,
      estimated_cost_inr, dietary_tags_json, allergens_json, source, is_verified
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  for (const food of CURATED_INDIAN_FOODS) {
    upsert.run(
      food.id,
      food.name,
      food.category,
      food.cuisine,
      food.servingLabel,
      food.servingGrams,
      food.calories,
      food.protein,
      food.carbs,
      food.fat,
      food.fiber,
      food.sugar,
      food.sodium,
      food.estimatedCostInr,
      JSON.stringify(food.dietaryTags),
      JSON.stringify(food.allergens),
      food.source
    );
  }
}
