const fieldModel = require("../model/field.model");
const deviceModel = require("../model/device.model");
const deviceDataModel = require("../model/deviceData.model");
const pumpLogModel = require("../model/pumpLog.model");
const {
  MAX_SOIL_THRESHOLD,
  publishPumpCommand,
  publishModeCommand,
  publishThresholdCommand,
} = require("../mqtt/mqttClient");
const {
  scheduleAutoOff,
  cancelAutoOff,
} = require("../services/irrigationControl.service");
const { isValidGeoJSONGeometry } = require("../middlewares/validators");
const { getQuotaLimits } = require("../config/env");

exports.fields = async (req, res) => {
  try {
    const result = await fieldModel.getFieldsByUserId(req.id);
    return res.json({ fields: result });
  } catch (error) {
    console.error("Error fetching fields:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

exports.createField = async (req, res) => {
  const { name, geometry, address } = req.body || {};
  const trimmedName = typeof name === "string" ? name.trim() : "";

  if (trimmedName.length < 2 || trimmedName.length > 80) {
    return res
      .status(400)
      .json({ message: "Tên khu vực phải từ 2 đến 80 ký tự" });
  }

  if (!isValidGeoJSONGeometry(geometry, "Polygon")) {
    return res
      .status(400)
      .json({ message: "Dữ liệu hình học (Polygon) không hợp lệ" });
  }

  try {
    const existingFields = await fieldModel.getFieldsByUserId(req.id);
    const { maxFields } = getQuotaLimits(req.role);
    if (existingFields.length >= maxFields) {
      return res.status(403).json({
        message: `Bạn đã đạt giới hạn tối đa ${maxFields} khu vực canh tác`,
      });
    }

    const result = await fieldModel.createField(
      req.id,
      trimmedName,
      geometry,
      address ? String(address).trim() : null
    );
    return res.status(201).json({
      field: {
        id: result.insertId,
        name: trimmedName,
        geometry,
        address: address ? String(address).trim() : null,
      },
    });
  } catch (error) {
    console.error("Error creating field:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

exports.deleteField = async (req, res) => {
  const fieldId = Number(req.params.id);
  if (!Number.isInteger(fieldId) || fieldId <= 0) {
    return res.status(400).json({ message: "fieldId không hợp lệ" });
  }

  try {
    const result = await fieldModel.deleteField(fieldId, req.id);
    if (result.affectedRows === 0) {
      return res
        .status(404)
        .json({ message: "Không tìm thấy khu vực hoặc không có quyền xóa" });
    }
    return res.json({ message: "Field deleted successfully" });
  } catch (error) {
    console.error("Error deleting field:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

exports.updateField = async (req, res) => {
  const fieldId = Number(req.params.id);
  const { name, geometry, address } = req.body || {};
  const trimmedName = typeof name === "string" ? name.trim() : "";

  if (!Number.isInteger(fieldId) || fieldId <= 0) {
    return res.status(400).json({ message: "fieldId không hợp lệ" });
  }

  if (trimmedName.length < 2 || trimmedName.length > 80) {
    return res
      .status(400)
      .json({ message: "Tên khu vực phải từ 2 đến 80 ký tự" });
  }

  if (!isValidGeoJSONGeometry(geometry, "Polygon")) {
    return res
      .status(400)
      .json({ message: "Dữ liệu hình học (Polygon) không hợp lệ" });
  }

  try {
    const result = await fieldModel.updateField(
      fieldId,
      req.id,
      trimmedName,
      geometry,
      address ? String(address).trim() : null
    );

    if (result.affectedRows === 0) {
      return res
        .status(404)
        .json({ message: "Không tìm thấy khu vực hoặc không có quyền sửa" });
    }

    return res.json({
      field: {
        id: fieldId,
        name: trimmedName,
        geometry,
        address: address ? String(address).trim() : null,
      },
    });
  } catch (error) {
    console.error("Error updating field:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

exports.batchControlField = async (req, res) => {
  const fieldId = Number(req.params.id);
  const { action, durationMinutes, threshold } = req.body || {};

  if (!Number.isInteger(fieldId) || fieldId <= 0) {
    return res.status(400).json({ message: "fieldId không hợp lệ" });
  }

  const allowedActions = [
    "pump_on",
    "pump_off",
    "mode_auto",
    "mode_manual",
    "set_threshold",
  ];
  if (!allowedActions.includes(action)) {
    return res.status(400).json({
      message: "Hành động không hợp lệ (pump_on, pump_off, mode_auto, mode_manual, set_threshold)",
    });
  }

  let parsedDuration = null;
  if (action === "pump_on" && durationMinutes !== undefined && durationMinutes !== null && durationMinutes !== "") {
    parsedDuration = Number(durationMinutes);
    if (!Number.isInteger(parsedDuration) || parsedDuration < 1 || parsedDuration > 180) {
      return res
        .status(400)
        .json({ message: "Thời lượng hẹn giờ phải từ 1 đến 180 phút" });
    }
  }

  let parsedThreshold = null;
  if (action === "set_threshold") {
    parsedThreshold = Number(threshold);
    if (
      !Number.isFinite(parsedThreshold) ||
      parsedThreshold < 0 ||
      parsedThreshold > MAX_SOIL_THRESHOLD
    ) {
      return res.status(400).json({
        message: `Ngưỡng độ ẩm đất phải từ 0 đến ${MAX_SOIL_THRESHOLD}%`,
      });
    }
  }

  try {
    const allUserDevices = await deviceModel.findAllDevicesWithLatestData(req.id);
    const fieldDevices = allUserDevices.filter(
      (d) => Number(d.field_id) === fieldId
    );

    if (fieldDevices.length === 0) {
      return res.status(404).json({
        message: "Khu vực này chưa có thiết bị nào để điều khiển",
      });
    }

    const io = req.app.get("io");
    const succeeded = [];
    const failed = [];

    for (const device of fieldDevices) {
      if (!device.device_code) {
        failed.push({
          deviceId: device.id,
          name: device.name,
          reason: "Thiếu mã thiết bị MQTT",
        });
        continue;
      }

      try {
        if (action === "pump_on" || action === "pump_off") {
          const pumpState = action === "pump_on" ? "on" : "off";
          if (device.irrigation_mode !== "manual") {
            await deviceModel.updateDeviceMode(device.id, "manual");
            await publishModeCommand(device.device_code, "manual");
          }
          await publishPumpCommand(device.device_code, pumpState);

          if (pumpState === "on") {
            await pumpLogModel.recordPumpEvent({
              deviceId: device.id,
              userId: req.id,
              action: "on",
              source: "manual",
              note: parsedDuration
                ? `Điều khiển theo khu vực (${parsedDuration} phút)`
                : "Điều khiển bật hàng loạt theo khu vực",
            });
            if (parsedDuration) {
              scheduleAutoOff({
                io,
                device: { ...device, user_id: req.id },
                durationMinutes: parsedDuration,
                source: "timer",
                userId: req.id,
              });
            }
          } else {
            cancelAutoOff(device.id, io, { ...device, user_id: req.id });
            await pumpLogModel.recordPumpEvent({
              deviceId: device.id,
              userId: req.id,
              action: "off",
              source: "manual",
              note: "Điều khiển tắt hàng loạt theo khu vực",
            });
          }
        } else if (action === "mode_auto" || action === "mode_manual") {
          const nextMode = action === "mode_auto" ? "auto" : "manual";
          await deviceModel.updateDeviceMode(device.id, nextMode);
          await publishModeCommand(device.device_code, nextMode);
        } else if (action === "set_threshold") {
          await deviceModel.updateDeviceThreshold(device.id, parsedThreshold);
          await publishThresholdCommand(device.device_code, parsedThreshold);
        }

        succeeded.push({
          deviceId: device.id,
          deviceCode: device.device_code,
          name: device.name,
        });
      } catch (err) {
        failed.push({
          deviceId: device.id,
          name: device.name,
          reason: err.message || "Lỗi gửi lệnh MQTT",
        });
      }
    }

    return res.status(200).json({
      message: `Đã gửi lệnh tới ${succeeded.length}/${fieldDevices.length} thiết bị`,
      total: fieldDevices.length,
      succeeded,
      failed,
    });
  } catch (error) {
    console.error("Batch control field error:", error);
    return res
      .status(500)
      .json({ message: "Không thể điều khiển hàng loạt khu vực" });
  }
};

exports.getFieldHeatmapTimeline = async (req, res) => {
  const fieldId = Number(req.params.id);
  const hours = Math.min(Math.max(Number(req.query.hours) || 24, 1), 72);

  if (!Number.isInteger(fieldId) || fieldId <= 0) {
    return res.status(400).json({ message: "fieldId không hợp lệ" });
  }

  try {
    const frames = await deviceDataModel.findFieldHeatmapTimeline({
      fieldId,
      userId: req.id,
      hours,
    });

    return res.status(200).json({
      fieldId,
      hours,
      frames,
    });
  } catch (error) {
    console.error("Get field heatmap timeline error:", error);
    return res
      .status(500)
      .json({ message: "Không thể tải dữ liệu phát lại bản đồ nhiệt 24h" });
  }
};
