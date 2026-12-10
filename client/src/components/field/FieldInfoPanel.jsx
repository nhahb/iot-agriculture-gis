import { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  CloudRain,
  LoaderCircle,
  MapPinned,
  Pencil,
  Plus,
  Power,
  Ruler,
  Sun,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { area as calculateArea } from "@turf/area";
import { toast } from "sonner";
import useAxiosPrivate from "@/hooks/useAxiosPrivate";
import { Button } from "../ui/button";
import ConfirmDialog from "../ui/confirm-dialog";
import SensorHeatmapControl from "@/components/map/SensorHeatmapControl";
import { formatFieldArea } from "@/map/fieldLayers";

const getDisplayArea = (selectedField) => {
  const props = selectedField?.properties || {};
  if (props.areaLabel) return props.areaLabel;
  if (Number(props.areaM2) > 0) return formatFieldArea(props.areaM2);
  if (Number(props.area_m2) > 0) return formatFieldArea(props.area_m2);

  if (selectedField?.geometry) {
    try {
      const areaM2 = calculateArea({
        type: "Feature",
        geometry: selectedField.geometry,
        properties: {},
      });
      return formatFieldArea(areaM2);
    } catch {
      return "--";
    }
  }

  return "--";
};

const FieldInfoPanel = ({
  drawRef,
  setFieldName,
  setEditingFeature,
  selectedField,
  setSelectedField,
  deleteField,
  setDeviceCreateMode,
  setPendingDevicePoint,
  setFieldAddress,
  heatmapEnabled,
  setHeatmapEnabled,
  heatmapMetric,
  setHeatmapMetric,
  heatmapAlgorithm,
  setHeatmapAlgorithm,
  heatmapInfo,
  heatmapMode,
  setHeatmapMode,
  timelineFrames,
  timelineLoading,
  timelineIndex,
  setTimelineIndex,
  isPlaying,
  setIsPlaying,
  playbackSpeed,
  setPlaybackSpeed,
  onRefreshTimeline,
}) => {
  const axiosPrivate = useAxiosPrivate();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [batchActionBusy, setBatchActionBusy] = useState(null);
  const [weatherData, setWeatherData] = useState(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  const selectedFieldId = selectedField?.properties?.id;

  useEffect(() => {
    if (!selectedFieldId) {
      setWeatherData(null);
      return;
    }

    let cancelled = false;
    setWeatherLoading(true);
    axiosPrivate
      .get(`/field/${selectedFieldId}/weather`)
      .then((res) => {
        if (!cancelled) {
          setWeatherData(res.data?.weather || null);
        }
      })
      .catch(() => {
        if (!cancelled) setWeatherData(null);
      })
      .finally(() => {
        if (!cancelled) setWeatherLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [axiosPrivate, selectedFieldId]);

  if (!selectedField) return null;

  const properties = selectedField.properties || {};
  const fieldName = properties.name || "Khu vực chưa đặt tên";
  const fieldAddress = properties.address || "Chưa cập nhật địa chỉ";
  const fieldArea = getDisplayArea(selectedField);

  const handleBatchControl = async (action) => {
    if (!properties.id) return;
    try {
      setBatchActionBusy(action);
      const res = await axiosPrivate.post(`/field/${properties.id}/batch-control`, {
        action,
      });
      toast.success(res.data?.message || "Đã gửi lệnh điều khiển khu vực");
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Không thể điều khiển khu vực"
      );
    } finally {
      setBatchActionBusy(null);
    }
  };

  const handleClose = () => {
    setSelectedField(null);
    setDeviceCreateMode(false);
    setPendingDevicePoint(null);
  };

  const handleConfirmDelete = async () => {
    try {
      setIsDeleting(true);
      await deleteField(properties.id);

      setConfirmOpen(false);
      setSelectedField(null);
      setPendingDevicePoint(null);
      setDeviceCreateMode(false);

      toast.success("Đã xóa khu vực canh tác");
    } catch (error) {
      console.error(error);
      toast.error("Không thể xóa khu vực");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleEdit = (feature) => {
    if (!feature?.geometry) return;

    if (!drawRef.current) {
      toast.error("Bản đồ chưa sẵn sàng");
      return;
    }

    const editableFeature = {
      type: "Feature",
      properties: {},
      geometry: structuredClone(feature.geometry),
    };

    const drawIds = drawRef.current.add(editableFeature);
    const drawFeatureId = drawIds[0];

    drawRef.current.changeMode("direct_select", {
      featureId: drawFeatureId,
    });

    setFieldName(feature.properties?.name || "");
    setFieldAddress(feature.properties?.address || "");

    setEditingFeature({
      fieldId: feature.properties?.id,
      drawFeatureId,
      cropType: feature.properties?.crop_type || "",
      soilType: feature.properties?.soil_type || "",
      irrigationType: feature.properties?.irrigation_type || "",
      notes: feature.properties?.notes || "",
    });
  };

  const handleAddDevice = (feature) => {
    if (!feature) return;

    if (!drawRef.current) {
      toast.error("Bản đồ chưa sẵn sàng");
      return;
    }

    setSelectedField(feature);
    setPendingDevicePoint(null);
    setDeviceCreateMode(true);

    drawRef.current.changeMode("draw_point");

    toast.info("Nhấp chọn một vị trí bên trong khu vực để đặt thiết bị");
  };

  return (
    <>
      <section className="furrow-entry w-full overflow-hidden text-ink">
        {/* Furrow Waterproof Notebook Ink Header */}
        <header className="flex items-center justify-between gap-2 bg-ink px-4 py-3 text-paper-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-pill bg-signal text-signal-ink">
              <MapPinned className="size-4" />
            </div>

            <div className="min-w-0">
              <h2
                className="truncate font-display text-sm font-semibold text-paper-2"
                title={fieldName}
              >
                {fieldName}
              </h2>
              <p className="num mt-0.5 text-xs text-paper-3 opacity-85">
                Lô #{properties.id ?? "--"} ({fieldArea})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIsCollapsed((prev) => !prev)}
              aria-label={isCollapsed ? "Mở rộng thông tin" : "Thu gọn thông tin"}
              title={isCollapsed ? "Mở rộng" : "Thu gọn"}
              className="flex size-7 shrink-0 items-center justify-center rounded-pill text-paper-3 transition-colors hover:bg-ink-2 hover:text-paper-2"
            >
              {isCollapsed ? (
                <ChevronDown className="size-4" />
              ) : (
                <ChevronUp className="size-4" />
              )}
            </button>

            <button
              type="button"
              onClick={handleClose}
              aria-label="Đóng thông tin khu vực"
              title="Bỏ chọn khu vực"
              className="flex size-7 shrink-0 items-center justify-center rounded-pill text-paper-3 transition-colors hover:bg-ink-2 hover:text-paper-2"
            >
              <X className="size-4" />
            </button>
          </div>
        </header>

        {!isCollapsed && (
          <>
            {/* Notebook Grid Field Cells */}
            <div className="furrow-notebook space-y-3 p-4">
              <div className="grid grid-cols-2 divide-x divide-rule overflow-hidden rounded-pill border border-rule-strong bg-paper-2">
                <div className="p-2.5">
                  <div className="flex items-center gap-1 text-xs text-ink-muted">
                    <Ruler className="size-3 shrink-0" />
                    <span>Diện tích</span>
                  </div>
                  <p className="num mt-1 truncate text-xs font-medium text-green">
                    {fieldArea}
                  </p>
                </div>

                <div className="p-2.5">
                  <p className="text-xs text-ink-muted">Địa chỉ</p>
                  <p
                    className="mt-1 truncate text-xs font-medium text-ink"
                    title={fieldAddress}
                  >
                    {fieldAddress}
                  </p>
                </div>
              </div>

              {(properties.crop_type || properties.soil_type || properties.irrigation_type) && (
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {properties.crop_type && (
                    <span className="rounded-pill border border-green-rule bg-green-soft px-2 py-0.5 font-medium text-green">
                      Cây: {properties.crop_type}
                    </span>
                  )}
                  {properties.soil_type && (
                    <span className="rounded-pill border border-rule bg-paper-2 px-2 py-0.5 text-ink-2">
                      Đất: {properties.soil_type}
                    </span>
                  )}
                  {properties.irrigation_type && (
                    <span className="rounded-pill border border-water-rule bg-water-soft px-2 py-0.5 text-water">
                      {properties.irrigation_type === "nho_giot"
                        ? "Tưới nhỏ giọt"
                        : properties.irrigation_type === "phun_suong"
                          ? "Phun sương"
                          : properties.irrigation_type === "phun_mua"
                            ? "Phun mưa"
                            : "Tưới rãnh"}
                    </span>
                  )}
                </div>
              )}

              {/* Moulded Action Keys */}
              <div className="grid grid-cols-3 gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleAddDevice(selectedField)}
                  className="furrow-key-primary h-8 gap-1 px-2 text-xs font-medium"
                >
                  <Plus className="size-3.5" />
                  Thiết bị
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleEdit(selectedField)}
                  className="furrow-key h-8 gap-1 px-2 text-xs font-medium hover:bg-paper-3"
                >
                  <Pencil className="size-3" />
                  Sửa
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmOpen(true)}
                  className="h-8 gap-1 rounded-pill border border-error-rule bg-error-soft px-2 text-xs font-medium text-error hover:opacity-90"
                >
                  <Trash2 className="size-3" />
                  Xóa
                </Button>
              </div>

              {/* Open-Meteo Weather & Rain Skip Mini Widget */}
              {(weatherLoading || weatherData) && (
                <div className="space-y-1.5 rounded-card border border-rule bg-paper-2 p-2.5 text-xs">
                  {weatherLoading ? (
                    <div className="flex items-center gap-1.5 text-ink-muted">
                      <LoaderCircle className="size-3 animate-spin" />
                      <span>Đang tải dự báo thời tiết…</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-medium text-ink">
                          {weatherData.rainNext6hMm > 0 ? (
                            <CloudRain className="size-3.5 text-water" />
                          ) : (
                            <Sun className="size-3.5 text-warn" />
                          )}
                          <span className="num">
                            {weatherData.current?.temperature}°C
                          </span>{" "}
                          · {weatherData.current?.label}
                        </span>
                        <span className="num text-[11px] text-ink-muted">
                          Mưa 6h: {weatherData.rainNext6hMm}mm
                        </span>
                      </div>

                      {weatherData.rainSkipRecommended && (
                        <p className="rounded-pill border border-water-rule bg-water-soft px-2 py-0.5 text-[11px] font-medium text-water">
                          Rain Skip: Dự báo mưa {weatherData.maxRainProbNext6h}%
                          — lịch tưới sẽ tự hoãn
                        </p>
                      )}

                      {Array.isArray(weatherData.daily) &&
                        weatherData.daily.length > 0 && (
                          <div className="grid grid-cols-3 gap-1 pt-0.5 text-center text-[10px]">
                            {weatherData.daily.slice(0, 3).map((day) => (
                              <div
                                key={day.date}
                                className="rounded-lg border border-rule bg-paper px-1 py-1"
                              >
                                <div className="num font-medium text-ink">
                                  {day.date.slice(5)}
                                </div>
                                <div className="num text-ink-muted">
                                  {Math.round(day.tempMin)}–
                                  {Math.round(day.tempMax)}°C
                                </div>
                                <div className="num text-water">
                                  {day.precipitationMm}mm · ET₀ {day.et0Mm}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                    </>
                  )}
                </div>
              )}

              {/* Quick Group Control for Field */}
              <div className="space-y-1.5 border-t border-rule pt-2.5">
                <p className="text-[11px] font-medium text-ink-muted">
                  Điều khiển nhanh toàn khu vực
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={Boolean(batchActionBusy)}
                    onClick={() => handleBatchControl("pump_on")}
                    title="Bật toàn bộ máy bơm trong khu vực này"
                    className="furrow-key h-7 gap-1 whitespace-nowrap px-2 text-[11px] font-medium hover:bg-green-soft hover:text-green"
                  >
                    {batchActionBusy === "pump_on" ? (
                      <LoaderCircle className="size-3 animate-spin" />
                    ) : (
                      <Power className="size-3 shrink-0" />
                    )}
                    Bật bơm
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={Boolean(batchActionBusy)}
                    onClick={() => handleBatchControl("pump_off")}
                    title="Tắt toàn bộ máy bơm trong khu vực này"
                    className="furrow-key h-7 gap-1 whitespace-nowrap px-2 text-[11px] font-medium hover:bg-paper-3"
                  >
                    {batchActionBusy === "pump_off" ? (
                      <LoaderCircle className="size-3 animate-spin" />
                    ) : (
                      <Power className="size-3 shrink-0" />
                    )}
                    Tắt bơm
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={Boolean(batchActionBusy)}
                    onClick={() => handleBatchControl("mode_auto")}
                    title="Chuyển tất cả thiết bị trong khu vực sang chế độ tự động"
                    className="furrow-key h-7 gap-1 whitespace-nowrap px-2 text-[11px] font-medium hover:bg-paper-3"
                  >
                    {batchActionBusy === "mode_auto" ? (
                      <LoaderCircle className="size-3 animate-spin" />
                    ) : (
                      <Zap className="size-3 shrink-0" />
                    )}
                    Tự động
                  </Button>
                </div>
              </div>
            </div>

            {/* Integrated Heatmap Section */}
            <SensorHeatmapControl
              embedded
              heatmapEnabled={heatmapEnabled}
              setHeatmapEnabled={setHeatmapEnabled}
              heatmapMetric={heatmapMetric}
              setHeatmapMetric={setHeatmapMetric}
              heatmapAlgorithm={heatmapAlgorithm}
              setHeatmapAlgorithm={setHeatmapAlgorithm}
              heatmapInfo={heatmapInfo}
              heatmapMode={heatmapMode}
              setHeatmapMode={setHeatmapMode}
              timelineFrames={timelineFrames}
              timelineLoading={timelineLoading}
              timelineIndex={timelineIndex}
              setTimelineIndex={setTimelineIndex}
              isPlaying={isPlaying}
              setIsPlaying={setIsPlaying}
              playbackSpeed={playbackSpeed}
              setPlaybackSpeed={setPlaybackSpeed}
              onRefreshTimeline={onRefreshTimeline}
            />
          </>
        )}
      </section>

      <ConfirmDialog
        open={confirmOpen}
        title="Xóa khu vực canh tác"
        description={`Bạn có chắc chắn muốn xóa khu vực "${fieldName}" không? Các thiết bị gắn với khu vực này cũng có thể bị ảnh hưởng.`}
        confirmLabel="Xóa khu vực"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
};

export default FieldInfoPanel;
