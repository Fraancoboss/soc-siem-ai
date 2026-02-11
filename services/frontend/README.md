# SOC-SIEM-AI Frontend

React + TypeScript + Vite frontend for the cybersecurity intelligence dashboard.

## Features

- Three-panel SOC-style layout:
  - Left: filters (`source`, `severity`, `category`)
  - Center: articles feed
  - Right: contextual AI chat sidebar (collapsed by default)
- Article cards from `GET /api/articles`
- Chat panel per article with backend enforcement:
  - `POST /api/chat/article`
- Pricing page:
  - `GET /pricing`
  - Upgrade via Stripe Checkout from `POST /api/billing/create-checkout-session`

## Environment

Create or edit `services/frontend/.env`:

```env
VITE_API_URL=http://localhost:8000/api
```

## Run

```bash
cd services/frontend
npm install
npm run dev
```

Open: `http://localhost:5173`

## Build

```bash
npm run build
npm run preview
```
