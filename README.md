# VidyaMitra AI — Gemini-Style Personal Visual Tutor

Multilingual AI personal tutor for learners across all levels in **English**, **Hindi (हिन्दी)**, and **Marathi (मराठी)** — featuring a Google Gemini-inspired interface, live animated pencil whiteboard Canvas, interactive STEM simulations, step-by-step mistake detection, voice input/read-aloud, and an offline-capable Saved Vault.

## Quick Start

**Prerequisites:** Node.js 20+

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure your Gemini API key in `.env` (see `.env.example`):
   ```env
   GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
   ```
3. Start the full-stack development server:
   ```bash
   npm run dev
   ```
4. Verify types, Firestore security rules, and unit tests:
   ```bash
   npm run lint
   npm run lint:rules
   npm test
   ```
