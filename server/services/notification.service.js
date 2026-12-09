const {
  findLatestNotification,
  createNotification,
} = require("../model/notification.model");
const { sendTelegramAlert } = require("./telegram.service");

const EVENT_TYPES = [
  "soil_moisture_low",
  "soil_moisture_recovered",
  "pump_started",
  "pump_stopped",
  "sensor_error",
  "sensor_recovered",
];

const EVENT_SEVERITIES = ["info", "warning", "critical"];
const EVENT_SOURCES = ["manual", "automatic"];

const getEventNotificationContent = ({ type, device, payload }) => {
  const deviceName = device.name || device.device_code;
  const sourceLabel = payload.source === "manual" ? "thủ công" : "tự động";

  const configs = {
    pump_started: {
      title: "Máy bơm đã bật",
      message: `${deviceName} đã bật máy bơm (${sourceLabel})`,
      status: "active",
      resolvedAt: null,
    },
    pump_stopped: {
      title: "Máy bơm đã tắt",
      message: `${deviceName} đã tắt máy bơm (${sourceLabel})`,
      status: "resolved",
      resolvedAt: new Date(),
    },
    soil_moisture_low: {
      title: "Độ ẩm đất thấp",
      message: `Độ ẩm đất tại ${deviceName} còn ${payload.value}%, thấp hơn ngưỡng ${payload.threshold}%`,
      status: "active",
      resolvedAt: null,
    },
    soil_moisture_recovered: {
      title: "Độ ẩm đất đã phục hồi",
      message: `Độ ẩm đất tại ${deviceName} đã tăng lên ${payload.value}%`,
      status: "resolved",
      resolvedAt: new Date(),
    },
    sensor_error: {
      title: "Lỗi cảm biến",
      message: `Cảm biến ${payload.value} tại ${deviceName} đang gặp lỗi`,
      status: "active",
      resolvedAt: null,
    },
    sensor_recovered: {
      title: "Cảm biến đã phục hồi",
      message: `Cảm biến ${payload.value} tại ${deviceName} đã hoạt động trở lại`,
      status: "resolved",
      resolvedAt: new Date(),
    },
  };

  return configs[type] || null;
};

const emitNotification = (io, device, notification) => {
  if (!io || !notification) return;
  io.to(`user:${device.user_id}`)
    .to(`field:${device.field_id}`)
    .emit("notification:new", notification);
};

const saveNotificationIfChanged = async ({
  io,
  device,
  type,
  severity,
  title,
  message,
  value,
  thresholdValue = null,
  status = "active",
  resolvedAt = null,
}) => {
  const latestNotification = await findLatestNotification(device.id, type);

  const previousValue =
    latestNotification?.value !== null &&
    latestNotification?.value !== undefined
      ? String(latestNotification.value)
      : null;

  const currentValue = String(value);

  if (previousValue === currentValue) {
    return null;
  }

  const notification = await createNotification({
    userId: device.user_id,
    fieldId: device.field_id,
    deviceId: device.id,
    type,
    severity,
    title,
    message,
    value: currentValue,
    thresholdValue,
    status,
    isRead: 0,
    resolvedAt,
  });

  emitNotification(io, device, notification);

  if (severity === "warning" || severity === "critical") {
    sendTelegramAlert({
      key: `${type}:${device.id}:${currentValue}`,
      severity,
      title,
      message,
      deviceName: device.name || device.device_code,
    }).catch(() => {});
  }

  return notification;
};

module.exports = {
  EVENT_TYPES,
  EVENT_SEVERITIES,
  EVENT_SOURCES,
  getEventNotificationContent,
  emitNotification,
  saveNotificationIfChanged,
};
