const pool = require("../model/db");
const refreshTokenModel = require("../model/refreshToken.model");
const { getMqttClient } = require("../mqtt/mqttClient");

exports.userList = async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `
      SELECT
        u.id,
        u.email,
        u.name,
        u.role,
        COUNT(DISTINCT f.id) AS field_count,
        COUNT(DISTINCT d.id) AS device_count
      FROM users u
      LEFT JOIN fields f ON f.user_id = u.id
      LEFT JOIN devices d ON d.field_id = f.id
      GROUP BY u.id, u.email, u.name, u.role
      ORDER BY u.id DESC
      `
    );

    const [[deviceStats]] = await pool.execute(
      `
      SELECT
        COUNT(*) AS total_devices,
        SUM(CASE WHEN LOWER(COALESCE(status, 'offline')) IN ('online', 'active') THEN 1 ELSE 0 END) AS online_devices
      FROM devices
      `
    );

    const [[fieldStats]] = await pool.execute(
      `SELECT COUNT(*) AS total_fields FROM fields`
    );

    const users = rows.map((row) => ({
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role || "user",
      fieldCount: Number(row.field_count ?? 0),
      deviceCount: Number(row.device_count ?? 0),
    }));

    return res.json({
      users,
      summary: {
        totalUsers: users.length,
        totalAdmins: users.filter((u) => u.role === "admin").length,
        totalFields: Number(fieldStats?.total_fields ?? 0),
        totalDevices: Number(deviceStats?.total_devices ?? 0),
        onlineDevices: Number(deviceStats?.online_devices ?? 0),
      },
    });
  } catch (err) {
    console.error("Admin userList error:", err);
    return res.status(500).json({ error: "Internal Server Error" });
  }
};

exports.updateUserRole = async (req, res) => {
  const targetUserId = Number(req.params.userId);
  const role = String(req.body.role || "").toLowerCase();

  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    return res.status(400).json({ message: "userId không hợp lệ" });
  }

  if (!["user", "admin"].includes(role)) {
    return res.status(400).json({ message: "Role phải là user hoặc admin" });
  }

  if (targetUserId === Number(req.id) && role !== "admin") {
    return res.status(400).json({
      message: "Bạn không thể tự hạ quyền admin của chính mình",
    });
  }

  try {
    const [result] = await pool.execute(
      `UPDATE users SET role = ? WHERE id = ?`,
      [role, targetUserId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Không tìm thấy người dùng" });
    }

    // Thu hồi toàn bộ refresh token của người dùng bị thay đổi quyền để buộc đăng nhập lại với role mới
    await refreshTokenModel.deleteUserRefreshToken(targetUserId).catch(() => {});

    return res.json({
      message: "Đã cập nhật quyền người dùng",
      userId: targetUserId,
      role,
    });
  } catch (err) {
    console.error("Update user role error:", err);
    return res.status(500).json({ message: "Không thể cập nhật quyền" });
  }
};

exports.deleteUser = async (req, res) => {
  const targetUserId = Number(req.params.userId);

  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    return res.status(400).json({ message: "userId không hợp lệ" });
  }

  if (targetUserId === Number(req.id)) {
    return res.status(400).json({
      message: "Bạn không thể tự xóa tài khoản đang đăng nhập",
    });
  }

  try {
    const [result] = await pool.execute(`DELETE FROM users WHERE id = ?`, [
      targetUserId,
    ]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Không tìm thấy người dùng" });
    }

    return res.json({
      message: "Đã xóa người dùng",
      userId: targetUserId,
    });
  } catch (err) {
    console.error("Delete user error:", err);
    return res.status(500).json({
      message: "Không thể xóa người dùng (hãy xóa dữ liệu liên quan trước)",
    });
  }
};

exports.getAllDevicesAdmin = async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `
      SELECT
        d.id,
        d.name,
        d.device_code,
        d.status,
        d.irrigation_mode,
        d.threshold,
        d.field_id,
        f.name AS field_name,
        u.id AS owner_id,
        u.name AS owner_name,
        u.email AS owner_email,
        (
          SELECT MAX(dd.created_at)
          FROM device_data_realtime dd
          WHERE dd.device_id = d.id
        ) AS last_telemetry_at
      FROM devices d
      LEFT JOIN fields f ON f.id = d.field_id
      LEFT JOIN users u ON u.id = f.user_id
      ORDER BY d.id DESC
      `
    );

    const devices = rows.map((row) => ({
      id: row.id,
      name: row.name,
      deviceCode: row.device_code,
      status: String(row.status || "offline").toLowerCase(),
      irrigationMode: row.irrigation_mode || "auto",
      threshold:
        row.threshold !== null && row.threshold !== undefined
          ? Number(row.threshold)
          : 30,
      fieldId: row.field_id,
      fieldName: row.field_name || "Chưa gắn khu vực",
      ownerId: row.owner_id,
      ownerName: row.owner_name || "Không rõ",
      ownerEmail: row.owner_email || "",
      lastTelemetryAt: row.last_telemetry_at,
    }));

    const mqttClient = getMqttClient();

    return res.json({
      devices,
      system: {
        mqttConnected: Boolean(mqttClient?.connected),
        uptimeSeconds: Math.floor(process.uptime()),
        totalDevices: devices.length,
        onlineDevices: devices.filter((d) =>
          ["online", "active"].includes(d.status)
        ).length,
      },
    });
  } catch (err) {
    console.error("Admin getAllDevicesAdmin error:", err);
    return res
      .status(500)
      .json({ message: "Không thể tải danh sách thiết bị hệ thống" });
  }
};
