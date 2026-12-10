const {
  findDeviceByDeviceCode,
  updateDeviceStatus,
  updateDeviceLastSeen,
} = require("../../model/device.model");
const {
  saveNotificationIfChanged,
} = require("../../services/notification.service");
const { recordPumpEvent } = require("../../model/pumpLog.model");

const parseStatusTopic = (topic) => {
  const parts = topic.split("/");
  if (parts.length !== 3 || parts[0] !== "esp32" || parts[2] !== "status") {
    return null;
  }

  const deviceCode = parts[1];
  if (!/^[a-zA-Z0-9_-]+$/.test(deviceCode)) {
    return null;
  }

  return { deviceCode };
};

const handleStatusMessage = async ({ io, topic, messageBuffer }) => {
  const topicInfo = parseStatusTopic(topic);
  if (!topicInfo) {
    console.warn("Status topic không hợp lệ:", topic);
    return;
  }

  const payload = JSON.parse(messageBuffer.toString("utf8"));

  const deviceStatus = String(payload.device || "offline").toLowerCase();
  const pumpStatus = String(payload.pump || "unknown").toLowerCase();
  const mode = payload.mode ? String(payload.mode).toLowerCase() : undefined;
  const threshold = Number(payload.threshold);
  const offThreshold = Number(payload.off_threshold);

  if (!["online", "offline"].includes(deviceStatus)) {
    console.warn("Trạng thái device không hợp lệ:", deviceStatus);
    return;
  }

  if (!["on", "off", "unknown"].includes(pumpStatus)) {
    console.warn("Trạng thái pump không hợp lệ:", pumpStatus);
    return;
  }

  const device = await findDeviceByDeviceCode(topicInfo.deviceCode);
  if (!device) {
    console.warn(
      "Không tìm thấy device với device_code:",
      topicInfo.deviceCode
    );
    return;
  }

  // Đồng bộ trạng thái online/offline xuống database
  await updateDeviceStatus(device.id, deviceStatus);
  if (deviceStatus === "online") {
    updateDeviceLastSeen(device.id, {
      rssi: payload.rssi ?? null,
      firmwareVersion: payload.firmware ?? payload.firmware_version ?? null,
    }).catch(() => {});
  }

  // Thông báo khi thiết bị chuyển trạng thái kết nối
  if (deviceStatus === "offline") {
    await saveNotificationIfChanged({
      io,
      device,
      type: "device_connection",
      severity: "warning",
      title: "Thiết bị mất kết nối",
      message: `${device.name || device.device_code} đã chuyển sang trạng thái offline`,
      value: "offline",
      status: "active",
      resolvedAt: null,
    });
  } else {
    const connNotif = await saveNotificationIfChanged({
      io,
      device,
      type: "device_connection",
      severity: "info",
      title: "Thiết bị đã trực tuyến",
      message: `${device.name || device.device_code} đã kết nối trở lại`,
      value: "online",
      status: "resolved",
      resolvedAt: new Date(),
    });

    // Device Shadow Sync: tự động đồng bộ đầy đủ mode + threshold + lịch tưới xuống ESP32 khi online/boot lại
    if (connNotif || payload.boot === true) {
      const {
        syncDeviceShadowToMqtt,
      } = require("../../services/irrigationControl.service");
      syncDeviceShadowToMqtt(device).catch(() => {});
    }
  }

  if (["on", "off"].includes(pumpStatus)) {
    const savedNotif = await saveNotificationIfChanged({
      io,
      device,
      type: "pump_status",
      severity: pumpStatus === "on" ? "warning" : "info",
      title: pumpStatus === "on" ? "Máy bơm đã bật" : "Máy bơm đã tắt",
      message:
        pumpStatus === "on"
          ? `${device.name || device.device_code} đã bật máy bơm`
          : `${device.name || device.device_code} đã tắt máy bơm`,
      value: pumpStatus,
      thresholdValue: Number.isFinite(threshold) ? threshold : null,
      status: pumpStatus === "on" ? "active" : "resolved",
      resolvedAt: pumpStatus === "off" ? new Date() : null,
    });

    if (savedNotif) {
      await recordPumpEvent({
        deviceId: device.id,
        userId: null,
        action: pumpStatus,
        source: mode === "manual" ? "manual" : "auto",
        note:
          mode === "manual"
            ? "Phản hồi trạng thái từ thiết bị (Thủ công)"
            : "Tự động điều chỉnh theo ngưỡng độ ẩm đất",
      });
    }
  }

  const realtimeStatus = {
    deviceId: device.id,
    deviceCode: device.device_code,
    deviceName: device.name,
    fieldId: device.field_id,
    deviceStatus,
    pumpStatus,
    irrigationMode: mode,
    threshold: Number.isFinite(threshold) ? threshold : null,
    offThreshold: Number.isFinite(offThreshold) ? offThreshold : null,
    created_at: new Date().toISOString(),
  };

  io.to(`field:${device.field_id}`)
    .to(`user:${device.user_id}`)
    .emit("device:status", realtimeStatus);
};

module.exports = {
  parseStatusTopic,
  handleStatusMessage,
};
