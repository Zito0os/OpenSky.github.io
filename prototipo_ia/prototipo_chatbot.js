// Elementos DOM
        const searchBar = document.getElementById('search-input');
        const searchBtn = document.getElementById('search-button');
        const chatbotSearchBtn = document.getElementById('chatbot-search-btn');
        const sideMenu = document.getElementById('side-menu');
        const suggestions = document.querySelector('.suggestions');
        const suggestionItems = document.querySelectorAll('.suggestion-item');
        const menuBtn = document.getElementById('menu-button');
        const backBtn = document.getElementById('back-button');
        const tempSwitch = document.getElementById('temp-switch');
        const tempLabel = document.getElementById('temp-label');

        // Mostrar recomendaciones al hacer clic en la barra de búsqueda
        searchBar.addEventListener('focus', function() {
            suggestions.style.display = 'block';
        });

        // Ocultar recomendaciones al hacer clic fuera
        document.addEventListener('click', function(e) {
            if (!searchBar.contains(e.target) && !suggestions.contains(e.target)) {
                suggestions.style.display = 'none';
            }
        });

        // Seleccionar una ciudad de las recomendaciones
        suggestionItems.forEach(item => {
            item.addEventListener('click', function() {
                searchBar.value = this.getAttribute('data-city');
                suggestions.style.display = 'none';
            });
        });

        // Función para el botón de búsqueda
        searchBtn.addEventListener('click', function() {
            const city = searchBar.value;
            if (city) {
                // Redirigir a la página de resultados con el parámetro de ciudad
                window.location.href = `pagina2.html?city=${encodeURIComponent(city)}`;
            } else {
                alert('Por favor ingresa una ciudad');
            }
        });

        // Función para el botón de búsqueda del chatbot
        chatbotSearchBtn.addEventListener('click', function() {
            const city = searchBar.value;
            if (city) {
                // Aquí puedes agregar la lógica específica del chatbot
                alert('Búsqueda del chatbot realizada para: ' + city);
                // window.location.href = `pagina2.html?city=${encodeURIComponent(city)}`;
            } else {
                alert('Por favor ingresa una ciudad');
            }
        });

        // Permitir búsqueda con Enter
        searchBar.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                searchBtn.click();
            }
        });

        // Funciones para los botones del header
        menuBtn.addEventListener('click', function() {
             sideMenu.classList.toggle('open');
        });

        // Volver a index.html
        backBtn.addEventListener('click', function() {
            window.location.href = 'index.html';
        });

        // Cambiar label Celsius/Fahrenheit
        tempSwitch.addEventListener('change', function() {
            tempLabel.textContent = tempSwitch.checked ? 'Fahrenheit' : 'Celsius';
        });

        // Actividades seleccionables
        const activities = document.querySelectorAll('.activity,.activity-2');
        activities.forEach(act => {
            act.addEventListener('click', () => { 
                activities.forEach(a => a.classList.remove('active'));
                act.classList.add('active');
            });
        });

        // The prototype file previously included a full copy of the helper functions.
        // Those implementations are now centralized in `../lib/proto_ai.js` and this prototype HTML includes that script.
        // If for some reason the shared helpers aren't loaded, warn so debugging is easier.
        if (typeof parseUserQuestion === 'undefined' || typeof fetchWeatherForCity === 'undefined') {
            console.warn('Shared helpers (../lib/proto_ai.js) not loaded — prototype helpers unavailable.');
        }

        async function handleUserMessage(text) {
            appendMessage(text, 'user');

            // parse user question
            const parsed = parseUserQuestion(text);
            let city = getSelectedCity() || parsed.city;
            if (!city) {
                appendMessage('Por favor indica la ciudad o escribe "en <ciudad>" en tu pregunta.', 'bot');
                return;
            }

            // show a small analyzing note and clear/replace previous recommendation blocks when starting a new search
            appendMessage('Analizando tu solicitud... (consultando clima si es necesario)', 'bot');

            try {
                    if (parsed.intent === 'temperature_at_time') {
                    // construct ISO datetime
                    const baseDate = parsed.date ? new Date(parsed.date) : new Date();
                    const hour = parsed.time ? parsed.time.hour : 12;
                    const minute = parsed.time ? parsed.time.minute : 0;
                    baseDate.setHours(hour, minute, 0, 0);
                    const iso = baseDate.toISOString();

                    // query server for nearest hourly forecast
                    const q = new URLSearchParams({ city, datetime: iso });
                    let resp = null;
                    try {
                        // Try server endpoints first
                        let tried = false;
                        try {
                            const r = await fetch(`/api/weather?${q.toString()}`);
                            if (r.ok) { resp = await r.json(); tried = true; }
                        } catch (e) { /* ignore */ }
                        if (!tried) {
                            try {
                                const r2 = await fetch(`http://localhost:3000/api/weather?${q.toString()}`);
                                if (r2.ok) { resp = await r2.json(); tried = true; }
                            } catch (e) { /* ignore */ }
                        }

                        if (!resp) {
                            // fallback: fetch onecall client-side
                            const we = await fetchWeatherForCity(city);
                            resp = we && we.onecall ? { onecall: we.onecall } : we;
                        }

                        const nearest = resp && resp.requested && resp.requested.nearest ? resp.requested.nearest : (resp && resp.onecall && resp.onecall.hourly && resp.onecall.hourly.length ? resp.onecall.hourly[0] : null);
                        if (!nearest) return appendMessage('No pude obtener el pronóstico horario para esa fecha/hora.', 'bot');
                        const temp = nearest.temp || (nearest.temp && nearest.temp.day) || null;
                        const rain = nearest.pop ? `${Math.round(nearest.pop*100)}% prob. de precip.` : '';
                        const line = `Pronóstico para ${city} a las ${baseDate.toLocaleString()}: ${formatTemperatureC(temp)} ${rain}`;
                        if (typeof appendStructuredFromString === 'function') appendStructuredFromString(line, 'bot');
                        else appendMessage(line, 'bot');
                    } catch (err) {
                        appendMessage('No pude obtener el pronóstico horario: ' + (err.message||err), 'bot');
                    }
                    return;
                }

                if (parsed.intent === 'recommend_day_for_activity') {
                    if (typeof appendSearchHeader === 'function') appendSearchHeader(parsed.activity || getSelectedActivity(), city, 7, 'bot');
                    // fetch onecall
                    let w = null;
                    try { w = await fetchWeatherForCity(city, null); } catch (e) { /* ignore */ }
                    const onecall = w && w.onecall ? w.onecall : (w && w.current ? w : null);
                    const rec = recommendDayForActivity(onecall, parsed.activity || getSelectedActivity());
                    if (!rec || !rec.day) return appendMessage('No pude generar una recomendación con los datos disponibles.', 'bot');
                    const dt = new Date(rec.day.dt * 1000);
                    const summary = `Recomiendo ${dt.toLocaleDateString()} · temperatura ${formatTemperatureC(rec.day.temp.day || rec.day.temp.max)} · prob. de lluvia ${Math.round((rec.day.pop||0)*100)}%`;
                    if (typeof appendStructuredFromString === 'function') appendStructuredFromString(summary, 'bot');
                    else appendMessage(summary, 'bot');
                    // featured card
                    const bestDay = rec.day;
                    const best = { date: new Date(bestDay.dt*1000).toLocaleDateString(), temp: (bestDay.temp && (bestDay.temp.day||bestDay.temp.max))||null, pop: bestDay.pop, wind: bestDay.wind_speed, cond: (bestDay.weather && bestDay.weather[0] && bestDay.weather[0].description)||'', uvi: bestDay.uvi };
                    if (typeof appendBestDayCard === 'function') appendBestDayCard(best, 'bot');
                    // short recommendation is rendered inside the best-day card; no separate recommendation card
                    return;
                }

                // fallback: use existing LLM/local flow
                const activity = getSelectedActivity();
                const dateIso = getSelectedDate();
                const weatherData = await fetchWeatherForCity(city, dateIso);
                const prompt = buildPrompt(activity, dateIso, city, weatherData);
                try {
                    const reply = await callBackendChat(prompt);
                    appendMessage(reply, 'bot');
                    return;
                } catch (err) {
                    const local = localRecommendationAnalyzer(activity, dateIso, city, weatherData);
                    appendMessage(local, 'bot');
                    return;
                }
            } catch (err) {
                console.error(err);
                appendMessage('Lo siento, hubo un error al procesar tu solicitud.', 'bot');
            }
        }

        // 'Comenzar' button/area handler (prototype)
        const startAreaProto = document.querySelector('.boton-comenzar');
        function fmtTempC(v){ return (v===null||v===undefined)?'N/A':Math.round(v)+'°C'; }
        if (startAreaProto) startAreaProto.addEventListener('click', async () => {
            const city = getSelectedCity(); const activity = getSelectedActivity();
            if (!city) { appendMessage('Por favor ingresa o selecciona una ciudad en la barra de búsqueda.', 'bot'); return; }
            if (!activity) { appendMessage('Por favor selecciona una actividad (al aire libre o bajo techo).', 'bot'); return; }
            if (typeof appendSearchHeader === 'function') appendSearchHeader(activity, city, 7, 'bot');
            try {
                const w = await fetchWeatherForCity(city);
                const onecall = w && w.onecall ? w.onecall : (w && w.current ? w : null);
                if (!onecall || !Array.isArray(onecall.daily)) { appendMessage('No hay datos diarios disponibles para esa ciudad.', 'bot'); return; }
                const rec = recommendDayForActivity(onecall, activity);
                const cards = [];
                const bestDt = rec && rec.day ? rec.day.dt : null;
                for (const d of onecall.daily.slice(0,7)) {
                    const date = new Date(d.dt*1000).toLocaleDateString();
                    const tday = d.temp && (d.temp.day || d.temp.max) ? (d.temp.day || d.temp.max) : null;
                    cards.push({ date, temp: tday, pop: d.pop, wind: d.wind_speed, cond: (d.weather && d.weather[0] && d.weather[0].description) || '', dt: d.dt, uvi: d.uvi });
                }
                if (typeof clearRecommendationBlocks === 'function') clearRecommendationBlocks();
                if (typeof appendCarousel === 'function') appendCarousel(cards, bestDt, 'bot'); else appendStructuredMessage(cards.map(c=>`${c.date} ${c.temp}`), 'bot');
                if (bestDt) {
                    const bestDay = onecall.daily.find(dd => dd.dt === bestDt) || rec.day;
                    const best = { date: new Date(bestDay.dt*1000).toLocaleDateString(), temp: (bestDay.temp && (bestDay.temp.day||bestDay.temp.max))||null, pop: bestDay.pop, wind: bestDay.wind_speed, cond: (bestDay.weather && bestDay.weather[0] && bestDay.weather[0].description)||'', uvi: bestDay.uvi };
                    // leave carousel visible; best-day card will include the short recommendation inline
                    if (typeof appendBestDayCard === 'function') appendBestDayCard(best, 'bot'); else appendMessage(`Mejor día: ${best.date} — ${best.cond} ${fmtTempC(best.temp)}`, 'bot');
                }
                // short recommendation is rendered inside the best-day card; no separate recommendation card appended here
            } catch (e) { appendMessage('Error al obtener pronóstico: ' + (e.message||e), 'bot'); }
        });


