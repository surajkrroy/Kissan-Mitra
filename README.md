# Kissan Mitra

A farmer-to-buyer marketplace prototype built with React, Node.js and Express.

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

**Status:** Academic team project / frontend and API prototype.
