// Shared prototype AI helpers (for browser use)
// Centralized parsing, weather fetch fallback, heuristics, and DOM helpers

// extract city from free text
function extractCityFromText(text) {
    if (!text) return null;
    const clean = text.trim();
    const stopWords = new Set(["hoy","mañana","manana","pasado","ayer","ahora","próximo","proximo","esta",
        "lunes","martes","miercoles","miércoles","jueves","viernes","sabado","sábado","domingo"]);
    const pat = /(?:clima|tiempo|pronostico|pronóstico)(?:\s+(?:de|en))?\s+([A-Za-zÀ-ÖØ-öø-ÿ\u00C0-\u017F][A-Za-zÀ-ÖØ-öø-ÿ0-9\u00C0-\u017F\s'\-\.]*)?(?=\s+(?:hoy|mañana|manana|pasado|ayer|en|a|el|la|los|las|\d{1,2}|$))/i;
    const m1 = clean.match(pat);
    if (m1 && m1[1]) {
        const cand = m1[1].trim().replace(/[\.,;!?]$/,'');
        if (cand && cand.length>1) return cand;
    }
    const re = /(?:\ben\b|\ben la\b|\ben el\b|\ben los\b|\ben las\b)\s+([A-Za-zÀ-ÖØ-öø-ÿ\u00C0-\u017F\s'\-\.]+)/i;
    const m = clean.match(re);
    if (m && m[1]) {
        const cand = m[1].trim().replace(/[\.,;!?]$/,'');
        const last = cand.split(/\s+/).pop().toLowerCase();
        if (!stopWords.has(last)) return cand;
    }
    const pat2 = /\bde\s+([A-Za-zÀ-ÖØ-öø-ÿ\u00C0-\u017F][A-Za-zÀ-ÖØ-öø-ÿ0-9\u00C0-\u017F\s'\-\.]*)?(?=\s+(?:hoy|mañana|manana|pasado|ayer|en|a|el|la|los|las|\d{1,2}|$))/i;
    const m2 = clean.match(pat2);
    if (m2 && m2[1]) {
        const cand = m2[1].trim().replace(/[\.,;!?]$/,'');
        const last = cand.split(/\s+/).pop().toLowerCase();
        if (!stopWords.has(last)) return cand;
    }
    const lastWord = clean.split(/\s+/).pop().replace(/[\.,;!?]$/,'').toLowerCase();
    if (lastWord && lastWord.length > 2 && /^[A-Za-zÀ-ÖØ-öø-ÿ'-]+$/.test(lastWord) && !stopWords.has(lastWord)) return lastWord;
    return null;
}

function parseUserQuestion(text) {
    text = (text||'').trim();
    const lower = text.toLowerCase();
    const result = { intent: 'general_weather', city: null, date: null, time: null, activity: null };
    const city = extractCityFromText(text);
    if (city) result.city = city;
    const timeRe = /(?:a las|a la)?\s*(\d{1,2})(?::(\d{2}))?/i;
    const tm = text.match(timeRe);
    if (tm) { result.time = { hour: parseInt(tm[1],10), minute: tm[2] ? parseInt(tm[2],10) : 0 }; }
    if (lower.includes('hoy')) result.date = new Date();
    else if (lower.includes('mañana') || lower.includes('manana')) { const d = new Date(); d.setDate(d.getDate()+1); result.date = d; }
    const activitiesList = ['correr','acampar','camping','picnic','playa','senderismo','bicicleta','bici','concierto','paseo','pasear'];
    for (const a of activitiesList) if (lower.includes(a)) { result.activity = a; break; }
    if (/(mejor dia|qué día|que dia|mejor para)/i.test(lower) && result.activity) result.intent = 'recommend_day_for_activity';
    if (/temperatur|grados|temp(eratur)?a/i.test(lower) && (result.time || /hora|a las|a la/i.test(lower))) result.intent = 'temperature_at_time';
    return result;
}

// Client-side weather fetch fallback (geocode + onecall)
async function fetchWeatherForCity(city, dateIso) {
    const params = new URLSearchParams({ city });
    if (dateIso) params.set('date', dateIso);
    try {
        const res = await fetch(`/api/weather?${params.toString()}`);
        if (res.ok) return await res.json();
    } catch (err) { console.warn('/api/weather not available', err && err.message); }
    try {
        const key = (typeof API_KEY !== 'undefined' && API_KEY) ? API_KEY : 'f8271a2242533d5f7cf924e0b32cfc3e';
        const geo = await fetch(`https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(city)}&limit=1&appid=${key}`);
        const geoJson = await geo.json();
        if (!Array.isArray(geoJson) || geoJson.length === 0) throw new Error('City not found');
        const { lat, lon, name } = geoJson[0];
        const one = await fetch(`https://api.openweathermap.org/data/3.0/onecall?lat=${lat}&lon=${lon}&exclude=minutely,alerts&units=metric&lang=es&appid=${key}`);
        const oneJson = await one.json();
        return { name, lat, lon, onecall: oneJson };
    } catch (err) { throw new Error('No weather data: ' + (err && err.message)); }
}

function recommendDayForActivity(onecall, activity) {
    if (!onecall || !Array.isArray(onecall.daily)) return { reason: 'No data', day: null };
    let best = null, bestScore = -Infinity;
    for (const d of onecall.daily.slice(0,7)) {
        const pop = d.pop || 0; const tempDay = d.temp && d.temp.day ? d.temp.day : ((d.temp && d.temp.max) ? (d.temp.max + d.temp.min)/2 : null); const wind = d.wind_speed || 0;
        let score = 100 - (pop*100);
        if (tempDay!=null) { const comfort = Math.max(0, 1 - Math.abs(20 - tempDay)/20); score += comfort * 30; }
        score -= wind * 5;
        if (score > bestScore) { bestScore = score; best = d; }
    }
    return { day: best, score: bestScore };
}

function summarizeWeather(weatherData, dateIso) {
    if (!weatherData) return { error: 'No weather data' };
    const oc = weatherData.onecall || weatherData;
    const now = oc.current || null;
    let target = null;
    if (dateIso) {
        const tms = Date.parse(dateIso);
        if (!isNaN(tms)) {
            const unix = Math.floor(tms/1000);
            if (Array.isArray(oc.hourly) && oc.hourly.length) {
                let nearest = oc.hourly.reduce((prev, cur) => Math.abs(cur.dt - unix) < Math.abs(prev.dt - unix) ? cur : prev, oc.hourly[0]);
                target = { scope: 'hourly', data: nearest };
            }
            if (!target && Array.isArray(oc.daily) && oc.daily.length) {
                let day = oc.daily.find(d => d.dt === Math.floor(unix/86400)*86400) || oc.daily[0];
                target = { scope: 'daily', data: day };
            }
        }
    }
    if (!target) {
        if (now) target = { scope: 'current', data: now };
        else if (Array.isArray(oc.daily) && oc.daily.length) target = { scope: 'daily', data: oc.daily[0] };
        else if (Array.isArray(oc.hourly) && oc.hourly.length) target = { scope: 'hourly', data: oc.hourly[0] };
    }
    const d = target && target.data ? target.data : {};
    const get = (k, alt) => (d[k] !== undefined ? d[k] : (now && now[k] !== undefined ? now[k] : alt));
    const temp = get('temp', null);
    const feels_like = get('feels_like', null);
    const humidity = get('humidity', null);
    const dew_point = get('dew_point', null);
    const pressure = get('pressure', null);
    const clouds = get('clouds', null);
    const visibility = get('visibility', null);
    const wind_speed = get('wind_speed', (d.wind ? d.wind.speed : (now && now.wind_speed) || null));
    const wind_deg = get('wind_deg', null);
    const pop = d.pop !== undefined ? d.pop : (d.probability_of_precipitation !== undefined ? d.probability_of_precipitation : null);
    const rain = (d.rain && (typeof d.rain === 'number')) ? d.rain : (d.rain && d.rain['1h'] ? d.rain['1h'] : (d.rain && d.rain['3h'] ? d.rain['3h'] : null));
    const snow = (d.snow && (typeof d.snow === 'number')) ? d.snow : (d.snow && d.snow['1h'] ? d.snow['1h'] : null);
    const uvi = d.uvi !== undefined ? d.uvi : (now && now.uvi !== undefined ? now.uvi : null);
    const weatherDesc = (d.weather && d.weather[0] && d.weather[0].description) ? d.weather[0].description : ((now && now.weather && now.weather[0]) ? now.weather[0].description : 'desconocida');
    const sunrise = d.sunrise || (oc.daily && oc.daily[0] && oc.daily[0].sunrise) || null;
    const sunset = d.sunset || (oc.daily && oc.daily[0] && oc.daily[0].sunset) || null;
    return {
        scope: target.scope,
        summary: weatherDesc,
        temp,
        feels_like,
        humidity,
        dew_point,
        pressure,
        clouds,
        visibility,
        wind_speed,
        wind_deg,
        pop,
        rain,
        snow,
        uvi,
        sunrise,
        sunset,
        raw: d
    };
}

function formatWeatherSummary(obj, city, dateIso) {
    if (!obj) return 'No hay datos del clima disponibles.';
    if (obj.error) return `Error: ${obj.error}`;
    const parts = [];
    if (city) parts.push(`Ciudad: ${city}`);
    if (dateIso) parts.push(`Fecha: ${new Date(dateIso).toLocaleString()}`);
    parts.push(`Condición: ${obj.summary || 'desconocida'}`);
    if (obj.temp !== null && obj.temp !== undefined) parts.push(`Temp: ${Math.round(obj.temp)}°C`);
    if (obj.feels_like !== null && obj.feels_like !== undefined) parts.push(`Sensación: ${Math.round(obj.feels_like)}°C`);
    if (obj.humidity !== null && obj.humidity !== undefined) parts.push(`Humedad: ${Math.round(obj.humidity)}%`);
    if (obj.pop !== null && obj.pop !== undefined) parts.push(`Prob. precip.: ${Math.round(obj.pop*100)}%`);
    if (obj.rain !== null && obj.rain !== undefined) parts.push(`Lluvia: ${obj.rain} mm`);
    if (obj.snow !== null && obj.snow !== undefined) parts.push(`Nieve: ${obj.snow} mm`);
    if (obj.wind_speed !== null && obj.wind_speed !== undefined) parts.push(`Viento: ${obj.wind_speed} m/s`);
    if (obj.uvi !== null && obj.uvi !== undefined) parts.push(`Índice UV: ${obj.uvi}`);
    if (obj.dew_point !== null && obj.dew_point !== undefined) parts.push(`Punto de rocío: ${Math.round(obj.dew_point)}°C`);
    if (obj.pressure !== null && obj.pressure !== undefined) parts.push(`Presión: ${obj.pressure} hPa`);
    if (obj.clouds !== null && obj.clouds !== undefined) parts.push(`Nubosidad: ${obj.clouds}%`);
    if (obj.visibility !== null && obj.visibility !== undefined) parts.push(`Visibilidad: ${obj.visibility} m`);
    if (obj.sunrise) parts.push(`Amanecer: ${new Date(obj.sunrise*1000).toLocaleTimeString()}`);
    if (obj.sunset) parts.push(`Atardecer: ${new Date(obj.sunset*1000).toLocaleTimeString()}`);
    return parts.join(' · ');
}

// DOM helper: append a structured message to the chat window safely (no innerHTML)
function appendStructuredMessage(parts, from='bot') {
    try {
        const chatWindow = document.getElementById('chat-window');
        if (!chatWindow) return null;
        const msg = document.createElement('div');
        msg.className = `chat-message ${from}`;
        const container = document.createElement('div');
        container.className = 'structured-message';
        parts.forEach(p => {
            const line = document.createElement('div');
            line.className = 'structured-line';
            line.textContent = p;
            container.appendChild(line);
        });
        msg.appendChild(container);
        chatWindow.appendChild(msg);
        chatWindow.scrollTop = chatWindow.scrollHeight;
        return msg;
    } catch (e) { console.warn('appendStructuredMessage failed', e); return null; }
}

function appendStructuredFromString(formatted, from='bot') {
    if (!formatted) return appendStructuredMessage(['Sin datos'], from);
    const parts = String(formatted).split(' · ').map(s => s.trim()).filter(Boolean);
    return appendStructuredMessage(parts, from);
}

function appendCarousel(cards, bestDt, from='bot') {
    try {
        const chatWindow = document.getElementById('chat-window'); if (!chatWindow) return null;
        const msg = document.createElement('div'); msg.className = `chat-message ${from}`;
        msg.classList.add('recommendation-block');
        const carousel = document.createElement('div'); carousel.className = 'weather-carousel';
        cards.forEach(c => {
            const card = document.createElement('div'); card.className = 'weather-card';
            if (bestDt && c.dt === bestDt) card.classList.add('best');
            const dtitle = document.createElement('div'); dtitle.className = 'card-date'; dtitle.textContent = c.date || '';
            const tline = document.createElement('div'); tline.className = 'card-temp'; tline.textContent = (c.temp!==null && c.temp!==undefined) ? Math.round(c.temp)+'°C' : 'N/A';
            const pop = document.createElement('div'); pop.className = 'card-pop'; pop.textContent = c.pop!==undefined && c.pop!==null ? Math.round(c.pop*100)+'%':'N/A';
            const wind = document.createElement('div'); wind.className = 'card-wind'; wind.textContent = c.wind!==undefined && c.wind!==null ? (Number(c.wind).toFixed(2) + ' m/s') : 'N/A';
            const cond = document.createElement('div'); cond.className = 'card-cond'; cond.textContent = c.cond || '';
            card.appendChild(dtitle); card.appendChild(cond); card.appendChild(tline); card.appendChild(pop); card.appendChild(wind);
            carousel.appendChild(card);
        });
        msg.appendChild(carousel);
        chatWindow.appendChild(msg);
        chatWindow.scrollTop = chatWindow.scrollHeight;
        return msg;
    } catch (e) { console.warn('appendCarousel failed', e); return null; }
}

function appendBestDayCard(best, from='bot') {
    try {
        const chatWindow = document.getElementById('chat-window'); if (!chatWindow) return null;
        const msg = document.createElement('div'); msg.className = `chat-message ${from}`;
        msg.classList.add('recommendation-block');

        const card = document.createElement('div'); card.className = 'best-day-card';
        const header = document.createElement('div'); header.className = 'best-day-header'; header.textContent = 'Mejor día — ' + (best.date || 'Mejor día');
        const cond = document.createElement('div'); cond.className = 'best-day-cond'; cond.textContent = best.cond || '';
        const temps = document.createElement('div'); temps.className = 'best-day-temps'; temps.textContent = (best.temp!==null && best.temp!==undefined) ? Math.round(best.temp)+'°C' : 'N/A';
        const details = document.createElement('div'); details.className = 'best-day-details';
        const pop = document.createElement('div'); pop.textContent = 'Prob. lluvia: ' + (best.pop!==undefined && best.pop!==null ? Math.round(best.pop*100)+'%':'N/A');
        const wind = document.createElement('div'); wind.textContent = 'Viento: ' + (best.wind!==undefined && best.wind!==null ? (Number(best.wind).toFixed(2) + ' m/s') : 'N/A');
        const uvi = document.createElement('div'); uvi.textContent = 'Índice UV: ' + (best.uvi!==undefined && best.uvi!==null ? best.uvi : 'N/A');
        details.appendChild(pop); details.appendChild(wind); details.appendChild(uvi);

        card.appendChild(header); card.appendChild(cond); card.appendChild(temps); card.appendChild(details);

        // inline short recommendation
        try {
            const btemp = (best.temp!==null && best.temp!==undefined) ? Number(best.temp) : null;
            const bwind = (best.wind!==null && best.wind!==undefined) ? Number(best.wind) : 0;
            const brain = best.pop!==undefined && best.pop!==null ? best.pop : 0;
            let decision = 'Considerar otro día';
            const reasons = [];
            const lc = String(best.cond||'').toLowerCase();
            if (lc.includes('torment') || lc.includes('thunder') || lc.includes('storm')) { decision = 'No salir'; reasons.push('Tormentas'); }
            else if (brain > 0.3 || lc.includes('lluv')) { decision = 'No salir'; reasons.push('Probabilidad de lluvia'); }
            else if (bwind > 12) { decision = 'No salir'; reasons.push('Viento fuerte'); }
            else if (btemp !== null && (btemp < -5 || btemp > 40)) { decision = 'Considerar otro día'; reasons.push(`Temperatura: ${btemp}°C`); }
            else { decision = 'Salir'; reasons.push('Condiciones favorables'); }

            const recWrap = document.createElement('div'); recWrap.className = 'best-day-recommendation';
            const recDecision = document.createElement('div'); recDecision.className = 'best-rec-decision'; recDecision.textContent = decision + '.';
            const recReasons = document.createElement('div'); recReasons.className = 'best-rec-reasons'; recReasons.textContent = 'Motivos: ' + (reasons.length ? reasons.join(', ') : 'N/A');
            const recMeta = document.createElement('div'); recMeta.className = 'best-rec-meta';
            const tempText = btemp!==null? `${Math.round(btemp)}°C` : 'N/A';
            const windText = (typeof bwind === 'number') ? `${bwind.toFixed(2)} m/s` : 'N/A';
            recMeta.textContent = `Clima: ${best.cond || 'desconocido'}, ${tempText}, viento ${windText}`;
            recWrap.appendChild(recDecision); recWrap.appendChild(recReasons); recWrap.appendChild(recMeta);
            card.appendChild(recWrap);
        } catch (e) { /* ignore */ }

        msg.appendChild(card);
        chatWindow.appendChild(msg);
        chatWindow.scrollTop = chatWindow.scrollHeight;
        return msg;
    } catch (e) { console.warn('appendBestDayCard failed', e); return null; }
}

function clearRecommendationBlocks() {
    try {
        const chatWindow = document.getElementById('chat-window'); if (!chatWindow) return;
        const old = chatWindow.querySelectorAll('.recommendation-block');
        old.forEach(n => n.remove());
    } catch (e) { console.warn('clearRecommendationBlocks failed', e); }
}

function appendSearchHeader(activity, city, days=7, from='bot') {
    try {
        if (typeof clearRecommendationBlocks === 'function') clearRecommendationBlocks();
        const chatWindow = document.getElementById('chat-window'); if (!chatWindow) return null;
        const msg = document.createElement('div'); msg.className = `chat-message ${from} recommendation-block`;
        const header = document.createElement('div'); header.className = 'search-header';
        header.textContent = `Buscando el mejor día para "${activity}" en ${city} (próximos ${days} días)...`;
        const subtitle = document.createElement('div'); subtitle.className = 'search-subtitle'; subtitle.textContent = 'Consultando pronósticos y analizando condiciones...';
        msg.appendChild(header); msg.appendChild(subtitle);
        chatWindow.appendChild(msg);
        chatWindow.scrollTop = chatWindow.scrollHeight;
        return msg;
    } catch (e) { console.warn('appendSearchHeader failed', e); return null; }
}

// Build a structured recommendation object (used to render separate fields)
function getRecommendationObject(activity, dateIso, city, weatherData) {
    // replicate logic from localRecommendationAnalyzer but return structured data
    let cond = 'desconocida', temp = null, rain = 0, wind = 0;
    const oc = (weatherData && weatherData.onecall) ? weatherData.onecall : weatherData;
    if (oc && oc.daily && oc.daily.length) {
        const d = oc.daily[0]; cond = d.weather && d.weather[0] ? d.weather[0].description : cond; temp = d.temp ? Math.round(d.temp.day) : temp; rain = d.rain || 0; wind = d.wind_speed || 0;
    } else if (oc && oc.current) {
        cond = oc.current.weather && oc.current.weather[0] ? oc.current.weather[0].description : cond; temp = oc.current.temp ? Math.round(oc.current.temp) : temp; rain = (oc.current.rain && (oc.current.rain['1h'] || oc.current.rain['3h'])) || 0; wind = oc.current.wind ? oc.current.wind.speed : 0;
    }
    let decision = 'Considerar otro día'; let reasons = [];
    if (String(cond).toLowerCase().includes('tormenta') || String(cond).toLowerCase().includes('thunder') || String(cond).toLowerCase().includes('storm')) { decision = 'No salir'; reasons.push('Tormentas'); }
    else if (rain > 2 || String(cond).toLowerCase().includes('lluv')) { decision = 'No salir'; reasons.push('Probabilidad de lluvia'); }
    else if (wind > 12) { decision = 'No salir'; reasons.push('Viento fuerte'); }
    else if (temp !== null && (temp < -5 || temp > 40)) { decision = 'Considerar otro día'; reasons.push(`Temperatura extrema: ${temp}\u00b0C`); }
    else { decision = 'Salir'; reasons.push('Condiciones favorables'); }
    return { decision, reasons, condition: cond, temp, wind, rain, city, activity, dateIso };
}

// Render the structured recommendation as a small card
function appendRecommendationCard(rec, from='bot') {
    // Disabled by default to avoid rendering a duplicate recommendation alongside the featured best-day card.
    // To re-enable the standalone recommendation card set `window.REC_CARD_ENABLED = true` before calling.
    if (typeof window !== 'undefined' && window.REC_CARD_ENABLED !== true) return null;

    try {
        const chatWindow = document.getElementById('chat-window'); if (!chatWindow) return null;
        const msg = document.createElement('div'); msg.className = `chat-message ${from} recommendation-block`;
        const card = document.createElement('div'); card.className = 'recommendation-card';
        const decision = document.createElement('div'); decision.className = 'recommendation-decision'; decision.textContent = rec.decision || 'Sin decisión';
        const reasons = document.createElement('div'); reasons.className = 'recommendation-reasons'; reasons.textContent = 'Motivos: ' + (rec.reasons && rec.reasons.length ? rec.reasons.join(', ') : 'No especificados');
        const metaWrap = document.createElement('div'); metaWrap.className = 'recommendation-meta';
        const c1 = document.createElement('div'); c1.className = 'rec-row'; c1.textContent = 'Clima: ' + (rec.condition || 'desconocido');
        const c2 = document.createElement('div'); c2.className = 'rec-row'; c2.textContent = 'Temperatura: ' + (rec.temp!==null && rec.temp!==undefined ? rec.temp + '\u00b0C' : 'N/A');
        const c3 = document.createElement('div'); c3.className = 'rec-row'; c3.textContent = 'Viento: ' + (rec.wind!==null && rec.wind!==undefined ? rec.wind + ' m/s' : 'N/A');
        metaWrap.appendChild(c1); metaWrap.appendChild(c2); metaWrap.appendChild(c3);
        card.appendChild(decision); card.appendChild(reasons); card.appendChild(metaWrap);
        msg.appendChild(card);
        chatWindow.appendChild(msg);
        chatWindow.scrollTop = chatWindow.scrollHeight;
        return msg;
    } catch (e) { console.warn('appendRecommendationCard failed', e); return null; }
}

function localRecommendationAnalyzer(activity, dateIso, city, weatherData) {
    let cond = 'desconocida', temp = null, rain = 0, wind = 0;
    if (weatherData.onecall && weatherData.onecall.daily && weatherData.onecall.daily.length) {
        const d = weatherData.onecall.daily[0]; cond = d.weather && d.weather[0] ? d.weather[0].description : cond; temp = d.temp ? Math.round(d.temp.day) : temp; rain = d.rain || 0; wind = d.wind_speed || 0;
    } else if (weatherData.current) {
        cond = weatherData.current.weather && weatherData.current.weather[0] ? weatherData.current.weather[0].description : cond; temp = weatherData.current.main ? Math.round(weatherData.current.main.temp) : temp; rain = (weatherData.current.rain && (weatherData.current.rain['1h'] || weatherData.current.rain['3h'])) || 0; wind = weatherData.current.wind ? weatherData.current.wind.speed : 0;
    }
    let decision = 'Considerar otro día'; let reason = [];
    if (cond.includes('tormenta') || cond.includes('thunder') || cond.includes('storm')) { decision = 'No salir'; reason.push('Tormentas'); }
    else if (rain > 2 || cond.includes('lluv')) { decision = 'No salir'; reason.push('Probabilidad de lluvia'); }
    else if (wind > 12) { decision = 'No salir'; reason.push('Viento fuerte'); }
    else if (temp !== null && (temp < -5 || temp > 40)) { decision = 'Considerar otro día'; reason.push(`Temperatura extrema: ${temp}°C`); }
    else { decision = 'Salir'; reason.push('Condiciones favorables'); }
    return `${decision}. Motivos: ${reason.join(', ')}. Clima: ${cond}${temp!==null?`, ${temp}°C`:''}${wind?`, viento ${wind} m/s`:''}${rain?`, lluvia ${rain}mm`:''}`;
}

function buildPrompt(activity, dateIso, city, weatherData) {
    const lines = [];
    lines.push(`Actividad: ${activity || 'No especificada'}`);
    lines.push(`Ciudad: ${city || 'No especificada'}`);
    lines.push(`Fecha: ${dateIso || 'No especificada'}`);
    lines.push('Datos del clima:');
    if (weatherData.onecall) {
        const d = weatherData.onecall.daily ? weatherData.onecall.daily[0] : null;
        if (d) { lines.push(`- Temperatura máxima: ${Math.round(d.temp.max)}°C, mínima: ${Math.round(d.temp.min)}°C`); lines.push(`- Precipitación probable (mm): ${d.rain || 0}`); lines.push(`- Condición: ${d.weather && d.weather[0] ? d.weather[0].description : 'desconocida'}`); }
    } else if (weatherData.current) {
        lines.push(`- Temperatura actual: ${Math.round(weatherData.current.main.temp)}°C`);
        lines.push(`- Condición: ${weatherData.current.weather && weatherData.current.weather[0] ? weatherData.current.weather[0].description : 'desconocida'}`);
    }
    lines.push('\nPor favor responde en español, analiza si es buena idea realizar la actividad indicada en la fecha indicada. Da una recomendación clara: "Salir" / "No salir" / "Considerar otro día" y sugiere alternativas y motivos basados en la temperatura, lluvia, viento y tormentas. Sé conciso (3-4 frases).');
    return lines.join('\n');
}

async function callBackendChat(prompt) {
    try {
        const res = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type':'application/json' }, body: JSON.stringify({ prompt }) });
        if (!res.ok) throw new Error('Backend returned error');
        const data = await res.json();
        return data.text || data.reply || JSON.stringify(data);
    } catch (err) {
        console.warn('Backend chat not available, using local analyzer', err.message);
        try {
            const matchAct = prompt.match(/Actividad:\s*(.+)/i);
            const matchCity = prompt.match(/Ciudad:\s*(.+)/i);
            const matchDate = prompt.match(/Fecha:\s*(.+)/i);
            const activity = matchAct ? matchAct[1].trim() : null;
            const city = matchCity ? matchCity[1].trim() : null;
            const dateIso = matchDate ? matchDate[1].trim() : null;
            let weatherData = null;
            try { weatherData = await fetchWeatherForCity(city, dateIso); } catch(e) { /* ignore */ }
            const local = localRecommendationAnalyzer(activity, dateIso, city, weatherData || {});
            return local;
        } catch (e) { return `No se pudo contactar al backend y la recomendación local falló: ${e.message||e}`; }
    }
}
