const deviceModel = require("../model/device.model");
const fieldModel = require("../model/field.model");
const pumpLogModel = require("../model/pumpLog.model");
const scheduleModel = require("../model/schedule.model");
const deviceDataModel = require("../model/deviceData.model");
const { getDeviceHistoryData } = require("../services/deviceHistory.service");
const {
  getActiveTimer,
  scheduleAutoOff,
  cancelAutoOff,
  syncDeviceSchedulesToMqtt,
} = require("../services/irrigationControl.service");
const {
  MAX_SOIL_THRESHOLD,
  publishPumpCommand,
  publishModeCommand,
  publishThresholdCommand,
} = require("../mqtt/mqttClient");
const {
  isValidDeviceCode,
  isValidGeoJSONGeometry,
} = require("../middlewares/validators");
const { getQuotaLimits } = require("../config/env");

const parseGeometry = (rawLocation) => {
  if (!rawLocation) return null;
  if (typeof rawLocation === "string") {
    try {
      return JSON.parse(rawLocation);
    } catch {
      return null;
    }
  }
  return rawLocation;
};

const formatDeviceRow = (row) => {
  const geometry = parseGeometry(row.location);

  return {
    id: row.id,
    deviceCode: row.device_code,
    device_code: row.device_code,
    fieldId: row.field_id,
    field_id: row.field_id,
    fieldName: row.field_name,
    field_name: row.field_name,
    fieldCropType: row.field_crop_type || null,
    name: row.name,
    type: row.type ?? "sensor",
    model: row.model || null,
    firmwareVersion: row.firmware_version || null,
    pumpFlowLpm:
      row.pump_flow_lpm !== null && row.pump_flow_lpm !== undefined
        ? Number(row.pump_flow_lpm)
        : null,
    pumpPowerW:
      row.pump_power_w !== null && row.pump_power_w !== undefined
        ? Number(row.pump_power_w)
        : null,
    installDate: row.install_date || null,
    lastSeenAt: row.last_seen_at || null,
    description: row.description || null,
    isInsideField:
      row.is_inside_field !== undefined ? Boolean(row.is_inside_field) : true,
    detectedFieldId: row.detected_field_id ?? null,
    detectedFieldName: row.detected_field_name ?? null,
    threshold:
      row.threshold !== null && row.threshold !== undefined
        ? Number(row.threshold)
        : 30,
    irrigation_mode: row.irrigation_mode || "auto",
    irrigationMode: row.irrigation_mode || "auto",
    status: row.status,
    activeTimer: getActiveTimer(row.id),
    geometry,
    location: geometry,
    latestData: row.data_id
      ? {
          id: row.data_id,
          temperature:
            row.temperature !== null ? Number(row.temperature) : null,
          humidity: row.humidity !== null ? Number(row.humidity) : null,
          heatIndexC:
            row.heat_index_c !== null ? Number(row.heat_index_c) : null,
          soilAdc: row.soil_adc !== null ? Number(row.soil_adc) : null,
          created_at: row.created_at,
        }
      : null,
  };
};

exports.getDeviceHistory = async (req, res) => {
  const deviceId = Number(req.params.deviceId);
  const userId = req.id;
  const range = req.query.range ?? "24h";

  if (!Number.isInteger(deviceId) || deviceId <= 0) {
    return res.status(400).json({ message: "Invalid device id" });
  }

  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const historyData = await getDeviceHistoryData({
      deviceId,
      userId,
      range,
    });

    if (!historyData) {
      return res.status(400).json({
        message: "Range must be 24h, 7d or 30d",
      });
    }

    return res.json(historyData);
  } catch (error) {
    console.error("Get history error:", error);
    return res.status(500).json({
      message: "Failed to get device history",
    });
  }
};

