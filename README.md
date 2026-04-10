<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# AI Trip Planner

This project is a Vite + React app that uses Firebase and Gemini.

## Local Development

**Prerequisites:** Node.js 20+

1. Install dependencies:
   `npm install`
2. Copy `.env.example` to `.env.local` and set:
   - `GEMINI_API_KEY`
3. Start dev server:
   `npm run dev`

## Deploy on Render (No-Error Setup)

This repository includes a `render.yaml` Blueprint so Render can auto-detect settings.

### Option A: Blueprint (recommended)

1. Push this repo to GitHub.
2. In Render, choose **New +** -> **Blueprint**.
3. Select this repo.
4. Add environment variable:
   - `GEMINI_API_KEY` = your Gemini API key
5. Deploy.

### Option B: Manual Static Site

If not using Blueprint, configure:
- **Environment:** `Node`
- **Build Command:** `npm ci && npm run build`
- **Publish Directory:** `dist`

And add env var:
- `GEMINI_API_KEY`
