const pool = require("./db");

const createRealtimeData = async ({
  deviceId,
  temperature,
  humidity,
  heatIndexC,
  soilAdc
}) => {
  const [result] = await pool.execute(
    `
    INSERT INTO device_data_realtime (
      device_id,
      temperature,
      humidity,
      heat_index_c,
      soil_adc
    )
    VALUES (?, ?, ?, ?, ?)
    `,
    [
      deviceId,
      temperature,
      humidity,
      heatIndexC,
      soilAdc
    ]
  );

  return result;
};

const aggregateHourlyData = async (
    hourStart,
    hourEnd
) => {
    if (!hourStart || !hourEnd) {
        throw new Error(
            'hourStart and hourEnd are required'
        );
    }

    const [result] = await pool.execute(
        `
        INSERT INTO device_data_hourly (
            device_id,
            hour_start,
            sample_count,

            avg_temperature,
            min_temperature,
            max_temperature,

            avg_humidity,
            min_humidity,
            max_humidity,

            avg_soil_adc,
            min_soil_adc,
            max_soil_adc,

            avg_heat_index_c,
            min_heat_index_c,
            max_heat_index_c
        )

        SELECT
            aggregated.device_id,
            aggregated.hour_start,
            aggregated.new_sample_count,

            aggregated.new_avg_temperature,
            aggregated.new_min_temperature,
            aggregated.new_max_temperature,

            aggregated.new_avg_humidity,
            aggregated.new_min_humidity,
            aggregated.new_max_humidity,

            aggregated.new_avg_soil_adc,
            aggregated.new_min_soil_adc,
            aggregated.new_max_soil_adc,

            aggregated.new_avg_heat_index_c,
            aggregated.new_min_heat_index_c,
            aggregated.new_max_heat_index_c

        FROM (
            SELECT
                device_id,

                ? AS hour_start,

                COUNT(*) AS new_sample_count,

                ROUND(
                    AVG(temperature),
                    2
                ) AS new_avg_temperature,

                MIN(
                    temperature
                ) AS new_min_temperature,

                MAX(
                    temperature
                ) AS new_max_temperature,

                ROUND(
                    AVG(humidity),
                    2
                ) AS new_avg_humidity,

                MIN(
                    humidity
                ) AS new_min_humidity,

                MAX(
                    humidity
                ) AS new_max_humidity,

                ROUND(
                    AVG(soil_adc),
                    2
                ) AS new_avg_soil_adc,

                MIN(
                    soil_adc
                ) AS new_min_soil_adc,

                MAX(
                    soil_adc
                ) AS new_max_soil_adc,

                ROUND(
                    AVG(heat_index_c),
                    2
                ) AS new_avg_heat_index_c,

                MIN(
                    heat_index_c
                ) AS new_min_heat_index_c,

                MAX(
                    heat_index_c
                ) AS new_max_heat_index_c

            FROM device_data_realtime

            WHERE created_at >= ?
              AND created_at < ?

            GROUP BY device_id
        ) AS aggregated

        ON DUPLICATE KEY UPDATE
            sample_count =
                aggregated.new_sample_count,

            avg_temperature =
                aggregated.new_avg_temperature,

            min_temperature =
                aggregated.new_min_temperature,

            max_temperature =
                aggregated.new_max_temperature,

            avg_humidity =
                aggregated.new_avg_humidity,

            min_humidity =
                aggregated.new_min_humidity,

            max_humidity =
                aggregated.new_max_humidity,

            avg_soil_adc =
                aggregated.new_avg_soil_adc,

            min_soil_adc =
                aggregated.new_min_soil_adc,

            max_soil_adc =
                aggregated.new_max_soil_adc,

            avg_heat_index_c =
                aggregated.new_avg_heat_index_c,

            min_heat_index_c =
                aggregated.new_min_heat_index_c,

            max_heat_index_c =
                aggregated.new_max_heat_index_c
        `,
        [
            hourStart,
            hourStart,
            hourEnd
        ]
    );

    return result;
};

