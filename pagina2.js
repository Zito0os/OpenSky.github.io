// === CONFIGURACIÓN ===
const link = document.createElement("link");
link.rel = "stylesheet";
link.href = "Animaciones.css"; // ruta a tu archivo CSS
document.head.appendChild(link);
const API_KEY = "f8271a2242533d5f7cf924e0b32cfc3e";
const GEO_URL = "https://api.openweathermap.org/geo/1.0/direct";
const ONECALL_URL = "https://api.openweathermap.org/data/3.0/onecall";
const REVERSE_URL = "https://api.openweathermap.org/geo/1.0/reverse";

// Mapea tipos de clima a un emoji representativo
function weatherToEmoji(weather) {
    if (!weather) return { emoji: '❓', text: 'N/D' };
    const main = (weather.main || '').toLowerCase();
    const desc = weather.description || weather.main || '';

    if (main.includes('clear')) return { emoji: '☀️', text: desc };
    if (main.includes('cloud')) return { emoji: '☁️', text: desc };
    if (main.includes('rain')) return { emoji: '🌧️', text: desc };
    if (main.includes('drizzle')) return { emoji: '🌦️', text: desc };
    if (main.includes('thunder')) return { emoji: '⛈️', text: desc };
    if (main.includes('snow')) return { emoji: '❄️', text: desc };
    if (main.includes('mist') || main.includes('fog') || main.includes('haze')) return { emoji: '🌫️', text: desc };
    if (main.includes('smoke')) return { emoji: '💨', text: desc };
    if (main.includes('sand') || main.includes('dust')) return { emoji: '🏜️', text: desc };
    if (main.includes('squall')) return { emoji: '🌬️', text: desc };
    return { emoji: '🔆', text: desc };
}

// Elementos DOM
const sideMenu = document.getElementById('side-menu');
const menuBtn = document.getElementById('menu-button');
const chatBtn = document.getElementById('chat-button');
const tempSwitch = document.getElementById('temp-switch');
const tempLabel = document.getElementById('temp-label');
const menuOverlay = document.getElementById('menu-overlay');
const searchBtn = document.getElementById('search-button');
const searchInput = document.getElementById('search-input');
const mapLayerSelector = document.getElementById('map-layer-selector');

// Estado global
let cityWeatherData = null;
let isFahrenheit = false;
let map = null;
let currentMarker = null;

// Inicializar mapa mundial
function initializeMap() {
    if (!document.getElementById('map')) {
        console.error('Map container #map not found in the DOM');
        return;
    }

    map = L.map('map', {
        center: [20, 0],
        zoom: 2,
        minZoom: 2,
        maxZoom: 18,
        worldCopyJump: true
    });

    // Capas de mapa
    const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19
    });
    const satellite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community',
        maxZoom: 17
    });
    const terrain = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
        attribution: 'Map data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, <a href="http://viewfinderpanoramas.org">SRTM</a> | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)',
        maxZoom: 17
    });
    const weatherLayer = L.tileLayer('https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=' + API_KEY, {
        attribution: 'Weather map &copy; <a href="http://openweathermap.org/">OpenWeatherMap</a>',
        maxZoom: 18,
        opacity: 0.6
    });

    // Base layers
    const baseLayers = {
        "Mapa Estándar": osm,
        "Satélite": satellite,
        "Terreno": terrain
    };

    // Overlay layers
    const overlayLayers = {
        "Clima Overlay": weatherLayer
    };

    // Añadir capa por defecto
    osm.addTo(map);

    // Añadir control de capas
    L.control.layers(baseLayers, overlayLayers, { position: 'topright' }).addTo(map);

    // Sincronizar con el selector del menú
    if (mapLayerSelector) {
        mapLayerSelector.addEventListener('change', function() {
            const selectedLayer = this.value;
            map.eachLayer(layer => {
                if (layer !== currentMarker) map.removeLayer(layer);
            });
            if (selectedLayer === 'osm') osm.addTo(map);
            else if (selectedLayer === 'satellite') satellite.addTo(map);
            else if (selectedLayer === 'terrain') terrain.addTo(map);
            else if (selectedLayer === 'weather') {
                osm.addTo(map); // Fondo base
                weatherLayer.addTo(map);
            }
        });
    } else {
        console.warn('Map layer selector not found');
    }

    // Evento click en mapa
    map.on('click', async (e) => {
        const { lat, lng } = e.latlng;
        const info = await reverseGeocode(lat, lng);
        const coords = `${lat.toFixed(2)}°, ${lng.toFixed(2)}°`;
        const popupText = cityWeatherData?.current?.temp !== null 
            ? `${info ? info.display : 'Ubicación'} (${coords})<br>Temperatura: ${convertTemp(cityWeatherData.current.temp)}`
            : `${info ? info.display : 'Ubicación'} (${coords})`;

        addMarker(lat, lng, popupText);
        if (info) {
            searchInput.value = info.ciudad;
            await fetchWeatherData(info.ciudad);
        } else {
            searchInput.value = coords;
        }
    });

    // Forzar redibujado del mapa
    setTimeout(() => {
        map.invalidateSize();
        console.log('Map initialized and size invalidated');
    }, 100);
}