exports.getDevice = async (req, res) => {
  try {
    const fieldId = Number(req.query.fieldId);
    const userId = req.id;

    if (!Number.isInteger(fieldId) || fieldId <= 0) {
      return res.status(400).json({
        message: "fieldId không hợp lệ",
      });
    }

    const rows = await deviceModel.findDevicesWithLatestData(fieldId, userId);
    const devices = rows.map(formatDeviceRow);

    return res.status(200).json({
      fieldId,
      devices,
    });
  } catch (error) {
    console.error("Error fetching devices with latest data:", error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

exports.createDevice = async (req, res) => {
  const {
    fieldId,
    name,
    type,
    geometry,
    deviceCode,
    model,
    firmwareVersion,
    pumpFlowLpm,
    pumpPowerW,
    installDate,
    description,
  } = req.body || {};
  const threshold = "30";
  const status = "active";

  const trimmedName = typeof name === "string" ? name.trim() : "";
  if (trimmedName.length < 2 || trimmedName.length > 60) {
    return res
      .status(400)
      .json({ message: "Tên thiết bị phải từ 2 đến 60 ký tự" });
  }

  if (!isValidGeoJSONGeometry(geometry, "Point")) {
    return res
      .status(400)
      .json({ message: "Tọa độ thiết bị (Point) không hợp lệ" });
  }

  const normalizedDeviceCode =
    deviceCode && String(deviceCode).trim() ? String(deviceCode).trim() : null;

  if (normalizedDeviceCode && !isValidDeviceCode(normalizedDeviceCode)) {
    return res.status(400).json({
      message: "Mã MQTT chỉ được chứa chữ, số, dấu (-) hoặc (_)",
    });
  }

  try {
    let normalizedFieldId = Number(fieldId);
    let ownedField = null;

    if (Number.isInteger(normalizedFieldId) && normalizedFieldId > 0) {
      ownedField = await fieldModel.findFieldByIdAndUserId(
        normalizedFieldId,
        req.id
      );
      if (!ownedField) {
        return res.status(404).json({
          message: "Không tìm thấy khu vực hoặc không có quyền thêm thiết bị",
        });
      }

      const inside = await fieldModel.isPointInsideField(
        normalizedFieldId,
        req.id,
        geometry
      );
      if (!inside) {
        return res.status(400).json({
          message: "Tọa độ cảm biến nằm ngoài ranh giới khu vực canh tác đã chọn",
        });
      }
    } else {
      ownedField = await fieldModel.findContainingFieldByPoint(req.id, geometry);
      if (!ownedField) {
        return res.status(400).json({
          message: "Tọa độ cảm biến không nằm trong bất kỳ khu vực vườn nào của bạn",
        });
      }
      normalizedFieldId = ownedField.id;
    }

    const allUserDevices = await deviceModel.findAllDevicesWithLatestData(
      req.id
    );
    const { maxDevices } = getQuotaLimits(req.role);
    if (allUserDevices.length >= maxDevices) {
      return res.status(403).json({
        message: `Bạn đã đạt giới hạn tối đa ${maxDevices} thiết bị IoT`,
      });
    }

    const details = {
      type: type || "sensor",
      model: model ? String(model).trim().slice(0, 64) : null,
      firmwareVersion: firmwareVersion
        ? String(firmwareVersion).trim().slice(0, 32)
        : null,
      pumpFlowLpm:
        pumpFlowLpm !== undefined && pumpFlowLpm !== null && pumpFlowLpm !== ""
          ? Number(pumpFlowLpm)
          : null,
      pumpPowerW:
        pumpPowerW !== undefined && pumpPowerW !== null && pumpPowerW !== ""
          ? Number(pumpPowerW)
          : null,
      installDate: installDate || null,
      description: description ? String(description).trim().slice(0, 255) : null,
    };

    const result = await deviceModel.createDevice(
      normalizedFieldId,
      trimmedName,
      threshold,
      status,
      geometry,
      normalizedDeviceCode,
      details
    );

    const createdDevice = {
      id: result.insertId,
      fieldId: normalizedFieldId,
      field_id: normalizedFieldId,
      fieldName: ownedField.name,
      name: trimmedName,
      type: details.type,
      model: details.model,
      firmwareVersion: details.firmwareVersion,
      pumpFlowLpm: details.pumpFlowLpm,
      pumpPowerW: details.pumpPowerW,
      installDate: details.installDate,
      description: details.description,
      isInsideField: true,
      deviceCode: normalizedDeviceCode,
      device_code: normalizedDeviceCode,
      threshold: 30,
      irrigation_mode: "auto",
      status,
      geometry,
      location: geometry,
      latestData: null,
    };

    return res.status(201).json({ device: createdDevice });
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        message: "Mã MQTT (device_code) này đã được gán cho thiết bị khác",
      });
    }
    console.error("Error creating device:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

exports.controlPump = async (req, res) => {
  const deviceId = Number(req.params.deviceId);
  const pump = String(req.body?.pump || "").toLowerCase();
  const rawDuration = req.body?.durationMinutes;
  const durationMinutes =
    rawDuration !== undefined && rawDuration !== null && rawDuration !== ""
      ? Number(rawDuration)
      : 0;

  if (!Number.isInteger(deviceId) || deviceId <= 0) {
    return res.status(400).json({ message: "deviceId không hợp lệ" });
  }

  if (!["on", "off"].includes(pump)) {
    return res.status(400).json({
      message: 'Lệnh máy bơm phải là "on" hoặc "off"',
    });
  }

  if (
    !Number.isFinite(durationMinutes) ||
    durationMinutes < 0 ||
    durationMinutes > 180
  ) {
    return res.status(400).json({
      message: "Thời gian hẹn tắt phải nằm trong khoảng 0 đến 180 phút",
    });
  }

  try {
    const device = await deviceModel.findDeviceByIdAndUserId(deviceId, req.id);

    if (!device) {
      return res.status(404).json({
        message: "Không tìm thấy thiết bị",
      });
    }

    const io = req.app.get("io");
    await publishPumpCommand(device.device_code, pump);

    let activeTimer = null;

    if (pump === "on") {
      await pumpLogModel.recordPumpEvent({
        deviceId: device.id,
        userId: req.id,
        action: "on",
        source: durationMinutes > 0 ? "timer" : "manual",
        note:
          durationMinutes > 0
            ? `Bật thủ công (tự tắt sau ${durationMinutes} phút)`
            : "Bật thủ công từ web",
      });

      if (durationMinutes > 0) {
        activeTimer = scheduleAutoOff({
          io,
          device: { ...device, user_id: req.id },
          durationMinutes,
          source: "timer",
          userId: req.id,
        });
      } else {
        cancelAutoOff(device.id, io, { ...device, user_id: req.id });
      }
    } else {
      cancelAutoOff(device.id, io, { ...device, user_id: req.id });
      await pumpLogModel.recordPumpEvent({
        deviceId: device.id,
        userId: req.id,
        action: "off",
        source: "manual",
        note: "Tắt thủ công từ web",
      });
    }

    return res.status(200).json({
      message:
        pump === "on"
          ? durationMinutes > 0
            ? `Đã bật máy bơm (tự tắt sau ${durationMinutes} phút)`
            : "Đã gửi lệnh bật máy bơm"
          : "Đã gửi lệnh tắt máy bơm",
      pump,
      activeTimer,
    });
  } catch (error) {
    console.error("Control pump error:", error.stack || error);
    return res.status(500).json({
      message: error.message || "Không thể gửi lệnh điều khiển máy bơm",
    });
  }
};

exports.getAllDevice = async (req, res) => {
  try {
    const userId = req.user?.id ?? req.id;
    const { fieldId } = req.query;

    if (!userId) {
      return res.status(401).json({
        message: "Không xác định được người dùng",
      });
    }

    let rows;

    if (fieldId) {
      const normalizedFieldId = Number(fieldId);
      if (!Number.isInteger(normalizedFieldId) || normalizedFieldId <= 0) {
        return res.status(400).json({
          message: "fieldId không hợp lệ",
        });
      }

      rows = await deviceModel.findDevicesWithLatestData(
        normalizedFieldId,
        userId
      );
    } else {
      rows = await deviceModel.findAllDevicesWithLatestData(userId);
    }

    const devices = rows.map(formatDeviceRow);

    return res.status(200).json({
      devices,
      total: devices.length,
    });
  } catch (error) {
    console.error("Get devices error:", error);
    return res.status(500).json({
      message: "Không thể lấy danh sách thiết bị",
    });
  }
};

exports.updateIrrigationMode = async (req, res) => {
  const deviceId = Number(req.params.deviceId);
  const mode = String(req.body?.mode || "").toLowerCase();

  if (!Number.isInteger(deviceId) || deviceId <= 0) {
    return res.status(400).json({ message: "deviceId không hợp lệ" });
  }

  if (!["auto", "manual"].includes(mode)) {
    return res.status(400).json({
      message: "Chế độ phải là auto hoặc manual",
    });
  }

  try {
    const device = await deviceModel.findDeviceByIdAndUserId(deviceId, req.id);

    if (!device) {
      return res.status(404).json({
        message: "Không tìm thấy thiết bị",
      });
    }

    await deviceModel.updateDeviceMode(deviceId, mode);
    await publishModeCommand(device.device_code, mode);

    return res.status(200).json({
      message: "Cập nhật chế độ thành công",
      device: {
        ...device,
        irrigation_mode: mode,
      },
    });
  } catch (error) {
    console.error("Update irrigation mode error:", error);
    return res.status(500).json({
      message: error.message || "Không thể cập nhật chế độ tưới",
    });
  }
};

exports.updateThreshold = async (req, res) => {
  const deviceId = Number(req.params.deviceId);
  const threshold = Number(req.body?.threshold);

  if (!Number.isInteger(deviceId) || deviceId <= 0) {
    return res.status(400).json({ message: "deviceId không hợp lệ" });
  }

  if (
    !Number.isFinite(threshold) ||
    threshold < 0 ||
    threshold > MAX_SOIL_THRESHOLD
  ) {
    return res.status(400).json({
      message: `Threshold phải nằm trong khoảng 0 đến ${MAX_SOIL_THRESHOLD}%`,
    });
  }

  try {
    const device = await deviceModel.findDeviceByIdAndUserId(deviceId, req.id);

    if (!device) {
      return res.status(404).json({
        message: "Không tìm thấy thiết bị",
      });
    }

    await deviceModel.updateDeviceThreshold(deviceId, threshold);
    await publishThresholdCommand(device.device_code, threshold);

    return res.status(200).json({
      message: "Cập nhật threshold thành công",
      device: {
        ...device,
        threshold,
      },
    });
  } catch (error) {
    console.error("Update threshold error:", error);
    return res.status(500).json({
      message: error.message || "Không thể cập nhật threshold",
    });
  }
};

exports.updateDevice = async (req, res) => {
  const deviceId = Number(req.params.deviceId);
  const { name, deviceCode, threshold, status, geometry } = req.body || {};

  if (!Number.isInteger(deviceId) || deviceId <= 0) {
    return res.status(400).json({ message: "deviceId không hợp lệ" });
  }

  if (
    name !== undefined &&
    (String(name).trim().length < 2 || String(name).trim().length > 60)
  ) {
    return res
      .status(400)
      .json({ message: "Tên thiết bị phải từ 2 đến 60 ký tự" });
  }

  if (
    deviceCode !== undefined &&
    String(deviceCode).trim().length > 0 &&
    !isValidDeviceCode(deviceCode)
  ) {
    return res.status(400).json({
      message: "Mã MQTT chỉ được chứa chữ, số, dấu (-) hoặc (_)",
    });
  }

  if (geometry && !isValidGeoJSONGeometry(geometry, "Point")) {
    return res
      .status(400)
      .json({ message: "Tọa độ thiết bị (Point) không hợp lệ" });
  }

  if (
    threshold !== undefined &&
    (!Number.isFinite(Number(threshold)) ||
      Number(threshold) < 0 ||
      Number(threshold) > MAX_SOIL_THRESHOLD)
  ) {
    return res.status(400).json({
      message: `Threshold phải nằm trong khoảng 0 đến ${MAX_SOIL_THRESHOLD}%`,
    });
  }

  try {
    const existing = await deviceModel.findDeviceByIdAndUserId(
      deviceId,
      req.id
    );
    if (!existing) {
      return res.status(404).json({ message: "Không tìm thấy thiết bị" });
    }

    await deviceModel.updateDevice(deviceId, req.id, {
      name: name ? String(name).trim() : null,
      deviceCode:
        deviceCode !== undefined ? String(deviceCode).trim() : undefined,
      threshold: threshold !== undefined ? Number(threshold) : null,
      status: status ?? null,
      geometry: geometry ?? null,
    });

    const updated = await deviceModel.findDeviceByIdAndUserId(deviceId, req.id);

    return res.status(200).json({
      message: "Cập nhật thiết bị thành công",
      device: {
        ...updated,
        deviceCode: updated.device_code,
        fieldId: updated.field_id,
      },
    });
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        message: "Mã MQTT (device_code) này đã được gán cho thiết bị khác",
      });
    }
    console.error("Update device error:", error);
    return res.status(500).json({
      message: "Không thể cập nhật thiết bị",
    });
  }
};

