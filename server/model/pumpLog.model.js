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

    if (normalizedAction === "off" && latest && latest.action === "on") {
      const elapsedSec = Math.floor(
        (Date.now() - new Date(latest.created_at).getTime()) / 1000
      );
      if (Number.isFinite(elapsedSec) && elapsedSec >= 0) {
        durationSeconds = elapsedSec;
      }
    }

    const [result] = await pool.execute(
      `
      INSERT INTO pump_logs (device_id, user_id, action, source, duration_seconds, note)
      VALUES (?, ?, ?, ?, ?, ?)
      `,
      [deviceId, userId, normalizedAction, source, durationSeconds, note]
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
  cleanupOldPumpLogs,
};