const aggregateHourlyRange = async (from, to) => {
  if (!from || !to) {
    throw new Error("from and to are required");
  }

  const [result] = await pool.execute(
    `
    INSERT INTO device_data_hourly (
      device_id,
      hour_start,
      sample_count,
      avg_temperature,
      min_temperature,
      max_temperature,
      avg_humidity,
      min_humidity,
      max_humidity,
      avg_soil_adc,
      min_soil_adc,
      max_soil_adc,
      avg_heat_index_c,
      min_heat_index_c,
      max_heat_index_c
    )
    SELECT
      aggregated.device_id,
      aggregated.hour_start,
      aggregated.new_sample_count,
      aggregated.new_avg_temperature,
      aggregated.new_min_temperature,
      aggregated.new_max_temperature,
      aggregated.new_avg_humidity,
      aggregated.new_min_humidity,
      aggregated.new_max_humidity,
      aggregated.new_avg_soil_adc,
      aggregated.new_min_soil_adc,
      aggregated.new_max_soil_adc,
      aggregated.new_avg_heat_index_c,
      aggregated.new_min_heat_index_c,
      aggregated.new_max_heat_index_c
    FROM (
      SELECT
        device_id,
        STR_TO_DATE(DATE_FORMAT(created_at, '%Y-%m-%d %H:00:00'), '%Y-%m-%d %H:%i:%s') AS hour_start,
        COUNT(*) AS new_sample_count,
        ROUND(AVG(temperature), 2) AS new_avg_temperature,
        MIN(temperature) AS new_min_temperature,
        MAX(temperature) AS new_max_temperature,
        ROUND(AVG(humidity), 2) AS new_avg_humidity,
        MIN(humidity) AS new_min_humidity,
        MAX(humidity) AS new_max_humidity,
        ROUND(AVG(soil_adc), 2) AS new_avg_soil_adc,
        MIN(soil_adc) AS new_min_soil_adc,
        MAX(soil_adc) AS new_max_soil_adc,
        ROUND(AVG(heat_index_c), 2) AS new_avg_heat_index_c,
        MIN(heat_index_c) AS new_min_heat_index_c,
        MAX(heat_index_c) AS new_max_heat_index_c
      FROM device_data_realtime
      WHERE created_at >= ?
        AND created_at < ?
      GROUP BY
        device_id,
        STR_TO_DATE(DATE_FORMAT(created_at, '%Y-%m-%d %H:00:00'), '%Y-%m-%d %H:%i:%s')
    ) AS aggregated
    ON DUPLICATE KEY UPDATE
      sample_count = aggregated.new_sample_count,
      avg_temperature = aggregated.new_avg_temperature,
      min_temperature = aggregated.new_min_temperature,
      max_temperature = aggregated.new_max_temperature,
      avg_humidity = aggregated.new_avg_humidity,
      min_humidity = aggregated.new_min_humidity,
      max_humidity = aggregated.new_max_humidity,
      avg_soil_adc = aggregated.new_avg_soil_adc,
      min_soil_adc = aggregated.new_min_soil_adc,
      max_soil_adc = aggregated.new_max_soil_adc,
      avg_heat_index_c = aggregated.new_avg_heat_index_c,
      min_heat_index_c = aggregated.new_min_heat_index_c,
      max_heat_index_c = aggregated.new_max_heat_index_c
    `,
    [from, to]
  );

  return result;
};

const findRealtimeHourlyBuckets = async ({ deviceId, userId, from, to }) => {
  const [rows] = await pool.execute(
    `
    SELECT
      STR_TO_DATE(DATE_FORMAT(r.created_at, '%Y-%m-%d %H:00:00'), '%Y-%m-%d %H:%i:%s') AS time,
      COUNT(*) AS sample_count,
      ROUND(AVG(r.temperature), 2) AS avg_temperature,
      MIN(r.temperature) AS min_temperature,
      MAX(r.temperature) AS max_temperature,
      ROUND(AVG(r.humidity), 2) AS avg_humidity,
      MIN(r.humidity) AS min_humidity,
      MAX(r.humidity) AS max_humidity,
      ROUND(AVG(r.soil_adc), 2) AS avg_soil_adc,
      MIN(r.soil_adc) AS min_soil_adc,
      MAX(r.soil_adc) AS max_soil_adc,
      ROUND(AVG(r.heat_index_c), 2) AS avg_heat_index_c,
      MIN(r.heat_index_c) AS min_heat_index_c,
      MAX(r.heat_index_c) AS max_heat_index_c
    FROM device_data_realtime r
    INNER JOIN devices d ON d.id = r.device_id
    INNER JOIN fields f ON f.id = d.field_id
    WHERE r.device_id = ?
      AND f.user_id = ?
      AND r.created_at >= ?
      AND r.created_at <= ?
    GROUP BY STR_TO_DATE(DATE_FORMAT(r.created_at, '%Y-%m-%d %H:00:00'), '%Y-%m-%d %H:%i:%s')
    ORDER BY time ASC
    `,
    [deviceId, userId, from, to]
  );

  return rows;
};

