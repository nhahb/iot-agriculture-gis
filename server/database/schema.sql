-- ============================================================================
-- Smart Agriculture IoT System - Normalized MySQL 8.0+ Schema
-- ============================================================================
-- Chạy file này để khởi tạo toàn bộ cơ sở dữ liệu chuẩn hóa (local hoặc Aiven):
--   mysql -u root -p smart_agriculture < server/database/schema.sql
-- ============================================================================

CREATE DATABASE IF NOT EXISTS smart_agriculture
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE smart_agriculture;

-- 1. Người dùng & phân quyền
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL,
  name VARCHAR(100) NOT NULL,
  phone VARCHAR(20) NULL,
  organization VARCHAR(120) NULL,
  plan ENUM('free', 'pro', 'enterprise') NOT NULL DEFAULT 'free',
  password VARCHAR(255) NOT NULL,
  role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Refresh tokens (hỗ trợ token rotation & reuse detection)
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  token VARCHAR(512) NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_refresh_tokens_user (user_id),
  INDEX idx_refresh_tokens_token (token(255)),
  INDEX idx_refresh_tokens_expires (expires_at),
  CONSTRAINT fk_refresh_tokens_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Khu vực canh tác (GeoJSON Polygon + thông tin nông học)
CREATE TABLE IF NOT EXISTS fields (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  name VARCHAR(120) NOT NULL,
  geometry POLYGON NOT NULL,
  address VARCHAR(255) NULL,
  crop_type VARCHAR(80) NULL,
  crop_stage VARCHAR(64) NULL,
  soil_type VARCHAR(64) NULL,
  irrigation_type VARCHAR(48) NULL,
  rain_skip_enabled TINYINT(1) NOT NULL DEFAULT 1,
  area_m2 DECIMAL(12,2) NULL,
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_fields_user (user_id),
  SPATIAL INDEX spx_fields_geometry (geometry),
  CONSTRAINT fk_fields_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Thiết bị IoT (ESP32 node) gắn trên khu vực
CREATE TABLE IF NOT EXISTS devices (
  id INT AUTO_INCREMENT PRIMARY KEY,
  field_id INT NOT NULL,
  name VARCHAR(100) NOT NULL,
  device_code VARCHAR(64) NULL,
  type VARCHAR(32) NOT NULL DEFAULT 'sensor',
  model VARCHAR(64) NULL,
  firmware_version VARCHAR(32) NULL,
  threshold DECIMAL(5,2) NOT NULL DEFAULT 30.00,
  irrigation_mode ENUM('auto', 'manual') NOT NULL DEFAULT 'auto',
  pump_flow_lpm DECIMAL(6,2) NULL,
  pump_power_w INT NULL,
  install_date DATE NULL,
  last_seen_at DATETIME NULL,
  rssi INT NULL,
  description VARCHAR(255) NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'offline',
  location POINT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_devices_code (device_code),
  INDEX idx_devices_field (field_id),
  INDEX idx_devices_status (status),
  SPATIAL INDEX spx_devices_location (location),
  CONSTRAINT fk_devices_field
    FOREIGN KEY (field_id) REFERENCES fields(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Dữ liệu cảm biến realtime (tự động dọn sau 7 ngày bởi cron job)
CREATE TABLE IF NOT EXISTS device_data_realtime (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  device_id INT NOT NULL,
  temperature DECIMAL(5,2) NULL,
  humidity DECIMAL(5,2) NULL,
  heat_index_c DECIMAL(5,2) NULL,
  soil_adc INT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_realtime_device_time (device_id, created_at),
  CONSTRAINT fk_realtime_device
    FOREIGN KEY (device_id) REFERENCES devices(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Dữ liệu tổng hợp theo giờ (phục vụ biểu đồ 24h / 7d / 30d & xuất CSV)
CREATE TABLE IF NOT EXISTS device_data_hourly (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  device_id INT NOT NULL,
  hour_start DATETIME NOT NULL,
  sample_count INT NOT NULL DEFAULT 0,
  avg_temperature DECIMAL(5,2) NULL,
  min_temperature DECIMAL(5,2) NULL,
  max_temperature DECIMAL(5,2) NULL,
  avg_humidity DECIMAL(5,2) NULL,
  min_humidity DECIMAL(5,2) NULL,
  max_humidity DECIMAL(5,2) NULL,
  avg_soil_adc DECIMAL(7,2) NULL,
  min_soil_adc INT NULL,
  max_soil_adc INT NULL,
  avg_heat_index_c DECIMAL(5,2) NULL,
  min_heat_index_c DECIMAL(5,2) NULL,
  max_heat_index_c DECIMAL(5,2) NULL,
  UNIQUE KEY uq_hourly_device_hour (device_id, hour_start),
  INDEX idx_hourly_hour_start (hour_start),
  CONSTRAINT fk_hourly_device
    FOREIGN KEY (device_id) REFERENCES devices(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Thông báo & cảnh báo realtime
CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  field_id INT NULL,
  device_id INT NULL,
  type VARCHAR(64) NOT NULL,
  severity ENUM('info', 'warning', 'critical') NOT NULL DEFAULT 'info',
  title VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  value VARCHAR(64) NULL,
  threshold_value DECIMAL(7,2) NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at DATETIME NULL,
  INDEX idx_notifications_user_read_time (user_id, is_read, created_at),
  INDEX idx_notifications_device_type (device_id, type),
  CONSTRAINT fk_notifications_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_notifications_field
    FOREIGN KEY (field_id) REFERENCES fields(id)
    ON DELETE SET NULL,
  CONSTRAINT fk_notifications_device
    FOREIGN KEY (device_id) REFERENCES devices(id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Nhật ký vận hành máy bơm (manual / auto / schedule / timer)
CREATE TABLE IF NOT EXISTS pump_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  device_id INT NOT NULL,
  user_id INT NULL,
  action ENUM('on', 'off') NOT NULL,
  source VARCHAR(32) NOT NULL DEFAULT 'manual',
  duration_seconds INT NULL,
  water_liters DECIMAL(10,2) NULL,
  note VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_pump_logs_device_time (device_id, created_at),
  CONSTRAINT fk_pump_logs_device
    FOREIGN KEY (device_id) REFERENCES devices(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_pump_logs_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Lịch tưới định kỳ theo thứ và giờ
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
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_schedules_device (device_id),
  CONSTRAINT fk_schedules_device
    FOREIGN KEY (device_id) REFERENCES devices(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_schedules_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Mã mời đăng ký động (quản lý trực tiếp trên trang Admin)
CREATE TABLE IF NOT EXISTS invite_codes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL,
  max_uses INT NOT NULL DEFAULT 1,
  used_count INT NOT NULL DEFAULT 0,
  expires_at DATETIME NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by INT NULL,
  note VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_invite_codes_code (code),
  CONSTRAINT fk_invite_codes_creator
    FOREIGN KEY (created_by) REFERENCES users(id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Nhật ký quản trị & thao tác quan trọng (Audit Logs)
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  action VARCHAR(80) NOT NULL,
  target_type VARCHAR(48) NULL,
  target_id VARCHAR(64) NULL,
  details TEXT NULL,
  ip_address VARCHAR(64) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_logs_time (created_at),
  INDEX idx_audit_logs_user (user_id),
  CONSTRAINT fk_audit_logs_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
