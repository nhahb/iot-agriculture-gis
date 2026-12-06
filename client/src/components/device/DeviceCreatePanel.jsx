import { useState } from "react";
import { AlertCircle, Check, Cpu, LoaderCircle, MapPin, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { deviceCreateSchema, validateWithSchema } from "@/lib/validations";

const DeviceCreatePanel = ({
  deviceName,
  setDeviceName,
  deviceCode,
  setDeviceCode,
  deviceType,
  setDeviceType,
  pendingDevicePoint,
  isSubmitting = false,
  onSave,
  onCancel,
}) => {
  const [errors, setErrors] = useState({});

  const handleSubmit = (e) => {
    e?.preventDefault();
    if (isSubmitting) return;

    const validation = validateWithSchema(deviceCreateSchema, {
      name: deviceName,
      deviceCode: deviceCode || "",
      type: deviceType || "sensor",
    });

    if (!validation.success) {
      setErrors(validation.errors);
      return;
    }

    if (!pendingDevicePoint) {
      setErrors({
        location: "Vui lòng chấm chọn 1 vị trí nằm trong khu vực trên bản đồ",
      });
      return;
    }

    setErrors({});
    onSave?.();
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="furrow-entry w-full overflow-hidden text-ink"
    >
      <header className="flex items-center gap-2.5 bg-ink px-4 py-3 text-paper-2">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-pill bg-signal text-signal-ink">
          <Cpu className="size-4" />
        </div>
        <div>
          <h3 className="font-display text-sm font-semibold text-paper-2">
            Thêm thiết bị mới
          </h3>
          <p className="mt-0.5 text-xs text-paper-3 opacity-85">
            Đặt thiết bị bên trong khu vực đang chọn
          </p>
        </div>
      </header>

      <div className="space-y-3.5 p-4">
        {/* Device name */}
        <div className="space-y-1.5">
          <label
            htmlFor="device-name"
            className="block text-xs font-medium text-ink-2"
          >
            Tên thiết bị <span className="text-error">*</span>
          </label>
          <Input
            id="device-name"
            value={deviceName}
            disabled={isSubmitting}
            onChange={(event) => {
              setDeviceName(event.target.value);
              if (errors.name) setErrors((prev) => ({ ...prev, name: "" }));
            }}
            placeholder="Ví dụ: Cảm biến đất 01"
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

        {/* Device code (MQTT unit code) */}
        {typeof setDeviceCode === "function" && (
          <div className="space-y-1.5">
            <label
              htmlFor="device-code"
              className="block text-xs font-medium text-ink-2"
            >
              Mã kết nối MQTT (device_code)
            </label>
            <Input
              id="device-code"
              value={deviceCode || ""}
              disabled={isSubmitting}
              onChange={(event) => {
                setDeviceCode(event.target.value);
                if (errors.deviceCode)
                  setErrors((prev) => ({ ...prev, deviceCode: "" }));
              }}
              placeholder="Ví dụ: unit01 (tùy chọn)"
              className={`num h-9 rounded-pill bg-paper text-xs text-ink placeholder:text-ink-muted ${
                errors.deviceCode ? "border-error" : "border-rule-strong"
              }`}
            />
            {errors.deviceCode && (
              <p className="flex items-center gap-1 text-xs text-error">
                <AlertCircle className="size-3" />
                {errors.deviceCode}
              </p>
            )}
          </div>
        )}

        {/* Device type */}
        <div className="space-y-1.5">
          <label
            htmlFor="device-type"
            className="block text-xs font-medium text-ink-2"
          >
            Loại thiết bị
          </label>
          <select
            id="device-type"
            value={deviceType}
            disabled={isSubmitting}
            onChange={(event) => setDeviceType(event.target.value)}
            className="h-9 w-full rounded-pill border border-rule-strong bg-paper px-3 text-xs text-ink transition-colors focus:border-ink"
          >
            <option value="sensor">Cảm biến và trạm điều khiển</option>
            <option value="pump">Máy bơm</option>
            <option value="valve">Van điện từ</option>
            <option value="gateway">Bộ thu phát</option>
          </select>
        </div>

        {/* Location */}
        <div className="rounded-pill border border-rule bg-paper p-3">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-ink-2">
            <MapPin className="size-3.5 text-green" />
            Tọa độ lắp đặt
          </p>

          {pendingDevicePoint ? (
            <div className="space-y-1 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="text-ink-muted">Kinh độ (Lng)</span>
                <span className="num truncate font-medium text-ink">
                  {Number(pendingDevicePoint.geometry.coordinates[0]).toFixed(6)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-ink-muted">Vĩ độ (Lat)</span>
                <span className="num truncate font-medium text-ink">
                  {Number(pendingDevicePoint.geometry.coordinates[1]).toFixed(6)}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs leading-5 text-warn">
              Nhấp chuột vào một điểm bên trong khu vực trên bản đồ.
            </p>
          )}

          {errors.location && (
            <p className="mt-1.5 flex items-center gap-1 text-xs text-error">
              <AlertCircle className="size-3" />
              {errors.location}
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="flex gap-2 pt-1">
          <Button
            type="submit"
            disabled={isSubmitting}
            className="furrow-key-primary h-9 flex-1 text-xs font-medium"
          >
            {isSubmitting ? (
              <LoaderCircle className="mr-1.5 size-3.5 motion-safe:animate-spin" />
            ) : (
              <Check className="mr-1.5 size-3.5" />
            )}
            Lưu thiết bị
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={onCancel}
            className="furrow-key h-9 px-3 text-xs font-medium hover:bg-paper-3"
          >
            <X className="mr-1 size-3.5" />
            Hủy
          </Button>
        </div>
      </div>
    </form>
  );
};

export default DeviceCreatePanel;
