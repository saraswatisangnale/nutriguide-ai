import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { getDb } from './database.ts';
import { config } from '../config.ts';

export function formatIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

/**
 * Ensures a realistic demonstration account exists (without real personal health data).
 * Returns the demo user ID so guest demonstration login can create or reuse an isolated demo workspace.
 */
export function ensureDemoAccount(): { id: string; email: string } {
  const db = getDb();
  const demoEmail = 'demo@nutriguide.local';
  const existing = db.prepare('SELECT id, email FROM users WHERE email = ?').get(demoEmail) as
    | { id: string; email: string }
    | undefined;

  if (existing) {
    return existing;
  }

  const userId = 'demo-user-nutriguide';
  // Unusable random password hash for the shared guest demo entry (guest demo login uses explicit /api/auth/demo route)
  const randomSecret = crypto.randomBytes(32).toString('hex');
  const hash = bcrypt.hashSync(randomSecret, 10);

  db.prepare(`
    INSERT OR IGNORE INTO users (id, email, password_hash, full_name, role, is_demo, onboarding_completed)
    VALUES (?, ?, ?, ?, 'user', 1, 1)
  `).run(userId, demoEmail, hash, 'Aarav Sharma');

  seedSampleDataForUser(userId, 'Aarav Sharma');
  return { id: userId, email: demoEmail };
}

