import { Flame, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

const METRIC_UNITS = {
  temperature: "°C",
  humidity: "%",
  soilAdc: "%",
  heatIndex: "°C",
};

const SensorHeatmapControl = ({
  heatmapEnabled,
  setHeatmapEnabled,
  heatmapMetric,
  setHeatmapMetric,
  heatmapAlgorithm = "kriging",
  setHeatmapAlgorithm,
  heatmapInfo,
  embedded = false,
}) => {
  const unit = METRIC_UNITS[heatmapMetric] || "";

  return (
    <div
      className={
        embedded
          ? "border-t border-ink bg-paper-2 p-4"
          : "furrow-entry p-4 text-ink"
      }
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-pill border border-warn-rule bg-warn-soft text-warn">
            <Flame className="size-4" />
          </div>
          <div>
            <h3 className="font-display text-xs font-semibold text-ink">
              Bản đồ nhiệt
            </h3>
            <p className="text-xs text-ink-muted">
              Nội suy không gian từ cảm biến
            </p>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setHeatmapEnabled((current) => !current)}
          className={`h-7 rounded-pill px-2.5 text-xs font-medium ${
            heatmapEnabled
              ? "border-green-rule bg-green-soft text-green hover:opacity-90"
              : "furrow-key text-ink-2 hover:bg-paper-3"
          }`}
        >
          {heatmapEnabled ? "Đang bật" : "Bật"}
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <label
            htmlFor="heatmap-metric"
            className="block text-xs font-medium text-ink-2"
          >
            Chỉ số
          </label>
          <select
            id="heatmap-metric"
            value={heatmapMetric}
            onChange={(event) => setHeatmapMetric(event.target.value)}
            disabled={!heatmapEnabled}
            className="h-8 w-full rounded-pill border border-rule-strong bg-paper px-2 text-xs text-ink transition-colors focus:border-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            <option value="soilAdc">Độ ẩm đất (%)</option>
            <option value="temperature">Nhiệt độ (°C)</option>
            <option value="humidity">Độ ẩm KK (%)</option>
            <option value="heatIndex">Chỉ số nhiệt (°C)</option>
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="heatmap-algorithm"
            className="flex items-center gap-1 text-xs font-medium text-ink-2"
          >
            <Sparkles className="size-3 text-green" />
            Thuật toán
          </label>
          <select
            id="heatmap-algorithm"
            value={heatmapAlgorithm}
            onChange={(event) => setHeatmapAlgorithm?.(event.target.value)}
            disabled={!heatmapEnabled}
            className="h-8 w-full rounded-pill border border-rule-strong bg-paper px-2 text-xs text-ink transition-colors focus:border-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            <option value="kriging">Ordinary Kriging</option>
            <option value="idw">IDW cơ bản</option>
          </select>
        </div>
      </div>

      {heatmapEnabled && heatmapInfo?.ok && (
        <div className="mt-3 space-y-2 rounded-pill border border-rule bg-paper p-2.5">
          <div className="furrow-heatmap-ramp h-2 rounded-full" />

          <div className="num flex items-center justify-between text-xs font-medium text-ink">
            <span>
              {heatmapInfo.minimum}
              {unit}
            </span>
            {heatmapInfo.average !== undefined && (
              <span className="text-ink-muted">
                TB {heatmapInfo.average}
                {unit}
              </span>
            )}
            <span>
              {heatmapInfo.maximum}
              {unit}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span className="num">
              {heatmapInfo.sensorCount} trạm, {heatmapInfo.cellCount} ô
            </span>
            <span className="font-medium text-green">
              {heatmapInfo.algorithm === "idw" ? "IDW" : "Kriging"}
            </span>
          </div>
        </div>
      )}

      {heatmapEnabled &&
        heatmapInfo?.reason === "NOT_ENOUGH_SENSOR_DATA" && (
          <div className="mt-3 rounded-pill border border-warn-rule bg-warn-soft p-2.5">
            <p className="text-xs leading-5 text-warn">
              Cần ít nhất 2 thiết bị có dữ liệu cảm biến trong khu vực để nội
              suy bản đồ nhiệt.
            </p>
          </div>
        )}
    </div>
  );
};

export default SensorHeatmapControl;
