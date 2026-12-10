const deviceDataModel = require("../model/deviceData.model");
const deviceModel = require("../model/device.model");

const HOUR_MS = 60 * 60 * 1000;
const SOIL_DRY_ADC = 3200;
const SOIL_WET_ADC = 1300;

const convertAdcToSoilPercent = (adc) => {
  const num = Number(adc);
  if (!Number.isFinite(num)) return null;
  const pct = ((SOIL_DRY_ADC - num) * 100) / (SOIL_DRY_ADC - SOIL_WET_ADC);
  return Math.max(0, Math.min(100, pct));
};

/**
 * Hồi quy tuyến tính ước lượng thời điểm độ ẩm đất giảm xuống chạm ngưỡng tưới.
 */
const computeDryDownForecast = (rows, thresholdPercent = 30) => {
  const points = (rows || [])
    .map((r) => {
      const t = new Date(r.time).getTime();
      const pct = convertAdcToSoilPercent(r.avg_soil_adc);
      return Number.isFinite(t) && pct !== null ? { t, pct } : null;
    })
    .filter(Boolean)
    .slice(-12);

  if (points.length < 3) {
    return null;
  }

  const latest = points[points.length - 1];
  const threshold = Number(thresholdPercent);
  if (!Number.isFinite(threshold)) return null;

  if (latest.pct <= threshold) {
    return {
      status: "below_threshold",
      currentMoisture: Number(latest.pct.toFixed(1)),
      threshold,
      hoursUntilThreshold: 0,
      slopePerHour: 0,
      estimatedReachAt: new Date(latest.t).toISOString(),
    };
  }

  const t0 = points[0].t;
  const xs = points.map((p) => (p.t - t0) / HOUR_MS);
  const ys = points.map((p) => p.pct);
  const n = xs.length;

  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;

  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - meanX) * (ys[i] - meanY);
    den += (xs[i] - meanX) ** 2;
  }

  if (den <= 0) return null;
  const slopePerHour = num / den;

  // Chỉ dự đoán khi độ ẩm đang có xu hướng giảm rõ rệt (>= 0.15% mỗi giờ)
  if (slopePerHour >= -0.15) {
    return {
      status: "stable",
      currentMoisture: Number(latest.pct.toFixed(1)),
      threshold,
      hoursUntilThreshold: null,
      slopePerHour: Number(slopePerHour.toFixed(2)),
      estimatedReachAt: null,
    };
  }

  const hoursLeft = (latest.pct - threshold) / Math.abs(slopePerHour);
  if (!Number.isFinite(hoursLeft) || hoursLeft > 72) {
    return {
      status: "stable",
      currentMoisture: Number(latest.pct.toFixed(1)),
      threshold,
      hoursUntilThreshold: null,
      slopePerHour: Number(slopePerHour.toFixed(2)),
      estimatedReachAt: null,
    };
  }

  const roundedHours = Number(hoursLeft.toFixed(1));
  return {
    status: "drying",
    currentMoisture: Number(latest.pct.toFixed(1)),
    threshold,
    hoursUntilThreshold: roundedHours,
    slopePerHour: Number(slopePerHour.toFixed(2)),
    estimatedReachAt: new Date(
      latest.t + roundedHours * HOUR_MS
    ).toISOString(),
  };
};

const startOfHour = (date) => {
  const result = new Date(date);
  result.setMinutes(0, 0, 0);
  return result;
};

const startOfDay = (date) => {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
};

const getRangeConfig = (range) => {
  const now = new Date();

  switch (range) {
    case "24h": {
      const from = new Date(startOfHour(now).getTime() - 23 * HOUR_MS);
      return { interval: "hour", from, to: now };
    }
    case "7d": {
      const from = startOfDay(now);
      from.setDate(from.getDate() - 6);
      return { interval: "day", from, to: now };
    }
    case "30d": {
      const from = startOfDay(now);
      from.setDate(from.getDate() - 29);
      return { interval: "day", from, to: now };
    }
    default:
      return null;
  }
};

