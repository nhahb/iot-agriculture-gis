import { useState } from "react";
import { area as calculateArea } from "@turf/area";
import { toast } from "sonner";
import { AlertCircle, Check, LoaderCircle, MapPinned, X } from "lucide-react";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { fieldSchema, validateWithSchema } from "@/lib/validations";

const CROP_PRESETS = [
  { label: "Rau ăn lá", crop: "Rau ăn lá", soil: "Đất thịt nhẹ", irrigation: "phun_suong", hint: "Gợi ý ngưỡng ~45%" },
  { label: "Cà chua", crop: "Cà chua", soil: "Đất phù sa", irrigation: "nho_giot", hint: "Gợi ý ngưỡng ~35%" },
  { label: "Dưa lưới", crop: "Dưa lưới", soil: "Giá thể / Đất cát pha", irrigation: "nho_giot", hint: "Gợi ý ngưỡng ~40%" },
  { label: "Cà phê", crop: "Cà phê", soil: "Đất đỏ bazan", irrigation: "phun_mua", hint: "Gợi ý ngưỡng ~30%" },
  { label: "Lúa", crop: "Lúa", soil: "Đất phù sa", irrigation: "tuoi_ranh", hint: "Gợi ý ngưỡng ~60%" },
];

const FieldCreateDialog = ({
  pendingFeature,
  setPendingFeature,
  createField,
  drawRef,
  fieldName,
  setFieldName,
  fieldAddress,
  setFieldAddress,
}) => {
  const [cropType, setCropType] = useState("");
  const [soilType, setSoilType] = useState("");
  const [irrigationType, setIrrigationType] = useState("");
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!pendingFeature) return null;

  const handleSaveField = async (e) => {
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

    let computedAreaM2 = null;
    try {
      const areaVal = calculateArea({
        type: "Feature",
        geometry: pendingFeature.geometry,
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

      await createField({
        name: validation.data.name,
        geometry: pendingFeature.geometry,
        address: validation.data.address || "",
        cropType: cropType.trim() || null,
        soilType: soilType.trim() || null,
        irrigationType: irrigationType || null,
        areaM2: computedAreaM2,
      });

      setFieldName("");
      setFieldAddress("");
      setCropType("");
      setSoilType("");
      setIrrigationType("");
      drawRef.current?.delete(pendingFeature.id);
      setPendingFeature(null);
      toast.success("Tạo khu vực canh tác thành công");
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || "Tạo khu vực thất bại");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelField = () => {
    if (isSubmitting) return;
    setFieldName("");
    setFieldAddress("");
    setCropType("");
    setSoilType("");
    setIrrigationType("");
    setErrors({});
    drawRef.current?.delete(pendingFeature.id);
    setPendingFeature(null);
  };

  return (
    <div className="pointer-events-auto absolute left-1/2 top-4 z-50 w-full max-w-lg -translate-x-1/2 px-4">
      <form
        onSubmit={handleSaveField}
        className="furrow-entry p-4 text-ink"
      >
        <div className="mb-3 flex items-center gap-2.5 border-b border-rule pb-3">
          <div className="flex size-8 items-center justify-center rounded-pill bg-signal text-signal-ink">
            <MapPinned className="size-4" />
          </div>
          <div>
            <h3 className="font-display text-sm font-semibold text-ink">
              Lưu khu vực canh tác mới
            </h3>
            <p className="text-xs text-ink-muted">
              Nhập tên và địa chỉ cho vùng đa giác vừa vẽ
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
              placeholder="Tên khu vực (bắt buộc)"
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
              onChange={(e) => {
                setFieldAddress(e.target.value);
                if (errors.address)
                  setErrors((prev) => ({ ...prev, address: "" }));
              }}
              placeholder="Địa chỉ hoặc mô tả vị trí"
              className="h-9 rounded-pill border-rule-strong bg-paper text-xs text-ink placeholder:text-ink-muted"
            />
          </div>
          <div className="sm:col-span-2">
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-1 text-[11px] text-ink-muted">
                Mẫu cây trồng:
              </span>
              {CROP_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setCropType(preset.crop);
                    setSoilType(preset.soil);
                    setIrrigationType(preset.irrigation);
                    toast.info(`${preset.label}: ${preset.hint}`);
                  }}
                  className="rounded-pill border border-rule bg-paper-2 px-2 py-0.5 text-[11px] font-medium text-ink-2 transition-colors hover:border-green-rule hover:bg-green-soft hover:text-green"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <Input
              type="text"
              value={cropType}
              disabled={isSubmitting}
              onChange={(e) => setCropType(e.target.value)}
              placeholder="Cây trồng (VD: Cà chua, Rau ăn lá)"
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
        </div>

        <div className="mt-3 flex justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isSubmitting}
            onClick={handleCancelField}
            className="furrow-key h-8 px-3 text-xs font-medium hover:bg-paper-3"
          >
            <X className="mr-1 size-3.5" />
            Hủy vùng vẽ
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
            Lưu khu vực
          </Button>
        </div>
      </form>
    </div>
  );
};

export default FieldCreateDialog;
