const pool = require("./db");

const findUserByEmail = async (email) => {
  const [row] = await pool.execute(
    `
    SELECT id, name, password, role, is_active
    FROM users
    WHERE LOWER(email) = LOWER(?)
    `,
    [email]
  );
  return row;
};

const findUserById = async (id) => {
  const [rows] = await pool.execute(
    `
    SELECT id, role, name, email
    FROM users
    WHERE id = ?
    `,
    [id]
  );
  return rows;
};

const findUserWithPasswordById = async (id) => {
  const [rows] = await pool.execute(
    `
    SELECT id, role, name, email, password
    FROM users
    WHERE id = ?
    LIMIT 1
    `,
    [id]
  );
  return rows[0] ?? null;
};

const createUser = async (email, name, password, role) => {
  const [result] = await pool.execute(
    `
    INSERT INTO users(email, name, password, role)
    VALUES(?, ?, ?, ?)
    `,
    [email, name, password, role]
  );
  return result;
};

const updateUser = async (id, data) => {
  const name = data?.name ?? null;
  const email = data?.email ?? null;
  const phone = data?.phone;

  if (phone !== undefined) {
    try {
      const [result] = await pool.execute(
        `
        UPDATE users
        SET name = COALESCE(?, name),
            email = COALESCE(?, email),
            phone = ?
        WHERE id = ?
        `,
        [name, email, phone, id]
      );
      return result;
    } catch (err) {
      if (err.code !== "ER_BAD_FIELD_ERROR") {
        throw err;
      }
    }
  }

  const [result] = await pool.execute(
    `
    UPDATE users
    SET name = COALESCE(?, name),
        email = COALESCE(?, email)
    WHERE id = ?
    `,
    [name, email, id]
  );

  return result;
};

const updateUserPassword = async (id, hashedPassword) => {
  const [result] = await pool.execute(
    `
    UPDATE users
    SET password = ?
    WHERE id = ?
    `,
    [hashedPassword, id]
  );
  return result;
};

const getUserAccountSummary = async (userId) => {
  const [[fieldStats]] = await pool.execute(
    `
    SELECT
      COUNT(*) AS total_fields,
      COALESCE(SUM(ST_Area(geometry)), 0) AS total_area_m2
    FROM fields
    WHERE user_id = ?
    `,
    [userId]
  );

  const [latestFields] = await pool.execute(
    `
    SELECT id, name, address
    FROM fields
    WHERE user_id = ?
    ORDER BY id DESC
    LIMIT 1
    `,
    [userId]
  );

  const [[deviceStats]] = await pool.execute(
    `
    SELECT
      COUNT(d.id) AS total_devices,
      SUM(CASE WHEN LOWER(COALESCE(d.status, 'offline')) IN ('online', 'active') THEN 1 ELSE 0 END) AS online_devices,
      SUM(CASE WHEN LOWER(COALESCE(d.status, 'offline')) NOT IN ('online', 'active') THEN 1 ELSE 0 END) AS offline_devices
    FROM devices d
    INNER JOIN fields f ON f.id = d.field_id
    WHERE f.user_id = ?
    `,
    [userId]
  );

  const [[notificationStats]] = await pool.execute(
    `
    SELECT
      SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) AS unread_count,
      SUM(CASE WHEN DATE(created_at) = CURDATE() THEN 1 ELSE 0 END) AS alerts_today,
      SUM(
        CASE
          WHEN DATE(created_at) = CURDATE()
           AND (
             type = 'pump_started'
             OR (type = 'pump_status' AND LOWER(COALESCE(value, '')) = 'on')
           )
          THEN 1
          ELSE 0
        END
      ) AS pump_runs_today
    FROM notifications
    WHERE user_id = ?
    `,
    [userId]
  );

  const primaryField = latestFields[0] ?? null;
  const pumpRunsToday = Number(notificationStats?.pump_runs_today ?? 0);
  // Ước tính trung bình mỗi chu kỳ tưới ~15 lít nước
  const estimatedLitersToday = pumpRunsToday * 15;

  return {
    farm: {
      totalFields: Number(fieldStats?.total_fields ?? 0),
      totalAreaM2: Number(fieldStats?.total_area_m2 ?? 0),
      primaryFieldName: primaryField?.name || "Chưa có khu vực",
      primaryFieldAddress: primaryField?.address || "Chưa cập nhật vị trí",
    },
    devices: {
      total: Number(deviceStats?.total_devices ?? 0),
      online: Number(deviceStats?.online_devices ?? 0),
      offline: Number(deviceStats?.offline_devices ?? 0),
    },
    notifications: {
      unreadCount: Number(notificationStats?.unread_count ?? 0),
      alertsToday: Number(notificationStats?.alerts_today ?? 0),
    },
    waterUsage: {
      pumpRunsToday,
      estimatedLitersToday,
    },
  };
};

module.exports = {
  findUserByEmail,
  findUserById,
  findUserWithPasswordById,
  createUser,
  updateUser,
  updateUserPassword,
  getUserAccountSummary,
};
