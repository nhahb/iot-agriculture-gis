const bcrypt = require("bcrypt");
const pool = require("../model/db");
const userModel = require("../model/user.model");
const fieldModel = require("../model/field.model");
const deviceModel = require("../model/device.model");
const { getQuotaLimits } = require("../config/env");
const { isStrongPassword } = require("../middlewares/validators");
const { recordAuditLog } = require("../model/auditLog.model");
const {
  isValidEmail,
  isValidPhone,
} = require("../middlewares/validators");

exports.account = async (req, res) => {
  try {
    const userRows = await userModel.findUserById(req.id);
    if (!userRows || userRows.length === 0) {
      return res.status(404).json({ message: "Không tìm thấy người dùng" });
    }

    const summary = await userModel.getUserAccountSummary(req.id);

    return res.json({
      message: "Account information",
      user: userRows[0],
      summary,
    });
  } catch (error) {
    console.error("Error fetching account data:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

exports.summary = async (req, res) => {
  try {
    const summary = await userModel.getUserAccountSummary(req.id);
    return res.json({ summary });
  } catch (error) {
    console.error("Error fetching account summary:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

exports.updateAccount = async (req, res) => {
  const { name, email, phone } = req.body || {};

  if (!name || !String(name).trim() || String(name).trim().length < 2) {
    return res
      .status(400)
      .json({ message: "Họ và tên phải có ít nhất 2 ký tự" });
  }

  if (!isValidEmail(email)) {
    return res.status(400).json({ message: "Địa chỉ email không hợp lệ" });
  }

  if (phone && !isValidPhone(phone)) {
    return res.status(400).json({ message: "Số điện thoại không hợp lệ" });
  }

  try {
    const normalizedEmail = String(email).trim().toLowerCase();
    const existingUsers = await userModel.findUserByEmail(normalizedEmail);

    if (
      existingUsers.length > 0 &&
      Number(existingUsers[0].id) !== Number(req.id)
    ) {
      return res
        .status(409)
        .json({ message: "Email này đã được sử dụng bởi tài khoản khác" });
    }

    await userModel.updateUser(req.id, {
      name: String(name).trim(),
      email: normalizedEmail,
      phone: phone !== undefined ? String(phone).trim() : undefined,
    });

    const updatedRows = await userModel.findUserById(req.id);
    return res.json({
      message: "Account updated successfully",
      user: updatedRows[0] ?? null,
    });
  } catch (error) {
    console.error("Error updating account data:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

exports.changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};

  if (!currentPassword || !newPassword) {
    return res.status(400).json({
      message: "Vui lòng nhập mật khẩu hiện tại và mật khẩu mới",
    });
  }

  if (!isStrongPassword(newPassword)) {
    return res.status(400).json({
      message:
        "Mật khẩu mới phải từ 8–24 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt (!@#$%)",
    });
  }

  try {
    const user = await userModel.findUserWithPasswordById(req.id);
    if (!user) {
      return res.status(404).json({ message: "Không tìm thấy người dùng" });
    }

    const isMatch = await bcrypt.compare(
      String(currentPassword),
      user.password
    );
    if (!isMatch) {
      return res.status(400).json({
        message: "Mật khẩu hiện tại không chính xác",
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await userModel.updateUserPassword(req.id, hashedPassword);

    // Thu hồi tất cả phiên đăng nhập ở các thiết bị khác (giữ nguyên phiên hiện tại nếu có cookie)
    const currentRefreshToken = req.cookies?.token || null;
    if (currentRefreshToken) {
      await pool
        .execute(`DELETE FROM refresh_tokens WHERE user_id = ? AND token <> ?`, [
          req.id,
          currentRefreshToken,
        ])
        .catch(() => {});
    } else {
      await pool
        .execute(`DELETE FROM refresh_tokens WHERE user_id = ?`, [req.id])
        .catch(() => {});
    }

    recordAuditLog({
      userId: req.id,
      action: "user.change_password",
      targetType: "user",
      targetId: req.id,
      ipAddress: req.ip,
    }).catch(() => {});

    return res.json({
      message: "Đổi mật khẩu thành công (các phiên đăng nhập khác đã được đăng xuất)",
    });
  } catch (error) {
    console.error("Error changing password:", error);
    return res.status(500).json({
      message: "Không thể đổi mật khẩu",
    });
  }
};

exports.quota = async (req, res) => {
  try {
    const [fields, devices, user] = await Promise.all([
      fieldModel.getFieldsByUserId(req.id),
      deviceModel.findAllDevicesWithLatestData(req.id),
      userModel.findById(req.id),
    ]);
    const limits = getQuotaLimits(req.role);

    return res.json({
      plan: user?.plan || "free",
      role: req.role || "user",
      fields: {
        used: fields.length,
        max: limits.maxFields,
      },
      devices: {
        used: devices.length,
        max: limits.maxDevices,
      },
      maxSchedulesPerDevice: limits.maxSchedulesPerDevice,
    });
  } catch (error) {
    console.error("Error fetching user quota:", error);
    return res.status(500).json({ message: "Không thể tải hạn mức tài khoản" });
  }
};
