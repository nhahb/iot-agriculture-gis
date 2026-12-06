const cron = require("node-cron");
const {
  publishPumpCommand,
  publishModeCommand,
} = require("../mqtt/mqttClient");
const deviceModel = require("../model/device.model");
const { recordPumpEvent } = require("../model/pumpLog.model");
const scheduleModel = require("../model/schedule.model");
const { createNotification } = require("../model/notification.model");
const { emitNotification } = require("./notification.service");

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

const getCurrentTimeAndDay = () => {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  // JS getDay(): 0=Sun..6=Sat -> ISO: 1=Mon..7=Sun
  const jsDay = now.getDay();
  const isoDay = jsDay === 0 ? 7 : jsDay;
  return {
    hhmm: `${hh}:${mm}`,
    isoDay,
    now,
  };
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

  console.log("Irrigation schedule cron job started (runs every minute)");
};

module.exports = {
  getActiveTimer,
  scheduleAutoOff,
  cancelAutoOff,
  startIrrigationScheduleJob,
};
