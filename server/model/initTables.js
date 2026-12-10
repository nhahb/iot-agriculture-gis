const bcrypt = require("bcrypt");
const pool = require("./db");

const ensureColumn = async (tableName, columnName, columnDefinition) => {
  const [rows] = await pool.execute(
    `
    SELECT 1
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = ?
      AND COLUMN_NAME = ?
    LIMIT 1
    `,
    [tableName, columnName]
  );

  if (rows.length === 0) {
    await pool.execute(
      `ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${columnDefinition}`
    );
    return true;
  }

  return false;
};

const initExtraTables = async () => {
  try {
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS pump_logs (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        device_id INT NOT NULL,
        user_id INT NULL,
        action ENUM('on', 'off') NOT NULL,
        source VARCHAR(32) NOT NULL DEFAULT 'manual',
        duration_seconds INT NULL,
        water_liters DECIMAL(10,2) NULL,
        note VARCHAR(255) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_pump_logs_device_time (device_id, created_at)
      )
    `);

    await pool.execute(`
      CREATE TABLE IF NOT EXISTS irrigation_schedules (
        id INT AUTO_INCREMENT PRIMARY KEY,
        device_id INT NOT NULL,
        user_id INT NOT NULL,
        name VARCHAR(80) NOT NULL,
        start_time VARCHAR(5) NOT NULL,
        duration_minutes INT NOT NULL DEFAULT 10,
        days_of_week VARCHAR(20) NOT NULL DEFAULT '1,2,3,4,5,6,7',
        is_enabled TINYINT(1) NOT NULL DEFAULT 1,
        last_run_at TIMESTAMP NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_schedules_device (device_id)
      )
    `);

    await pool.execute(`
      CREATE TABLE IF NOT EXISTS invite_codes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        code VARCHAR(64) NOT NULL,
        max_uses INT NOT NULL DEFAULT 1,
        used_count INT NOT NULL DEFAULT 0,
        expires_at DATETIME NULL,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_by INT NULL,
        note VARCHAR(255) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_invite_codes_code (code)
      )
    `);

    await pool.execute(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NULL,
        action VARCHAR(80) NOT NULL,
        target_type VARCHAR(48) NULL,
        target_id VARCHAR(64) NULL,
        details TEXT NULL,
        ip_address VARCHAR(64) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_audit_logs_time (created_at),
        INDEX idx_audit_logs_user (user_id)
      )
    `);

    // Tự động bổ sung các cột chi tiết mới (an toàn 100%, không mất dữ liệu hiện có)
    const migrations = [
      // users: thông tin SaaS
      ["users", "organization", "VARCHAR(120) NULL"],
      ["users", "plan", "ENUM('free', 'pro', 'enterprise') NOT NULL DEFAULT 'free'"],
      ["users", "is_active", "TINYINT(1) NOT NULL DEFAULT 1"],
      ["users", "last_login_at", "DATETIME NULL"],
      ["users", "updated_at", "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP"],

      // fields: thông tin nông học & diện tích
      ["fields", "crop_type", "VARCHAR(80) NULL"],
      ["fields", "crop_stage", "VARCHAR(64) NULL"],
      ["fields", "soil_type", "VARCHAR(64) NULL"],
      ["fields", "irrigation_type", "VARCHAR(48) NULL"],
      ["fields", "rain_skip_enabled", "TINYINT(1) NOT NULL DEFAULT 1"],
      ["fields", "area_m2", "DECIMAL(12,2) NULL"],
      ["fields", "notes", "TEXT NULL"],
      ["fields", "updated_at", "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP"],

      // devices: thông số kỹ thuật, bơm & theo dõi tín hiệu
      ["devices", "type", "VARCHAR(32) NOT NULL DEFAULT 'sensor'"],
      ["devices", "model", "VARCHAR(64) NULL"],
      ["devices", "firmware_version", "VARCHAR(32) NULL"],
      ["devices", "pump_flow_lpm", "DECIMAL(6,2) NULL"],
      ["devices", "pump_power_w", "INT NULL"],
      ["devices", "install_date", "DATE NULL"],
      ["devices", "last_seen_at", "DATETIME NULL"],
      ["devices", "rssi", "INT NULL"],
      ["devices", "description", "VARCHAR(255) NULL"],
      ["devices", "updated_at", "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP"],

      // pump_logs: lượng nước tưới ước tính
      ["pump_logs", "water_liters", "DECIMAL(10,2) NULL"],
    ];

    let addedCount = 0;
    for (const [table, column, definition] of migrations) {
      const added = await ensureColumn(table, column, definition);
      if (added) addedCount += 1;
    }

    console.log(
      `Verified tables & schema migrations (${addedCount} new column(s) added)`
    );

    await bootstrapAdminAccount();
  } catch (error) {
    console.error("Failed to initialize extra tables/columns:", error.message);
  }
};

const bootstrapAdminAccount = async () => {
  const rawEmails = process.env.ADMIN_EMAIL;
  if (!rawEmails || !String(rawEmails).trim()) {
    return;
  }

  const emails = String(rawEmails)
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const adminPassword = process.env.ADMIN_PASSWORD
    ? String(process.env.ADMIN_PASSWORD)
    : "";
  const adminName = process.env.ADMIN_NAME
    ? String(process.env.ADMIN_NAME).trim()
    : "Quản trị viên";

  for (const email of emails) {
    try {
      const [rows] = await pool.execute(
        `SELECT id, role FROM users WHERE LOWER(email) = ? LIMIT 1`,
        [email]
      );

      if (rows.length > 0) {
        if (rows[0].role !== "admin") {
          await pool.execute(
            `UPDATE users SET role = 'admin' WHERE id = ?`,
            [rows[0].id]
          );
          console.log(`[Admin Bootstrap] Promoted ${email} to admin`);
        }
      } else if (adminPassword.length >= 8) {
        const hashed = await bcrypt.hash(adminPassword, 10);
        await pool.execute(
          `INSERT INTO users (email, name, password, role) VALUES (?, ?, ?, 'admin')`,
          [email, adminName, hashed]
        );
        console.log(`[Admin Bootstrap] Created admin account: ${email}`);
      } else {
        console.warn(
          `[Admin Bootstrap] ${email} not found in DB (register first or set ADMIN_PASSWORD >= 8 chars)`
        );
      }
    } catch (error) {
      console.error(
        `[Admin Bootstrap] Failed for ${email}:`,
        error.message
      );
    }
  }
};

module.exports = {
  ensureColumn,
  initExtraTables,
  bootstrapAdminAccount,
};
