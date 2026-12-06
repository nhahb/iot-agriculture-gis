import { useEffect, useState } from "react";
import {
  Check,
  Clock3,
  Cpu,
  Droplets,
  Gauge,
  LoaderCircle,
  Pencil,
  Power,
  Sprout,
  Thermometer,
  X,
} from "lucide-react";

import {
  convertSoilAdcToPercent,
  MAX_SOIL_THRESHOLD,
} from "@/config/constants";

const normalizeStatus = (status) => {
  const value = String(status || "offline").toLowerCase();
  if (value === "active") return "online";
  if (value === "inactive") return "offline";
  return value;
};

const normalizeMode = (mode) =>
  String(mode || "manual").toLowerCase() === "auto" ? "auto" : "manual";

const normalizePumpStatus = (status) => {
  if (status === true || status === 1) return true;
  const value = String(status ?? "").toLowerCase();
  return value === "1" || value === "on" || value === "true";
};

const formatRecordedAt = (recordedAt) => {
  if (!recordedAt) return "Chưa có dữ liệu";
  const date = new Date(recordedAt);
  if (Number.isNaN(date.getTime())) return "Không xác định";

  return date.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

const Metric = ({ icon: Icon, iconColor = "text-ink-muted", label, value, unit }) => (
  <div className="flex min-w-0 items-center gap-1.5">
    <Icon className={`size-3.5 shrink-0 ${iconColor}`} />
    <div className="min-w-0 leading-tight">
      <p className="truncate text-xs text-ink-muted">{label}</p>
      <p className="num mt-0.5 truncate text-xs font-medium text-ink">
        {value !== null && value !== undefined ? `${value}${unit}` : "--"}
      </p>
    </div>
  </div>
);

const DeviceDataCard = ({
  device,
  onTogglePump,
  onChangeMode,
  onUpdateThreshold,
  isPumpUpdating = false,
  isModeUpdating = false,
  isThresholdUpdating = false,
}) => {
  const latestData = device?.latestData || {};
  const normalizedStatus = normalizeStatus(device?.status);
  const isOnline = normalizedStatus === "online";

  const soilAdc = latestData.soilAdc ?? latestData.soil_adc;
  const rawSoilMoisture = latestData.soilMoisture ?? latestData.soil_moisture;
  const soilPercentage =
    rawSoilMoisture !== null &&
    rawSoilMoisture !== undefined &&
    rawSoilMoisture !== "" &&
    Number.isFinite(Number(rawSoilMoisture))
      ? Math.round(Math.min(100, Math.max(0, Number(rawSoilMoisture))))
      : convertSoilAdcToPercent(soilAdc);

  const pumpStatus =
    latestData.pumpStatus ??
    latestData.pump_status ??
    device?.pumpStatus ??
    device?.pump_status ??
    false;

  const isPumpOn = normalizePumpStatus(pumpStatus);

  const modeFromDevice = normalizeMode(
    latestData.irrigationMode ??
      latestData.irrigation_mode ??
      device?.irrigationMode ??
      device?.irrigation_mode
  );

  const thresholdFromDevice = Number(
    latestData.threshold ?? device?.threshold ?? 30
  );

  const safeThreshold = Number.isFinite(thresholdFromDevice)
    ? Math.min(MAX_SOIL_THRESHOLD, Math.max(0, thresholdFromDevice))
    : 30;

  const [mode, setMode] = useState(modeFromDevice);
  const [threshold, setThreshold] = useState(safeThreshold);
  const [thresholdInput, setThresholdInput] = useState(String(safeThreshold));
  const [isEditingThreshold, setIsEditingThreshold] = useState(false);
  const [thresholdError, setThresholdError] = useState("");

  useEffect(() => {
    setMode(modeFromDevice);
  }, [modeFromDevice]);

  useEffect(() => {
    setThreshold(safeThreshold);
    setThresholdInput(String(safeThreshold));
  }, [safeThreshold]);

  const canTogglePump =
    isOnline &&
    mode === "manual" &&
    !isPumpUpdating &&
    typeof onTogglePump === "function";

  const handleTogglePump = async () => {
    if (!canTogglePump) return;
    await onTogglePump(device, !isPumpOn);
  };

  const handleChangeMode = async () => {
    if (isModeUpdating || typeof onChangeMode !== "function") {
      return;
    }
    const nextMode = mode === "auto" ? "manual" : "auto";
    await onChangeMode(device, nextMode);
    setMode(nextMode);
  };

  const openThresholdEditor = () => {
    setThresholdInput(String(threshold));
    setThresholdError("");
    setIsEditingThreshold(true);
  };

  const closeThresholdEditor = () => {
    if (isThresholdUpdating) return;
    setThresholdInput(String(threshold));
    setThresholdError("");
    setIsEditingThreshold(false);
  };

  const handleSaveThreshold = async () => {
    const nextThreshold = Number(thresholdInput);

    if (
      !Number.isFinite(nextThreshold) ||
      nextThreshold < 0 ||
      nextThreshold > MAX_SOIL_THRESHOLD
    ) {
      setThresholdError(`Ngưỡng phải từ 0 đến ${MAX_SOIL_THRESHOLD}%`);
      return;
    }

    if (typeof onUpdateThreshold !== "function") {
      setThresholdError("Chưa cấu hình hàm cập nhật");
      return;
    }

    setThresholdError("");
    await onUpdateThreshold(device, nextThreshold);

    setThreshold(nextThreshold);
    setThresholdInput(String(nextThreshold));
    setIsEditingThreshold(false);
  };

  const pumpHint = !isOnline
    ? "Thiết bị đang ngoại tuyến"
    : mode === "auto"
      ? "Chuyển sang thủ công để điều khiển"
      : isPumpOn
        ? "Nhấn để tắt bơm"
        : "Nhấn để bật bơm";

  return (
    <article className="furrow-sheet p-3 text-ink">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-pill bg-paper-3 text-ink">
            <Cpu className="size-3.5" />
          </div>

          <div className="min-w-0">
            <h3 className="truncate font-display text-xs font-semibold text-ink">
              {device?.name || "Thiết bị chưa đặt tên"}
            </h3>
            <p className="num truncate text-xs text-ink-muted">
              {device?.device_code ||
                device?.deviceCode ||
                `Device #${device?.id}`}
            </p>
          </div>
        </div>

        <span
          role="status"
          className={`shrink-0 rounded-pill border px-2 py-0.5 text-xs font-medium ${
            isOnline
              ? "border-green-rule bg-green-soft text-green"
              : "border-rule bg-paper-3 text-ink-muted"
          }`}
        >
          {isOnline ? "Online" : "Offline"}
        </span>
      </div>

      {/* Sensor metrics */}
      <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-pill border border-rule bg-paper px-2.5 py-2">
        <Metric
          icon={Thermometer}
          iconColor="text-error"
          label="Nhiệt độ"
          value={latestData.temperature ?? latestData.temp}
          unit="°C"
        />
        <Metric
          icon={Droplets}
          iconColor="text-water"
          label="Độ ẩm KK"
          value={latestData.humidity}
          unit="%"
        />
        <Metric
          icon={Sprout}
          iconColor="text-green"
          label="Độ ẩm đất"
          value={soilPercentage}
          unit="%"
        />
      </div>

      {/* Controls */}
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <button
          type="button"
          title={pumpHint}
          aria-label={pumpHint}
          aria-pressed={isPumpOn}
          disabled={!canTogglePump}
          onClick={handleTogglePump}
          className={`flex h-11 min-w-0 items-center gap-1.5 rounded-pill border px-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
            isPumpOn
              ? "border-green-rule bg-green-soft text-green"
              : "border-rule-strong bg-paper hover:bg-paper-3"
          }`}
        >
          {isPumpUpdating ? (
            <LoaderCircle className="size-3.5 shrink-0 text-green motion-safe:animate-spin" />
          ) : (
            <Power
              className={`size-3.5 shrink-0 ${
                isPumpOn ? "text-green" : "text-ink-muted"
              }`}
            />
          )}

          <div className="min-w-0 leading-tight">
            <p className="truncate text-xs text-ink-muted">Bơm</p>
            <p
              className={`mt-0.5 truncate text-xs font-medium ${
                isPumpOn ? "text-green" : "text-ink"
              }`}
            >
              {isPumpUpdating ? "Gửi…" : isPumpOn ? "Bật" : "Tắt"}
            </p>
          </div>
        </button>

        <button
          type="button"
          title="Nhấn để đổi chế độ tự động hoặc thủ công"
          aria-label="Đổi chế độ tưới"
          disabled={isModeUpdating}
          onClick={handleChangeMode}
          className={`flex h-11 min-w-0 items-center gap-1.5 rounded-pill border px-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
            mode === "auto"
              ? "border-water-rule bg-water-soft"
              : "border-warn-rule bg-warn-soft"
          }`}
        >
          {isModeUpdating ? (
            <LoaderCircle className="size-3.5 shrink-0 motion-safe:animate-spin" />
          ) : (
            <Power className="size-3.5 shrink-0 text-ink-muted" />
          )}

          <div className="min-w-0 leading-tight">
            <p className="truncate text-xs text-ink-muted">Chế độ</p>
            <p
              className={`mt-0.5 truncate text-xs font-medium ${
                mode === "auto" ? "text-water" : "text-warn"
              }`}
            >
              {isModeUpdating
                ? "Đổi…"
                : mode === "auto"
                  ? "Tự động"
                  : "Thủ công"}
            </p>
          </div>
        </button>

        <button
          type="button"
          title="Nhấn để chỉnh ngưỡng tưới"
          aria-label="Chỉnh ngưỡng tưới"
          onClick={openThresholdEditor}
          className="flex h-11 min-w-0 items-center gap-1.5 rounded-pill border border-rule-strong bg-paper px-2 text-left transition-colors hover:bg-paper-3"
        >
          <Gauge className="size-3.5 shrink-0 text-ink-muted" />

          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-xs text-ink-muted">Ngưỡng</p>
            <p className="num mt-0.5 truncate text-xs font-medium text-ink">
              {threshold}%
            </p>
          </div>

          <Pencil className="size-3 shrink-0 text-ink-muted" />
        </button>
      </div>

      {/* Inline threshold editor */}
      {isEditingThreshold && (
        <div className="mt-2 rounded-pill border border-rule-strong bg-paper p-2">
          <div className="flex items-center gap-1.5">
            <div className="relative min-w-0 flex-1">
              <input
                type="number"
                min="0"
                max={MAX_SOIL_THRESHOLD}
                step="1"
                autoFocus
                value={thresholdInput}
                disabled={isThresholdUpdating}
                onChange={(event) => {
                  setThresholdInput(event.target.value);
                  setThresholdError("");
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    handleSaveThreshold();
                  }
                  if (event.key === "Escape") {
                    closeThresholdEditor();
                  }
                }}
                className={`num h-8 w-full rounded-pill border bg-paper-2 px-2.5 pr-7 text-xs text-ink ${
                  thresholdError
                    ? "border-error"
                    : "border-rule-strong focus:border-ink"
                }`}
              />
              <span className="num pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-ink-muted">
                %
              </span>
            </div>

            <button
              type="button"
              title="Lưu ngưỡng"
              disabled={isThresholdUpdating}
              onClick={handleSaveThreshold}
              className="furrow-key-primary flex size-8 shrink-0 items-center justify-center disabled:opacity-50"
            >
              {isThresholdUpdating ? (
                <LoaderCircle className="size-3.5 motion-safe:animate-spin" />
              ) : (
                <Check className="size-3.5" />
              )}
            </button>

            <button
              type="button"
              title="Hủy"
              disabled={isThresholdUpdating}
              onClick={closeThresholdEditor}
              className="furrow-key flex size-8 shrink-0 items-center justify-center text-ink-muted hover:bg-paper-3 disabled:opacity-50"
            >
              <X className="size-3.5" />
            </button>
          </div>

          {thresholdError && (
            <p className="mt-1 text-xs text-error">{thresholdError}</p>
          )}
        </div>
      )}

      <div className="mt-2 flex items-center gap-1.5 border-t border-rule pt-2 text-xs text-ink-muted">
        <Clock3 className="size-3 shrink-0" />
        <span className="num truncate">
          {formatRecordedAt(
            latestData.created_at ??
              latestData.recordedAt ??
              latestData.recorded_at
          )}
        </span>
      </div>
    </article>
  );
};

export default DeviceDataCard;