exports.deleteDevice = async (req, res) => {
  const deviceId = Number(req.params.deviceId);

  if (!Number.isInteger(deviceId) || deviceId <= 0) {
    return res.status(400).json({ message: "deviceId không hợp lệ" });
  }

  try {
    const result = await deviceModel.deleteDevice(deviceId, req.id);
    if (result.affectedRows === 0) {
      return res
        .status(404)
        .json({ message: "Không tìm thấy thiết bị hoặc không có quyền xóa" });
    }

    return res.status(200).json({
      message: "Đã xóa thiết bị thành công",
      deviceId,
    });
  } catch (error) {
    console.error("Delete device error:", error);
    return res.status(500).json({
      message: "Không thể xóa thiết bị",
    });
  }
};

exports.getPumpLogs = async (req, res) => {
  const deviceId = Number(req.params.deviceId);
  const limit = Number(req.query.limit || 50);

  if (!Number.isInteger(deviceId) || deviceId <= 0) {
    return res.status(400).json({ message: "deviceId không hợp lệ" });
  }

  try {
    const device = await deviceModel.findDeviceByIdAndUserId(deviceId, req.id);
    if (!device) {
      return res.status(404).json({ message: "Không tìm thấy thiết bị" });
    }

    const result = await pumpLogModel.findPumpLogsByDeviceId(deviceId, limit);
    return res.status(200).json(result);
  } catch (error) {
    console.error("Get pump logs error:", error);
    return res
      .status(500)
      .json({ message: "Không thể tải lịch sử vận hành máy bơm" });
  }
};

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const normalizeDaysOfWeek = (rawDays) => {
  if (!Array.isArray(rawDays)) return null;
  const unique = Array.from(
    new Set(rawDays.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))
  ).sort((a, b) => a - b);
  return unique.length > 0 ? unique : null;
};

