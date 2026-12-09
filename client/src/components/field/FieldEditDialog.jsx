import { useEffect, useState } from "react";
import { area as calculateArea } from "@turf/area";
import { toast } from "sonner";
import { AlertCircle, Check, LoaderCircle, Pencil, X } from "lucide-react";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { fieldSchema, validateWithSchema } from "@/lib/validations";

const FieldEditDialog = ({
  drawRef,
  editingFeature,
  setEditingFeature,
  updateField,
  fieldName,
  setFieldName,
  fieldAddress,
  setFieldAddress,
}) => {
  const [cropType, setCropType] = useState("");
  const [soilType, setSoilType] = useState("");
  const [irrigationType, setIrrigationType] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (editingFeature) {
      setCropType(editingFeature.cropType || "");
      setSoilType(editingFeature.soilType || "");
      setIrrigationType(editingFeature.irrigationType || "");
      setNotes(editingFeature.notes || "");
    }
  }, [editingFeature]);

  if (!editingFeature) return null;

  const handleSaveEdit = async (e) => {
    e?.preventDefault();
    if (isSubmitting) return;

    const validation = validateWithSchema(fieldSchema, {
      name: fieldName,
      address: fieldAddress,
    });

    if (!validation.success) {
      setErrors(validation.errors);
      return;
    }

    const feature = drawRef.current?.get(editingFeature.drawFeatureId);
    if (!feature?.geometry) {
      toast.error("Không tìm thấy hình dạng khu vực trên bản đồ");
      return;
    }

    let computedAreaM2 = null;
    try {
      const areaVal = calculateArea({
        type: "Feature",
        geometry: feature.geometry,
        properties: {},
      });
      if (Number.isFinite(areaVal) && areaVal > 0) {
        computedAreaM2 = Number(areaVal.toFixed(2));
      }
    } catch {
      computedAreaM2 = null;
    }

    try {
      setIsSubmitting(true);
      setErrors({});

      const result = await updateField(editingFeature.fieldId, {
        name: validation.data.name,
        geometry: feature.geometry,
        address: validation.data.address || "",
        cropType: cropType.trim() || null,
        soilType: soilType.trim() || null,
        irrigationType: irrigationType || null,
        areaM2: computedAreaM2,
        notes: notes.trim() || null,
      });

      drawRef.current?.delete(editingFeature.drawFeatureId);
      setEditingFeature(null);
      setFieldName("");
      setFieldAddress("");
      if (result?.outsideDeviceCount > 0) {
        toast.warning(
          `Đã cập nhật khu vực (lưu ý: có ${result.outsideDeviceCount} thiết bị nằm ngoài ranh giới mới)`
        );
      } else {
        toast.success("Cập nhật khu vực thành công");
      }
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || "Cập nhật khu vực thất bại");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelEdit = () => {
    if (isSubmitting) return;
    drawRef.current?.delete(editingFeature.drawFeatureId);
    setEditingFeature(null);
    setFieldAddress("");
    setFieldName("");
    setErrors({});
  };

  return (
    <div className="pointer-events-auto absolute left-1/2 top-4 z-50 w-full max-w-lg -translate-x-1/2 px-4">
      <form
        onSubmit={handleSaveEdit}
        className="furrow-entry p-4 text-ink"
      >
        <div className="mb-3 flex items-center gap-2.5 border-b border-rule pb-3">
          <div className="flex size-8 items-center justify-center rounded-pill border border-warn-rule bg-warn-soft text-warn">
            <Pencil className="size-4" />
          </div>
          <div>
            <h3 className="font-display text-sm font-semibold text-ink">
              Chỉnh sửa khu vực canh tác
            </h3>
            <p className="text-xs text-ink-muted">
              Kéo các đỉnh đa giác trên bản đồ hoặc đổi tên và địa chỉ
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="space-y-1">
            <Input
              type="text"
              value={fieldName}
              disabled={isSubmitting}
              onChange={(e) => {
                setFieldName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: "" }));
              }}
              placeholder="Tên khu vực"
              className={`h-9 rounded-pill bg-paper text-xs text-ink placeholder:text-ink-muted ${
                errors.name ? "border-error" : "border-rule-strong"
              }`}
            />
            {errors.name && (
              <p className="flex items-center gap-1 text-xs text-error">
                <AlertCircle className="size-3" />
                {errors.name}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <Input
              type="text"
              value={fieldAddress}
              disabled={isSubmitting}
              onChange={(e) => setFieldAddress(e.target.value)}
              placeholder="Địa chỉ"
              className="h-9 rounded-pill border-rule-strong bg-paper text-xs text-ink placeholder:text-ink-muted"
            />
          </div>
          <div className="space-y-1">
            <Input
              type="text"
              value={cropType}
              disabled={isSubmitting}
              onChange={(e) => setCropType(e.target.value)}
              placeholder="Cây trồng (VD: Cà chua, Lúa)"
              className="h-9 rounded-pill border-rule-strong bg-paper text-xs text-ink placeholder:text-ink-muted"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Input
              type="text"
              value={soilType}
              disabled={isSubmitting}
              onChange={(e) => setSoilType(e.target.value)}
              placeholder="Loại đất"
              className="h-9 rounded-pill border-rule-strong bg-paper text-xs text-ink placeholder:text-ink-muted"
            />
            <select
              value={irrigationType}
              disabled={isSubmitting}
              onChange={(e) => setIrrigationType(e.target.value)}
              className="h-9 rounded-pill border border-rule-strong bg-paper px-2.5 text-xs text-ink"
            >
              <option value="">Kiểu tưới</option>
              <option value="nho_giot">Nhỏ giọt</option>
              <option value="phun_suong">Phun sương</option>
              <option value="phun_mua">Phun mưa</option>
              <option value="tuoi_ranh">Tưới rãnh</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <Input
              type="text"
              value={notes}
              disabled={isSubmitting}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ghi chú canh tác (tùy chọn)"
              className="h-9 rounded-pill border-rule-strong bg-paper text-xs text-ink placeholder:text-ink-muted"
            />
          </div>
        </div>

        <div className="mt-3 flex justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isSubmitting}
            onClick={handleCancelEdit}
            className="furrow-key h-8 px-3 text-xs font-medium hover:bg-paper-3"
          >
            <X className="mr-1 size-3.5" />
            Hủy
          </Button>

          <Button
            type="submit"
            size="sm"
            disabled={isSubmitting}
            className="furrow-key-primary h-8 px-3 text-xs font-medium"
          >
            {isSubmitting ? (
              <LoaderCircle className="mr-1.5 size-3.5 motion-safe:animate-spin" />
            ) : (
              <Check className="mr-1.5 size-3.5" />
            )}
            Lưu thay đổi
          </Button>
        </div>
      </form>
    </div>
  );
};

export default FieldEditDialog;
