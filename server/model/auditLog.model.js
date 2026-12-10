const pool = require("./db");

const recordAuditLog = async ({
  userId = null,
  action,
  targetType = null,
  targetId = null,
  details = null,
  ipAddress = null,
}) => {
  if (!action) return null;

  try {
    const serializedDetails =
      details && typeof details === "object"
        ? JSON.stringify(details).slice(0, 1500)
        : details
          ? String(details).slice(0, 1500)
          : null;

    await pool.execute(
      `
      INSERT INTO audit_logs (user_id, action, target_type, target_id, details, ip_address)
      VALUES (?, ?, ?, ?, ?, ?)
      `,
      [
        userId,
        String(action).slice(0, 80),
        targetType ? String(targetType).slice(0, 48) : null,
        targetId !== null && targetId !== undefined
          ? String(targetId).slice(0, 64)
          : null,
        serializedDetails,
        ipAddress ? String(ipAddress).slice(0, 64) : null,
      ]
    );
    return true;
  } catch (error) {
    console.error("recordAuditLog error:", error.message);
    return false;
  }
};

const listRecentAuditLogs = async (limit = 100) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 300);

  const [rows] = await pool.execute(
    `
    SELECT
      a.id,
      a.user_id,
      a.action,
      a.target_type,
      a.target_id,
      a.details,
      a.ip_address,
      a.created_at,
      u.name AS user_name,
      u.email AS user_email
    FROM audit_logs a
    LEFT JOIN users u ON u.id = a.user_id
    ORDER BY a.id DESC
    LIMIT ${safeLimit}
    `
  );

  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    userName: r.user_name || "Hệ thống",
    userEmail: r.user_email || null,
    action: r.action,
    targetType: r.target_type,
    targetId: r.target_id,
    details: r.details,
    ipAddress: r.ip_address,
    createdAt: r.created_at,
  }));
};

const cleanupOldAuditLogs = async (retentionDays = 180) => {
  const days = Math.max(30, Number(retentionDays) || 180);
  const [result] = await pool.execute(
    `DELETE FROM audit_logs WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY)`,
    [days]
  );
  return result;
};

module.exports = {
  recordAuditLog,
  listRecentAuditLogs,
  cleanupOldAuditLogs,
};