exports.getSchedules = async (req, res) => {
  const deviceId = Number(req.params.deviceId);
  if (!Number.isInteger(deviceId) || deviceId <= 0) {
    return res.status(400).json({ message: "deviceId không hợp lệ" });
  }

  try {
    const device = await deviceModel.findDeviceByIdAndUserId(deviceId, req.id);
    if (!device) {
      return res.status(404).json({ message: "Không tìm thấy thiết bị" });
    }

    const schedules = await scheduleModel.findSchedulesByDeviceId(deviceId);
    return res.status(200).json({ schedules });
  } catch (error) {
    console.error("Get schedules error:", error);
    return res.status(500).json({ message: "Không thể tải lịch tưới" });
  }
};

exports.createSchedule = async (req, res) => {
  const deviceId = Number(req.params.deviceId);
  const { name, startTime, durationMinutes, daysOfWeek, isEnabled } =
    req.body || {};

  if (!Number.isInteger(deviceId) || deviceId <= 0) {
    return res.status(400).json({ message: "deviceId không hợp lệ" });
  }

  const trimmedName = String(name || "").trim();
  if (trimmedName.length < 2 || trimmedName.length > 80) {
    return res
      .status(400)
      .json({ message: "Tên lịch tưới phải từ 2 đến 80 ký tự" });
  }

  if (!TIME_REGEX.test(String(startTime || ""))) {
    return res
      .status(400)
      .json({ message: "Giờ bắt đầu phải đúng định dạng HH:mm" });
  }

  const parsedDuration = Number(durationMinutes);
  if (
    !Number.isInteger(parsedDuration) ||
    parsedDuration < 1 ||
    parsedDuration > 180
  ) {
    return res
      .status(400)
      .json({ message: "Thời lượng tưới phải từ 1 đến 180 phút" });
  }

  const normalizedDays = normalizeDaysOfWeek(
    daysOfWeek ?? [1, 2, 3, 4, 5, 6, 7]
  );
  if (!normalizedDays) {
    return res
      .status(400)
      .json({ message: "Vui lòng chọn ít nhất 1 ngày trong tuần" });
  }

  try {
    const device = await deviceModel.findDeviceByIdAndUserId(deviceId, req.id);
    if (!device) {
      return res.status(404).json({ message: "Không tìm thấy thiết bị" });
    }

    const existingSchedules = await scheduleModel.findSchedulesByDeviceId(
      deviceId
    );
    const { maxSchedulesPerDevice } = getQuotaLimits(req.role);
    if (existingSchedules.length >= maxSchedulesPerDevice) {
      return res.status(403).json({
        message: `Mỗi thiết bị chỉ hỗ trợ tối đa ${maxSchedulesPerDevice} lịch tưới`,
      });
    }

    const schedule = await scheduleModel.createSchedule({
      deviceId,
      userId: req.id,
      name: trimmedName,
      startTime: String(startTime),
      durationMinutes: parsedDuration,
      daysOfWeek: normalizedDays,
      isEnabled: isEnabled !== undefined ? Boolean(isEnabled) : true,
    });

    const syncResult = await syncDeviceSchedulesToMqtt(
      device.id,
      device.device_code
    );

    return res.status(201).json({
      message: syncResult.synced
        ? "Đã tạo lịch tưới và đồng bộ xuống thiết bị"
        : "Đã tạo lịch tưới (sẽ tự đồng bộ khi thiết bị online)",
      schedule,
      syncedToDevice: syncResult.synced,
    });
  } catch (error) {
    console.error("Create schedule error:", error);
    return res.status(500).json({ message: "Không thể tạo lịch tưới" });
  }
};

