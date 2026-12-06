const pool = require("./db");

const initExtraTables = async () => {
  try {
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS pump_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        device_id INT NOT NULL,
        user_id INT NULL,
        action ENUM('on', 'off') NOT NULL,
        source VARCHAR(32) NOT NULL DEFAULT 'manual',
        duration_seconds INT NULL,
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

    console.log("Verified extra tables: pump_logs, irrigation_schedules");
  } catch (error) {
    console.error("Failed to initialize extra tables:", error.message);
  }
};

module.exports = {
  initExtraTables,
};