export function seedSampleDataForUser(userId: string, fullName: string) {
  const db = getDb();

  db.prepare(`
    INSERT OR REPLACE INTO user_profiles (
      id, user_id, full_name, age, height_cm, weight_kg, target_weight_kg, sex,
      activity_level, occupation_type, exercise_frequency, fitness_goal,
      preferred_cuisines, meals_per_day, daily_budget_inr, cooking_time_mins,
      favorite_foods, disliked_foods, fluid_restriction
    ) VALUES (?, ?, ?, 22, 174, 71.5, 69.0, 'male', 'moderately_active', 'University Student',
      '4 days/week', 'improved_nutrition', ?, 4, 200, 30, 'Paneer, moong dal, poha, idli', 'Bitter gourd', 0)
  `).run(`prof-${userId}`, userId, fullName, JSON.stringify(['Maharashtrian', 'South Indian', 'Punjabi']));

  db.prepare(`
    INSERT OR REPLACE INTO dietary_preferences (id, user_id, preferences_json)
    VALUES (?, ?, ?)
  `).run(`diet-${userId}`, userId, JSON.stringify(['vegetarian']));

  db.prepare(`
    INSERT OR REPLACE INTO health_preferences (id, user_id, allergies_json, intolerances_json, medical_notes, foods_to_avoid)
    VALUES (?, ?, ?, ?, '', '')
  `).run(`health-${userId}`, userId, JSON.stringify([]), JSON.stringify([]));

  db.prepare(`
    INSERT OR REPLACE INTO user_settings (id, user_id, theme, ai_provider, ai_fallback_enabled, ai_data_consent)
    VALUES (?, ?, 'light', ?, ?, 0)
  `).run(`set-${userId}`, userId, config.aiProvider, config.aiFallbackEnabled ? 1 : 0);

  // Clear any stale demo records before seeding fresh dates
  const hasLogs = db.prepare('SELECT COUNT(*) as cnt FROM food_logs WHERE user_id = ?').get(userId) as { cnt: number };
  if (hasLogs.cnt > 0) return;

  const insertFood = db.prepare(`
    INSERT INTO food_logs (
      id, user_id, log_date, meal_type, food_name, serving_label, quantity,
      calories, protein, carbs, fat, fiber, estimated_cost_inr, data_source, is_favorite
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Today's logs
  const today = formatIsoDate(0);
  const todayMeals = [
    ['breakfast', 'Kanda Poha (Cooked with Peanuts)', '1 plate (180g)', 1, 234, 5.6, 41.4, 5.4, 3.2, 22, 'Curated IFCT Reference', 1],
    ['breakfast', 'Roasted Chana Sattu Drink (Savory)', '1 glass (30g sattu)', 1, 113, 6.5, 18.6, 1.6, 3.2, 5, 'Curated IFCT Reference', 1],
    ['lunch', 'Moong Dal (Yellow, Cooked Tadka)', '1 katori (150g)', 1, 158, 10.5, 26.3, 1.7, 6.8, 21, 'Curated IFCT Reference', 1],
    ['lunch', 'Whole Wheat Roti / Chapati (No Ghee)', '2 medium rotis', 2, 192, 6.8, 38.4, 1.3, 5.4, 6, 'Curated IFCT Reference', 1],
    ['lunch', 'Plain Homemade Curd (Dahi)', '1 katori (150g)', 1, 92, 5.3, 7.1, 4.8, 0, 15, 'Curated IFCT Reference', 0],
    ['snacks', 'Sprouted Moong Salad', '1 bowl (120g)', 1, 74, 6.2, 12.1, 0.4, 4.1, 17, 'Curated IFCT Reference', 1],
    ['snacks', 'Ripe Banana (Kela)', '1 medium banana', 1, 105, 1.3, 26.9, 0.4, 3.1, 8, 'Curated IFCT Reference', 0],
  ] as const;

  todayMeals.forEach((m, i) => {
    insertFood.run(
      `flog-${userId}-0-${i}`,
      userId,
      today,
      m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11]
    );
  });

  // Previous 6 days logs for real charts & insights
  const dailyPatterns = [
    { offset: -1, kcal: 2150, p: 76, c: 285, f: 68, fib: 29, water: 2450, weight: 71.5 },
    { offset: -2, kcal: 1980, p: 68, c: 262, f: 62, fib: 24, water: 2100, weight: 71.7 },
    { offset: -3, kcal: 2290, p: 82, c: 304, f: 71, fib: 31, water: 2600, weight: 71.8 },
    { offset: -4, kcal: 2040, p: 64, c: 274, f: 64, fib: 22, water: 1950, weight: 71.9 },
    { offset: -5, kcal: 2180, p: 79, c: 290, f: 66, fib: 28, water: 2300, weight: 72.1 },
    { offset: -6, kcal: 2090, p: 71, c: 280, f: 65, fib: 26, water: 2050, weight: 72.2 },
  ];

  dailyPatterns.forEach((day, idx) => {
    const dt = formatIsoDate(day.offset);
    insertFood.run(
      `flog-${userId}-${idx + 1}-b`,
      userId, dt, 'breakfast', 'Steamed Idli & Vegetable Sambar', '1 plate', 1,
      Math.round(day.kcal * 0.24), Math.round(day.p * 0.22), Math.round(day.c * 0.26), Math.round(day.f * 0.2), Math.round(day.fib * 0.22), 38, 'Curated IFCT Reference', 0
    );
    insertFood.run(
      `flog-${userId}-${idx + 1}-l`,
      userId, dt, 'lunch', 'Rajma Chawal & Cucumber Salad', '1 thali', 1,
      Math.round(day.kcal * 0.36), Math.round(day.p * 0.34), Math.round(day.c * 0.38), Math.round(day.f * 0.35), Math.round(day.fib * 0.38), 54, 'Curated IFCT Reference', 0
    );
    insertFood.run(
      `flog-${userId}-${idx + 1}-d`,
      userId, dt, 'dinner', 'Paneer Bhurji & 2 Whole Wheat Rotis', '1 serving', 1,
      Math.round(day.kcal * 0.3), Math.round(day.p * 0.34), Math.round(day.c * 0.26), Math.round(day.f * 0.35), Math.round(day.fib * 0.28), 62, 'Curated IFCT Reference', 0
    );
    insertFood.run(
      `flog-${userId}-${idx + 1}-s`,
      userId, dt, 'snacks', 'Roasted Peanuts & Seasonal Fruit', '1 bowl', 1,
      Math.round(day.kcal * 0.1), Math.round(day.p * 0.1), Math.round(day.c * 0.1), Math.round(day.f * 0.1), Math.round(day.fib * 0.12), 20, 'Curated IFCT Reference', 0
    );

    db.prepare(`
      INSERT INTO water_logs (id, user_id, log_date, amount_ml) VALUES (?, ?, ?, ?)
    `).run(`wlog-${userId}-${idx + 1}`, userId, dt, day.water);

    db.prepare(`
      INSERT INTO weight_logs (id, user_id, log_date, weight_kg, waist_cm, notes) VALUES (?, ?, ?, ?, ?, ?)
    `).run(`wt-${userId}-${idx + 1}`, userId, dt, day.weight, 81.5 - idx * 0.1, 'Morning weigh-in');
  });

  // Today's water entries
  [500, 250, 500, 250].forEach((ml, i) => {
    db.prepare(`
      INSERT INTO water_logs (id, user_id, log_date, amount_ml) VALUES (?, ?, ?, ?)
    `).run(`wlog-${userId}-0-${i}`, userId, today, ml);
  });

  db.prepare(`
    INSERT INTO weight_logs (id, user_id, log_date, weight_kg, waist_cm, notes) VALUES (?, ?, ?, 71.5, 81.0, 'Consistent week')
  `).run(`wt-${userId}-0`, userId, today);

  // Sample Pantry items
  const pantryRows = [
    ['Green Moong Dal', 'Pulses & Legumes', 500, 'g', formatIsoDate(-14), formatIsoDate(120)],
    ['Rolled Oats', 'Grains', 750, 'g', formatIsoDate(-10), formatIsoDate(90)],
    ['Fresh Spinach (Palak)', 'Vegetables', 250, 'g', formatIsoDate(-3), formatIsoDate(2)],
    ['Paneer Block', 'Dairy Products', 200, 'g', formatIsoDate(-2), formatIsoDate(3)],
    ['Ripe Tomatoes', 'Vegetables', 500, 'g', formatIsoDate(-4), formatIsoDate(4)],
    ['Roasted Peanuts', 'Nuts & Seeds', 250, 'g', formatIsoDate(-12), formatIsoDate(60)],
  ] as const;

  pantryRows.forEach((p, i) => {
    db.prepare(`
      INSERT INTO pantry_items (id, user_id, name, category, quantity, unit, purchase_date, expiry_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(`pantry-${userId}-${i}`, userId, p[0], p[1], p[2], p[3], p[4], p[5]);
  });

  // Sample Grocery list
  const listId = `glist-${userId}-1`;
  db.prepare(`
    INSERT INTO grocery_lists (id, user_id, title) VALUES (?, ?, ?)
  `).run(listId, userId, 'Weekly Balanced Vegetarian Essentials');

  const gItems = [
    ['Broccoli & Cauliflower', 'Vegetables', 1, 'kg', 90, 0],
    ['Tofu (Firm)', 'Protein Sources', 400, 'g', 140, 0],
    ['Foxtail Millet (Kangni)', 'Grains', 500, 'g', 85, 1],
    ['Soya Chunks', 'Protein Sources', 200, 'g', 55, 0],
    ['Bananas', 'Fruits', 1, 'dozen', 60, 1],
    ['Lemon & Fresh Coriander', 'Vegetables', 1, 'bunch', 30, 0],
  ] as const;

  gItems.forEach((g, i) => {
    db.prepare(`
      INSERT INTO grocery_items (id, list_id, user_id, name, category, quantity, unit, estimated_price_inr, is_purchased)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(`gitem-${userId}-${i}`, listId, userId, g[0], g[1], g[2], g[3], g[4], g[5]);
  });

  // Sample saved meal plan
  const planId = `mplan-${userId}-1`;
  db.prepare(`
    INSERT INTO meal_plans (id, user_id, title, plan_type, target_calories, daily_budget_inr, total_estimated_cost_inr, dietary_summary, notes, is_active)
    VALUES (?, ?, ?, '1-day', 2250, 200, 178, 'Vegetarian · Indian Regional', 'Balanced vegetarian demonstration plan using everyday Indian staples.', 1)
  `).run(planId, userId, 'Everyday Balanced Indian Veg Plan');

  const planMeals = [
    ['breakfast', 'Besan Chilla with Mint Chutney & Curd', ['Besan chilla (2)', 'Plain curd (100g)', 'Mint chutney'], '1 plate + 1 katori', 415, 22, 48, 13, 7, 36, 'Whisk besan with chopped onion, tomato, turmeric, and jeera. Cook crisp on a lightly greased tawa.', ['Moong dal chilla', 'Idli sambar'], 1],
    ['mid_morning', 'Sprouted Moong & Banana', ['Moong sprouts (100g)', 'Banana (1 medium)'], '1 bowl + 1 fruit', 180, 7, 36, 1, 6, 22, 'Toss boiled or lightly steamed moong sprouts with lemon juice, cucumber, and black salt.', ['Roasted chana', 'Apple with peanuts'], 1],
    ['lunch', 'Yellow Moong Dal, 2 Rotis & Palak Sabzi', ['Yellow moong dal (150g)', 'Whole wheat rotis (2)', 'Palak sabzi (120g)'], '1 thali', 445, 21, 74, 6, 14, 42, 'Prepare light jeera tadka moong dal and pair with soft phulkas and sautéed garlic spinach.', ['Rajma brown rice', 'Masoor dal bhakri'], 1],
    ['evening_snack', 'Roasted Peanuts & Sattu Cooler', ['Roasted peanuts (25g)', 'Chana sattu drink (25g)'], '1 handful + 1 glass', 240, 13, 21, 12, 5, 20, 'Mix roasted chana sattu in chilled water with cumin powder, lemon, and black salt.', ['Buttermilk & makhana', 'Poha'], 0],
    ['dinner', 'Grilled Paneer Bowl with Foxtail Millet', ['Paneer (100g)', 'Foxtail millet (150g)', 'Sautéed veggies (120g)'], '1 bowl', 485, 24, 42, 23, 6, 58, 'Pan-sear turmeric-spiced paneer cubes and serve over cooked millet with lightly sautéed beans and carrots.', ['Tofu bhurji with roti', 'Soya chunk pulao'], 0],
  ] as const;

  planMeals.forEach((pm, i) => {
    db.prepare(`
      INSERT INTO meal_plan_items (
        id, meal_plan_id, user_id, day_number, meal_category, meal_name,
        food_items_json, portion_size, calories, protein, carbs, fat, fiber,
        estimated_cost_inr, instructions, alternatives_json, is_consumed
      ) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `mpitem-${userId}-${i}`, planId, userId,
      pm[0], pm[1], JSON.stringify(pm[2]), pm[3], pm[4], pm[5], pm[6], pm[7], pm[8], pm[9], pm[10], JSON.stringify(pm[11]), pm[12]
    );
  });

  // Sample notification
  db.prepare(`
    INSERT INTO notifications (id, user_id, title, message, type, is_read)
    VALUES (?, ?, ?, ?, ?, 0)
  `).run(
    `notif-${userId}-1`,
    userId,
    'Fresh Spinach nearing expiry',
    'Your pantry shows 250g Fresh Spinach (Palak) expiring in 2 days. Consider using it in dal palak or paneer bhurji.',
    'pantry'
  );
  db.prepare(`
    INSERT INTO notifications (id, user_id, title, message, type, is_read)
    VALUES (?, ?, ?, ?, ?, 0)
  `).run(
    `notif-${userId}-2`,
    userId,
    'Hydration check-in',
    'You have logged 1,500 ml of water today. Browser reminders only trigger while this tab is open.',
    'reminder'
  );
}

// Allow running directly via `npm run db:setup`
const isDirectRun = process.argv[1] && process.argv[1].includes('seed');
if (isDirectRun) {
  getDb();
  const demo = ensureDemoAccount();
  console.log(`NutriGuide AI database initialized. Curated foods loaded. Demo user: ${demo.email}`);
}