exports.updateSchedule = async (req, res) => {
  const deviceId = Number(req.params.deviceId);
  const scheduleId = Number(req.params.scheduleId);
  const { name, startTime, durationMinutes, daysOfWeek, isEnabled } =
    req.body || {};

  if (
    !Number.isInteger(deviceId) ||
    deviceId <= 0 ||
    !Number.isInteger(scheduleId) ||
    scheduleId <= 0
  ) {
    return res.status(400).json({ message: "Tham số không hợp lệ" });
  }

  const updates = {};

  if (name !== undefined) {
    const trimmedName = String(name).trim();
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      return res
        .status(400)
        .json({ message: "Tên lịch tưới phải từ 2 đến 80 ký tự" });
    }
    updates.name = trimmedName;
  }

  if (startTime !== undefined) {
    if (!TIME_REGEX.test(String(startTime))) {
      return res
        .status(400)
        .json({ message: "Giờ bắt đầu phải đúng định dạng HH:mm" });
    }
    updates.startTime = String(startTime);
  }

  if (durationMinutes !== undefined) {
    const parsedDuration = Number(durationMinutes);
    if (
      !Number.isInteger(parsedDuration) ||
      parsedDuration < 1 ||
      parsedDuration > 180
    ) {
      return res
        .status(400)
        .json({ message: "Thời lượng tưới phải từ 1 đến 180 phút" });
    }
    updates.durationMinutes = parsedDuration;
  }

  if (daysOfWeek !== undefined) {
    const normalizedDays = normalizeDaysOfWeek(daysOfWeek);
    if (!normalizedDays) {
      return res
        .status(400)
        .json({ message: "Vui lòng chọn ít nhất 1 ngày trong tuần" });
    }
    updates.daysOfWeek = normalizedDays;
  }

  if (isEnabled !== undefined) {
    updates.isEnabled = Boolean(isEnabled);
  }

  try {
    const existing = await scheduleModel.findScheduleByIdAndUserId(
      scheduleId,
      req.id
    );
    if (!existing || existing.deviceId !== deviceId) {
      return res.status(404).json({ message: "Không tìm thấy lịch tưới" });
    }

    const updated = await scheduleModel.updateSchedule(scheduleId, updates);
    const device = await deviceModel.findDeviceByIdAndUserId(deviceId, req.id);
    const syncResult = device
      ? await syncDeviceSchedulesToMqtt(device.id, device.device_code)
      : { synced: false };

    return res.status(200).json({
      message: syncResult.synced
        ? "Đã cập nhật lịch tưới và đồng bộ xuống thiết bị"
        : "Đã cập nhật lịch tưới",
      schedule: updated,
      syncedToDevice: syncResult.synced,
    });
  } catch (error) {
    console.error("Update schedule error:", error);
    return res.status(500).json({ message: "Không thể cập nhật lịch tưới" });
  }
};

