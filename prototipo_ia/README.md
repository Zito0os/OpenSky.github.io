# Will It Rain On My Parade? — Chatbot + Weather

This project is a small static site with a chat UI that can consult OpenWeather and (optionally) a Google Generative API (Gemini-like) backend to recommend whether you should go out for an activity on a given day.

What I added in this session:

- Chat UI in `chatbot.html` (`#chat-panel`, `#chat-window`, `#chat-input`, `#send-btn`).
- Client logic in `chatbot.js` to gather `activity`, `date` and `city`, fetch weather from OpenWeather (geocoding + onecall), build a prompt and call a backend at `/api/chat`.
- Local heuristic fallback if backend or API fails.
- `server.js`: example Node + Express proxy that calls the Google Generative Language API (models/text-bison-001 or another model). This acts like a Gemini backend.

Quick setup

1. Install Node (12+) and dependencies:

   npm init -y
   npm install express node-fetch body-parser

2. Set environment variables required by the server:

   - `OPENWEATHER_API_KEY` — REQUIRED. Your OpenWeather API key (the server will proxy weather requests).
   - `GOOGLE_API_KEY` — OPTIONAL. API key for Google Generative Language API (Gemini-style) if you want LLM responses.
   - Optionally `MODEL` — e.g. `models/text-bison-001`.

   Example (PowerShell):

   $env:OPENWEATHER_API_KEY = 'tu_openweather_key'
   $env:GOOGLE_API_KEY = 'tu_google_key'  # opcional

3. Run the server locally:

   node server.js

   Or, if you use the included npm script (after creating package.json):

   npm start

4. Open the app in your browser (through the server):

   http://localhost:3000/chatbot.html

Notes on security

- Do NOT embed `OPENWEATHER_API_KEY` in client-side code. Set it on the server via environment variables.
- `server.js` will refuse to proxy weather if `OPENWEATHER_API_KEY` is not set; this prevents accidental key leaks.

5. Open `index.html` or `chatbot.html` in your browser. Use the chat panel to type a question (e.g., "¿Debo salir a hacer picnic?") after selecting activity, city and date.

Notes and security

- The OpenWeather API key is read from `window.OPENWEATHER_API_KEY`. This is for easy local testing only. Don't expose secret keys in production.
- For production, move weather API calls to the backend and secure the Google API key server-side.

Files changed/added

- Modified: `chatbot.html`, `chatbot.js`, `styles.css` (added chat panel and logic)
- Added: `server.js`, `README.md`

If you want, I can now:
- Move OpenWeather calls to the backend for better security.
- Add a nicer conversational prompt and streaming responses.
- Add unit tests for the local heuristic.

Tell me which of these you'd like next.
message.txt
3 KB