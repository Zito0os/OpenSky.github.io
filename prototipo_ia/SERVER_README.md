Local server proxy for the prototype

Prerequisites
- Node.js (v14+) and npm installed locally.

Setup (PowerShell)

1. From the `prototipo_ia` folder run:

   npm install

2. Copy `.env.example` to `.env` and set your `OPENWEATHER_API_KEY` (required). Optionally set `GOOGLE_API_KEY`.

   Copy-Item .env.example .env; # open and edit .env with your keys

3. Start the server:

   node server.js

The server will serve static files from the parent folder and expose two endpoints:
- GET /api/weather?city=NAME  (or lat & lon)
- POST /api/chat  { prompt }

Notes
- For security, avoid committing `.env` to source control.
- The Google Generative call in this example uses a simple API-key flow; in production prefer a service-account approach.