exports.deleteSchedule = async (req, res) => {
  const deviceId = Number(req.params.deviceId);
  const scheduleId = Number(req.params.scheduleId);

  if (
    !Number.isInteger(deviceId) ||
    deviceId <= 0 ||
    !Number.isInteger(scheduleId) ||
    scheduleId <= 0
  ) {
    return res.status(400).json({ message: "Tham số không hợp lệ" });
  }

  try {
    const existing = await scheduleModel.findScheduleByIdAndUserId(
      scheduleId,
      req.id
    );
    if (!existing || existing.deviceId !== deviceId) {
      return res.status(404).json({ message: "Không tìm thấy lịch tưới" });
    }

    await scheduleModel.deleteSchedule(scheduleId);
    const device = await deviceModel.findDeviceByIdAndUserId(deviceId, req.id);
    const syncResult = device
      ? await syncDeviceSchedulesToMqtt(device.id, device.device_code)
      : { synced: false };

    return res.status(200).json({
      message: syncResult.synced
        ? "Đã xóa lịch tưới và đồng bộ xuống thiết bị"
        : "Đã xóa lịch tưới",
      scheduleId,
      syncedToDevice: syncResult.synced,
    });
  } catch (error) {
    console.error("Delete schedule error:", error);
    return res.status(500).json({ message: "Không thể xóa lịch tưới" });
  }
};

