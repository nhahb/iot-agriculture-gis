import { useEffect, useMemo, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Download, Droplets } from "lucide-react";
import { toast } from "sonner";
import useDeviceHistory from "@/hooks/useDeviceHistory";

const RANGE_OPTIONS = [
  { key: "24h", label: "24 giờ" },
  { key: "7d", label: "7 ngày" },
  { key: "30d", label: "30 ngày" },
];

const METRICS = {
  temperature: {
    label: "Nhiệt độ",
    unit: "°C",
    summaryKey: "temperature",
  },
  humidity: {
    label: "Độ ẩm không khí",
    unit: "%",
    summaryKey: "humidity",
  },
  soilAdc: {
    label: "Độ ẩm đất (ADC)",
    unit: " ADC",
    summaryKey: "soilAdc",
  },
  heatIndex: {
    label: "Chỉ số nhiệt",
    unit: "°C",
    summaryKey: "heatIndex",
  },
};

const formatDateTime = (value) => {
  const date = new Date(value);
  return date.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatXAxis = (value, range) => {
  const date = new Date(value);
  if (range === "24h") {
    return date.toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  return date.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
  });
};

const SummaryCell = ({ title, value, unit, accentClass = "text-ink" }) => (
  <div className="bg-paper p-3.5">
    <p className="text-xs text-ink-muted">{title}</p>
    <p className={`num mt-1 text-xl font-semibold ${accentClass}`}>
      {value !== null && value !== undefined ? `${value}${unit}` : "--"}
    </p>
  </div>
);

