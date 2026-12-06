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

const createDevice = async (fieldId, name, threshold, status, geometry, deviceCode = null) => {
    if (deviceCode) {
        const [result] = await pool.execute(
            `
            INSERT INTO devices(field_id, name, threshold, status, location, device_code)
            VALUES(?, ?, ?, ?, ST_GeomFromGeoJSON(?), ?)
            `,
            [fieldId, name, threshold, status, JSON.stringify(geometry), deviceCode]
        );
        return result;
    }

    const [result] = await pool.execute(
        `
        INSERT INTO devices(field_id, name, threshold, status, location)
        VALUES(?, ?, ?, ?, ST_GeomFromGeoJSON(?))
        `,
        [fieldId, name, threshold, status, JSON.stringify(geometry)]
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
            d.location = CASE
                WHEN ? IS NOT NULL THEN ST_GeomFromGeoJSON(?)
                ELSE d.location
            END
        WHERE d.id = ?
          AND f.user_id = ?
        `,
        [
            Data.name ?? null,
            Data.deviceCode !== undefined ? (Data.deviceCode || null) : null,
            Data.threshold ?? null,
            Data.status ?? null,
            Data.geometry ? JSON.stringify(Data.geometry) : null,
            Data.geometry ? JSON.stringify(Data.geometry) : null,
            idDevice,
            userId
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
        SELECT d.id, d.name, d.field_id, d.threshold, d.status, ST_AsGeoJSON(d.location) AS location, d.device_code, f.user_id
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
      d.threshold,
      d.status,
      d.irrigation_mode,
      ST_AsGeoJSON(d.location) AS location,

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
        d.threshold,
        d.status,
        d.irrigation_mode,
        ST_AsGeoJSON(d.location) AS location,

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

module.exports = {
    findDeviceByFieldId,
    createDevice,
    updateDevice,
    deleteDevice,
    updateDeviceStatus,
    findDeviceByDeviceCode,
    findDevicesWithLatestData,
    findDeviceByIdAndUserId,
    findAllDevicesWithLatestData,
    updateDeviceMode,
    updateDeviceThreshold,
    findDeviceById
};
