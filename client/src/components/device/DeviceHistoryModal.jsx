import { Button } from "@/components/ui/button";
import DeviceHistory from "./DeviceHistory";

const DeviceHistoryModal = ({ selectedDevice, onClose }) => {
  if (!selectedDevice) return null;

  return (
    <div className="absolute inset-y-4 left-4 right-[21rem] z-[70] flex items-center justify-center">
      <div
        className="absolute inset-0 rounded-entry bg-scrim"
        onClick={onClose}
      />

      <div className="furrow-entry furrow-scroll relative z-10 max-h-full w-full max-w-5xl overflow-y-auto p-4 text-ink">
        <div className="mb-4 flex items-start justify-between gap-4 border-b border-rule pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              {selectedDevice.name}
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              Lịch sử dữ liệu thiết bị
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="furrow-key h-8 px-3 text-xs font-medium hover:bg-paper-3"
          >
            Đóng
          </Button>
        </div>

        <DeviceHistory
          deviceId={selectedDevice.id}
          deviceName={selectedDevice.name}
        />
      </div>
    </div>
  );
};

export default DeviceHistoryModal;
