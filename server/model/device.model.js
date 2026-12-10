const pool = require('./db');

const findDeviceByFieldId = async (fieldId) =>{
    const [rows] = await pool.execute(
        `
        SELECT id, name, threshold, status, ST_AsGeoJSON(location) AS geometry
        FROM devices
        WHERE field_id = ?
        `,
        [fieldId]
    );
    return rows;
};

const createDevice = async (
  fieldId,
  name,
  threshold,
  status,
  geometry,
  deviceCode = null,
  details = {}
) => {
  const [result] = await pool.execute(
    `
    INSERT INTO devices (
      field_id,
      name,
      threshold,
      status,
      location,
      device_code,
      type,
      model,
      firmware_version,
      pump_flow_lpm,
      pump_power_w,
      install_date,
      description
    )
    VALUES (?, ?, ?, ?, ST_GeomFromGeoJSON(?), ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      fieldId,
      name,
      threshold,
      status,
      JSON.stringify(geometry),
      deviceCode || null,
      details.type || "sensor",
      details.model || null,
      details.firmwareVersion || null,
      details.pumpFlowLpm ?? null,
      details.pumpPowerW ?? null,
      details.installDate || null,
      details.description || null,
    ]
  );
  return result;
};

const updateDevice = async (idDevice, userId, Data) => {
  const [result] = await pool.execute(
    `
    UPDATE devices d
    INNER JOIN fields f ON f.id = d.field_id
    SET d.name = COALESCE(?, d.name),
        d.device_code = COALESCE(?, d.device_code),
        d.threshold = COALESCE(?, d.threshold),
        d.status = COALESCE(?, d.status),
        d.model = COALESCE(?, d.model),
        d.firmware_version = COALESCE(?, d.firmware_version),
        d.pump_flow_lpm = COALESCE(?, d.pump_flow_lpm),
        d.pump_power_w = COALESCE(?, d.pump_power_w),
        d.description = COALESCE(?, d.description),
        d.location = CASE
            WHEN ? IS NOT NULL THEN ST_GeomFromGeoJSON(?)
            ELSE d.location
        END
    WHERE d.id = ?
      AND f.user_id = ?
    `,
    [
      Data.name ?? null,
      Data.deviceCode !== undefined ? Data.deviceCode || null : null,
      Data.threshold ?? null,
      Data.status ?? null,
      Data.model ?? null,
      Data.firmwareVersion ?? null,
      Data.pumpFlowLpm ?? null,
      Data.pumpPowerW ?? null,
      Data.description ?? null,
      Data.geometry ? JSON.stringify(Data.geometry) : null,
      Data.geometry ? JSON.stringify(Data.geometry) : null,
      idDevice,
      userId,
    ]
  );
  return result;
};

const deleteDevice = async (idDevice, userId) => {
    const [result] = await pool.execute(
        `
        DELETE d FROM devices d
        INNER JOIN fields f ON f.id = d.field_id
        WHERE d.id = ?
          AND f.user_id = ?
        `,
        [idDevice, userId]
    );
    return result;
};

const updateDeviceStatus = async (deviceId, status) => {
    const [result] = await pool.execute(
        `
        UPDATE devices
        SET status = ?
        WHERE id = ?
        `,
        [status, deviceId]
    );
    return result;
};

const findDeviceByDeviceCode = async (deviceCode) => {
    const [rows] = await pool.execute(
        `
        SELECT d.id, d.name, d.field_id, d.threshold, d.irrigation_mode, d.status, ST_AsGeoJSON(d.location) AS location, d.device_code, f.user_id
        FROM devices d
        INNER JOIN fields f ON d.field_id = f.id
        WHERE d.device_code = ?
        LIMIT 1
        `,
        [deviceCode]
    );
    if (rows.length === 0) {
        return null;
    }
    const device = rows[0];

    return {
        ...device,
        location: 
            typeof device.location === 'string'
                ? JSON.parse(device.location)
                : device.location
    };
};

const findDevicesWithLatestData = async (fieldId, userId) => {
  const [rows] = await pool.execute(
    `
    SELECT
      d.id,
      d.device_code,
      d.field_id,
      d.name,
      d.type,
      d.model,
      d.firmware_version,
      d.pump_flow_lpm,
      d.pump_power_w,
      d.install_date,
      d.last_seen_at,
      d.rssi,
      d.description,
      d.threshold,
      d.status,
      d.irrigation_mode,
      ST_AsGeoJSON(d.location) AS location,
      ST_Contains(f.geometry, d.location) AS is_inside_field,
      f.name AS field_name,

      r.id AS data_id,
      r.temperature,
      r.humidity,
      r.heat_index_c,
      r.soil_adc,
      r.created_at

    FROM devices AS d

    INNER JOIN fields AS f
      ON f.id = d.field_id

    LEFT JOIN device_data_realtime AS r
      ON r.id = (
        SELECT r2.id
        FROM device_data_realtime AS r2
        WHERE r2.device_id = d.id
        ORDER BY
          r2.created_at DESC,
          r2.id DESC
        LIMIT 1
      )

    WHERE d.field_id = ?
      AND f.user_id = ?

    ORDER BY d.created_at DESC
    `,
    [fieldId, userId]
  );

  return rows;
};

const findDeviceByIdAndUserId = async (
    deviceId,
    userId
) => {
    const [rows] = await pool.execute(
        `
        SELECT
            d.id,
            d.field_id,
            d.name,
            d.threshold,
            d.status,
            d.device_code,
            d.irrigation_mode,
            f.name AS field_name

        FROM devices d

        INNER JOIN fields f
            ON f.id = d.field_id

        WHERE d.id = ?
          AND f.user_id = ?

        LIMIT 1
        `,
        [deviceId, userId]
    );

    return rows[0] ?? null;
};

const findDeviceByMqttId = async (device_code) => {
  const [rows] = await pool.execute(
    `
      SELECT
        id,
        user_id,
        field_id,
        name,
        device_code,
        status,
        threshold
      FROM devices
      WHERE device_code = ?
      LIMIT 1
    `,
    [device_code],
  );

  return rows[0] || null;
};

const findAllDevicesWithLatestData = async (
  userId
) => {
  const [rows] = await pool.execute(
    `
      SELECT
        d.id,
        d.device_code,
        d.field_id,
        d.name,
        d.type,
        d.model,
        d.firmware_version,
        d.pump_flow_lpm,
        d.pump_power_w,
        d.install_date,
        d.last_seen_at,
        d.rssi,
        d.description,
        d.threshold,
        d.status,
        d.irrigation_mode,
        ST_AsGeoJSON(d.location) AS location,
        ST_Contains(f.geometry, d.location) AS is_inside_field,
        (
          SELECT f2.id
          FROM fields AS f2
          WHERE f2.user_id = f.user_id
            AND ST_Contains(f2.geometry, d.location) = 1
          ORDER BY ST_Area(f2.geometry) ASC
          LIMIT 1
        ) AS detected_field_id,
        (
          SELECT f2.name
          FROM fields AS f2
          WHERE f2.user_id = f.user_id
            AND ST_Contains(f2.geometry, d.location) = 1
          ORDER BY ST_Area(f2.geometry) ASC
          LIMIT 1
        ) AS detected_field_name,

        f.name AS field_name,
        f.crop_type AS field_crop_type,

        r.id AS data_id,
        r.temperature,
        r.humidity,
        r.heat_index_c,
        r.soil_adc,
        r.created_at

      FROM devices AS d

      INNER JOIN fields AS f
        ON f.id = d.field_id

      LEFT JOIN device_data_realtime AS r
        ON r.id = (
          SELECT r2.id
          FROM device_data_realtime AS r2
          WHERE r2.device_id = d.id
          ORDER BY
            r2.created_at DESC,
            r2.id DESC
          LIMIT 1
        )

      WHERE f.user_id = ?

      ORDER BY d.created_at DESC
    `,
    [userId]
  );

  return rows;
};

const updateDeviceMode = async (
  deviceId,
  mode
) => {
  const [result] = await pool.execute(
    `
      UPDATE devices
      SET irrigation_mode = ?
      WHERE id = ?
    `,
    [mode, deviceId]
  );

  return result;
};

const updateDeviceThreshold = async (
  deviceId,
  threshold
) => {
  const [result] = await pool.execute(
    `
      UPDATE devices
      SET threshold = ?
      WHERE id = ?
    `,
    [threshold, deviceId]
  );

  return result;
};

const findDeviceById = async (deviceId) => {
  const [rows] = await pool.execute(
  `
  SELECT field_id, name, threshold, status, ST_AsGeoJSON(location) AS geometry, device_code, irrigation_mode
  FROM devices
  WHERE id = ?
  `,
  [deviceId]
  );
  return rows[0];
};

const updateDeviceLastSeen = async (deviceId, { rssi = null, firmwareVersion = null } = {}) => {
  await pool.execute(
    `
    UPDATE devices
    SET last_seen_at = NOW(),
        rssi = COALESCE(?, rssi),
        firmware_version = COALESCE(?, firmware_version)
    WHERE id = ?
    `,
    [
      Number.isFinite(Number(rssi)) ? Number(rssi) : null,
      firmwareVersion ? String(firmwareVersion).trim().slice(0, 32) : null,
      deviceId,
    ]
  );
};

const reconcileDevicesFields = async (userId) => {
  const [rows] = await pool.execute(
    `
    SELECT
      d.id,
      d.name,
      d.field_id AS current_field_id,
      f.name AS current_field_name,
      ST_Contains(f.geometry, d.location) AS is_inside_current,
      (
        SELECT f2.id
        FROM fields AS f2
        WHERE f2.user_id = ?
          AND ST_Contains(f2.geometry, d.location) = 1
        ORDER BY ST_Area(f2.geometry) ASC
        LIMIT 1
      ) AS matched_field_id,
      (
        SELECT f2.name
        FROM fields AS f2
        WHERE f2.user_id = ?
          AND ST_Contains(f2.geometry, d.location) = 1
        ORDER BY ST_Area(f2.geometry) ASC
        LIMIT 1
      ) AS matched_field_name
    FROM devices AS d
    INNER JOIN fields AS f ON f.id = d.field_id
    WHERE f.user_id = ?
    `,
    [userId, userId, userId]
  );

  const reassigned = [];
  const outsideDevices = [];
  let insideCount = 0;

  for (const row of rows) {
    if (row.matched_field_id) {
      insideCount += 1;
      if (Number(row.matched_field_id) !== Number(row.current_field_id)) {
        await pool.execute(
          `UPDATE devices SET field_id = ? WHERE id = ?`,
          [row.matched_field_id, row.id]
        );
        reassigned.push({
          deviceId: row.id,
          deviceName: row.name,
          fromFieldId: row.current_field_id,
          fromFieldName: row.current_field_name,
          toFieldId: row.matched_field_id,
          toFieldName: row.matched_field_name,
        });
      }
    } else {
      outsideDevices.push({
        deviceId: row.id,
        deviceName: row.name,
        assignedFieldId: row.current_field_id,
        assignedFieldName: row.current_field_name,
      });
    }
  }

  return {
    totalChecked: rows.length,
    insideCount,
    reassigned,
    outsideDevices,
  };
};

module.exports = {
    findDeviceByFieldId,
    createDevice,
    updateDevice,
    deleteDevice,
    updateDeviceStatus,
    updateDeviceLastSeen,
    reconcileDevicesFields,
    findDeviceByDeviceCode,
    findDevicesWithLatestData,
    findDeviceByIdAndUserId,
    findAllDevicesWithLatestData,
    updateDeviceMode,
    updateDeviceThreshold,
    findDeviceById
};
