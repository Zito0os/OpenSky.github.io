import { useState } from "react";

export default function App() {
  const [city, setCity] = useState("");
  const [weather, setWeather] = useState(null);
  const [forecast, setForecast] = useState(null);
  const [error, setError] = useState(null);

  const API_KEY = ""; // 🔑 Reemplaza con tu API key de OpenWeatherMap

  const getWeather = async () => {
    try {
      setError(null);

      // Clima actual
      const resWeather = await fetch(
        `https://api.openweathermap.org/data/2.5/weather?q=${city}&appid=${API_KEY}&units=metric&lang=es`
      );
      if (!resWeather.ok) throw new Error("Ciudad no encontrada");
      const dataWeather = await resWeather.json();
      setWeather(dataWeather);

      // Pronóstico 5 días
      const resForecast = await fetch(
        `https://api.openweathermap.org/data/2.5/forecast?q=${city}&appid=${API_KEY}&units=metric&lang=es`
      );
      const dataForecast = await resForecast.json();
      setForecast(dataForecast.list.slice(0, 8)); // 24 horas (8 intervalos de 3h)
    } catch (err) {
      setWeather(null);
      setForecast(null);
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-blue-400 to-indigo-600 text-white p-6">
      <h1 className="text-3xl font-bold mb-6">🌤️ Predicción del Clima</h1>

      <div className="flex gap-2">
        <input
          type="text"
          placeholder="Ingresa ciudad..."
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="px-4 py-2 rounded-xl text-black"
        />
        <button
          onClick={getWeather}
          className="bg-yellow-400 px-4 py-2 rounded-xl font-semibold hover:bg-yellow-500"
        >
          Buscar
        </button>
      </div>

      {error && <p className="mt-4 text-red-200">{error}</p>}

      {weather && (
        <div className="mt-6 bg-white/20 p-6 rounded-2xl shadow-lg text-center">
          <h2 className="text-2xl font-semibold">{weather.name}</h2>
          <p className="capitalize">{weather.weather[0].description}</p>
          <img
            alt="icon"
            src={`https://openweathermap.org/img/wn/${weather.weather[0].icon}@2x.png`}
            className="mx-auto"
          />
          <p className="text-4xl font-bold">{weather.main.temp}°C</p>
          <p>Humedad: {weather.main.humidity}%</p>
        </div>
      )}

      {forecast && (
        <div className="mt-8 w-full max-w-3xl">
          <h3 className="text-xl font-semibold mb-4 text-center">
            Pronóstico 24h ⏳
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {forecast.map((item, idx) => (
              <div
                key={idx}
                className="bg-white/20 p-4 rounded-xl text-center shadow"
              >
                <p>{new Date(item.dt * 1000).toLocaleTimeString("es-MX", {hour: "2-digit", minute: "2-digit"})}</p>
                <img
                  alt="icon"
                  src={`https://openweathermap.org/img/wn/${item.weather[0].icon}@2x.png`}
                  className="mx-auto"
                />
                <p className="text-lg font-bold">{item.main.temp}°C</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
