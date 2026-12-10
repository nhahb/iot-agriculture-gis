const cron = require("node-cron");
const {
  publishPumpCommand,
  publishModeCommand,
  publishThresholdCommand,
  publishScheduleSyncCommand,
} = require("../mqtt/mqttClient");
const deviceModel = require("../model/device.model");
const { recordPumpEvent } = require("../model/pumpLog.model");
const scheduleModel = require("../model/schedule.model");
const { createNotification } = require("../model/notification.model");
const { emitNotification } = require("./notification.service");
const { shouldSkipIrrigationForRain } = require("./weather.service");

const activeTimers = new Map();

const emitTimerState = (io, device, timerPayload) => {
  if (!io || !device) return;
  const payload = {
    deviceId: device.id,
    deviceCode: device.device_code,
    ...timerPayload,
  };

  if (device.field_id) {
    io.to(`field:${device.field_id}`).emit("device:timer", payload);
  }
  if (device.user_id) {
    io.to(`user:${device.user_id}`).emit("device:timer", payload);
  }
};

const getActiveTimer = (deviceId) => {
  const entry = activeTimers.get(Number(deviceId));
  if (!entry) return null;

  if (entry.endsAt.getTime() <= Date.now()) {
    activeTimers.delete(Number(deviceId));
    return null;
  }

  return {
    endsAt: entry.endsAt.toISOString(),
    durationMinutes: entry.durationMinutes,
    source: entry.source,
  };
};

const cancelAutoOff = (deviceId, io = null, device = null) => {
  const key = Number(deviceId);
  const existing = activeTimers.get(key);
  if (existing) {
    clearTimeout(existing.timeoutId);
    activeTimers.delete(key);
  }

  if (io && device) {
    emitTimerState(io, device, {
      endsAt: null,
      durationMinutes: null,
      source: null,
    });
  }
};

const scheduleAutoOff = ({
  io,
  device,
  durationMinutes,
  source = "timer",
  userId = null,
}) => {
  const minutes = Number(durationMinutes);
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return null;
  }

  const key = Number(device.id);
  const existing = activeTimers.get(key);
  if (existing) {
    clearTimeout(existing.timeoutId);
  }

  const endsAt = new Date(Date.now() + minutes * 60 * 1000);

  const timeoutId = setTimeout(async () => {
    activeTimers.delete(key);

    try {
      await publishPumpCommand(device.device_code, "off");

      await recordPumpEvent({
        deviceId: device.id,
        userId,
        action: "off",
        source,
        note: `Tự động tắt sau ${minutes} phút`,
      });

      emitTimerState(io, device, {
        endsAt: null,
        durationMinutes: null,
        source: null,
      });

      if (io && device.user_id) {
        const notification = await createNotification({
          userId: device.user_id,
          fieldId: device.field_id,
          deviceId: device.id,
          type: "pump_status",
          severity: "info",
          title: "Đã tự động tắt máy bơm",
          message: `${device.name || device.device_code} đã hoàn thành hẹn giờ tưới (${minutes} phút)`,
          value: "off",
          status: "resolved",
          resolvedAt: new Date(),
        });
        emitNotification(io, device, notification);
      }
    } catch (error) {
      console.error(
        `Auto-off failed for device ${device.device_code}:`,
        error.message
      );
    }
  }, minutes * 60 * 1000);

  activeTimers.set(key, {
    timeoutId,
    endsAt,
    durationMinutes: minutes,
    source,
  });

  emitTimerState(io, device, {
    endsAt: endsAt.toISOString(),
    durationMinutes: minutes,
    source,
  });

  return {
    endsAt: endsAt.toISOString(),
    durationMinutes: minutes,
    source,
  };
};

const DEFAULT_TIMEZONE = process.env.APP_TIMEZONE || "Asia/Ho_Chi_Minh";
const MAX_DEVICE_SCHEDULES = 12;

const WEEKDAY_TO_ISO = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

