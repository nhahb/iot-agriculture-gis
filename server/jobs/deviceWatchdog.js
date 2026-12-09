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

const startDeviceWatchdogJob = (io) => {
  cron.schedule(
    "*/2 * * * *",
    async () => {
      try {
        await checkSilentDevices(io);
      } catch (error) {
        logger.error("Device watchdog cron error", { error: error.message });
      }
    },
    {
      name: "device-offline-watchdog",
      noOverlap: true,
    }
  );

  logger.info("Device offline watchdog job started", {
    timeoutMinutes: getDeviceOfflineTimeoutMinutes(),
  });
};

module.exports = {
  checkSilentDevices,
  startDeviceWatchdogJob,
};