// Añadir marcador para la ciudad buscada
function addMarker(lat, lon, label) {
    if (!map) {
        console.error('Map not initialized');
        return;
    }
    if (currentMarker) {
        currentMarker.setLatLng([lat, lon]).bindPopup(label).openPopup();
    } else {
        currentMarker = L.marker([lat, lon]).addTo(map).bindPopup(label).openPopup();
    }
    map.setView([lat, lon], 10);
}

// Reverse geocoding para ciudad/municipio
async function reverseGeocode(lat, lon) {
    try {
        const res = await fetch(`${REVERSE_URL}?lat=${lat}&lon=${lon}&limit=1&appid=${API_KEY}`);
        if (!res.ok) throw new Error(`Error en reverse geocoding: ${res.status}`);
        const data = await res.json();
        if (data.length) {
            let ciudad = data[0].local_names?.es || data[0].name;
            let estado = data[0].state || "";
            let pais = data[0].country || "";
            return {
                display: [ciudad, estado, pais].filter(Boolean).join(", "),
                ciudad: ciudad
            };
        }
        return null;
    } catch (error) {
        console.error('Reverse geocoding error:', error);
        return null;
    }
}

// Función para convertir temperaturas
function convertTemp(celsius) {
    return isFahrenheit ? (celsius * 9/5 + 32).toFixed(1) + ' °F' : celsius.toFixed(1) + ' °C';
}

// Función para abrir/cerrar el menú
function toggleMenu() {
    sideMenu.classList.toggle('open');
    menuOverlay.classList.toggle('active');
}

// Función para cerrar el menú
function closeMenu() {
    sideMenu.classList.remove('open');
    menuOverlay.classList.remove('active');
}

// Funciones para los botones del header
menuBtn.addEventListener('click', function(e) {
    e.stopPropagation();
    toggleMenu();
});

chatBtn.addEventListener('click', function() {
    window.location.href = 'chatbot.html';
});

// Cerrar menú al hacer clic en el overlay
menuOverlay.addEventListener('click', function() {
    closeMenu();
});

// Cerrar menú al hacer clic fuera del menú
document.addEventListener('click', function(e) {
    if (!sideMenu.contains(e.target) && !menuBtn.contains(e.target) && sideMenu.classList.contains('open')) {
        closeMenu();
    }
});

// Prevenir que el clic dentro del menú cierre el menú
sideMenu.addEventListener('click', function(e) {
    e.stopPropagation();
});

// Cambiar unidad de temperatura
tempSwitch.addEventListener('change', function() {
    isFahrenheit = tempSwitch.checked;
    tempLabel.textContent = isFahrenheit ? 'Fahrenheit' : 'Celsius';
    if (cityWeatherData) {
        mostrarPronostico();
        renderHourlyTable();
        renderDailyTable();
        updateRecommendations();
        if (currentMarker && map) {
            const popupText = `${cityWeatherData.city} (${cityWeatherData.lat}°, ${cityWeatherData.lon}°)<br>Temperatura: ${convertTemp(cityWeatherData.current.temp)}`;
            currentMarker.setPopupContent(popupText).openPopup();
        }
    }
});

// Actualizar fecha y hora
function updateDateTime() {
    const now = new Date();
    const dateOptions = { 
        weekday: 'long', 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric' 
    };
    const timeOptions = {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    };
    document.getElementById('current-date').textContent = now.toLocaleDateString('es-ES', dateOptions);
    document.getElementById('current-time').textContent = now.toLocaleTimeString('es-ES', timeOptions);
}
updateDateTime();
setInterval(updateDateTime, 1000);

