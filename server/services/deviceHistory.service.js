const deviceDataModel = require("../model/deviceData.model");

const HOUR_MS = 60 * 60 * 1000;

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
      const to = startOfHour(now);
      const from = new Date(to.getTime() - 24 * HOUR_MS);
      return { interval: "hour", from, to };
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

  const rows =
    rangeConfig.interval === "hour"
      ? await deviceDataModel.findHourlyHistory({
          deviceId,
          userId,
          from: rangeConfig.from,
          to: rangeConfig.to,
        })
      : await deviceDataModel.findDailyHistory({
          deviceId,
          userId,
          from: rangeConfig.from,
          to: rangeConfig.to,
        });

  const totalSamples = rows.reduce(
    (total, row) => total + Number(row.sample_count ?? 0),
    0
  );

  return {
    deviceId,
    range,
    interval: rangeConfig.interval,
    from: rangeConfig.from,
    to: rangeConfig.to,
    totalSamples,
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
  getDeviceHistoryData,
};
