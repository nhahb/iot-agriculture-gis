const {
  findDeviceByDeviceCode,
  updateDeviceStatus,
  updateDeviceLastSeen,
} = require("../../model/device.model");
const { createRealtimeData } = require("../../model/deviceData.model");

const parseTelemetryTopic = (topic) => {
  const parts = topic.split("/");
  if (parts.length !== 3 || parts[0] !== "esp32" || parts[2] !== "data") {
    return null;
  }

  const deviceCode = parts[1];
  if (!/^[a-zA-Z0-9_-]+$/.test(deviceCode)) {
    return null;
  }

  return { deviceCode };
};

const validateTelemetryPayload = (payload) => {
  if (!payload || typeof payload !== "object") {
    return false;
  }

  if (typeof payload.device !== "string" || payload.device.trim() === "") {
    return false;
  }

  return true;
};

const toNumberOrNull = (value) => {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const SOIL_DRY_ADC = 3200;
const SOIL_WET_ADC = 1300;

const normalizeTelemetry = ({ payload, unitCode, topic }) => {
  const light = toNumberOrNull(payload.light);
  const rawSoilMoisture = toNumberOrNull(
    payload.soil_moisture ?? payload.soilMoisture
  );
  let soilAdc = toNumberOrNull(
    payload.adc ?? payload.soil_adc ?? payload.soilAdc ?? payload.soil
  );

  // Nếu thiết bị chỉ gửi soil_moisture (%) mà không gửi adc, tự quy đổi ngược ra soil_adc để lưu DB đồng nhất
  if (
    soilAdc === null &&
    rawSoilMoisture !== null &&
    rawSoilMoisture >= 0 &&
    rawSoilMoisture <= 100
  ) {
    soilAdc = Math.round(
      SOIL_DRY_ADC - (rawSoilMoisture / 100) * (SOIL_DRY_ADC - SOIL_WET_ADC)
    );
  }

  return {
    deviceCode: payload.device,
    unitCode,
    temperature: toNumberOrNull(payload.temp ?? payload.temperature),
    humidity: toNumberOrNull(payload.humidity ?? payload.hum),
    heatIndexC: toNumberOrNull(
      payload.heat_index ?? payload.heatIndex ?? payload.heat_index_c
    ),
    light: light !== null && light >= 0 ? light : null,
    soilAdc,
    soilMoisture: rawSoilMoisture,
    uptimeSeconds: toNumberOrNull(payload.uptime),
    topic,
    receivedAt: new Date().toISOString(),
  };
};

const handleTelemetryMessage = async ({ io, topic, messageBuffer }) => {
  const topicInfo = parseTelemetryTopic(topic);
  if (!topicInfo) {
    console.warn("Telemetry topic không hợp lệ:", topic);
    return;
  }

  const { deviceCode } = topicInfo;
  const payload = JSON.parse(messageBuffer.toString("utf8"));

  if (!validateTelemetryPayload(payload)) {
    console.warn("Telemetry payload không hợp lệ:", payload);
    return;
  }

  const device = await findDeviceByDeviceCode(deviceCode);
  if (!device) {
    console.warn("Không tìm thấy device với device_code:", deviceCode);
    return;
  }

  if (String(device.status || "").toLowerCase() !== "online") {
    await updateDeviceStatus(device.id, "online");
  }
  updateDeviceLastSeen(device.id, {
    rssi: payload.rssi ?? null,
    firmwareVersion: payload.firmware ?? payload.firmware_version ?? null,
  }).catch(() => {});

  const normalized = normalizeTelemetry({
    payload,
    unitCode: deviceCode,
    topic,
  });

  const telemetry = {
    deviceId: device.id,
    deviceCode: device.device_code,
    fieldId: device.field_id,
    userId: device.user_id,
    deviceName: device.name,
    location: device.location,
    temperature: normalized.temperature,
    humidity: normalized.humidity,
    heatIndexC: normalized.heatIndexC,
    soilAdc: normalized.soilAdc,
    created_at: normalized.receivedAt,
  };

  const result = await createRealtimeData(telemetry);

  const realtimeData = {
    id: result.insertId,
    deviceId: telemetry.deviceId,
    deviceCode: telemetry.deviceCode,
    deviceName: telemetry.deviceName,
    fieldId: telemetry.fieldId,
    location: telemetry.location,
    temperature: telemetry.temperature,
    humidity: telemetry.humidity,
    heatIndexC: telemetry.heatIndexC,
    soilAdc: telemetry.soilAdc,
    soilMoisture: normalized.soilMoisture,
    created_at: telemetry.created_at,
  };

  io.to(`field:${telemetry.fieldId}`)
    .to(`user:${telemetry.userId}`)
    .emit("sensor:update", realtimeData);
};

module.exports = {
  parseTelemetryTopic,
  normalizeTelemetry,
  handleTelemetryMessage,
};
