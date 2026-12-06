import { useState } from "react";
import { Activity, ChevronDown, ChevronUp, X } from "lucide-react";
import { toast } from "sonner";
import { MAX_SOIL_THRESHOLD } from "@/config/constants";

import DeviceDataCard from "./DeviceDataCard";

const DeviceDataPanel = ({
  field,
  devices = [],
  onClose,
  controlPump,
  controlThreshold,
  controlMode,
}) => {
  const [updatingPumpDeviceId, setUpdatingPumpDeviceId] = useState(null);
  const [updatingThresholdDeviceId, setUpdatingThresholdDeviceId] =
    useState(null);
  const [updatingModeDeviceId, setUpdatingModeDeviceId] = useState(null);
  const [isCollapsed, setIsCollapsed] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 768
  );

  if (!field) return null;

  const fieldName = field.properties?.name || field.name || "Khu vực đang chọn";

  const handleTogglePump = async (selectedDevice, nextPumpState) => {
    if (typeof controlPump !== "function") {
      toast.error("Chức năng điều khiển bơm chưa được cấu hình");
      return;
    }

    try {
      setUpdatingPumpDeviceId(selectedDevice.id);
      await controlPump(selectedDevice.id, nextPumpState);
      toast.success(
        nextPumpState ? "Đã gửi lệnh bật bơm" : "Đã gửi lệnh tắt bơm"
      );
    } catch (error) {
      console.error("Pump control error:", error);
      toast.error(
        error.response?.data?.message || "Gửi lệnh điều khiển bơm thất bại"
      );
      throw error;
    } finally {
      setUpdatingPumpDeviceId(null);
    }
  };

  const handleChangeMode = async (selectedDevice, nextMode) => {
    if (typeof controlMode !== "function") {
      toast.error("Chức năng đổi chế độ tưới chưa được cấu hình");
      return;
    }

    const normalizedMode = String(nextMode).toLowerCase();
    if (normalizedMode !== "auto" && normalizedMode !== "manual") {
      toast.error("Chế độ tưới không hợp lệ");
      return;
    }

    try {
      setUpdatingModeDeviceId(selectedDevice.id);
      await controlMode(selectedDevice.id, normalizedMode);
      toast.success(
        normalizedMode === "auto"
          ? "Đã chuyển sang chế độ tự động"
          : "Đã chuyển sang chế độ thủ công"
      );
    } catch (error) {
      console.error("Irrigation mode error:", error);
      toast.error(
        error.response?.data?.message || "Thay đổi chế độ tưới thất bại"
      );
      throw error;
    } finally {
      setUpdatingModeDeviceId(null);
    }
  };

  const handleUpdateThreshold = async (selectedDevice, nextThreshold) => {
    if (typeof controlThreshold !== "function") {
      toast.error("Chức năng cập nhật threshold chưa được cấu hình");
      return;
    }

    const threshold = Number(nextThreshold);
    if (
      !Number.isFinite(threshold) ||
      threshold < 0 ||
      threshold > MAX_SOIL_THRESHOLD
    ) {
      toast.error(
        `Threshold phải nằm trong khoảng từ 0 đến ${MAX_SOIL_THRESHOLD}%`
      );
      return;
    }

    try {
      setUpdatingThresholdDeviceId(selectedDevice.id);
      await controlThreshold(selectedDevice.id, threshold);
      toast.success(`Đã cập nhật ngưỡng tưới thành ${threshold}%`);
    } catch (error) {
      console.error("Threshold update error:", error);
      toast.error(
        error.response?.data?.message || "Cập nhật threshold thất bại"
      );
      throw error;
    } finally {
      setUpdatingThresholdDeviceId(null);
    }
  };

  return (
    <section className="furrow-entry flex w-full min-w-0 flex-col overflow-hidden text-ink">
      {/* HEADER */}
      <header className="flex shrink-0 items-center justify-between border-b border-rule bg-paper-2 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-pill border border-green-rule bg-green-soft text-green">
            <Activity className="size-4" />
          </div>

          <div className="min-w-0">
            <h2 className="truncate font-display text-xs font-semibold text-ink">
              Thiết bị trong khu vực ({devices.length})
            </h2>
            <p className="truncate text-xs text-ink-muted">{fieldName}</p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            aria-label={
              isCollapsed
                ? "Mở rộng danh sách thiết bị"
                : "Thu gọn danh sách thiết bị"
            }
            title={isCollapsed ? "Mở rộng" : "Thu gọn"}
            className="flex size-7 shrink-0 items-center justify-center rounded-pill text-ink-muted transition-colors hover:bg-paper-3 hover:text-ink"
          >
            {isCollapsed ? (
              <ChevronUp className="size-4" />
            ) : (
              <ChevronDown className="size-4" />
            )}
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng bảng dữ liệu cảm biến"
              title="Đóng"
              className="flex size-7 shrink-0 items-center justify-center rounded-pill text-ink-muted transition-colors hover:bg-paper-3 hover:text-ink"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      </header>

      {/* DEVICE LIST */}
      {!isCollapsed && (
        <div className="min-w-0 bg-paper p-3">
          {devices.length === 0 ? (
            <div className="flex min-h-24 w-full flex-col items-center justify-center rounded-pill border border-dashed border-rule-strong bg-paper-2 px-4 py-4 text-center">
              <p className="text-xs font-medium text-ink">
                Chưa có thiết bị nào trong khu vực này
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Nhấn nút &ldquo;Thiết bị&rdquo; ở bảng bên trái để đặt trạm đo
                lên bản đồ.
              </p>
            </div>
          ) : (
            <div className="furrow-scroll flex min-w-0 snap-x snap-mandatory gap-3 overflow-x-auto overflow-y-hidden pb-1.5">
              {devices.map((device) => (
                <div
                  key={device.id}
                  className="w-[300px] min-w-[300px] shrink-0 snap-start"
                >
                  <DeviceDataCard
                    device={device}
                    isPumpUpdating={updatingPumpDeviceId === device.id}
                    isModeUpdating={updatingModeDeviceId === device.id}
                    isThresholdUpdating={updatingThresholdDeviceId === device.id}
                    onTogglePump={handleTogglePump}
                    onChangeMode={handleChangeMode}
                    onUpdateThreshold={handleUpdateThreshold}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default DeviceDataPanel;