const toBucketKey = (value, interval) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  if (interval === "day") {
    return `${yyyy}-${mm}-${dd}`;
  }
  const hh = String(d.getHours()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:00:00`;
};

const mergeHistoryRows = (hourlyRows, realtimeRows, interval) => {
  const map = new Map();

  for (const row of hourlyRows) {
    map.set(toBucketKey(row.time, interval), row);
  }

  for (const row of realtimeRows) {
    const key = toBucketKey(row.time, interval);
    const existing = map.get(key);
    // Bổ sung các mốc chưa được tổng hợp vào device_data_hourly (hoặc realtime mới hơn có nhiều mẫu hơn)
    if (
      !existing ||
      Number(row.sample_count ?? 0) > Number(existing.sample_count ?? 0)
    ) {
      map.set(key, row);
    }
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, row]) => row);
};

const toNumberOrNull = (value) => {
  if (value === null || value === undefined) {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const formatHistoryRow = (row) => ({
  time: row.time,
  sampleCount: Number(row.sample_count ?? 0),
  temperature: {
    average: toNumberOrNull(row.avg_temperature),
    minimum: toNumberOrNull(row.min_temperature),
    maximum: toNumberOrNull(row.max_temperature),
  },
  humidity: {
    average: toNumberOrNull(row.avg_humidity),
    minimum: toNumberOrNull(row.min_humidity),
    maximum: toNumberOrNull(row.max_humidity),
  },
  soilAdc: {
    average: toNumberOrNull(row.avg_soil_adc),
    minimum: toNumberOrNull(row.min_soil_adc),
    maximum: toNumberOrNull(row.max_soil_adc),
  },
  heatIndex: {
    average: toNumberOrNull(row.avg_heat_index_c),
    minimum: toNumberOrNull(row.min_heat_index_c),
    maximum: toNumberOrNull(row.max_heat_index_c),
  },
});

const calculateSummary = (rows, averageKey, minimumKey, maximumKey) => {
  let weightedTotal = 0;
  let totalSamples = 0;
  let minimum = null;
  let maximum = null;

  for (const row of rows) {
    const average = toNumberOrNull(row[averageKey]);
    const sampleCount = Number(row.sample_count ?? 0);
    const rowMinimum = toNumberOrNull(row[minimumKey]);
    const rowMaximum = toNumberOrNull(row[maximumKey]);

    if (average !== null && sampleCount > 0) {
      weightedTotal += average * sampleCount;
      totalSamples += sampleCount;
    }

    if (rowMinimum !== null && (minimum === null || rowMinimum < minimum)) {
      minimum = rowMinimum;
    }

    if (rowMaximum !== null && (maximum === null || rowMaximum > maximum)) {
      maximum = rowMaximum;
    }
  }

  return {
    average:
      totalSamples > 0
        ? Number((weightedTotal / totalSamples).toFixed(2))
        : null,
    minimum,
    maximum,
  };
};

const getDeviceHistoryData = async ({ deviceId, userId, range }) => {
  const rangeConfig = getRangeConfig(range);
  if (!rangeConfig) {
    return null;
  }

  const [hourlyOrDailyRows, realtimeRows] =
    rangeConfig.interval === "hour"
      ? await Promise.all([
          deviceDataModel.findHourlyHistory({
            deviceId,
            userId,
            from: rangeConfig.from,
            to: rangeConfig.to,
          }),
          deviceDataModel.findRealtimeHourlyBuckets({
            deviceId,
            userId,
            from: rangeConfig.from,
            to: rangeConfig.to,
          }),
        ])
      : await Promise.all([
          deviceDataModel.findDailyHistory({
            deviceId,
            userId,
            from: rangeConfig.from,
            to: rangeConfig.to,
          }),
          deviceDataModel.findRealtimeDailyBuckets({
            deviceId,
            userId,
            from: rangeConfig.from,
            to: rangeConfig.to,
          }),
        ]);

  const rows = mergeHistoryRows(
    hourlyOrDailyRows,
    realtimeRows,
    rangeConfig.interval
  );

  const totalSamples = rows.reduce(
    (total, row) => total + Number(row.sample_count ?? 0),
    0
  );

  let dryDownForecast = null;
  if (rangeConfig.interval === "hour" && rows.length >= 3) {
    const dev = await deviceModel
      .findDeviceByIdAndUserId(deviceId, userId)
      .catch(() => null);
    dryDownForecast = computeDryDownForecast(rows, dev?.threshold ?? 30);
  }

  return {
    deviceId,
    range,
    interval: rangeConfig.interval,
    from: rangeConfig.from,
    to: rangeConfig.to,
    totalSamples,
    dryDownForecast,
    summary: {
      temperature: calculateSummary(
        rows,
        "avg_temperature",
        "min_temperature",
        "max_temperature"
      ),
      humidity: calculateSummary(
        rows,
        "avg_humidity",
        "min_humidity",
        "max_humidity"
      ),
      soilAdc: calculateSummary(
        rows,
        "avg_soil_adc",
        "min_soil_adc",
        "max_soil_adc"
      ),
      heatIndex: calculateSummary(
        rows,
        "avg_heat_index_c",
        "min_heat_index_c",
        "max_heat_index_c"
      ),
    },
    data: rows.map(formatHistoryRow),
  };
};

module.exports = {
  getRangeConfig,
  formatHistoryRow,
  calculateSummary,
  computeDryDownForecast,
  getDeviceHistoryData,
};
