const pool = require("./db");

const formatScheduleRow = (row) => ({
  id: row.id,
  deviceId: row.device_id,
  userId: row.user_id,
  name: row.name,
  startTime: row.start_time,
  durationMinutes: Number(row.duration_minutes),
  daysOfWeek: String(row.days_of_week || "1,2,3,4,5,6,7")
    .split(",")
    .map((d) => Number(d.trim()))
    .filter((d) => d >= 1 && d <= 7),
  isEnabled: Boolean(row.is_enabled),
  lastRunAt: row.last_run_at,
  createdAt: row.created_at,
});

const findSchedulesByDeviceId = async (deviceId) => {
  const [rows] = await pool.execute(
    `
    SELECT *
    FROM irrigation_schedules
    WHERE device_id = ?
    ORDER BY start_time ASC, id DESC
    `,
    [deviceId]
  );

  return rows.map(formatScheduleRow);
};

const findScheduleByIdAndUserId = async (scheduleId, userId) => {
  const [rows] = await pool.execute(
    `
    SELECT s.*
    FROM irrigation_schedules s
    INNER JOIN devices d ON d.id = s.device_id
    INNER JOIN fields f ON f.id = d.field_id
    WHERE s.id = ? AND f.user_id = ?
    LIMIT 1
    `,
    [scheduleId, userId]
  );

  return rows[0] ? formatScheduleRow(rows[0]) : null;
};

const createSchedule = async ({
  deviceId,
  userId,
  name,
  startTime,
  durationMinutes,
  daysOfWeek,
  isEnabled = true,
}) => {
  const daysString = Array.isArray(daysOfWeek)
    ? daysOfWeek.join(",")
    : String(daysOfWeek || "1,2,3,4,5,6,7");

  const [result] = await pool.execute(
    `
    INSERT INTO irrigation_schedules
      (device_id, user_id, name, start_time, duration_minutes, days_of_week, is_enabled)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    [
      deviceId,
      userId,
      name,
      startTime,
      durationMinutes,
      daysString,
      isEnabled ? 1 : 0,
    ]
  );

  const [rows] = await pool.execute(
    `SELECT * FROM irrigation_schedules WHERE id = ?`,
    [result.insertId]
  );

  return rows[0] ? formatScheduleRow(rows[0]) : null;
};

const updateSchedule = async (scheduleId, updates) => {
  const fields = [];
  const values = [];

  if (updates.name !== undefined) {
    fields.push("name = ?");
    values.push(updates.name);
  }
  if (updates.startTime !== undefined) {
    fields.push("start_time = ?");
    values.push(updates.startTime);
  }
  if (updates.durationMinutes !== undefined) {
    fields.push("duration_minutes = ?");
    values.push(updates.durationMinutes);
  }
  if (updates.daysOfWeek !== undefined) {
    fields.push("days_of_week = ?");
    values.push(
      Array.isArray(updates.daysOfWeek)
        ? updates.daysOfWeek.join(",")
        : String(updates.daysOfWeek)
    );
  }
  if (updates.isEnabled !== undefined) {
    fields.push("is_enabled = ?");
    values.push(updates.isEnabled ? 1 : 0);
  }

  if (fields.length === 0) return null;

  values.push(scheduleId);

  await pool.execute(
    `UPDATE irrigation_schedules SET ${fields.join(", ")} WHERE id = ?`,
    values
  );

  const [rows] = await pool.execute(
    `SELECT * FROM irrigation_schedules WHERE id = ?`,
    [scheduleId]
  );

  return rows[0] ? formatScheduleRow(rows[0]) : null;
};

const deleteSchedule = async (scheduleId) => {
  const [result] = await pool.execute(
    `DELETE FROM irrigation_schedules WHERE id = ?`,
    [scheduleId]
  );
  return result.affectedRows > 0;
};

const findEnabledSchedulesWithDevice = async () => {
  const [rows] = await pool.execute(
    `
    SELECT
      s.*,
      d.device_code,
      d.name AS device_name,
      d.field_id,
      d.irrigation_mode,
      f.user_id AS owner_user_id,
      f.rain_skip_enabled,
      ST_AsGeoJSON(f.geometry) AS field_geometry
    FROM irrigation_schedules s
    INNER JOIN devices d ON d.id = s.device_id
    INNER JOIN fields f ON f.id = d.field_id
    WHERE s.is_enabled = 1
      AND d.device_code IS NOT NULL
      AND d.device_code <> ''
    `
  );

  return rows;
};

const markScheduleRun = async (scheduleId) => {
  await pool.execute(
    `UPDATE irrigation_schedules SET last_run_at = NOW() WHERE id = ?`,
    [scheduleId]
  );
};

const findAllSchedulesByUserId = async (userId) => {
  const [rows] = await pool.execute(
    `
    SELECT
      s.*,
      d.name AS device_name,
      d.device_code,
      d.field_id,
      d.status AS device_status,
      d.irrigation_mode,
      f.name AS field_name
    FROM irrigation_schedules s
    INNER JOIN devices d ON d.id = s.device_id
    INNER JOIN fields f ON f.id = d.field_id
    WHERE f.user_id = ?
    ORDER BY s.start_time ASC, s.id DESC
    `,
    [userId]
  );

  return rows.map((row) => ({
    ...formatScheduleRow(row),
    deviceName: row.device_name || row.device_code || `Thiết bị #${row.device_id}`,
    deviceCode: row.device_code || null,
    deviceStatus: row.device_status || "offline",
    irrigationMode: row.irrigation_mode || "manual",
    fieldId: row.field_id,
    fieldName: row.field_name || `Khu vực #${row.field_id}`,
  }));
};

module.exports = {
  findSchedulesByDeviceId,
  findScheduleByIdAndUserId,
  findAllSchedulesByUserId,
  createSchedule,
  updateSchedule,
  deleteSchedule,
  findEnabledSchedulesWithDevice,
  markScheduleRun,
};