const findRealtimeDailyBuckets = async ({ deviceId, userId, from, to }) => {
  const [rows] = await pool.execute(
    `
    SELECT
      DATE(r.created_at) AS time,
      COUNT(*) AS sample_count,
      ROUND(AVG(r.temperature), 2) AS avg_temperature,
      MIN(r.temperature) AS min_temperature,
      MAX(r.temperature) AS max_temperature,
      ROUND(AVG(r.humidity), 2) AS avg_humidity,
      MIN(r.humidity) AS min_humidity,
      MAX(r.humidity) AS max_humidity,
      ROUND(AVG(r.soil_adc), 2) AS avg_soil_adc,
      MIN(r.soil_adc) AS min_soil_adc,
      MAX(r.soil_adc) AS max_soil_adc,
      ROUND(AVG(r.heat_index_c), 2) AS avg_heat_index_c,
      MIN(r.heat_index_c) AS min_heat_index_c,
      MAX(r.heat_index_c) AS max_heat_index_c
    FROM device_data_realtime r
    INNER JOIN devices d ON d.id = r.device_id
    INNER JOIN fields f ON f.id = d.field_id
    WHERE r.device_id = ?
      AND f.user_id = ?
      AND r.created_at >= ?
      AND r.created_at <= ?
    GROUP BY DATE(r.created_at)
    ORDER BY DATE(r.created_at) ASC
    `,
    [deviceId, userId, from, to]
  );

  return rows;
};

const findHourlyHistory = async ({
    deviceId,
    userId,
    from,
    to
}) => {
    const [rows] = await pool.execute(
        `
        SELECT
            h.hour_start AS time,
            h.sample_count,

            h.avg_temperature,
            h.min_temperature,
            h.max_temperature,

            h.avg_humidity,
            h.min_humidity,
            h.max_humidity,

            h.avg_soil_adc,
            h.min_soil_adc,
            h.max_soil_adc,

            h.avg_heat_index_c,
            h.min_heat_index_c,
            h.max_heat_index_c

        FROM device_data_hourly h

        INNER JOIN devices d
            ON d.id = h.device_id

        INNER JOIN fields f
            ON f.id = d.field_id

        WHERE h.device_id = ?
          AND f.user_id = ?
          AND h.hour_start >= ?
          AND h.hour_start < ?

        ORDER BY h.hour_start ASC
        `,
        [
            deviceId,
            userId,
            from,
            to
        ]
    );

    return rows;
};

const findDailyHistory = async ({
  deviceId,
  userId,
  from,
  to
}) => {
  const params = [
    deviceId,
    userId,
    from,
    to
  ];

  console.log('Daily history params:', params);

  const [rows] = await pool.execute(
    `
    SELECT
      DATE(h.hour_start) AS time,

      SUM(h.sample_count) AS sample_count,

      ROUND(
        SUM(h.avg_temperature * h.sample_count)
        / NULLIF(SUM(h.sample_count), 0),
        2
      ) AS avg_temperature,

      MIN(h.min_temperature) AS min_temperature,
      MAX(h.max_temperature) AS max_temperature,

      ROUND(
        SUM(h.avg_humidity * h.sample_count)
        / NULLIF(SUM(h.sample_count), 0),
        2
      ) AS avg_humidity,

      MIN(h.min_humidity) AS min_humidity,
      MAX(h.max_humidity) AS max_humidity,

      ROUND(
        SUM(h.avg_soil_adc * h.sample_count)
        / NULLIF(SUM(h.sample_count), 0),
        2
      ) AS avg_soil_adc,

      MIN(h.min_soil_adc) AS min_soil_adc,
      MAX(h.max_soil_adc) AS max_soil_adc,

      ROUND(
        SUM(h.avg_heat_index_c * h.sample_count)
        / NULLIF(SUM(h.sample_count), 0),
        2
      ) AS avg_heat_index_c,

      MIN(h.min_heat_index_c) AS min_heat_index_c,
      MAX(h.max_heat_index_c) AS max_heat_index_c

    FROM device_data_hourly h

    INNER JOIN devices d
      ON d.id = h.device_id

    INNER JOIN fields f
      ON f.id = d.field_id

    WHERE h.device_id = ?
      AND f.user_id = ?
      AND h.hour_start >= ?
      AND h.hour_start < ?

    GROUP BY DATE(h.hour_start)

    ORDER BY DATE(h.hour_start) ASC
    `,
    params
  );

  return rows;
};

