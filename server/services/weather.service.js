const WEATHER_CACHE_TTL_MS = 30 * 60 * 1000; // Cache 30 phút cho mỗi tọa độ
const weatherCache = new Map();

const WEATHER_LABELS = {
  0: "Trời quang",
  1: "Ít mây",
  2: "Mây rải rác",
  3: "Nhiều mây",
  45: "Sương mù",
  48: "Sương mù dày",
  51: "Mưa phùn nhẹ",
  53: "Mưa phùn vừa",
  55: "Mưa phùn dày",
  61: "Mưa nhẹ",
  63: "Mưa vừa",
  65: "Mưa to",
  80: "Mưa rào nhẹ",
  81: "Mưa rào vừa",
  82: "Mưa rào to",
  95: "Dông bão",
  96: "Dông kèm mưa đá",
  99: "Dông rất mạnh",
};

const computePolygonCentroid = (rawGeometry) => {
  if (!rawGeometry) return null;
  let geom = rawGeometry;
  if (typeof rawGeometry === "string") {
    try {
      geom = JSON.parse(rawGeometry);
    } catch {
      return null;
    }
  }

  if (geom.type === "Point" && Array.isArray(geom.coordinates)) {
    return {
      lng: Number(geom.coordinates[0]),
      lat: Number(geom.coordinates[1]),
    };
  }

  const ring =
    geom.type === "Polygon" && Array.isArray(geom.coordinates?.[0])
      ? geom.coordinates[0]
      : null;

  if (!ring || ring.length === 0) return null;

  let sumLng = 0;
  let sumLat = 0;
  let count = 0;
  for (const pt of ring) {
    if (Array.isArray(pt) && pt.length >= 2) {
      const lng = Number(pt[0]);
      const lat = Number(pt[1]);
      if (Number.isFinite(lng) && Number.isFinite(lat)) {
        sumLng += lng;
        sumLat += lat;
        count++;
      }
    }
  }

  if (count === 0) return null;
  return {
    lng: Number((sumLng / count).toFixed(4)),
    lat: Number((sumLat / count).toFixed(4)),
  };
};

const getFieldWeatherForecast = async (rawGeometry) => {
  const centroid = computePolygonCentroid(rawGeometry);
  if (!centroid) {
    return null;
  }

  const cacheKey = `${centroid.lat.toFixed(2)},${centroid.lng.toFixed(2)}`;
  const cached = weatherCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < WEATHER_CACHE_TTL_MS) {
    return cached.data;
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${centroid.lat}&longitude=${centroid.lng}` +
    `&current=temperature_2m,relative_humidity_2m,precipitation,weather_code` +
    `&hourly=precipitation,precipitation_probability` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,et0_fao_evapotranspiration` +
    `&timezone=Asia%2FHo_Chi_Minh&forecast_days=3`;

  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) {
    throw new Error(`Open-Meteo HTTP ${response.status}`);
  }
  const raw = await response.json();

  // Tính tổng lượng mưa & xác suất mưa cao nhất trong 6 giờ tới
  const hourlyTimes = raw?.hourly?.time || [];
  const hourlyPrecip = raw?.hourly?.precipitation || [];
  const hourlyProb = raw?.hourly?.precipitation_probability || [];
  const nowMs = Date.now();

  let rainNext6hMm = 0;
  let maxRainProbNext6h = 0;
  for (let i = 0; i < hourlyTimes.length; i++) {
    const tMs = new Date(`${hourlyTimes[i]}:00+07:00`).getTime();
    if (Number.isFinite(tMs) && tMs >= nowMs - 30 * 60 * 1000 && tMs <= nowMs + 6 * 3600 * 1000) {
      rainNext6hMm += Number(hourlyPrecip[i] || 0);
      maxRainProbNext6h = Math.max(maxRainProbNext6h, Number(hourlyProb[i] || 0));
    }
  }

  const dailyDates = raw?.daily?.time || [];
  const daily = dailyDates.map((date, i) => {
    const code = Number(raw?.daily?.weather_code?.[i] ?? 0);
    return {
      date,
      weatherCode: code,
      label: WEATHER_LABELS[code] || "Có mây",
      tempMax: Number(raw?.daily?.temperature_2m_max?.[i] ?? 0),
      tempMin: Number(raw?.daily?.temperature_2m_min?.[i] ?? 0),
      precipitationMm: Number(raw?.daily?.precipitation_sum?.[i] ?? 0),
      et0Mm: Number(raw?.daily?.et0_fao_evapotranspiration?.[i] ?? 0),
    };
  });

  const currentCode = Number(raw?.current?.weather_code ?? 0);
  const data = {
    centroid,
    current: {
      temperature: Number(raw?.current?.temperature_2m ?? 0),
      humidity: Number(raw?.current?.relative_humidity_2m ?? 0),
      precipitationMm: Number(raw?.current?.precipitation ?? 0),
      weatherCode: currentCode,
      label: WEATHER_LABELS[currentCode] || "Ổn định",
    },
    rainNext6hMm: Number(rainNext6hMm.toFixed(1)),
    maxRainProbNext6h: Math.round(maxRainProbNext6h),
    rainSkipRecommended: rainNext6hMm >= 3.0 || maxRainProbNext6h >= 75,
    daily,
    fetchedAt: new Date().toISOString(),
  };

  weatherCache.set(cacheKey, { fetchedAt: Date.now(), data });
  if (weatherCache.size > 200) {
    const oldestKey = weatherCache.keys().next().value;
    weatherCache.delete(oldestKey);
  }

  return data;
};

const shouldSkipIrrigationForRain = async (
  rawGeometry,
  rainThresholdMm = 3.0
) => {
  try {
    const forecast = await getFieldWeatherForecast(rawGeometry);
    if (!forecast) return { skip: false, rainNext6hMm: 0 };

    const skip =
      forecast.rainNext6hMm >= rainThresholdMm ||
      (forecast.rainNext6hMm >= 1.5 && forecast.maxRainProbNext6h >= 80);

    return {
      skip,
      rainNext6hMm: forecast.rainNext6hMm,
      maxRainProbNext6h: forecast.maxRainProbNext6h,
    };
  } catch {
    return { skip: false, rainNext6hMm: 0 };
  }
};

module.exports = {
  WEATHER_LABELS,
  computePolygonCentroid,
  getFieldWeatherForecast,
  shouldSkipIrrigationForRain,
};
