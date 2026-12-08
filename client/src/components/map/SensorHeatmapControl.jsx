import {
  ChevronLeft,
  ChevronRight,
  Flame,
  History,
  LoaderCircle,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const METRIC_UNITS = {
  temperature: "°C",
  humidity: "%",
  soilAdc: "%",
  heatIndex: "°C",
};

const SPEED_OPTIONS = [0.5, 1, 2];

const formatReplayHour = (isoString) => {
  if (!isoString) return "--:--";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "--:--";
  const hh = String(d.getHours()).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${hh}:00 · ${dd}/${mm}`;
};

const SensorHeatmapControl = ({
  heatmapEnabled,
  setHeatmapEnabled,
  heatmapMetric,
  setHeatmapMetric,
  heatmapAlgorithm = "kriging",
  setHeatmapAlgorithm,
  heatmapInfo,
  heatmapMode = "live",
  setHeatmapMode,
  timelineFrames = [],
  timelineLoading = false,
  timelineIndex = 0,
  setTimelineIndex,
  isPlaying = false,
  setIsPlaying,
  playbackSpeed = 1,
  setPlaybackSpeed,
  onRefreshTimeline,
  embedded = false,
}) => {
  const unit = METRIC_UNITS[heatmapMetric] || "";
  const hasFrames = timelineFrames.length > 0;
  const safeIndex = hasFrames
    ? Math.min(Math.max(timelineIndex, 0), timelineFrames.length - 1)
    : 0;
  const activeFrame = hasFrames ? timelineFrames[safeIndex] : null;

  const cycleSpeed = () => {
    if (!setPlaybackSpeed) return;
    const idx = SPEED_OPTIONS.indexOf(playbackSpeed);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setPlaybackSpeed(next);
  };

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

      {/* Mode Switcher: Live vs Replay 24h */}
      {heatmapEnabled && setHeatmapMode && (
        <div className="mb-3 grid grid-cols-2 gap-1 rounded-pill border border-rule bg-paper p-0.5">
          <button
            type="button"
            onClick={() => {
              setIsPlaying?.(false);
              setHeatmapMode("live");
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-pill px-2.5 py-1 text-xs font-medium transition-colors ${
              heatmapMode === "live"
                ? "bg-ink text-paper-2"
                : "text-ink-2 hover:text-ink"
            }`}
          >
            <Radio className="size-3" />
            Trực tiếp
          </button>
          <button
            type="button"
            onClick={() => setHeatmapMode("replay")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-pill px-2.5 py-1 text-xs font-medium transition-colors ${
              heatmapMode === "replay"
                ? "bg-signal text-signal-ink"
                : "text-ink-2 hover:text-ink"
            }`}
          >
            <History className="size-3" />
            Phát lại 24h
          </button>
        </div>
      )}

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

      {/* 24h Replay Controls */}
      {heatmapEnabled && heatmapMode === "replay" && (
        <div className="mt-3 space-y-2.5 rounded-card border border-rule-strong bg-paper p-2.5">
          {timelineLoading ? (
            <div className="flex items-center justify-center gap-2 py-2 text-xs text-ink-muted">
              <LoaderCircle className="size-3.5 animate-spin" />
              Đang tải dữ liệu 24 giờ qua...
            </div>
          ) : !hasFrames ? (
            <div className="flex items-center justify-between gap-2 py-1 text-xs text-ink-muted">
              <span>Chưa có dữ liệu 24h cho khu vực này.</span>
              {onRefreshTimeline && (
                <button
                  type="button"
                  onClick={onRefreshTimeline}
                  className="shrink-0 font-medium text-ink underline"
                >
                  Thử lại
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="num font-semibold text-ink">
                  {formatReplayHour(activeFrame?.hour)}
                </span>
                <span className="num text-[11px] text-ink-muted">
                  Khung {safeIndex + 1}/{timelineFrames.length} ·{" "}
                  {activeFrame?.deviceCount ?? 0} trạm
                </span>
              </div>

              <input
                type="range"
                min={0}
                max={Math.max(0, timelineFrames.length - 1)}
                value={safeIndex}
                onChange={(e) => {
                  setIsPlaying?.(false);
                  setTimelineIndex?.(Number(e.target.value));
                }}
                className="h-1.5 w-full cursor-pointer accent-signal"
                aria-label="Chọn mốc giờ phát lại bản đồ nhiệt"
              />

              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    disabled={safeIndex <= 0}
                    onClick={() => {
                      setIsPlaying?.(false);
                      setTimelineIndex?.(Math.max(0, safeIndex - 1));
                    }}
                    className="furrow-key size-7"
                    title="Lùi 1 mốc giờ"
                  >
                    <ChevronLeft className="size-3.5" />
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setIsPlaying?.((p) => !p)}
                    disabled={timelineFrames.length < 2}
                    className="furrow-key-primary h-7 gap-1 px-2.5 text-xs font-medium"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="size-3" />
                        Tạm dừng
                      </>
                    ) : (
                      <>
                        <Play className="size-3" />
                        Phát
                      </>
                    )}
                  </Button>

                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    disabled={safeIndex >= timelineFrames.length - 1}
                    onClick={() => {
                      setIsPlaying?.(false);
                      setTimelineIndex?.(
                        Math.min(timelineFrames.length - 1, safeIndex + 1)
                      );
                    }}
                    className="furrow-key size-7"
                    title="Tiến 1 mốc giờ"
                  >
                    <ChevronRight className="size-3.5" />
                  </Button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={cycleSpeed}
                    className="num h-7 rounded-pill border border-rule bg-paper-2 px-2 text-[11px] font-medium text-ink-2 hover:bg-paper-3 hover:text-ink"
                    title="Đổi tốc độ phát"
                  >
                    {playbackSpeed}x
                  </button>
                  {onRefreshTimeline && (
                    <button
                      type="button"
                      onClick={onRefreshTimeline}
                      className="flex size-7 items-center justify-center rounded-pill border border-rule bg-paper-2 text-ink-2 hover:bg-paper-3 hover:text-ink"
                      title="Làm mới dữ liệu 24h"
                    >
                      <RefreshCw className="size-3" />
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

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
              {heatmapMode === "replay"
                ? "Mốc giờ này có dưới 2 trạm gửi dữ liệu — hãy kéo sang mốc giờ khác."
                : "Cần ít nhất 2 thiết bị có dữ liệu cảm biến trong khu vực để nội suy bản đồ nhiệt."}
            </p>
          </div>
        )}
    </div>
  );
};

export default SensorHeatmapControl;