const findEnvironmentReportByUserId = async (
  userId,
  { days = 7, fieldId = null } = {}
) => {
  const safeDays = Math.min(Math.max(Number(days) || 7, 1), 90);
  const hasFieldFilter = Number.isInteger(Number(fieldId)) && Number(fieldId) > 0;
  const fieldClause = hasFieldFilter ? "AND f.id = ?" : "";
  const params = hasFieldFilter
    ? [userId, safeDays, Number(fieldId)]
    : [userId, safeDays];

  const [hourlyRows] = await pool.execute(
    `
    SELECT
      DATE_FORMAT(h.hour_start, '%Y-%m-%d') AS day,
      ROUND(AVG(h.avg_temperature), 2) AS avg_temperature,
      ROUND(AVG(h.avg_humidity), 2) AS avg_humidity,
      ROUND(AVG(h.avg_soil_adc), 0) AS avg_soil_adc,
      SUM(h.sample_count) AS sample_count
    FROM device_data_hourly h
    INNER JOIN devices d ON d.id = h.device_id
    INNER JOIN fields f ON f.id = d.field_id
    WHERE f.user_id = ?
      AND h.hour_start >= DATE_SUB(NOW(), INTERVAL ? DAY)
      ${fieldClause}
    GROUP BY DATE_FORMAT(h.hour_start, '%Y-%m-%d')
    ORDER BY day ASC
    `,
    params
  );

  let trend = hourlyRows;

  // Fallback sang dữ liệu realtime nếu bảng hourly chưa có bản ghi nào trong khoảng thời gian
  if (trend.length === 0) {
    const [realtimeRows] = await pool.execute(
      `
      SELECT
        DATE_FORMAT(r.created_at, '%Y-%m-%d') AS day,
        ROUND(AVG(r.temperature), 2) AS avg_temperature,
        ROUND(AVG(r.humidity), 2) AS avg_humidity,
        ROUND(AVG(r.soil_adc), 0) AS avg_soil_adc,
        COUNT(*) AS sample_count
      FROM device_data_realtime r
      INNER JOIN devices d ON d.id = r.device_id
      INNER JOIN fields f ON f.id = d.field_id
      WHERE f.user_id = ?
        AND r.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
        ${fieldClause}
      GROUP BY DATE_FORMAT(r.created_at, '%Y-%m-%d')
      ORDER BY day ASC
      `,
      params
    );
    trend = realtimeRows;
  }

  return trend.map((row) => ({
    day: row.day,
    avgTemperature:
      row.avg_temperature !== null ? Number(row.avg_temperature) : null,
    avgHumidity: row.avg_humidity !== null ? Number(row.avg_humidity) : null,
    avgSoilAdc: row.avg_soil_adc !== null ? Number(row.avg_soil_adc) : null,
    sampleCount: Number(row.sample_count ?? 0),
  }));
};

