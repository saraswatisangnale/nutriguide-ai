# NutriGuide AI — Architecture & Design Diagrams

## 1. System Architecture

```mermaid
flowchart LR
  U[User Browser] -->|HTTPS / SPA| FE[React + Vite + Tailwind v4]
  FE -->|REST + SSE + HttpOnly Cookie / Bearer JWT| BE[Express.js Server]
  BE --> AUTH[Auth & CSRF Middleware]
  BE --> CALC[Deterministic Nutrition Engine]
  BE --> DB[(SQLite Relational DB)]
  BE --> AI[Unified AI Service]
  AI -->|Text generation| GROQ[Groq Cloud API]
  AI -->|Image analysis| GEM[Google Gemini Interactions API]
  AI -->|Optional fallback| GROK[xAI Grok API]
  BE --> OFF[Open Food Facts API]
  BE --> USDA[USDA FoodData Central Optional]
```

## 2. Use Case Diagram

```mermaid
flowchart TB
  User((User))
  User --> UC1[Register / Login / Demo Mode]
  User --> UC2[6-Step Nutrition Onboarding]
  User --> UC3[Calculate BMI / BMR / TDEE]
  User --> UC4[Log Daily Meals & Water]
  User --> UC5[Chat with AI Assistant]
  User --> UC6[Generate Personalized Diet Plan]
  User --> UC7[Scan Food Photo or Barcode]
  User --> UC8[Manage Pantry & Grocery List]
  User --> UC9[Compare Foods & Plan Budget INR]
  User --> UC10[Export PDF / CSV Reports]
```

## 3. Data Flow Diagram — Level 0

```mermaid
flowchart LR
  U((User)) -->|Profile, Logs, Photos, Prompts| SYS[NutriGuide AI System]
  SYS -->|Targets, Meal Plans, Charts, Reports| U
  SYS -->|Structured Prompts / Images| AI[Gemini / Grok AI]
  AI -->|Validated JSON / SSE Stream| SYS
  SYS -->|Barcode Code| OFF[Open Food Facts]
  OFF -->|Product Nutrition Label| SYS
```

## 4. Data Flow Diagram — Level 1

```mermaid
flowchart TD
  U((User)) --> P1[1.0 Auth & Profile]
  U --> P2[2.0 Nutrition Calculator]
  U --> P3[3.0 Food & Water Logging]
  U --> P4[4.0 AI Planning & Scanner]
  U --> P5[5.0 Pantry & Grocery Sync]
  U --> P6[6.0 Analytics & Reports]

  P1 --> D1[(Users / Profiles / Settings)]
  P2 --> D1
  P3 --> D2[(Food Logs / Water / Weight)]
  P4 --> D3[(Meal Plans / Recipes / Chats)]
  P5 --> D4[(Pantry / Grocery Lists)]
  P6 --> D2
  P6 --> D3
  P6 --> D4
```

## 5. Entity Relationship Diagram

```mermaid
erDiagram
  USERS ||--|| USER_PROFILES : has
  USERS ||--|| DIETARY_PREFERENCES : has
  USERS ||--|| HEALTH_PREFERENCES : has
  USERS ||--|| USER_SETTINGS : has
  USERS ||--o{ FOOD_LOGS : records
  USERS ||--o{ WATER_LOGS : records
  USERS ||--o{ WEIGHT_LOGS : records
  USERS ||--o{ CHAT_SESSIONS : owns
  CHAT_SESSIONS ||--o{ CHAT_MESSAGES : contains
  USERS ||--o{ MEAL_PLANS : generates
  MEAL_PLANS ||--o{ MEAL_PLAN_ITEMS : includes
  USERS ||--o{ RECIPES : saves
  USERS ||--o{ PANTRY_ITEMS : manages
  USERS ||--o{ GROCERY_LISTS : creates
  GROCERY_LISTS ||--o{ GROCERY_ITEMS : contains
```

## 6. AI Diet Plan Generation Workflow

```mermaid
sequenceDiagram
  actor User
  participant FE as Frontend
  participant BE as Express API
  participant Val as Dietary & Allergy Validator
  participant AI as Gemini / Grok
  participant DB as SQLite

  User->>FE: Choose plan type & INR budget
  FE->>BE: POST /api/ai/generate-meal-plan
  BE->>DB: Load profile, diet, allergies & targets
  BE->>AI: Structured JSON schema prompt
  AI-->>BE: Meal plan JSON
  BE->>Val: Zod parse + allergy/diet conflict scan
  Val-->>BE: Validated plan + any warnings
  BE->>DB: Persist meal_plans & meal_plan_items
  BE-->>FE: Return saved plan + safety warnings
```

## 7. Food Image Recognition Workflow

```mermaid
sequenceDiagram
  actor User
  participant FE as Food Scanner UI
  participant BE as Express API
  participant AI as Vision Provider

  User->>FE: Upload or capture meal photo
  FE->>BE: POST /api/ai/analyze-food (base64 data URL)
  BE->>AI: Multimodal image + JSON schema
  AI-->>BE: Items, portion estimates, macros & limitations
  BE-->>FE: Return editable estimates
  User->>FE: Correct items / portions & confirm
  FE->>BE: POST /api/food-logs
```

## 8. Authentication Workflow

```mermaid
sequenceDiagram
  actor User
  participant FE as React App
  participant BE as Auth API
  participant DB as SQLite

  User->>FE: Enter email & password
  FE->>BE: POST /api/auth/login
  BE->>DB: Lookup user & verify bcrypt hash
  BE-->>FE: Set HttpOnly; Secure; SameSite=None cookie + in-memory JWT
  FE->>BE: Subsequent requests include cookie + Bearer token + CSRF header
  BE-->>FE: Isolated user-scoped records
```
