const cron = require("node-cron");
const pool = require("../model/db");
const { updateDeviceStatus } = require("../model/device.model");
const { saveNotificationIfChanged } = require("../services/notification.service");
const { sendTelegramAlert } = require("../services/telegram.service");
const { getDeviceOfflineTimeoutMinutes } = require("../config/env");
const { logger } = require("../utils/logger");

const checkSilentDevices = async (io) => {
  const timeoutMinutes = getDeviceOfflineTimeoutMinutes();

  // Tìm các thiết bị đang đánh dấu online nhưng không có dữ liệu realtime mới trong quá timeoutMinutes
  const [staleDevices] = await pool.execute(
    `
    SELECT
      d.id,
      d.name,
      d.device_code,
      d.field_id,
      f.user_id,
      MAX(r.created_at) AS last_seen_at
    FROM devices d
    INNER JOIN fields f ON f.id = d.field_id
    LEFT JOIN device_data_realtime r ON r.device_id = d.id
    WHERE d.status = 'online'
    GROUP BY d.id, d.name, d.device_code, d.field_id, f.user_id
    HAVING last_seen_at IS NOT NULL
       AND last_seen_at < DATE_SUB(NOW(), INTERVAL ? MINUTE)
    `,
    [timeoutMinutes]
  );

  if (staleDevices.length === 0) {
    return 0;
  }

  for (const device of staleDevices) {
    try {
      await updateDeviceStatus(device.id, "offline");

      await saveNotificationIfChanged({
        io,
        device,
        type: "device_connection",
        severity: "warning",
        title: "Thiết bị mất tín hiệu (Watchdog)",
        message: `${device.name || device.device_code} không gửi dữ liệu quá ${timeoutMinutes} phút`,
        value: "offline",
        status: "active",
        resolvedAt: null,
      });

      if (io) {
        const statusPayload = {
          deviceId: device.id,
          deviceCode: device.device_code,
          status: "offline",
          updatedAt: new Date().toISOString(),
        };
        if (device.field_id) {
          io.to(`field:${device.field_id}`).emit("device:status", statusPayload);
        }
        if (device.user_id) {
          io.to(`user:${device.user_id}`).emit("device:status", statusPayload);
        }
      }

      await sendTelegramAlert({
        key: `watchdog:offline:${device.id}`,
        severity: "warning",
        title: "Thiết bị mất tín hiệu",
        deviceName: device.name || device.device_code,
        message: `Không nhận được dữ liệu cảm biến quá ${timeoutMinutes} phút.`,
      });

      logger.warn("Watchdog marked silent device offline", {
        deviceId: device.id,
        deviceCode: device.device_code,
        lastSeenAt: device.last_seen_at,
      });
    } catch (error) {
      logger.error("Watchdog failed for device", {
        deviceId: device.id,
        error: error.message,
      });
    }
  }

  return staleDevices.length;
};

const convertSoilAdcToPercent = (adc) => {
  const numeric = Number(adc);
  if (!Number.isFinite(numeric)) return null;
  const pct = ((3200 - numeric) * 100) / (3200 - 1300);
  return Math.max(0, Math.min(100, pct));
};

/**
 * Phát hiện sự cố bơm chạy khô / vỡ ống nước:
 * Nếu máy bơm đang bật liên tục >= 10 phút mà độ ẩm đất không tăng quá 1% -> cảnh báo critical + Telegram.
 */
const checkPumpAnomalies = async (io, minRunningMinutes = 10) => {
  const [runningPumps] = await pool.execute(
    `
    SELECT
      pl.device_id,
      pl.created_at AS started_at,
      d.name,
      d.device_code,
      d.field_id,
      f.user_id
    FROM pump_logs pl
    INNER JOIN (
      SELECT device_id, MAX(id) AS latest_id
      FROM pump_logs
      GROUP BY device_id
    ) latest ON latest.latest_id = pl.id
    INNER JOIN devices d ON d.id = pl.device_id
    INNER JOIN fields f ON f.id = d.field_id
    WHERE pl.action = 'on'
      AND d.status = 'online'
      AND pl.created_at <= DATE_SUB(NOW(), INTERVAL ? MINUTE)
      AND pl.created_at >= DATE_SUB(NOW(), INTERVAL 6 HOUR)
    `,
    [minRunningMinutes]
  );

  let anomalyCount = 0;

  for (const item of runningPumps) {
    try {
      const [[beforeRow]] = await pool.execute(
        `
        SELECT soil_adc
        FROM device_data_realtime
        WHERE device_id = ?
          AND created_at <= DATE_ADD(?, INTERVAL 2 MINUTE)
          AND soil_adc IS NOT NULL
        ORDER BY created_at DESC
        LIMIT 1
        `,
        [item.device_id, item.started_at]
      );

      const [[nowRow]] = await pool.execute(
        `
        SELECT soil_adc
        FROM device_data_realtime
        WHERE device_id = ?
          AND created_at >= DATE_SUB(NOW(), INTERVAL 3 MINUTE)
          AND soil_adc IS NOT NULL
        ORDER BY created_at DESC
        LIMIT 1
        `,
        [item.device_id]
      );

      if (!beforeRow || !nowRow) continue;

      const beforePct = convertSoilAdcToPercent(beforeRow.soil_adc);
      const nowPct = convertSoilAdcToPercent(nowRow.soil_adc);
      if (beforePct === null || nowPct === null) continue;

      const deltaPct = Number((nowPct - beforePct).toFixed(1));
      if (deltaPct <= 1.0 && nowPct < 90) {
        const runningMinutes = Math.round(
          (Date.now() - new Date(item.started_at).getTime()) / 60000
        );
        const device = {
          id: item.device_id,
          name: item.name,
          device_code: item.device_code,
          field_id: item.field_id,
          user_id: item.user_id,
        };

        await saveNotificationIfChanged({
          io,
          device,
          type: "pump_anomaly",
          severity: "critical",
          title: "Cảnh báo bơm chạy khô / nghi vỡ ống",
          message: `${device.name || device.device_code} đã bật bơm ${runningMinutes} phút nhưng độ ẩm đất không tăng (${beforePct.toFixed(0)}% → ${nowPct.toFixed(0)}%). Hãy kiểm tra nguồn nước và đường ống.`,
          value: `dry_run_${Math.floor(new Date(item.started_at).getTime() / 60000)}`,
          status: "active",
          resolvedAt: null,
        });

        anomalyCount += 1;
      }
    } catch (error) {
      logger.error("Pump anomaly check error", {
        deviceId: item.device_id,
        error: error.message,
      });
    }
  }

  return anomalyCount;
};

const startDeviceWatchdogJob = (io) => {
  cron.schedule(
    "*/2 * * * *",
    async () => {
      try {
        await checkSilentDevices(io);
        await checkPumpAnomalies(io);
      } catch (error) {
        logger.error("Device watchdog cron error", { error: error.message });
      }
    },
    {
      name: "device-offline-watchdog",
      noOverlap: true,
    }
  );

  logger.info("Device offline & pump anomaly watchdog job started", {
    timeoutMinutes: getDeviceOfflineTimeoutMinutes(),
  });
};

module.exports = {
  checkSilentDevices,
  checkPumpAnomalies,
  startDeviceWatchdogJob,
};