const findFieldHeatmapTimeline = async ({
  fieldId,
  userId,
  hours = 24,
}) => {
  const safeHours = Math.min(Math.max(Number(hours) || 24, 1), 72);
  const now = new Date();
  const from = new Date(now.getTime() - safeHours * 60 * 60 * 1000);
  from.setMinutes(0, 0, 0);

  const [hourlyRows, realtimeRows] = await Promise.all([
    pool.execute(
      `
      SELECT
        h.device_id,
        h.hour_start AS hour_time,
        h.sample_count,
        h.avg_temperature AS temperature,
        h.avg_humidity AS humidity,
        h.avg_soil_adc AS soil_adc,
        h.avg_heat_index_c AS heat_index_c
      FROM device_data_hourly h
      INNER JOIN devices d ON d.id = h.device_id
      INNER JOIN fields f ON f.id = d.field_id
      WHERE f.id = ?
        AND f.user_id = ?
        AND h.hour_start >= ?
        AND h.hour_start <= ?
      ORDER BY h.hour_start ASC, h.device_id ASC
      `,
      [fieldId, userId, from, now]
    ),
    pool.execute(
      `
      SELECT
        r.device_id,
        STR_TO_DATE(DATE_FORMAT(r.created_at, '%Y-%m-%d %H:00:00'), '%Y-%m-%d %H:%i:%s') AS hour_time,
        COUNT(*) AS sample_count,
        ROUND(AVG(r.temperature), 2) AS temperature,
        ROUND(AVG(r.humidity), 2) AS humidity,
        ROUND(AVG(r.soil_adc), 0) AS soil_adc,
        ROUND(AVG(r.heat_index_c), 2) AS heat_index_c
      FROM device_data_realtime r
      INNER JOIN devices d ON d.id = r.device_id
      INNER JOIN fields f ON f.id = d.field_id
      WHERE f.id = ?
        AND f.user_id = ?
        AND r.created_at >= ?
        AND r.created_at <= ?
      GROUP BY
        r.device_id,
        STR_TO_DATE(DATE_FORMAT(r.created_at, '%Y-%m-%d %H:00:00'), '%Y-%m-%d %H:%i:%s')
      ORDER BY hour_time ASC, r.device_id ASC
      `,
      [fieldId, userId, from, now]
    ),
  ]);

  const toHourKey = (val) => {
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    d.setMinutes(0, 0, 0);
    return d.toISOString();
  };

  const frameMap = new Map();

  const upsertRow = (row) => {
    const hourKey = toHourKey(row.hour_time);
    if (!frameMap.has(hourKey)) {
      frameMap.set(hourKey, new Map());
    }
    const devMap = frameMap.get(hourKey);
    const devKey = String(row.device_id);
    const existing = devMap.get(devKey);
    const count = Number(row.sample_count ?? 0);

    if (!existing || count > existing.sampleCount) {
      devMap.set(devKey, {
        temperature: row.temperature !== null ? Number(row.temperature) : null,
        humidity: row.humidity !== null ? Number(row.humidity) : null,
        soilAdc: row.soil_adc !== null ? Number(row.soil_adc) : null,
        heatIndexC: row.heat_index_c !== null ? Number(row.heat_index_c) : null,
        sampleCount: count,
      });
    }
  };

  for (const row of hourlyRows[0]) upsertRow(row);
  for (const row of realtimeRows[0]) upsertRow(row);

  return Array.from(frameMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([hour, devMap]) => ({
      hour,
      deviceCount: devMap.size,
      readings: Object.fromEntries(devMap.entries()),
    }));
};

const cleanupOldRealtimeData = async (retentionDays = 7) => {
  const days = Math.max(1, Number(retentionDays) || 7);
  const [result] = await pool.execute(
    `
    DELETE FROM device_data_realtime
    WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY)
    `,
    [days]
  );
  return result;
};

const cleanupOldHourlyData = async (retentionDays = 90) => {
  const days = Math.max(30, Number(retentionDays) || 90);
  const [result] = await pool.execute(
    `
    DELETE FROM device_data_hourly
    WHERE hour_start < DATE_SUB(NOW(), INTERVAL ? DAY)
    `,
    [days]
  );
  return result;
};

module.exports = {
  createRealtimeData,
  aggregateHourlyData,
  aggregateHourlyRange,
  findHourlyHistory,
  findDailyHistory,
  findRealtimeHourlyBuckets,
  findRealtimeDailyBuckets,
  findEnvironmentReportByUserId,
  findFieldHeatmapTimeline,
  cleanupOldRealtimeData,
  cleanupOldHourlyData,
};