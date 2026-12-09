import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  Cpu,
  Crosshair,
  Layers,
  LoaderCircle,
  MapPin,
  Trash2,
  X,
} from "lucide-react";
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
  batchPlaceMode = false,
  setBatchPlaceMode,
  pendingDevicePoints = [],
  onRemoveBatchPoint,
  onClearBatchPoints,
  onSaveBatch,
  isSubmitting = false,
  onSelectCoordinates,
  onSave,
  onCancel,
}) => {
  const [errors, setErrors] = useState({});
  const [latInput, setLatInput] = useState("");
  const [lngInput, setLngInput] = useState("");
  const [isLocatingGps, setIsLocatingGps] = useState(false);

  // Batch multi-place fields
  const [batchNamePrefix, setBatchNamePrefix] = useState("Cảm biến đất");
  const [batchCodePrefix, setBatchCodePrefix] = useState("");
  const [batchStartIndex, setBatchStartIndex] = useState("1");

  // Đồng bộ 2 ô nhập tọa độ mỗi khi người dùng chấm/kéo điểm trên bản đồ
  useEffect(() => {
    const coords = pendingDevicePoint?.geometry?.coordinates;
    if (Array.isArray(coords) && coords.length >= 2) {
      setLngInput(Number(coords[0]).toFixed(6));
      setLatInput(Number(coords[1]).toFixed(6));
      setErrors((prev) => (prev.location ? { ...prev, location: "" } : prev));
    } else {
      setLngInput("");
      setLatInput("");
    }
  }, [pendingDevicePoint]);

  const applyManualCoordinates = (rawLng, rawLat) => {
    const lng = Number(String(rawLng ?? "").trim().replace(",", "."));
    const lat = Number(String(rawLat ?? "").trim().replace(",", "."));

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      setErrors((prev) => ({
        ...prev,
        location: "Tọa độ không hợp lệ (Vĩ độ: -90..90, Kinh độ: -180..180)",
      }));
      return;
    }

    const ok = onSelectCoordinates?.(lng, lat);
    if (ok) {
      setErrors((prev) => ({ ...prev, location: "" }));
    }
  };

  // Hỗ trợ dán nhanh cặp "lat, lng" (copy từ Google Maps) vào ô Vĩ độ
  const handleLatChange = (value) => {
    if (value.includes(",")) {
      const parts = value.split(",").map((s) => s.trim());
      if (parts.length >= 2 && Number.isFinite(Number(parts[0])) && Number.isFinite(Number(parts[1]))) {
        setLatInput(parts[0]);
        setLngInput(parts[1]);
        applyManualCoordinates(parts[1], parts[0]);
        return;
      }
    }
    setLatInput(value);
  };

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      setErrors((prev) => ({
        ...prev,
        location: "Trình duyệt không hỗ trợ định vị GPS",
      }));
      return;
    }

    setIsLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocatingGps(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLatInput(String(lat));
        setLngInput(String(lng));
        applyManualCoordinates(lng, lat);
      },
      () => {
        setIsLocatingGps(false);
        setErrors((prev) => ({
          ...prev,
          location: "Không thể lấy vị trí GPS từ thiết bị",
        }));
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubmit = (e) => {
    e?.preventDefault();
    if (isSubmitting) return;

    if (batchPlaceMode) {
      const trimmedPrefix = batchNamePrefix.trim();
      if (trimmedPrefix.length < 2 || trimmedPrefix.length > 48) {
        setErrors({ name: "Tiền tố tên phải từ 2 đến 48 ký tự" });
        return;
      }
      if (pendingDevicePoints.length === 0) {
        setErrors({
          location: "Hãy chấm ít nhất 1 vị trí bên trong khu vực trên bản đồ",
        });
        return;
      }
      const startNum = Math.max(1, Number(batchStartIndex) || 1);
      setErrors({});
      onSaveBatch?.({
        namePrefix: trimmedPrefix,
        codePrefix: batchCodePrefix.trim(),
        startIndex: startNum,
        type: deviceType || "sensor",
      });
      return;
    }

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

  const formatSeq = (idx) => {
    const startNum = Math.max(1, Number(batchStartIndex) || 1);
    return String(startNum + idx).padStart(2, "0");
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
        {/* Mode switcher: Single vs Batch Multi-Place */}
        {typeof setBatchPlaceMode === "function" && (
          <div className="grid grid-cols-2 gap-1 rounded-pill border border-rule bg-paper p-0.5">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setErrors({});
                setBatchPlaceMode(false);
              }}
              className={`inline-flex items-center justify-center gap-1 rounded-pill px-2.5 py-1 text-xs font-medium transition-colors ${
                !batchPlaceMode
                  ? "bg-ink text-paper-2"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              <Cpu className="size-3" />
              Thêm 1 thiết bị
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setErrors({});
                setBatchPlaceMode(true);
              }}
              className={`inline-flex items-center justify-center gap-1 rounded-pill px-2.5 py-1 text-xs font-medium transition-colors ${
                batchPlaceMode
                  ? "bg-signal text-signal-ink"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              <Layers className="size-3" />
              Chấm nhiều điểm
            </button>
          </div>
        )}

        {batchPlaceMode ? (
          <>
            {/* Batch prefix settings */}
            <div className="space-y-1.5">
              <label
                htmlFor="batch-name-prefix"
                className="block text-xs font-medium text-ink-2"
              >
                Tiền tố tên thiết bị <span className="text-error">*</span>
              </label>
              <Input
                id="batch-name-prefix"
                value={batchNamePrefix}
                disabled={isSubmitting}
                onChange={(e) => {
                  setBatchNamePrefix(e.target.value);
                  if (errors.name) setErrors((prev) => ({ ...prev, name: "" }));
                }}
                placeholder="VD: Cảm biến khu A"
                className="h-9 rounded-pill border-rule-strong bg-paper text-xs text-ink"
              />
              {errors.name && (
                <p className="flex items-center gap-1 text-xs text-error">
                  <AlertCircle className="size-3" />
                  {errors.name}
                </p>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2 space-y-1">
                <label
                  htmlFor="batch-code-prefix"
                  className="block text-xs font-medium text-ink-2"
                >
                  Tiền tố mã MQTT
                </label>
                <Input
                  id="batch-code-prefix"
                  value={batchCodePrefix}
                  disabled={isSubmitting}
                  onChange={(e) => setBatchCodePrefix(e.target.value)}
                  placeholder="VD: unit (tùy chọn)"
                  className="num h-8 rounded-pill border-rule-strong bg-paper text-xs text-ink"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="batch-start-idx"
                  className="block text-xs font-medium text-ink-2"
                >
                  Bắt đầu
                </label>
                <Input
                  id="batch-start-idx"
                  type="number"
                  min={1}
                  max={999}
                  value={batchStartIndex}
                  disabled={isSubmitting}
                  onChange={(e) => setBatchStartIndex(e.target.value)}
                  className="num h-8 rounded-pill border-rule-strong bg-paper text-xs text-ink"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="device-type-batch"
                className="block text-xs font-medium text-ink-2"
              >
                Loại thiết bị
              </label>
              <select
                id="device-type-batch"
                value={deviceType}
                disabled={isSubmitting}
                onChange={(event) => setDeviceType(event.target.value)}
                className="h-8 w-full rounded-pill border border-rule-strong bg-paper px-3 text-xs text-ink"
              >
                <option value="sensor">Cảm biến và trạm điều khiển</option>
                <option value="pump">Máy bơm</option>
                <option value="valve">Van điện từ</option>
                <option value="gateway">Bộ thu phát</option>
              </select>
            </div>

            {/* Batch placed points list */}
            <div className="space-y-2 rounded-card border border-rule bg-paper p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
                  <MapPin className="size-3.5 text-green" />
                  Đã chấm{" "}
                  <span className="num font-semibold text-ink">
                    {pendingDevicePoints.length}
                  </span>{" "}
                  vị trí
                </p>
                {pendingDevicePoints.length > 0 && onClearBatchPoints && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={onClearBatchPoints}
                    className="text-[11px] font-medium text-error hover:underline"
                  >
                    Xóa tất cả
                  </button>
                )}
              </div>

              {pendingDevicePoints.length === 0 ? (
                <p className="text-xs leading-5 text-warn">
                  Nhấp liên tiếp các điểm bên trong khu vực trên bản đồ để thêm
                  nhanh nhiều thiết bị.
                </p>
              ) : (
                <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                  {pendingDevicePoints.map((pt, idx) => {
                    const seq = formatSeq(idx);
                    const previewName = `${batchNamePrefix.trim() || "Thiết bị"} ${seq}`;
                    const previewCode = batchCodePrefix.trim()
                      ? `${batchCodePrefix.trim()}${seq}`
                      : null;
                    return (
                      <div
                        key={pt.drawId}
                        className="flex items-center justify-between gap-2 rounded-lg border border-rule bg-paper-2 px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">
                            {previewName}
                            {previewCode && (
                              <span className="num ml-1.5 text-[11px] font-normal text-ink-muted">
                                ({previewCode})
                              </span>
                            )}
                          </p>
                          <p className="num text-[11px] text-ink-muted">
                            {Number(pt.geometry.coordinates[1]).toFixed(5)},{" "}
                            {Number(pt.geometry.coordinates[0]).toFixed(5)}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => onRemoveBatchPoint?.(pt.drawId)}
                          className="rounded-pill p-1 text-ink-muted hover:bg-error-soft hover:text-error"
                          title="Xóa điểm này"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {errors.location && (
                <p className="flex items-center gap-1 text-xs text-error">
                  <AlertCircle className="size-3 shrink-0" />
                  {errors.location}
                </p>
              )}
            </div>
          </>
        ) : (
          <>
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

        {/* Location (click on map OR type/paste coordinates) */}
        <div className="space-y-2.5 rounded-card border border-rule bg-paper p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
              <MapPin className="size-3.5 text-green" />
              Tọa độ lắp đặt
            </p>
            <button
              type="button"
              disabled={isSubmitting || isLocatingGps}
              onClick={handleUseCurrentGps}
              title="Lấy tọa độ GPS hiện tại của điện thoại/máy tính"
              className="inline-flex items-center gap-1 rounded-pill border border-rule bg-paper-2 px-2 py-0.5 text-[11px] font-medium text-ink-2 transition-colors hover:bg-paper-3 hover:text-ink disabled:opacity-50"
            >
              {isLocatingGps ? (
                <LoaderCircle className="size-3 animate-spin" />
              ) : (
                <Crosshair className="size-3 text-signal" />
              )}
              GPS
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label
                htmlFor="device-lat"
                className="block text-[11px] text-ink-muted"
              >
                Vĩ độ (Lat)
              </label>
              <Input
                id="device-lat"
                type="text"
                inputMode="decimal"
                value={latInput}
                disabled={isSubmitting}
                onChange={(e) => handleLatChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    applyManualCoordinates(lngInput, latInput);
                  }
                }}
                placeholder="VD: 21.028511"
                className="num h-8 rounded-pill border-rule-strong bg-paper-2 px-2.5 text-xs text-ink"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="device-lng"
                className="block text-[11px] text-ink-muted"
              >
                Kinh độ (Lng)
              </label>
              <Input
                id="device-lng"
                type="text"
                inputMode="decimal"
                value={lngInput}
                disabled={isSubmitting}
                onChange={(e) => setLngInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    applyManualCoordinates(lngInput, latInput);
                  }
                }}
                placeholder="VD: 105.854165"
                className="num h-8 rounded-pill border-rule-strong bg-paper-2 px-2.5 text-xs text-ink"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] leading-4 text-ink-muted">
              {pendingDevicePoint
                ? "Đã ghim trên bản đồ (có thể kéo hoặc nhập lại)."
                : "Chấm trên bản đồ hoặc nhập Lat, Lng rồi bấm Áp dụng."}
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSubmitting || !latInput.trim() || !lngInput.trim()}
              onClick={() => applyManualCoordinates(lngInput, latInput)}
              className="furrow-key h-7 shrink-0 px-2.5 text-[11px] font-medium hover:bg-paper-3"
            >
              Áp dụng
            </Button>
          </div>

          {errors.location && (
            <p className="flex items-center gap-1 text-xs text-error">
              <AlertCircle className="size-3 shrink-0" />
              {errors.location}
            </p>
          )}
        </div>
          </>
        )}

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
            {batchPlaceMode
              ? `Lưu tất cả (${pendingDevicePoints.length})`
              : "Lưu thiết bị"}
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
