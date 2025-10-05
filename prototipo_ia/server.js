// Simple Express proxy for OpenWeather and optional Google Generative API
// Usage: set OPENWEATHER_API_KEY and optionally GOOGLE_API_KEY in environment, then `node server.js`
const express = require('express');
const bodyParser = require('body-parser');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, '..'))); // serve static site (parent folder)

// Simple dynamic fetch wrapper: use global fetch if available, otherwise dynamic-import node-fetch
async function sfetch(url, opts) {
  if (typeof global.fetch === 'function') return global.fetch(url, opts);
  const nf = await import('node-fetch');
  return nf.default(url, opts);
}

function ensureKey() {
  if (!process.env.OPENWEATHER_API_KEY) {
    throw new Error('OPENWEATHER_API_KEY not set in environment');
  }
}

// GET /api/weather?city=NAME OR ?lat=..&lon=..
app.get('/api/weather', async (req, res) => {
  try {
    ensureKey();
    const OW_KEY = process.env.OPENWEATHER_API_KEY;
    const { city, lat, lon, date } = req.query;

    let targetLat = lat, targetLon = lon, name = city;

    if (!targetLat || !targetLon) {
      if (!city) return res.status(400).json({ error: 'Provide city or lat+lon' });
      // geocode
      const gurl = `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(city)}&limit=1&appid=${OW_KEY}`;
      const gres = await sfetch(gurl);
      const gj = await gres.json();
      if (!Array.isArray(gj) || gj.length === 0) return res.status(404).json({ error: 'City not found' });
      targetLat = gj[0].lat; targetLon = gj[0].lon; name = gj[0].name;
    }

    const oneUrl = `https://api.openweathermap.org/data/3.0/onecall?lat=${targetLat}&lon=${targetLon}&exclude=minutely,alerts&units=metric&lang=es&appid=${OW_KEY}`;
    const oneRes = await sfetch(oneUrl);
    const oneJson = await oneRes.json();

    // If a specific datetime was requested, try to find the nearest hourly entry
    let requested = null;
    if (date) {
      try {
        const dt = new Date(date).getTime();
        if (!isNaN(dt) && Array.isArray(oneJson.hourly)) {
          let nearest = oneJson.hourly.reduce((acc, h) => {
            const diff = Math.abs((h.dt*1000) - dt);
            if (!acc || diff < acc.diff) return { hour: h, diff };
            return acc;
          }, null);
          requested = { nearest: nearest ? nearest.hour : null };
        }
      } catch (e) { /* ignore */ }
    }

    res.json({ name, lat: targetLat, lon: targetLon, onecall: oneJson, requested });
  } catch (err) {
    console.error('/api/weather error', err);
    res.status(500).json({ error: err.message || String(err) });
  }
});

// POST /api/chat  { prompt }
// If GOOGLE_API_KEY is set, this will attempt to call the Google Generative API (simple API-key flow).
// Otherwise it will perform a local heuristic recommendation using the weather proxy above.
app.post('/api/chat', async (req, res) => {
  try {
    const { prompt } = req.body || {};
    if (!prompt) return res.status(400).json({ error: 'prompt required' });

    // Try to parse activity/city/date from prompt text (simple regexes)
    const matchAct = prompt.match(/Actividad:\s*(.+)/i);
    const matchCity = prompt.match(/Ciudad:\s*(.+)/i);
    const matchDate = prompt.match(/Fecha:\s*(.+)/i);
    const activity = matchAct ? matchAct[1].trim() : null;
    const city = matchCity ? matchCity[1].trim() : null;
    const dateIso = matchDate ? matchDate[1].trim() : null;

    if (process.env.GOOGLE_API_KEY) {
      // Attempt a simple key-based call to Google's Generative API (best-effort). If this fails, fallback to local.
      try {
        const body = {
          // This structure follows Google generative language: adjust if you use a different model/version
          "model": process.env.MODEL || 'models/text-bison-001',
          "input": prompt
        };
        const gurl = `https://generativelanguage.googleapis.com/v1beta2/models/${encodeURIComponent(body.model)}:generate?key=${process.env.GOOGLE_API_KEY}`;
        const gres = await sfetch(gurl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: body.input }) });
        const gj = await gres.json();
        // Attempt to extract text
        const text = (gj && (gj.candidates && gj.candidates[0] && gj.candidates[0].output) ) || gj.output || JSON.stringify(gj);
        return res.json({ text });
      } catch (gerr) {
        console.warn('Google generative call failed, falling back to local analyzer', gerr.message || gerr);
      }
    }

    // Local fallback: call our /api/weather to get data then run simple heuristic
    if (!city) return res.status(400).json({ error: 'City not found in prompt; local fallback requires a city' });
    // Call internal weather endpoint
    const weatherUrl = `http://localhost:${PORT}/api/weather?city=${encodeURIComponent(city)}${dateIso?`&date=${encodeURIComponent(dateIso)}`:''}`;
    const wres = await sfetch(weatherUrl);
    const wj = await wres.json();

    // Heuristic: inspect daily[0] or current
    let cond = 'desconocida', temp = null, rain = 0, wind = 0;
    if (wj.onecall && Array.isArray(wj.onecall.daily) && wj.onecall.daily.length) {
      const d = wj.onecall.daily[0];
      cond = d.weather && d.weather[0] ? d.weather[0].description : cond;
      temp = d.temp ? Math.round(d.temp.day) : temp;
      rain = d.rain || 0;
      wind = d.wind_speed || 0;
    } else if (wj.onecall && wj.onecall.current) {
      const c = wj.onecall.current;
      cond = c.weather && c.weather[0] ? c.weather[0].description : cond;
      temp = c.temp ? Math.round(c.temp) : temp;
      rain = (c.rain && (c.rain['1h'] || c.rain['3h'])) || 0;
      wind = c.wind_speed || 0;
    }

    let decision = 'Considerar otro día';
    let reasons = [];
    if (/tormenta|storm|thunder/i.test(cond)) { decision = 'No salir'; reasons.push('Tormentas'); }
    else if (rain > 2 || /lluv/i.test(cond)) { decision = 'No salir'; reasons.push('Probabilidad de lluvia'); }
    else if (wind > 12) { decision = 'No salir'; reasons.push('Viento fuerte'); }
    else if (temp !== null && (temp < -5 || temp > 40)) { decision = 'Considerar otro día'; reasons.push(`Temperatura extrema: ${temp}°C`); }
    else { decision = 'Salir'; reasons.push('Condiciones favorables'); }

    const out = `${decision}. Motivos: ${reasons.join(', ')}. Clima: ${cond}${temp!==null?`, ${temp}°C`:''}${wind?`, viento ${wind} m/s`:''}${rain?`, lluvia ${rain}mm`:''}`;
    res.json({ text: out });

  } catch (err) {
    console.error('/api/chat error', err);
    res.status(500).json({ error: err.message || String(err) });
  }
});

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
  console.log('Endpoints: GET /api/weather?city=...  POST /api/chat {prompt}');
});