const getCurrentTimeAndDay = (
  date = new Date(),
  timeZone = DEFAULT_TIMEZONE
) => {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const hourPart = parts.find((p) => p.type === "hour")?.value || "00";
  const minutePart = parts.find((p) => p.type === "minute")?.value || "00";
  const weekdayPart = parts.find((p) => p.type === "weekday")?.value || "Mon";

  // Chuẩn hóa "24" thành "00" (một số runtime trả "24" lúc nửa đêm)
  const hh = hourPart === "24" ? "00" : hourPart.padStart(2, "0");
  const mm = minutePart.padStart(2, "0");
  const isoDay = WEEKDAY_TO_ISO[weekdayPart] || 1;

  return {
    hhmm: `${hh}:${mm}`,
    isoDay,
    now: date,
    timeZone,
  };
};

const encodeDaysBitmask = (daysOfWeek) => {
  const arr = Array.isArray(daysOfWeek)
    ? daysOfWeek
    : String(daysOfWeek || "")
        .split(",")
        .map((d) => Number(d.trim()));

  let mask = 0;
  for (const day of arr) {
    if (Number.isInteger(day) && day >= 1 && day <= 7) {
      mask |= 1 << (day - 1);
    }
  }
  return mask;
};

const buildCompactSchedulesPayload = (schedules) => {
  return (schedules || [])
    .filter((s) => s.isEnabled)
    .slice(0, MAX_DEVICE_SCHEDULES)
    .map((s) => {
      const [hStr, mStr] = String(s.startTime || "00:00").split(":");
      return {
        id: Number(s.id),
        h: Number(hStr) || 0,
        m: Number(mStr) || 0,
        d: Number(s.durationMinutes) || 1,
        days: encodeDaysBitmask(s.daysOfWeek),
      };
    });
};

const syncDeviceSchedulesToMqtt = async (deviceId, deviceCode) => {
  if (!deviceId || !deviceCode) {
    return { synced: false, count: 0 };
  }

  try {
    const schedules = await scheduleModel.findSchedulesByDeviceId(deviceId);
    const compact = buildCompactSchedulesPayload(schedules);
    await publishScheduleSyncCommand(deviceCode, compact);
    console.log(
      `[Schedule Sync] Sent ${compact.length} active schedule(s) to ${deviceCode}`
    );
    return { synced: true, count: compact.length };
  } catch (error) {
    console.warn(
      `[Schedule Sync] Skipped for ${deviceCode}: ${error.message}`
    );
    return { synced: false, count: 0, reason: error.message };
  }
};

/**
 * Device Shadow Sync: đồng bộ toàn bộ cấu hình (mode + threshold + schedules) từ DB xuống ESP32
 * mỗi khi thiết bị vừa khởi động lại hoặc kết nối lại để không bao giờ mất lệnh khi thiết bị từng offline.
 */
const syncDeviceShadowToMqtt = async (device) => {
  if (!device?.id || !device?.device_code) {
    return { synced: false };
  }

  const results = {
    mode: false,
    threshold: false,
    schedules: false,
  };

  try {
    const mode = String(device.irrigation_mode || "auto").toLowerCase();
    if (["auto", "manual"].includes(mode)) {
      await publishModeCommand(device.device_code, mode);
      results.mode = true;
    }
  } catch {}

  try {
    const threshold = Number(device.threshold);
    if (Number.isFinite(threshold) && threshold >= 0 && threshold <= 95) {
      await publishThresholdCommand(device.device_code, threshold);
      results.threshold = true;
    }
  } catch {}

  const schedRes = await syncDeviceSchedulesToMqtt(
    device.id,
    device.device_code
  );
  results.schedules = Boolean(schedRes.synced);

  console.log(`[Device Shadow] Synced to ${device.device_code}:`, results);
  return { synced: results.mode || results.threshold || results.schedules, results };
};