exports.getAllSchedules = async (req, res) => {
  try {
    const schedules = await scheduleModel.findAllSchedulesByUserId(req.id);
    return res.status(200).json({ schedules });
  } catch (error) {
    console.error("Get all schedules error:", error);
    return res.status(500).json({ message: "Không thể tải danh sách lịch tưới" });
  }
};

exports.batchCreateSchedules = async (req, res) => {
  const {
    name,
    startTime,
    durationMinutes,
    daysOfWeek,
    isEnabled = true,
    deviceIds,
    fieldId,
  } = req.body || {};

  const trimmedName = String(name || "").trim();
  if (trimmedName.length < 2 || trimmedName.length > 80) {
    return res
      .status(400)
      .json({ message: "Tên lịch tưới phải từ 2 đến 80 ký tự" });
  }

  if (!TIME_REGEX.test(String(startTime || ""))) {
    return res
      .status(400)
      .json({ message: "Giờ bắt đầu phải có định dạng HH:MM (ví dụ 06:30)" });
  }

  const parsedDuration = Number(durationMinutes);
  if (!Number.isInteger(parsedDuration) || parsedDuration < 1 || parsedDuration > 180) {
    return res
      .status(400)
      .json({ message: "Thời lượng tưới phải là số nguyên từ 1 đến 180 phút" });
  }

  const normalizedDays = normalizeDaysOfWeek(daysOfWeek);
  if (!normalizedDays) {
    return res
      .status(400)
      .json({ message: "Vui lòng chọn ít nhất 1 ngày trong tuần" });
  }

  try {
    const allUserDevices = await deviceModel.findAllDevicesWithLatestData(req.id);
    let targetDevices = [];

    if (Array.isArray(deviceIds) && deviceIds.length > 0) {
      const idSet = new Set(deviceIds.map((id) => Number(id)).filter((n) => Number.isInteger(n) && n > 0));
      targetDevices = allUserDevices.filter((d) => idSet.has(Number(d.id)));
    } else if (Number.isInteger(Number(fieldId)) && Number(fieldId) > 0) {
      targetDevices = allUserDevices.filter((d) => Number(d.field_id) === Number(fieldId));
    }

    if (targetDevices.length === 0) {
      return res
        .status(400)
        .json({ message: "Không tìm thấy thiết bị hợp lệ để áp dụng lịch tưới" });
    }

    const created = [];
    for (const device of targetDevices) {
      const schedule = await scheduleModel.createSchedule({
        deviceId: device.id,
        userId: req.id,
        name: trimmedName,
        startTime: String(startTime),
        durationMinutes: parsedDuration,
        daysOfWeek: normalizedDays,
        isEnabled: Boolean(isEnabled),
      });
      if (schedule) {
        await syncDeviceSchedulesToMqtt(device.id, device.device_code);
        created.push({
          ...schedule,
          deviceName: device.name || device.device_code,
          deviceCode: device.device_code,
          fieldId: device.field_id,
          fieldName: device.field_name,
        });
      }
    }

    return res.status(201).json({
      message: `Đã gán lịch tưới cho ${created.length} thiết bị`,
      schedules: created,
    });
  } catch (error) {
    console.error("Batch create schedules error:", error);
    return res.status(500).json({ message: "Không thể gán lịch tưới hàng loạt" });
  }
};