// Botón de retroceso
document.getElementById('back-button').addEventListener('click', function() {
    window.history.back();
});

// Búsqueda
searchBtn.addEventListener('click', async function() {
    const city = searchInput.value.trim();
    if (!city) {
        alert('Por favor, ingresa una ciudad.');
        return;
    }
    searchBtn.disabled = true;
    searchBtn.textContent = 'Buscando...';
    await fetchWeatherData(city);
    searchBtn.disabled = false;
    searchBtn.textContent = '';
    searchBtn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
            <path d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/>
        </svg>
    `;
});

// Permitir búsqueda con Enter
searchInput.addEventListener('keypress', function(e) {
    if (e.key === 'Enter') {
        searchBtn.click();
    }
});

// Habilitar scroll con rueda del mouse
['hours-scroll', 'days-scroll'].forEach(id => {
    const container = document.getElementById(id);
    if (container) {
        container.addEventListener('wheel', function(e) {
            if (e.deltaY !== 0) {
                e.preventDefault();
                this.scrollLeft += e.deltaY;
            }
        });
    }
});

// Obtener datos del clima y almacenarlos en un objeto
async function fetchWeatherData(city) {
    try {
        // Obtener coordenadas
        const geoResponse = await fetch(`${GEO_URL}?q=${city}&limit=1&appid=${API_KEY}`);
        if (!geoResponse.ok) throw new Error(`Error en geolocalización: ${geoResponse.status}`);
        const geoData = await geoResponse.json();
        if (geoData.length === 0) throw new Error('Ciudad no encontrada.');

        const { lat, lon, name } = geoData[0];

        // Obtener pronóstico
        const weatherResponse = await fetch(
            `${ONECALL_URL}?lat=${lat}&lon=${lon}&exclude=minutely,alerts&units=metric&lang=es&appid=${API_KEY}`
        );
        if (!weatherResponse.ok) throw new Error(`Error al obtener pronóstico: ${weatherResponse.status}`);
        const weatherData = await weatherResponse.json();

        // Construir objeto cityWeatherData
        cityWeatherData = {
            city: name,
            lat: lat.toFixed(2),
            lon: lon.toFixed(2),
            current: {
                temp: weatherData.current?.temp ?? null,
                feels_like: weatherData.current?.feels_like ?? null,
                humidity: weatherData.current?.humidity ?? null,
                wind_speed: weatherData.current?.wind_speed ?? null,
                condition: weatherData.current?.weather?.[0] ? weatherToEmoji(weatherData.current.weather[0]) : { emoji: '❓', text: 'N/D' }
            },
            hourly: [],
            daily: []
        };

        // Rellenar datos horarios (24 horas)
        const today = new Date();
        if (Array.isArray(weatherData.hourly)) {
            for (let h = 0; h < 24; h++) {
                const hourData = weatherData.hourly.find(item => {
                    const d = new Date(item.dt * 1000);
                    return d.getDate() === today.getDate() && d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear() && d.getHours() === h;
                });
                cityWeatherData.hourly.push({
                    hour: String(h).padStart(2, '0') + ':00',
                    temp: hourData?.temp ?? null,
                    condition: hourData?.weather?.[0] ? weatherToEmoji(hourData.weather[0]) : { emoji: '❓', text: 'N/D' }
                });
            }
        }

        // Rellenar datos diarios (7 días)
        if (Array.isArray(weatherData.daily)) {
            const firstDay = weatherData.daily[0]?.dt ? new Date(weatherData.daily[0].dt * 1000) : new Date();
            const todayIndex = firstDay.getDay();
            const baseDays = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
            const days = Array(7).fill().map((_, i) => {
                if (i === 0) return 'Hoy';
                const dayIndex = (todayIndex + i) % 7;
                return baseDays[dayIndex];
            });

            weatherData.daily.slice(0, 7).forEach((dayData, i) => {
                cityWeatherData.daily.push({
                    day: days[i],
                    temp: dayData.temp?.day ?? null,
                    temp_max: dayData.temp?.max ?? null,
                    temp_min: dayData.temp?.min ?? null,
                    condition: dayData.weather?.[0] ? weatherToEmoji(dayData.weather[0]) : { emoji: '❓', text: 'N/D' }
                });
            });
        }

        // Mostrar datos en el HTML
        mostrarPronostico();
        renderHourlyTable();
        renderDailyTable();
        updateRecommendations();

        // Actualizar mapa con la ubicación de la ciudad
        if (map && cityWeatherData.lat && cityWeatherData.lon) {
            const popupText = `${cityWeatherData.city} (${cityWeatherData.lat}°, ${cityWeatherData.lon}°)<br>Temperatura: ${cityWeatherData.current.temp !== null ? convertTemp(cityWeatherData.current.temp) : 'N/D'}`;
            addMarker(parseFloat(cityWeatherData.lat), parseFloat(cityWeatherData.lon), popupText);
            map.invalidateSize(); // Forzar redibujado
        }
    } catch (error) {
        console.error('Error fetching weather data:', error);
        cityWeatherData = null;
        document.getElementById('searched-city').textContent = 'Error';
        document.querySelector('.temperature').textContent = '';
        document.querySelector('.weather-condition').textContent = '';
        document.getElementById('recommendation-text').textContent = 'No se pudieron cargar los datos. Intenta otra ciudad.';
    }
}

// Mostrar pronóstico actual
function mostrarPronostico() {
    if (!cityWeatherData) return;

    document.getElementById('searched-city').textContent = cityWeatherData.city;
    document.querySelector('.temperature').textContent = cityWeatherData.current.temp !== null ? convertTemp(cityWeatherData.current.temp) : '';
    document.querySelector('.weather-condition').textContent = cityWeatherData.current.condition.text;

    applyWeatherAnimation(cityWeatherData.current.condition.text);

    const details = [
        { label: 'Condición', value: cityWeatherData.current.condition.text },
        { label: 'Sensación Térmica', value: cityWeatherData.current.feels_like !== null ? convertTemp(cityWeatherData.current.feels_like) : '' },
        { label: 'Humedad', value: cityWeatherData.current.humidity !== null ? cityWeatherData.current.humidity + '%' : '' },
        { label: 'Viento', value: cityWeatherData.current.wind_speed !== null ? cityWeatherData.current.wind_speed + ' m/s' : '' },
        { label: 'Latitud', value: cityWeatherData.lat },
        { label: 'Longitud', value: cityWeatherData.lon }
    ];
    document.querySelectorAll('.weather-details .detail-item').forEach((item, i) => {
        if (details[i]) item.querySelector('.detail-value').textContent = details[i].value;
    });
}

// Renderizar tabla horaria
function renderHourlyTable() {
    if (!cityWeatherData) return;

    const items = document.querySelectorAll('.hours-table .hour-item');
    items.forEach((item, i) => {
        const hourData = cityWeatherData.hourly[i];
        if (hourData && hourData.temp !== null) {
            item.style.display = ''; // Usar estilos CSS de styles2.css
            item.querySelector('.hour').textContent = hourData.hour;
            item.querySelector('.hour-temp').textContent = convertTemp(hourData.temp);
            item.querySelector('.hour-condition').textContent = hourData.condition.emoji;
            item.querySelector('.hour-condition').title = hourData.condition.text;
            
        } else {
            item.style.display = 'none';
        }
    });
}

// Renderizar tabla diaria
function renderDailyTable() {
    if (!cityWeatherData) return;

    const items = document.querySelectorAll('.days-table .day-item');
    items.forEach((item, i) => {
        const dayData = cityWeatherData.daily[i];
        if (dayData) {
            item.querySelector('.day').textContent = dayData.day;
            item.querySelector('.day-temp').textContent = dayData.temp !== null ? convertTemp(dayData.temp) : '';
            item.querySelector('.day-condition').textContent = dayData.condition.emoji;
            
            item.querySelector('.day-condition').title = dayData.condition.text;
            item.querySelector('.day-high-low').innerHTML = `
                ${dayData.temp_max !== null ? convertTemp(dayData.temp_max) : ''} / 
                ${dayData.temp_min !== null ? convertTemp(dayData.temp_min) : ''}
            `;
        } else {
            item.querySelector('.day').textContent = '';
            item.querySelector('.day-temp').textContent = '';
            item.querySelector('.day-condition').textContent = '';
            item.querySelector('.day-high-low').textContent = '';
        }
    });
}

// Actualizar recomendaciones
function updateRecommendations() {
    if (!cityWeatherData) {
        document.getElementById('recommendation-text').textContent = 'No hay datos disponibles. Busca una ciudad para obtener recomendaciones.';
        return;
    }

    const condition = cityWeatherData.current.condition.text.toLowerCase();
    const temp = cityWeatherData.current.temp;
    let recommendation = '';

    if (condition.includes('lluvia') || condition.includes('lluvioso')) {
        recommendation = 'Lleva paraguas y ropa impermeable. Evita actividades al aire libre si es posible.';
    } else if (condition.includes('nublado') || condition.includes('nubes')) {
        recommendation = 'El día está nublado. Usa una chaqueta ligera por si refresca.';
    } else if (condition.includes('soleado') || condition.includes('sol')) {
        if (temp > 25) {
            recommendation = 'Usa ropa ligera, protector solar y manténte hidratado. Perfecto para actividades al aire libre.';
        } else {
            recommendation = 'Día soleado agradable. Ideal para paseos y actividades al aire libre.';
        }
    } else if (condition.includes('tormenta') || condition.includes('tormentoso')) {
        recommendation = 'Quédate en casa si es posible. Si debes salir, lleva impermeable y evita zonas abiertas.';
    } else {
        recommendation = 'Condiciones normales. Vístete apropiadamente para la temperatura actual.';
    }

    document.getElementById('recommendation-text').textContent = recommendation;
}

// Google Translate Initialization
function googleTranslateElementInit() {
    new google.translate.TranslateElement({
        pageLanguage: 'es',
        includedLanguages: 'es,en,pt,zh-CN',
        layout: google.translate.TranslateElement.InlineLayout.SIMPLE
    }, 'google_translate_element');
}

// Sync radio buttons with Google Translate
document.querySelectorAll('input[name="lang"]').forEach(radio => {
    radio.addEventListener('change', (e) => {
        const lang = e.target.value;
        const translateSelect = document.querySelector('.goog-te-combo');
        if (translateSelect) {
            translateSelect.value = lang === 'zh' ? 'zh-CN' : lang;
            translateSelect.dispatchEvent(new Event('change'));
        }
    });
});

// Cargar datos al iniciar si hay una ciudad en la URL
document.addEventListener('DOMContentLoaded', function() {
    initializeMap();
    const urlParams = new URLSearchParams(window.location.search);
    const city = urlParams.get('city');
    if (city) {
        searchInput.value = city;
        fetchWeatherData(city);
    }
});



function applyWeatherAnimation(condition) {
    const weatherElement = document.querySelector('.animation-placeholder');

    // Limpia clases anteriores
    weatherElement.className = 'animation-placeholder';

    // Limpia cualquier contenido anterior (por si agregamos elementos hijos)
    weatherElement.innerHTML = '';

    switch (condition.toLowerCase()) {
        case "cielo claro":
            weatherElement.classList.add("sun_2");
            break;

        case "algo de nubes":
            weatherElement.classList.add("sol_dorado");
            break;

        case "nubes dispersas":
        case "nubes rotas":
        case "muy nuboso":
            
            
        case "nubes cubiertas":
            // Nube grande + nube chica
            weatherElement.classList.add("nube_blanca_sola");
            const nubeChica = document.createElement('div');
            nubeChica.classList.add('chica');
            weatherElement.appendChild(nubeChica);
            break;

        case "lluvia ligera":
        case "lluvia moderada":
        case "lluvia de intensidad fuerte":
        case "lluvia muy fuerte":
        case "chubascos de lluvia":
            weatherElement.classList.add("nube_suave");
            break;

        case "tormenta":
            weatherElement.classList.add("tormenta");
            // Añadir rayos y gotas
            const rayo1 = document.createElement('div'); rayo1.classList.add('rayo');
            const rayo2 = document.createElement('div'); rayo2.classList.add('rayo','segundo');
            weatherElement.appendChild(rayo1);
            weatherElement.appendChild(rayo2);
            for (let i = 1; i <= 5; i++) {
                const gota = document.createElement('div');
                gota.classList.add('gota_tormenta', `d${i}`);
                weatherElement.appendChild(gota);
            }
            break;

        case "nieve":
        case "nieve ligera":
        case "nieve intensa":
        case "chubascos de nieve":
            weatherElement.classList.add("snowflake");
            break;

       
        case "bruma":
            weatherElement.classList.add("anim-niebla");
            break;

        case "humo":
            weatherElement.classList.add("anim-humo");
            break;

        case "neblina":
            weatherElement.classList.add("anim-nubes");
            break;

    }
}





