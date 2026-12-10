const pool = require("./db");

const getFieldsByUserId = async (userId) => {
  const [rows] = await pool.execute(
    `
    SELECT
      id,
      name,
      ST_AsGeoJSON(geometry) AS geometry,
      COALESCE(area_m2, ST_Area(geometry)) AS area_m2,
      address,
      crop_type,
      crop_stage,
      soil_type,
      irrigation_type,
      rain_skip_enabled,
      notes,
      created_at,
      updated_at
    FROM fields
    WHERE user_id = ?
    ORDER BY id DESC
    `,
    [userId]
  );
  return rows;
};

const findFieldByIdAndUserId = async (fieldId, userId) => {
  const [rows] = await pool.execute(
    `
    SELECT
      id,
      user_id,
      name,
      ST_AsGeoJSON(geometry) AS geometry,
      COALESCE(area_m2, ST_Area(geometry)) AS area_m2,
      address,
      crop_type,
      crop_stage,
      soil_type,
      irrigation_type,
      rain_skip_enabled,
      notes,
      created_at,
      updated_at
    FROM fields
    WHERE id = ? AND user_id = ?
    LIMIT 1
    `,
    [fieldId, userId]
  );
  return rows[0] ?? null;
};

const isPointInsideField = async (fieldId, userId, pointGeometry) => {
  const [rows] = await pool.execute(
    `
    SELECT ST_Contains(geometry, ST_GeomFromGeoJSON(?)) AS is_inside
    FROM fields
    WHERE id = ? AND user_id = ?
    LIMIT 1
    `,
    [JSON.stringify(pointGeometry), fieldId, userId]
  );
  if (rows.length === 0) return false;
  return Boolean(rows[0].is_inside);
};

const findContainingFieldByPoint = async (userId, pointGeometry) => {
  const [rows] = await pool.execute(
    `
    SELECT
      id,
      name,
      address,
      crop_type,
      crop_stage,
      soil_type,
      irrigation_type,
      COALESCE(area_m2, ST_Area(geometry)) AS area_m2
    FROM fields
    WHERE user_id = ?
      AND ST_Contains(geometry, ST_GeomFromGeoJSON(?)) = 1
    ORDER BY ST_Area(geometry) ASC
    LIMIT 1
    `,
    [userId, JSON.stringify(pointGeometry)]
  );
  return rows[0] ?? null;
};

const createField = async (
  userId,
  name,
  geometry,
  address,
  details = {}
) => {
  const [result] = await pool.execute(
    `
    INSERT INTO fields (
      user_id,
      name,
      geometry,
      address,
      crop_type,
      crop_stage,
      soil_type,
      irrigation_type,
      area_m2,
      notes
    )
    VALUES (?, ?, ST_GeomFromGeoJSON(?), ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      userId,
      name,
      JSON.stringify(geometry),
      address ?? null,
      details.cropType ?? null,
      details.cropStage ?? null,
      details.soilType ?? null,
      details.irrigationType ?? null,
      details.areaM2 ?? null,
      details.notes ?? null,
    ]
  );
  return result;
};

const deleteField = async (fieldId, userId) => {
  const [result] = await pool.execute(
    `
    DELETE FROM fields
    WHERE id = ? AND user_id = ?
    `,
    [fieldId, userId]
  );
  return result;
};

const updateField = async (
  fieldId,
  userId,
  name,
  geometry,
  address,
  details = {}
) => {
  const [result] = await pool.execute(
    `
    UPDATE fields
    SET name = ?,
        geometry = ST_GeomFromGeoJSON(?),
        address = ?,
        crop_type = COALESCE(?, crop_type),
        crop_stage = COALESCE(?, crop_stage),
        soil_type = COALESCE(?, soil_type),
        irrigation_type = COALESCE(?, irrigation_type),
        area_m2 = COALESCE(?, area_m2),
        notes = COALESCE(?, notes)
    WHERE id = ? AND user_id = ?
    `,
    [
      name,
      JSON.stringify(geometry),
      address ?? null,
      details.cropType !== undefined ? details.cropType : null,
      details.cropStage !== undefined ? details.cropStage : null,
      details.soilType !== undefined ? details.soilType : null,
      details.irrigationType !== undefined ? details.irrigationType : null,
      details.areaM2 !== undefined ? details.areaM2 : null,
      details.notes !== undefined ? details.notes : null,
      fieldId,
      userId,
    ]
  );
  return result;
};

const countDevicesOutsideField = async (fieldId, userId) => {
  const [[row]] = await pool.execute(
    `
    SELECT COUNT(*) AS outside_count
    FROM devices d
    INNER JOIN fields f ON f.id = d.field_id
    WHERE d.field_id = ?
      AND f.user_id = ?
      AND ST_Contains(f.geometry, d.location) = 0
    `,
    [fieldId, userId]
  );
  return Number(row?.outside_count ?? 0);
};

module.exports = {
  getFieldsByUserId,
  findFieldByIdAndUserId,
  isPointInsideField,
  findContainingFieldByPoint,
  countDevicesOutsideField,
  createField,
  deleteField,
  updateField,
};
