const pool = require('./db');

const getFieldsByUserId = async (userId) => {
    const [rows] = await pool.execute(
        `
        SELECT id, name, ST_AsGeoJSON(geometry) AS geometry, ST_Area(geometry) AS area_m2, address
        FROM fields
        WHERE user_id = ?
        `,
        [userId]
    );
    return rows;
};

const findFieldByIdAndUserId = async (fieldId, userId) => {
    const [rows] = await pool.execute(
        `
        SELECT id, user_id, name, ST_AsGeoJSON(geometry) AS geometry, address
        FROM fields
        WHERE id = ? AND user_id = ?
        LIMIT 1
        `,
        [fieldId, userId]
    );
    return rows[0] ?? null;
};

const createField = async (userId, name, geometry, address) => {
    const [result] = await pool.execute(
        `
        INSERT INTO fields(user_id, name, geometry, address)
        VALUES (?, ?, ST_GeomFromGeoJSON(?), ?)
        `,
        [userId, name, JSON.stringify(geometry), address ?? null]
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

const updateField = async (fieldId, userId, name, geometry, address) => {
    const [result] = await pool.execute(
        `
        UPDATE fields
        SET name = ?,
            geometry = ST_GeomFromGeoJSON(?),
            address = ?
        WHERE id = ? AND user_id = ?
        `,
        [name, JSON.stringify(geometry), address ?? null, fieldId, userId]
    );
    return result;
};

module.exports = {
    getFieldsByUserId,
    findFieldByIdAndUserId,
    createField,
    deleteField,
    updateField
};
