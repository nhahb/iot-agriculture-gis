const mqtt = require("mqtt");
const { handleTelemetryMessage } = require("./handlers/telemetryHandler");
const { handleStatusMessage } = require("./handlers/statusHandler");
const { handleEventMessage } = require("./handlers/eventHandler");

let mqttClient = null;

const MAX_SOIL_THRESHOLD = 95;

const connectMqtt = (io) => {
  if (mqttClient) {
    return mqttClient;
  }

  const mqttUrl = process.env.MQTT_URL;
  if (!mqttUrl) {
    throw new Error("MQTT_URL chưa được cấu hình");
  }

  const options = {
    username: process.env.MQTT_USERNAME,
    password: process.env.MQTT_PASSWORD,
    clientId: `node_server_${Math.random().toString(16).slice(2, 10)}`,
    clean: true,
    keepalive: 60,
    connectTimeout: 10_000,
    reconnectPeriod: 5_000,
    rejectUnauthorized: true,
  };

  mqttClient = mqtt.connect(mqttUrl, options);

  mqttClient.on("connect", () => {
    console.log("MQTT server connected to HiveMQ Cloud");

    const telemetryTopic = process.env.MQTT_TELEMETRY_TOPIC || "esp32/+/data";
    const statusTopic = process.env.MQTT_STATUS_TOPIC || "esp32/+/status";
    const eventTopic = process.env.MQTT_EVENT_TOPIC || "esp32/+/event";

    const topics = [telemetryTopic, statusTopic, eventTopic];

    mqttClient.subscribe(topics, { qos: 1 }, (error, granted) => {
      if (error) {
        console.error("MQTT subscribe error:", error.message);
        return;
      }
      console.log("MQTT subscribed topics:", granted);
    });
  });

  mqttClient.on("message", async (topic, messageBuffer) => {
    try {
      if (topic.endsWith("/event")) {
        await handleEventMessage({ io, topic, messageBuffer });
        return;
      }

      if (topic.endsWith("/status")) {
        await handleStatusMessage({ io, topic, messageBuffer });
        return;
      }

      if (topic.endsWith("/data")) {
        await handleTelemetryMessage({ io, topic, messageBuffer });
        return;
      }

      console.warn("Topic chưa được hỗ trợ:", topic);
    } catch (error) {
      console.error("Không xử lý được MQTT message:", error.message);
      console.error("Payload gốc:", messageBuffer.toString("utf8"));
    }
  });

  mqttClient.on("reconnect", () => {
    console.log("MQTT đang kết nối lại...");
  });

  mqttClient.on("offline", () => {
    console.log("MQTT client đang offline");
  });

  mqttClient.on("close", () => {
    console.log("Kết nối MQTT đã đóng");
  });

  mqttClient.on("error", (error) => {
    console.error("MQTT connection error:", error.message);
  });

  return mqttClient;
};

const getMqttClient = () => mqttClient;

const validateDeviceCode = (deviceCode) => {
  return (
    typeof deviceCode === "string" && /^[a-zA-Z0-9_-]+$/.test(deviceCode)
  );
};

const publishDeviceCommand = (deviceCode, command) => {
  return new Promise((resolve, reject) => {
    if (!validateDeviceCode(deviceCode)) {
      reject(new Error("Device code không hợp lệ"));
      return;
    }

    if (!command || typeof command !== "object" || Array.isArray(command)) {
      reject(new Error("Lệnh MQTT không hợp lệ"));
      return;
    }

    if (!mqttClient) {
      reject(new Error("MQTT client chưa được khởi tạo"));
      return;
    }

    if (!mqttClient.connected) {
      reject(new Error("MQTT client chưa kết nối broker"));
      return;
    }

    const topic = `esp32/${deviceCode}/cmd`;
    const payload = JSON.stringify(command);

    mqttClient.publish(
      topic,
      payload,
      { qos: 1, retain: false },
      (error) => {
        if (error) {
          console.error("MQTT publish error:", error.message);
          reject(error);
          return;
        }
        resolve({ topic, payload });
      }
    );
  });
};

const publishPumpCommand = (deviceCode, pump) => {
  const normalizedPump = String(pump).toLowerCase();
  if (!["on", "off"].includes(normalizedPump)) {
    return Promise.reject(new Error('Lệnh máy bơm phải là "on" hoặc "off"'));
  }

  return publishDeviceCommand(deviceCode, { pump: normalizedPump });
};

const publishModeCommand = (deviceCode, mode) => {
  const normalizedMode = String(mode).toLowerCase();
  if (!["auto", "manual"].includes(normalizedMode)) {
    return Promise.reject(new Error('Chế độ phải là "auto" hoặc "manual"'));
  }

  return publishDeviceCommand(deviceCode, { mode: normalizedMode });
};

const publishThresholdCommand = (deviceCode, threshold) => {
  const normalizedThreshold = Number(threshold);
  if (
    !Number.isFinite(normalizedThreshold) ||
    normalizedThreshold < 0 ||
    normalizedThreshold > MAX_SOIL_THRESHOLD
  ) {
    return Promise.reject(
      new Error(`Threshold phải nằm trong khoảng 0 đến ${MAX_SOIL_THRESHOLD}`)
    );
  }

  return publishDeviceCommand(deviceCode, {
    threshold: normalizedThreshold,
  });
};

const publishScheduleSyncCommand = (deviceCode, compactSchedules) => {
  if (!Array.isArray(compactSchedules)) {
    return Promise.reject(new Error("Danh sách lịch đồng bộ không hợp lệ"));
  }

  return publishDeviceCommand(deviceCode, {
    sync_schedules: compactSchedules,
  });
};

module.exports = {
  MAX_SOIL_THRESHOLD,
  connectMqtt,
  getMqttClient,
  publishDeviceCommand,
  publishPumpCommand,
  publishModeCommand,
  publishThresholdCommand,
  publishScheduleSyncCommand,
};