const DeviceHistory = ({ deviceId, deviceName }) => {
  const [selectedRange, setSelectedRange] = useState("7d");
  const [selectedMetric, setSelectedMetric] = useState("temperature");

  const {
    historyData,
    historySummary,
    totalSamples,
    dryDownForecast,
    loading,
    fetchDeviceHistory,
  } = useDeviceHistory();

  useEffect(() => {
    if (!deviceId) return;
    const controller = new AbortController();

    const loadHistory = async () => {
      try {
        await fetchDeviceHistory({
          deviceId,
          range: selectedRange,
          signal: controller.signal,
        });
      } catch (error) {
        if (
          error.name === "CanceledError" ||
          error.code === "ERR_CANCELED"
        ) {
          return;
        }
        console.error(error);
        toast.error("Không thể tải lịch sử thiết bị");
      }
    };

    loadHistory();
    return () => controller.abort();
  }, [deviceId, selectedRange]);

  const metric = METRICS[selectedMetric];
  const summary = historySummary?.[metric.summaryKey];

  const chartData = useMemo(() => {
    return historyData.map((item) => ({
      time: item.time,
      average: item[selectedMetric]?.average,
      minimum: item[selectedMetric]?.minimum,
      maximum: item[selectedMetric]?.maximum,
    }));
  }, [historyData, selectedMetric]);

  const handleExportCsv = () => {
    if (!historyData || historyData.length === 0) {
      toast.error("Không có dữ liệu để xuất CSV");
      return;
    }

    const headers = [
      "Time",
      "Sample Count",
      "Temp Avg (C)",
      "Temp Min (C)",
      "Temp Max (C)",
      "Humidity Avg (%)",
      "Humidity Min (%)",
      "Humidity Max (%)",
      "Soil ADC Avg",
      "Soil ADC Min",
      "Soil ADC Max",
      "Heat Index Avg (C)",
    ];

    const rows = historyData.map((row) => [
      row.time,
      row.sampleCount ?? 0,
      row.temperature?.average ?? "",
      row.temperature?.minimum ?? "",
      row.temperature?.maximum ?? "",
      row.humidity?.average ?? "",
      row.humidity?.minimum ?? "",
      row.humidity?.maximum ?? "",
      row.soilAdc?.average ?? "",
      row.soilAdc?.minimum ?? "",
      row.soilAdc?.maximum ?? "",
      row.heatIndex?.average ?? "",
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((r) => r.join(",")),
    ].join("\n");

    const blob = new Blob(["\uFEFF" + csvContent], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `device-${deviceId}-${selectedRange}-history.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Đã xuất file CSV");
  };

  return (
    <Card className="w-full rounded-card border-rule bg-paper-2 text-ink shadow-none">
      <CardHeader className="space-y-4 border-b border-rule">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="font-display text-base text-ink">
              Biểu đồ thống kê lịch sử
            </CardTitle>
            <p className="mt-1 text-xs text-ink-muted">
              {deviceName ?? "Thiết bị được chọn"}
            </p>
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={loading || historyData.length === 0}
            onClick={handleExportCsv}
            className="furrow-key h-8 px-3 text-xs font-medium hover:bg-paper-3"
          >
            <Download className="mr-1.5 size-3.5" />
            Xuất CSV
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(METRICS).map(([key, item]) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant={selectedMetric === key ? "default" : "outline"}
                onClick={() => setSelectedMetric(key)}
                className={
                  selectedMetric === key
                    ? "furrow-key-primary h-8 px-3 text-xs font-medium"
                    : "furrow-key h-8 px-3 text-xs font-medium hover:bg-paper-3"
                }
              >
                {item.label}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {RANGE_OPTIONS.map((range) => (
              <Button
                key={range.key}
                type="button"
                size="sm"
                variant={selectedRange === range.key ? "default" : "outline"}
                onClick={() => setSelectedRange(range.key)}
                className={
                  selectedRange === range.key
                    ? "h-8 rounded-pill bg-ink px-3 text-xs font-medium text-paper-2 hover:opacity-90"
                    : "furrow-key h-8 px-3 text-xs font-medium hover:bg-paper-3"
                }
              >
                {range.label}
              </Button>
            ))}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 pt-5">
        {!loading && dryDownForecast && selectedRange === "24h" && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-card border px-3.5 py-2.5 text-xs ${
              dryDownForecast.status === "below_threshold"
                ? "border-error-rule bg-error-soft text-error"
                : dryDownForecast.status === "drying"
                  ? "border-warn-rule bg-warn-soft text-warn"
                  : "border-green-rule bg-green-soft text-green"
            }`}
          >
            <span className="flex items-center gap-1.5 font-medium">
              <Droplets className="size-3.5 shrink-0" />
              {dryDownForecast.status === "below_threshold"
                ? `Độ ẩm đất hiện (${dryDownForecast.currentMoisture}%) đã dưới ngưỡng ${dryDownForecast.threshold}% — cần tưới ngay.`
                : dryDownForecast.status === "drying"
                  ? `Dự đoán đất khô: dự kiến chạm ngưỡng ${dryDownForecast.threshold}% sau ~${dryDownForecast.hoursUntilThreshold} giờ (tốc độ ${dryDownForecast.slopePerHour}%/giờ).`
                  : `Độ ẩm đất đang ổn định (${dryDownForecast.currentMoisture}% / ngưỡng ${dryDownForecast.threshold}%).`}
            </span>
            {dryDownForecast.estimatedReachAt &&
              dryDownForecast.status === "drying" && (
                <span className="num opacity-90">
                  Khoảng {formatDateTime(dryDownForecast.estimatedReachAt)}
                </span>
              )}
          </div>
        )}

        {loading ? (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Skeleton className="h-20 bg-paper-3" />
              <Skeleton className="h-20 bg-paper-3" />
              <Skeleton className="h-20 bg-paper-3" />
            </div>
            <Skeleton className="h-[340px] w-full bg-paper-3" />
          </>
        ) : historyData.length === 0 ? (
          <div className="flex h-64 items-center justify-center rounded-card border border-dashed border-rule-strong bg-paper">
            <p className="text-sm text-ink-muted">
              Chưa có dữ liệu lịch sử trong khoảng thời gian này.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 divide-y divide-rule overflow-hidden rounded-card border border-rule sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <SummaryCell
                title="Trung bình"
                value={summary?.average}
                unit={metric.unit}
                accentClass="text-water"
              />
              <SummaryCell
                title="Thấp nhất"
                value={summary?.minimum}
                unit={metric.unit}
                accentClass="text-green"
              />
              <SummaryCell
                title="Cao nhất"
                value={summary?.maximum}
                unit={metric.unit}
                accentClass="text-error"
              />
            </div>

            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>
                {selectedRange === "24h"
                  ? "Trung bình theo từng giờ"
                  : "Trung bình theo từng ngày"}
              </span>
              <span className="num">Tổng số mẫu đo: {totalSamples}</span>
            </div>

            <div className="h-[340px] w-full rounded-card border border-rule bg-paper p-3">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={chartData}
                  margin={{ top: 10, right: 20, left: 0, bottom: 10 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--color-rule)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="time"
                    stroke="var(--color-ink-muted)"
                    tickFormatter={(value) => formatXAxis(value, selectedRange)}
                    minTickGap={28}
                    fontSize={11}
                  />
                  <YAxis
                    stroke="var(--color-ink-muted)"
                    fontSize={11}
                    width={52}
                    tickFormatter={(value) => `${value}${metric.unit}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--color-paper-2)",
                      borderColor: "var(--color-rule-strong)",
                      borderRadius: "var(--radius-card)",
                      color: "var(--color-ink)",
                      fontSize: "12px",
                    }}
                    labelFormatter={(value) => formatDateTime(value)}
                    formatter={(value, name) => [
                      value !== null ? `${value}${metric.unit}` : "--",
                      name,
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />

                  <Line
                    type="monotone"
                    dataKey="average"
                    name="Trung bình"
                    stroke="var(--color-water)"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: "var(--color-water)", strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                    connectNulls
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="minimum"
                    name="Thấp nhất"
                    stroke="var(--color-green)"
                    strokeWidth={1.8}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="maximum"
                    name="Cao nhất"
                    stroke="var(--color-error)"
                    strokeWidth={1.8}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default DeviceHistory;
