const pool = require("./db");

const recordPumpEvent = async ({
  deviceId,
  userId = null,
  action,
  source = "manual",
  note = null,
}) => {
  const normalizedAction = String(action || "").toLowerCase();
  if (!["on", "off"].includes(normalizedAction)) {
    return null;
  }

  let durationSeconds = null;

  try {
    const [latestRows] = await pool.execute(
      `
      SELECT id, action, source, created_at
      FROM pump_logs
      WHERE device_id = ?
      ORDER BY id DESC
      LIMIT 1
      `,
      [deviceId]
    );

    const latest = latestRows[0];

    // Tránh ghi trùng 2 bản ghi cùng trạng thái trong vòng 8 giây (vd: HTTP + MQTT status)
    if (latest && latest.action === normalizedAction) {
      const elapsedMs = Date.now() - new Date(latest.created_at).getTime();
      if (Number.isFinite(elapsedMs) && elapsedMs >= 0 && elapsedMs < 8000) {
        return null;
      }
    }

    let waterLiters = null;
    if (normalizedAction === "off" && latest && latest.action === "on") {
      const elapsedSec = Math.floor(
        (Date.now() - new Date(latest.created_at).getTime()) / 1000
      );
      if (Number.isFinite(elapsedSec) && elapsedSec >= 0) {
        durationSeconds = elapsedSec;
        const [devRows] = await pool.execute(
          `SELECT pump_flow_lpm FROM devices WHERE id = ? LIMIT 1`,
          [deviceId]
        );
        const flowLpm = Number(devRows[0]?.pump_flow_lpm);
        if (Number.isFinite(flowLpm) && flowLpm > 0) {
          waterLiters = Number(((elapsedSec / 60) * flowLpm).toFixed(2));
        }
      }
    }

    const [result] = await pool.execute(
      `
      INSERT INTO pump_logs (device_id, user_id, action, source, duration_seconds, water_liters, note)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      [
        deviceId,
        userId,
        normalizedAction,
        source,
        durationSeconds,
        waterLiters,
        note,
      ]
    );

    return {
      id: result.insertId,
      deviceId,
      userId,
      action: normalizedAction,
      source,
      durationSeconds,
      note,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error("recordPumpEvent error:", error.message);
    return null;
  }
};

const findPumpLogsByDeviceId = async (deviceId, limit = 50) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);

  const [rows] = await pool.execute(
    `
    SELECT
      pl.id,
      pl.device_id,
      pl.user_id,
      pl.action,
      pl.source,
      pl.duration_seconds,
      pl.note,
      pl.created_at,
      u.name AS user_name
    FROM pump_logs pl
    LEFT JOIN users u ON u.id = pl.user_id
    WHERE pl.device_id = ?
    ORDER BY pl.created_at DESC, pl.id DESC
    LIMIT ${safeLimit}
    `,
    [deviceId]
  );

  const [[stats]] = await pool.execute(
    `
    SELECT
      SUM(CASE WHEN action = 'on' THEN 1 ELSE 0 END) AS total_runs,
      COALESCE(SUM(duration_seconds), 0) AS total_duration_seconds,
      MAX(CASE WHEN action = 'on' THEN created_at ELSE NULL END) AS last_run_at
    FROM pump_logs
    WHERE device_id = ?
    `,
    [deviceId]
  );

  return {
    logs: rows.map((row) => ({
      id: row.id,
      deviceId: row.device_id,
      userId: row.user_id,
      userName: row.user_name || null,
      action: row.action,
      source: row.source,
      durationSeconds:
        row.duration_seconds !== null ? Number(row.duration_seconds) : null,
      note: row.note,
      createdAt: row.created_at,
    })),
    summary: {
      totalRuns: Number(stats?.total_runs ?? 0),
      totalDurationSeconds: Number(stats?.total_duration_seconds ?? 0),
      lastRunAt: stats?.last_run_at || null,
    },
  };
};

const findPumpLogsReportByUserId = async (
  userId,
  { days = 30, fieldId = null, limit = 100 } = {}
) => {
  const safeDays = Math.min(Math.max(Number(days) || 30, 1), 90);
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 300);
  const hasFieldFilter = Number.isInteger(Number(fieldId)) && Number(fieldId) > 0;
  const fieldClause = hasFieldFilter ? "AND f.id = ?" : "";
  const baseParams = hasFieldFilter
    ? [userId, safeDays, Number(fieldId)]
    : [userId, safeDays];

  const [[summaryRow]] = await pool.execute(
    `
    SELECT
      SUM(CASE WHEN pl.action = 'on' THEN 1 ELSE 0 END) AS total_runs,
      COALESCE(SUM(pl.duration_seconds), 0) AS total_duration_seconds,
      ROUND(
        COALESCE(
          SUM(
            COALESCE(
              pl.water_liters,
              CASE
                WHEN pl.duration_seconds IS NOT NULL AND d.pump_flow_lpm IS NOT NULL
                THEN (pl.duration_seconds / 60) * d.pump_flow_lpm
                ELSE 0
              END
            )
          ),
          0
        ),
        1
      ) AS total_water_liters,
      ROUND(
        COALESCE(
          SUM(
            CASE
              WHEN pl.duration_seconds IS NOT NULL AND d.pump_power_w IS NOT NULL
              THEN (pl.duration_seconds / 3600) * (d.pump_power_w / 1000)
              ELSE 0
            END
          ),
          0
        ),
        3
      ) AS total_energy_kwh,
      COUNT(DISTINCT pl.device_id) AS active_devices,
      SUM(CASE WHEN pl.action = 'on' AND pl.source = 'manual' THEN 1 ELSE 0 END) AS manual_runs,
      SUM(CASE WHEN pl.action = 'on' AND pl.source = 'auto' THEN 1 ELSE 0 END) AS auto_runs,
      SUM(CASE WHEN pl.action = 'on' AND pl.source IN ('schedule', 'timer') THEN 1 ELSE 0 END) AS schedule_runs
    FROM pump_logs pl
    INNER JOIN devices d ON d.id = pl.device_id
    INNER JOIN fields f ON f.id = d.field_id
    WHERE f.user_id = ?
      AND pl.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
      ${fieldClause}
    `,
    baseParams
  );

  const [dailyRows] = await pool.execute(
    `
    SELECT
      DATE_FORMAT(pl.created_at, '%Y-%m-%d') AS day,
      SUM(CASE WHEN pl.action = 'on' THEN 1 ELSE 0 END) AS runs,
      ROUND(COALESCE(SUM(pl.duration_seconds), 0) / 60, 1) AS duration_minutes
    FROM pump_logs pl
    INNER JOIN devices d ON d.id = pl.device_id
    INNER JOIN fields f ON f.id = d.field_id
    WHERE f.user_id = ?
      AND pl.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
      ${fieldClause}
    GROUP BY DATE_FORMAT(pl.created_at, '%Y-%m-%d')
    ORDER BY day ASC
    `,
    baseParams
  );

  const [fieldRows] = await pool.execute(
    `
    SELECT
      f.id AS field_id,
      f.name AS field_name,
      COUNT(DISTINCT d.id) AS device_count,
      SUM(CASE WHEN pl.action = 'on' THEN 1 ELSE 0 END) AS runs,
      ROUND(COALESCE(SUM(pl.duration_seconds), 0) / 60, 1) AS duration_minutes
    FROM fields f
    LEFT JOIN devices d ON d.field_id = f.id
    LEFT JOIN pump_logs pl
      ON pl.device_id = d.id
      AND pl.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
    WHERE f.user_id = ?
      ${hasFieldFilter ? "AND f.id = ?" : ""}
    GROUP BY f.id, f.name
    ORDER BY runs DESC, f.name ASC
    `,
    hasFieldFilter
      ? [safeDays, userId, Number(fieldId)]
      : [safeDays, userId]
  );

  const [logRows] = await pool.execute(
    `
    SELECT
      pl.id,
      pl.device_id,
      pl.user_id,
      pl.action,
      pl.source,
      pl.duration_seconds,
      pl.note,
      pl.created_at,
      d.name AS device_name,
      d.device_code,
      f.id AS field_id,
      f.name AS field_name,
      u.name AS user_name
    FROM pump_logs pl
    INNER JOIN devices d ON d.id = pl.device_id
    INNER JOIN fields f ON f.id = d.field_id
    LEFT JOIN users u ON u.id = pl.user_id
    WHERE f.user_id = ?
      AND pl.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
      ${fieldClause}
    ORDER BY pl.created_at DESC, pl.id DESC
    LIMIT ${safeLimit}
    `,
    baseParams
  );

  const totalEnergyKwh = Number(summaryRow?.total_energy_kwh ?? 0);
  const totalWaterLiters = Number(summaryRow?.total_water_liters ?? 0);

  return {
    summary: {
      totalRuns: Number(summaryRow?.total_runs ?? 0),
      totalDurationSeconds: Number(summaryRow?.total_duration_seconds ?? 0),
      totalWaterLiters,
      totalEnergyKwh,
      estimatedEnergyCostVnd: Math.round(totalEnergyKwh * 2500),
      activeDevices: Number(summaryRow?.active_devices ?? 0),
      manualRuns: Number(summaryRow?.manual_runs ?? 0),
      autoRuns: Number(summaryRow?.auto_runs ?? 0),
      scheduleRuns: Number(summaryRow?.schedule_runs ?? 0),
    },
    daily: dailyRows.map((r) => ({
      day: r.day,
      runs: Number(r.runs ?? 0),
      durationMinutes: Number(r.duration_minutes ?? 0),
    })),
    byField: fieldRows.map((r) => ({
      fieldId: r.field_id,
      fieldName: r.field_name,
      deviceCount: Number(r.device_count ?? 0),
      runs: Number(r.runs ?? 0),
      durationMinutes: Number(r.duration_minutes ?? 0),
    })),
    logs: logRows.map((r) => ({
      id: r.id,
      deviceId: r.device_id,
      deviceName: r.device_name || r.device_code || `Thiết bị #${r.device_id}`,
      deviceCode: r.device_code,
      fieldId: r.field_id,
      fieldName: r.field_name,
      userName: r.user_name || null,
      action: r.action,
      source: r.source,
      durationSeconds:
        r.duration_seconds !== null ? Number(r.duration_seconds) : null,
      note: r.note,
      createdAt: r.created_at,
    })),
  };
};

const cleanupOldPumpLogs = async (retentionDays = 90) => {
  const days = Math.max(30, Number(retentionDays) || 90);
  const [result] = await pool.execute(
    `
    DELETE FROM pump_logs
    WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY)
    `,
    [days]
  );
  return result;
};

module.exports = {
  recordPumpEvent,
  findPumpLogsByDeviceId,
  findPumpLogsReportByUserId,
  cleanupOldPumpLogs,
};
