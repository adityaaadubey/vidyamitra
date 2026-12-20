# VidyaMitra AI — Multilingual Visual Personal Tutor

Production-ready, Gemini-inspired personal visual AI tutor for learners across **English**, **Hindi (हिन्दी)**, and **Marathi (मराठी)** — featuring step-by-step KaTeX math solutions, live animated pencil Whiteboard Canvas, interactive STEM simulations, handwritten OCR & mistake detection, neural voice read-aloud, offline-capable PWA Vault, and full **"Add Your Own Anytime"** customization.

![VidyaMitra AI — Chat & Live Whiteboard Canvas](docs/media/screenshots/live-chat-canvas.png)

---

## Key Highlights

- **Multilingual Visual Teaching (`EN` / `हिन्दी` / `मराठी` + 10-language instant translation):** Natural everyday Indian analogies, KaTeX mathematical typesetting, short vs. detailed toggle, and expressive TTS voice playback.
- **Right-Side Gemini Canvas:** Live multi-step SVG pencil whiteboard animations, interactive STEM simulations (Circle & Radius, Pythagoras, Ohm's Law, Quadratic Graph, Pendulum), and Google-Search-grounded YouTube lecture discovery.
- **Handwritten Notes OCR & Mistake Engine:** Upload JPG/PNG/WebP/PDF notebook pages with OCR confidence scoring, editable preview, and exact wrong-step detection.
- **Add Your Own Anytime (Zero Redeploy Needed):**
  - **Bring Your Own Gemini API Key & Model (`Settings & Profile`):** Add, test (`POST /api/verify-key`), swap, or remove your personal Gemini API key & model override anytime in the browser — unlocks unlimited personal usage even if the server key is unset or hits quota.
  - **Custom Tutor Gems (`Explore Gems` & `Chat`):** Create, edit, and launch your own custom AI tutor personas and system instructions anytime.
  - **Custom Topics, Formulas, Quiz Questions & Study Links:** Add custom subjects/topics, custom offline formulas in STEM Lab, custom MCQ/Q&A questions in Practice Arena, custom YouTube/study links in Canvas Sources, and create/edit notes in Saved Vault.
- **Offline-Ready Installable PWA:** Service worker shell caching, offline Scientific Calculator, Linear/Quadratic Equation Solver, Function Grapher, Chemical Equation Balancer, Periodic Table, Unit Converter, and 45-second Speed Sprint.
- **Hardened Security:** Strict HTTP security headers + CSP, Zod input validation, attachment MIME/size enforcement, IP burst rate-limiting, cryptographic Firebase ID token verification, and owner-isolated Firestore Security Rules (`5/5` audit score).

---

## Quick Start (Local Development)

**Prerequisites:** Node.js 20+

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment (optional if entering your own key in Settings UI):**
   ```bash
   cp .env.example .env
   ```
   Set `GEMINI_API_KEY="AIza..."` in `.env` (or leave empty and paste your key anytime in **Settings & Profile** inside the app).
3. **Run development server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

---

## Production Build & Deployment

### Option 1: Google Cloud Run (1 Command)
```bash
gcloud run deploy vidyamitra-ai \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars="GEMINI_API_KEY=YOUR_GEMINI_API_KEY"
```
*(Or connect GitHub Cloud Build trigger using the included `cloudbuild.yaml` and `Dockerfile`.)*

### Option 2: Render (1-Click Blueprint)
Push to GitHub and connect the repo on Render — `render.yaml` automatically configures build (`npm ci && npm run build`), start (`npm start`), and health check (`/api/health`).

### Option 3: Docker / Railway / Fly.io / Any VPS
```bash
docker build -t vidyamitra-ai .
docker run -p 8080:8080 -e GEMINI_API_KEY="YOUR_GEMINI_API_KEY" vidyamitra-ai
```
Or direct Node runtime:
```bash
npm ci
npm run build
npm start
```

---

## Quality, Security & Audit Verification

```bash
npm run lint         # TypeScript strict typecheck (tsc --noEmit)
npm run lint:rules   # Firestore security rules static lint
npm test             # Unit test suite (math, chemistry, whiteboard, subject, share, BYOK)
npm audit            # Dependency vulnerability check (0 vulnerabilities)
npm run build        # Production Vite SPA + bundled Express server (dist/ + server.js)
```
