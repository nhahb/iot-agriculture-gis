const { findDeviceByDeviceCode } = require("../../model/device.model");
const { createNotification } = require("../../model/notification.model");
const {
  EVENT_TYPES,
  EVENT_SEVERITIES,
  EVENT_SOURCES,
  getEventNotificationContent,
  emitNotification,
} = require("../../services/notification.service");

const parseEventTopic = (topic) => {
  const parts = topic.split("/");
  if (parts.length !== 3 || parts[0] !== "esp32" || parts[2] !== "event") {
    return null;
  }

  const deviceCode = parts[1];
  if (!/^[a-zA-Z0-9_-]+$/.test(deviceCode)) {
    return null;
  }

  return { deviceCode };
};

const normalizeAndValidateEventPayload = (payload) => {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const type = String(payload.type || "").toLowerCase();
  const severity = String(payload.severity || "").toLowerCase();
  const source = payload.source ? String(payload.source).toLowerCase() : "";

  if (!EVENT_TYPES.includes(type)) {
    return null;
  }

  if (!EVENT_SEVERITIES.includes(severity)) {
    return null;
  }

  if (source && !EVENT_SOURCES.includes(source)) {
    return null;
  }

  return {
    ...payload,
    type,
    severity,
    source: source || "automatic",
  };
};

const handleEventMessage = async ({ io, topic, messageBuffer }) => {
  const topicInfo = parseEventTopic(topic);
  if (!topicInfo) {
    console.warn("Event topic không hợp lệ:", topic);
    return;
  }

  const rawPayload = JSON.parse(messageBuffer.toString("utf8"));
  const payload = normalizeAndValidateEventPayload(rawPayload);

  if (!payload) {
    console.warn("Event payload không hợp lệ:", rawPayload);
    return;
  }

  const device = await findDeviceByDeviceCode(topicInfo.deviceCode);
  if (!device) {
    console.warn("Không tìm thấy thiết bị:", topicInfo.deviceCode);
    return;
  }

  const content = getEventNotificationContent({
    type: payload.type,
    device,
    payload,
  });

  if (!content) {
    console.warn("Không có cấu hình notification:", payload.type);
    return;
  }

  const thresholdNumber = Number(payload.threshold);

  const notification = await createNotification({
    userId: device.user_id,
    fieldId: device.field_id,
    deviceId: device.id,
    type: payload.type,
    severity: payload.severity,
    title: content.title,
    message: content.message,
    value: payload.value !== undefined ? String(payload.value) : null,
    thresholdValue: Number.isFinite(thresholdNumber) ? thresholdNumber : null,
    status: content.status,
    resolvedAt: content.resolvedAt,
  });

  emitNotification(io, device, notification);
};

module.exports = {
  parseEventTopic,
  normalizeAndValidateEventPayload,
  handleEventMessage,
};
