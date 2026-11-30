# Kissan Mitra | MERN + AI

A farmer-to-buyer marketplace prototype with a target MERN architecture and planned AI-powered agricultural services.

## Current features

- Homepage and marketplace
- Product details, cart and checkout interfaces
- Orders and order tracking interfaces
- Placeholder pages for mandi prices, login and registration
- Express backend with a health-check endpoint

The current repository contains a frontend prototype and a minimal API. Database integration, authentication, live mandi prices and persistent order processing are not established by the backend reviewed here.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, Vite, Tailwind CSS, React Router |
| Backend | Node.js, Express, CORS, dotenv |
| Development | npm, nodemon, ESLint, Git |
| Planned database | MongoDB |
| Planned AI services | Python-based forecasting and retrieval-augmented generation |

## AI integration — planned

- Mandi price forecasting using historical market data, evaluated against baseline predictions.
- Government schemes assistant using retrieval-augmented generation with citations to official sources.
- Optional plant disease classification, subject to dataset quality and evaluation.

These AI capabilities are not represented as implemented in the current repository.

## Project structure

```text
frontend/        React web application
  src/
    components/ Shared UI components
    pages/      Application screens
backend/
  server.js     Express entry point
```

## Run locally

Install a compatible Node.js version (Node.js 24 recommended), npm and Git.

```bash
git clone https://github.com/surajkrroy/Kissan-Mitra.git
cd Kissan-Mitra
```

Start the frontend in one terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (typically http://localhost:5173).

Start the backend in a separate terminal, from the repository root:

```bash
cd backend
npm install
npm run dev
```

The API defaults to http://localhost:5000. Set `PORT` in the backend environment if a different port is needed.

## API

| Method | Route | Purpose |
| --- | --- | --- |
| GET | / | Backend status |
| GET | /api/health | Health check |

```bash
curl http://localhost:5000/api/health
```

## Development checks

From the frontend directory, run `npm run build` and `npm run lint`.

## Next steps

- Connect frontend flows to the service APIs.
- Add database persistence and authentication.
- Add validation, error handling, integration tests and deployment documentation.

**Status:** Academic team project / frontend and API prototype; database and AI integration planned.
