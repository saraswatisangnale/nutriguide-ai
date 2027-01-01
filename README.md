# NutriGuide AI — Intelligent Nutrition and Personalized Diet Planning Assistant

**NutriGuide AI** is a full-stack nutrition education, diet planning, and wellness tracking platform designed for Indian households, students, and everyday users.

> **Medical Disclaimer:** NutriGuide AI provides general nutrition education and wellness guidance. It is not a substitute for professional medical advice, diagnosis, or treatment.

---

## Key Features

- **Landing Page & Interactive Preview:** Modern editorial design with live Mifflin-St Jeor preview calculator.
- **Authentication & Privacy:** Registration, login, bcrypt password hashing, JWT + HttpOnly cookie sessions, isolated per-user SQLite records, account deletion, and guest demonstration mode.
- **6-Step Onboarding:** Personal info, lifestyle, fitness goals, multi-select dietary preferences (including Jain, vegan, gluten-free, lactose-free), allergies, Indian regional cuisines, and daily budget in ₹ INR.
- **Deterministic Nutrition Calculator:** Backend Mifflin-St Jeor BMR, TDEE, BMI, macronutrients, fiber, and hydration targets—with safety guardrails excluding adult deficit formulas for users under 18.
- **AI Nutrition Assistant:** Token-streamed chat powered by Groq, Google Gemini, or xAI Grok, with session management, markdown rendering, copy, regenerate, stop generation, voice input, and read-aloud TTS.
- **Personalized Diet Plan Generator:** 1-day, 7-day, budget, high-protein, vegetarian, and balanced Indian plans with dietary/allergy validation, single-meal swapping, diary logging, print/PDF, and grocery sync.
- **AI Food Scanner:** Upload or capture meal photographs for editable macro estimates with transparent estimation limitations.
- **Smart Barcode Scanner:** Live camera or manual barcode lookup via **Open Food Facts API**.
- **Food Diary & Curated Dataset:** Searchable curated Indian food reference dataset (IFCT/USDA references), optional USDA FoodData Central lookup, copy previous day, favorites, and source attribution.
- **Water Intake Tracker:** Animated water bottle fill, quick-add buttons (+100/250/500 ml), weekly chart, and prescribed fluid-restriction pause option.
- **AI Recipe Generator:** Ingredient-based Indian recipes with serving scaling, favorites, diary logging, and print support.
- **Smart Pantry & Grocery List:** Expiry tracking (never recommending expired foods), waste-reduction recipe generation, categorized grocery lists with duplicate merging, pantry exclusion, INR estimates, CSV export, and print support.
- **Food Comparison Tool:** Side-by-side comparison cards/table/bar chart with objective AI trade-off analysis (Paneer vs Tofu, Rice vs Roti, Oats vs Poha, etc.).
- **Budget-Friendly Planner:** ₹100 / ₹150 / ₹200 / ₹300 / custom daily budget planning with honest nutritional feasibility notes.
- **Progress Analytics, Insights & Reports:** Weight, calorie, macro, and hydration trend charts, database-grounded observations, and print-ready PDF/CSV reports.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Recharts, Lucide React, Framer Motion, React Markdown.
- **Backend:** Node.js 22+, Express.js, TypeScript, Zod validation, bcryptjs, JWT, CORS.
- **Database:** SQLite via built-in `node:sqlite` (`DatabaseSync`) for zero-native-addon portability in AI Studio & VS Code. An export-ready `prisma/schema.prisma` is also included for Prisma workflows.
- **AI Providers:**
  - Groq Cloud for fast text and structured generation through its OpenAI-compatible API.
  - Google Gemini through the official `@google/genai` SDK for food image analysis.
  - xAI Grok through its OpenAI-compatible API as an optional provider/fallback.

---

## Local Setup in Visual Studio Code

1. **Prerequisites:** Node.js 22.x or later and npm 10+.
2. **Install dependencies:**
   ```bash
   npm install
   ```
3. **Configure environment variables:**
   Configure the provider credentials and model selection in `.env` (never use `VITE_` prefixes for secrets):
   ```bash
   GROQ_API_KEY=your_groq_api_key
   GROQ_MODEL=openai/gpt-oss-20b
   AI_PROVIDER=groq
   AI_FALLBACK_ENABLED=false
   GEMINI_API_KEY=your_gemini_api_key
   GEMINI_MODEL=your_supported_gemini_model
   ```
   `GEMINI_API_KEY` is needed for food image analysis. `XAI_API_KEY` and `GROK_MODEL` are optional. `AI_FALLBACK_ENABLED=true` enables fallback for newly initialized settings; users must also enable fallback and data consent in Settings. Existing saved provider choices are preserved.
4. **Initialize & seed the database:**
   ```bash
   npm run db:setup
   ```
5. **Run the full-stack application:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.
6. **Run automated unit tests:**
   ```bash
   npm test
   ```

---

## Architecture & Documentation

See [`docs/architecture.md`](docs/architecture.md) for all Mermaid diagrams:
- System architecture diagram
- Use case diagram
- Data Flow Diagram (Level 0 & Level 1)
- Entity Relationship Diagram
- AI diet plan generation workflow
- Food image recognition workflow
- Authentication workflow

---

## Security & Responsible AI Notes

- All AI API keys stay strictly on the server inside environment variables (never exposed in client bundles or `VITE_*` variables).
- All database queries use parameterized prepared statements.
- Protected endpoints verify authenticated user sessions and isolate records by `user_id`.
- Allergies and dietary preferences are validated server-side on generated meal plans.
- Image analysis clearly notes that hidden ingredients, oils, and allergens cannot be reliably detected from photographs.