const startIrrigationScheduleJob = (io) => {
  cron.schedule("* * * * *", async () => {
    try {
      const { hhmm, isoDay, now } = getCurrentTimeAndDay();
      const schedules = await scheduleModel.findEnabledSchedulesWithDevice();

      for (const row of schedules) {
        if (String(row.start_time) !== hhmm) continue;

        const days = String(row.days_of_week || "")
          .split(",")
          .map((d) => Number(d.trim()));
        if (!days.includes(isoDay)) continue;

        // Tránh chạy trùng trong cùng 1 phút
        if (row.last_run_at) {
          const diffMs = now.getTime() - new Date(row.last_run_at).getTime();
          if (diffMs >= 0 && diffMs < 55_000) continue;
        }

        const device = {
          id: row.device_id,
          device_code: row.device_code,
          name: row.device_name,
          field_id: row.field_id,
          user_id: row.owner_user_id,
        };

        try {
          // Tự động hoãn lịch tưới nếu khu vườn bật Rain Skip và dự báo 6h tới có mưa
          if (row.rain_skip_enabled !== 0 && row.field_geometry) {
            const rainCheck = await shouldSkipIrrigationForRain(
              row.field_geometry
            );
            if (rainCheck.skip) {
              await scheduleModel.markScheduleRun(row.id);
              if (io && device.user_id) {
                const notification = await createNotification({
                  userId: device.user_id,
                  fieldId: device.field_id,
                  deviceId: device.id,
                  type: "pump_status",
                  severity: "info",
                  title: "Đã tự hoãn lịch tưới do dự báo mưa",
                  message: `Hoãn lịch "${row.name}" trên ${
                    device.name || device.device_code
                  } vì dự báo có mưa ${rainCheck.rainNext6hMm} mm (${
                    rainCheck.maxRainProbNext6h
                  }%) trong 6 giờ tới.`,
                  value: "rain_skip",
                  status: "resolved",
                  resolvedAt: new Date(),
                });
                emitNotification(io, device, notification);
              }
              console.log(
                `[Rain Skip] Postponed "${row.name}" on ${device.device_code} (${rainCheck.rainNext6hMm}mm)`
              );
              continue;
            }
          }

          if (String(row.irrigation_mode || "auto").toLowerCase() !== "manual") {
            await deviceModel.updateDeviceMode(device.id, "manual");
            await publishModeCommand(device.device_code, "manual");
          }

          await publishPumpCommand(device.device_code, "on");
          await scheduleModel.markScheduleRun(row.id);

          await recordPumpEvent({
            deviceId: device.id,
            userId: row.user_id,
            action: "on",
            source: "schedule",
            note: `Lịch tưới "${row.name}" (${row.duration_minutes} phút)`,
          });

          scheduleAutoOff({
            io,
            device,
            durationMinutes: Number(row.duration_minutes),
            source: "schedule",
            userId: row.user_id,
          });

          if (io && device.user_id) {
            const notification = await createNotification({
              userId: device.user_id,
              fieldId: device.field_id,
              deviceId: device.id,
              type: "pump_status",
              severity: "info",
              title: "Kích hoạt lịch tưới tự động",
              message: `${device.name || device.device_code} bắt đầu tưới theo lịch "${row.name}" trong ${row.duration_minutes} phút`,
              value: "on",
              status: "active",
              resolvedAt: null,
            });
            emitNotification(io, device, notification);
          }

          console.log(
            `[Schedule] Triggered "${row.name}" on ${device.device_code} for ${row.duration_minutes}m`
          );
        } catch (err) {
          console.error(
            `[Schedule] Error running schedule #${row.id}:`,
            err.message
          );
        }
      }
    } catch (error) {
      console.error("[Schedule] Cron check error:", error.message);
    }
  });

  console.log(
    `Irrigation schedule cron job started (runs every minute, timezone: ${DEFAULT_TIMEZONE})`
  );
};

module.exports = {
  DEFAULT_TIMEZONE,
  MAX_DEVICE_SCHEDULES,
  getCurrentTimeAndDay,
  encodeDaysBitmask,
  buildCompactSchedulesPayload,
  syncDeviceSchedulesToMqtt,
  syncDeviceShadowToMqtt,
  getActiveTimer,
  scheduleAutoOff,
  cancelAutoOff,
  startIrrigationScheduleJob,
};
