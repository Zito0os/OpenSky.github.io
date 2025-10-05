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

// Use shared prototype AI helpers from `lib/proto_ai.js` to avoid duplicate declarations.
// The actual implementations live in lib/proto_ai.js which is included before this script in `chatbot.html`.
if (typeof parseUserQuestion === 'undefined' || typeof fetchWeatherForCity === 'undefined') {
    console.warn('Shared helpers (lib/proto_ai.js) not loaded — chat AI helpers may be unavailable.');
}

// UI helpers for chat panel
const chatPanel = document.getElementById('chat-panel');
const chatWindow = document.getElementById('chat-window');

function appendMessage(text, from='bot') {
    if (!chatWindow) return;
    const msg = document.createElement('div');
    msg.className = `chat-message ${from}`;
    msg.textContent = text;
    chatWindow.appendChild(msg);
    chatWindow.scrollTop = chatWindow.scrollHeight;
}

function getSelectedActivity() { const el = document.querySelector('.activity.active, .activity-2.active'); return el ? el.textContent.trim() : null; }
function getSelectedDate() { const dateEl = document.getElementById('fechaNacimiento'); return dateEl ? dateEl.value : null; }
function getSelectedCity() { return document.getElementById('search-input') ? document.getElementById('search-input').value.trim() : ''; }

async function handleUserMessage(text) {
    // Removed direct chat input flow; keep function for potential future use.
    console.warn('Direct chat input is disabled; use the search bar and "Buscar" / "Comenzar" flow.');
}

// chat input removed — no DOM listeners for chat text field

// Botón/area 'Comenzar' que aparece en el HTML para iniciar la recomendación basada en la barra y actividad
const startArea = document.querySelector('.boton-comenzar');
function fmtTempC(v){ return (v===null||v===undefined)?'N/A':Math.round(v)+'°C'; }
if (startArea) startArea.addEventListener('click', async () => {
    const city = getSelectedCity(); const activity = getSelectedActivity();
    if (!city) { appendMessage('Por favor ingresa o selecciona una ciudad en la barra de búsqueda.', 'bot'); return; }
    if (!activity) { appendMessage('Por favor selecciona una actividad (al aire libre o bajo techo).', 'bot'); return; }
    // clear/replace previous recommendation and show a styled search header
    if (typeof appendSearchHeader === 'function') appendSearchHeader(activity, city, 7, 'bot');
    try {
        const w = await fetchWeatherForCity(city);
        const onecall = w && w.onecall ? w.onecall : (w && w.current ? w : null);
        if (!onecall || !Array.isArray(onecall.daily)) { appendMessage('No hay datos diarios disponibles para esa ciudad.', 'bot'); return; }
        const rec = recommendDayForActivity(onecall, activity);
        // build lines for next 7 days
        const cards = [];
        const bestDt = rec && rec.day ? rec.day.dt : null;
        for (const d of onecall.daily.slice(0,7)) {
            const date = new Date(d.dt*1000).toLocaleDateString();
            const tday = d.temp && (d.temp.day || d.temp.max) ? (d.temp.day || d.temp.max) : null;
            cards.push({ date, temp: tday, pop: d.pop, wind: d.wind_speed, cond: (d.weather && d.weather[0] && d.weather[0].description) || '', dt: d.dt, uvi: d.uvi });
        }
    if (typeof clearRecommendationBlocks === 'function') clearRecommendationBlocks();
    if (typeof appendCarousel === 'function') appendCarousel(cards, bestDt, 'bot'); else appendStructuredMessage(cards.map(c=>`${c.date} ${c.temp}`), 'bot');
        // show highlighted best day (leave the carousel visible; the best-day card contains the short recommendation inline)
        if (bestDt) {
            const bestDay = onecall.daily.find(dd => dd.dt === bestDt) || rec.day;
            const best = { date: new Date(bestDay.dt*1000).toLocaleDateString(), temp: (bestDay.temp && (bestDay.temp.day||bestDay.temp.max))||null, pop: bestDay.pop, wind: bestDay.wind_speed, cond: (bestDay.weather && bestDay.weather[0] && bestDay.weather[0].description)||'', uvi: bestDay.uvi };
            // do NOT clear recommendation blocks here — keep the carousel that was just appended
            if (typeof appendBestDayCard === 'function') appendBestDayCard(best, 'bot'); else appendMessage(`Mejor día: ${best.date} — ${best.cond} ${fmtTempC(best.temp)}`, 'bot');
        }
        // NOTE: the short recommendation (Salir / No salir / Considerar otro día) is already included inside the best-day card above.
    } catch (e) { appendMessage('Error al obtener pronóstico: ' + (e.message||e), 'bot'); }
});

// ---------------- end prototype helpers ----------------
