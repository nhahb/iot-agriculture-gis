const fieldModel = require("../model/field.model");
const { isValidGeoJSONGeometry } = require("../middlewares/validators");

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