exports.getReportsOverview = async (req, res) => {
  const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 90);
  const fieldId =
    req.query.fieldId && req.query.fieldId !== "all"
      ? Number(req.query.fieldId)
      : null;

  if (fieldId !== null && (!Number.isInteger(fieldId) || fieldId <= 0)) {
    return res.status(400).json({ message: "fieldId không hợp lệ" });
  }

  try {
    const [pumpReport, environmentTrend] = await Promise.all([
      pumpLogModel.findPumpLogsReportByUserId(req.id, { days, fieldId, limit: 150 }),
      deviceDataModel.findEnvironmentReportByUserId(req.id, { days, fieldId }),
    ]);

    return res.status(200).json({
      days,
      fieldId,
      pump: pumpReport,
      environment: environmentTrend,
    });
  } catch (error) {
    console.error("Get reports overview error:", error);
    return res.status(500).json({ message: "Không thể tải dữ liệu báo cáo" });
  }
};

exports.reconcileDevicesFields = async (req, res) => {
  try {
    const report = await deviceModel.reconcileDevicesFields(req.id);
    return res.status(200).json({
      message:
        report.reassigned.length > 0
          ? `Đã tự động cập nhật vùng vườn cho ${report.reassigned.length} thiết bị`
          : "Đã hoàn tất đối chiếu tọa độ thiết bị với ranh giới khu vực",
      ...report,
    });
  } catch (error) {
    console.error("Reconcile devices fields error:", error);
    return res
      .status(500)
      .json({ message: "Không thể đối chiếu vùng vườn cho thiết bị" });
  }
};
