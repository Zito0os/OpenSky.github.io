//Inicio de javascript en index.html:

const API_KEY = "f8271a2242533d5f7cf924e0b32cfc3e";
    const REVERSE_URL = "https://api.openweathermap.org/geo/1.0/reverse";

    const searchBar = document.getElementById('search-input');
    const searchBtn = document.getElementById('search-button');
    const sideMenu = document.getElementById('side-menu');
    const suggestions = document.querySelector('.suggestions');
    const suggestionItems = document.querySelectorAll('.suggestion-item');
    const menuBtn = document.getElementById('menu-button');
    const chatBtn = document.getElementById('chat-button');
    const tempSwitch = document.getElementById('unitToggle');
    const tempLabel = document.getElementById('temp-label');

    // Inicializar mapa con capa NASA + OpenStreetMap
    const map = L.map('map').setView([20, 0], 2);
    const today = new Date(); today.setDate(today.getDate() - 1);
    const dateStr = today.toISOString().split("T")[0];

    L.tileLayer(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA-20_CorrectedReflectance_TrueColor/default/${dateStr}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`, {
      maxZoom: 9, attribution: 'NASA Worldview'
    }).addTo(map);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '© OpenStreetMap', opacity: 0.6
    }).addTo(map);

    let currentMarker = null;
    function addMarker(lat, lon, label) {
      if (currentMarker) {
        currentMarker.setLatLng([lat, lon]).bindPopup(label).openPopup();
      } else {
        currentMarker = L.marker([lat, lon]).addTo(map);
        currentMarker.bindPopup(label).openPopup();
      }
    }

    // Reverse geocoding para ciudad/municipio
    async function reverseGeocode(lat, lon) {
      const res = await fetch(`${REVERSE_URL}?lat=${lat}&lon=${lon}&limit=1&appid=${API_KEY}`);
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
    }

    // Evento click en mapa → muestra marcador y rellena input con la ciudad
    map.on('click', async (e) => {
      const { lat, lng } = e.latlng;
      const info = await reverseGeocode(lat, lng);
      const coords = `${lat.toFixed(2)}°, ${lng.toFixed(2)}°`;

      if (info) {
        addMarker(lat, lng, `${info.display} (${coords})`);
        searchBar.value = info.ciudad; // ⚡ ciudad al input
      } else {
        addMarker(lat, lng, `Ubicación ${coords}`);
        searchBar.value = coords;
      }
    });

    // Chat redirección
    chatBtn.addEventListener('click', () => {
      window.location.href = 'chatbot.html';
    });

    // Botón de búsqueda
    searchBtn.addEventListener('click', () => {
      const city = searchBar.value;
      if (city) {
        window.location.href = `pagina2.html?city=${encodeURIComponent(city)}`;
      } else {
        alert('Por favor ingresa una ciudad');
      }
    });

    // Permitir Enter
    searchBar.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') searchBtn.click();
    });

    // Menú lateral
    menuBtn.addEventListener('click', () => {
      sideMenu.classList.toggle('open');
    });

    // Cambiar unidad de temperatura
    tempSwitch.addEventListener('change', () => {
      tempLabel.textContent = tempSwitch.checked ? 'Fahrenheit' : 'Celsius';
    });

    // Recomendaciones
    searchBar.addEventListener('focus', () => {
      suggestions.style.display = 'block';
    });

    document.addEventListener('click', (e) => {
      if (!searchBar.contains(e.target) && !suggestions.contains(e.target)) {
        suggestions.style.display = 'none';
      }
    });

    suggestionItems.forEach(item => {
      item.addEventListener('click', function() {
        searchBar.value = this.getAttribute('data-city');
        suggestions.style.display = 'none';
      });
    });

    // Google Translate Initialization
    function googleTranslateElementInit() {
      new google.translate.TranslateElement({
        pageLanguage: 'es', // Default language is Spanish
        includedLanguages: 'es,en,pt,zh-CN', // Match your radio button languages
        layout: google.translate.TranslateElement.InlineLayout.SIMPLE
      }, 'google_translate_element');
    }

    // Sync radio buttons with Google Translate (optional)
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

// Fin de javascript en index.html

//Inicio de javascript en pagina2.html:


// Fin de javascript en pagina2.html