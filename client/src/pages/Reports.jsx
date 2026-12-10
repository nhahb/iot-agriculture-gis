import { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Clock3,
  Download,
  Droplets,
  LoaderCircle,
  Power,
  RefreshCw,
  Thermometer,
  Zap,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import useAxiosPrivate from "@/hooks/useAxiosPrivate";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { convertSoilAdcToPercent } from "@/config/constants";

const DAY_OPTIONS = [
  { value: 7, label: "7 ngày" },
  { value: 14, label: "14 ngày" },
  { value: 30, label: "30 ngày" },
  { value: 90, label: "90 ngày" },
];

const SOURCE_LABELS = {
  manual: "Thủ công",
  auto: "Tự động",
  schedule: "Lịch tưới",
  timer: "Hẹn giờ",
};

const formatDuration = (totalSeconds) => {
  const sec = Number(totalSeconds || 0);
  if (sec <= 0) return "0 phút";
  const hours = Math.floor(sec / 3600);
  const mins = Math.round((sec % 3600) / 60);
  if (hours === 0) return `${Math.max(1, mins)} phút`;
  return `${hours}g ${mins}p`;
};

const formatDateTime = (value) => {
  if (!value) return "--";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "--";
  return d.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function Reports() {
  const axiosPrivate = useAxiosPrivate();

  const [days, setDays] = useState(30);
  const [fieldId, setFieldId] = useState("all");
  const [activeTab, setActiveTab] = useState("irrigation");
  const [fields, setFields] = useState([]);
  const [report, setReport] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    axiosPrivate
      .get("/field")
      .then((res) => {
        if (mounted) {
          setFields(res.data?.fields ?? []);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [axiosPrivate]);

  const fetchReport = async () => {
    try {
      setIsLoading(true);
      const res = await axiosPrivate.get("/device/reports/overview", {
        params: { days, fieldId },
      });
      setReport(res.data);
    } catch (error) {
      console.error("Fetch report error:", error);
      toast.error(
        error.response?.data?.message || "Không thể tải dữ liệu báo cáo"
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [axiosPrivate, days, fieldId]);

  const envChartData = useMemo(() => {
    const raw = report?.environment ?? [];
    return raw.map((row) => ({
      day: row.day.slice(5),
      fullDay: row.day,
      temperature: row.avgTemperature,
      humidity: row.avgHumidity,
      soilMoisture:
        row.avgSoilAdc !== null ? convertSoilAdcToPercent(row.avgSoilAdc) : null,
    }));
  }, [report]);

  const pumpDailyData = useMemo(() => {
    return (report?.pump?.daily ?? []).map((row) => ({
      day: row.day.slice(5),
      fullDay: row.day,
      runs: row.runs,
      durationMinutes: row.durationMinutes,
    }));
  }, [report]);

  const handleExportCsv = () => {
    if (!report) return;

    const escapeCsv = (val) => {
      const str = String(val ?? "");
      return `"${str.replace(/"/g, '""')}"`;
    };

    let csvRows = [];
    let filename = "";

    if (activeTab === "irrigation") {
      filename = `bao-cao-tuoi-${days}ngay.csv`;
      csvRows = [
        [
          "Thời gian",
          "Khu vực",
          "Thiết bị",
          "Hành động",
          "Nguồn",
          "Thời lượng (giây)",
          "Người thực hiện",
          "Ghi chú",
        ],
        ...(report.pump?.logs ?? []).map((l) => [
          formatDateTime(l.createdAt),
          l.fieldName,
          l.deviceName,
          l.action === "on" ? "Bật bơm" : "Tắt bơm",
          SOURCE_LABELS[l.source] || l.source,
          l.durationSeconds ?? "",
          l.userName || "Hệ thống",
          l.note || "",
        ]),
      ];
    } else {
      filename = `bao-cao-moi-truong-${days}ngay.csv`;
      csvRows = [
        ["Ngày", "Nhiệt độ TB (°C)", "Độ ẩm KK TB (%)", "Độ ẩm đất TB (%)"],
        ...envChartData.map((r) => [
          r.fullDay,
          r.temperature ?? "",
          r.humidity ?? "",
          r.soilMoisture ?? "",
        ]),
      ];
    }

    const csvContent =
      "\uFEFF" + csvRows.map((row) => row.map(escapeCsv).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
    toast.success(`Đã xuất file ${filename}`);
  };

  const summary = report?.pump?.summary || {
    totalRuns: 0,
    totalDurationSeconds: 0,
    totalWaterLiters: 0,
    totalEnergyKwh: 0,
    estimatedEnergyCostVnd: 0,
    activeDevices: 0,
    manualRuns: 0,
    autoRuns: 0,
    scheduleRuns: 0,
  };

  const formattedWater =
    summary.totalWaterLiters >= 1000
      ? `${(summary.totalWaterLiters / 1000).toFixed(2)} m³`
      : `${summary.totalWaterLiters} L`;

  const autoRatio =
    summary.totalRuns > 0
      ? Math.round(
          ((summary.autoRuns + summary.scheduleRuns) / summary.totalRuns) * 100
        )
      : 0;

  return (
    <main className="min-h-[100dvh] bg-paper p-4 pb-20 text-ink md:p-6 md:pb-6">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Header */}
        <header className="flex flex-col justify-between gap-4 border-b border-ink pb-5 sm:flex-row sm:items-end">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-pill bg-signal text-signal-ink">
              <BarChart3 className="size-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-semibold text-ink">
                Báo cáo & Thống kê
              </h1>
              <p className="mt-1 text-sm text-ink-muted">
                Tổng hợp hiệu suất tưới tiêu và xu hướng môi trường theo khu vực
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={fieldId}
              onChange={(e) => setFieldId(e.target.value)}
              className="h-9 rounded-pill border border-rule bg-paper-2 px-3 text-sm text-ink"
            >
              <option value="all">Tất cả khu vực</option>
              {fields.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-pill border border-rule bg-paper-2 p-0.5">
              {DAY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDays(opt.value)}
                  className={`rounded-pill px-3 py-1 text-xs font-medium transition-colors ${
                    days === opt.value
                      ? "bg-ink text-paper-2"
                      : "text-ink-2 hover:text-ink"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <Button
              size="sm"
              variant="outline"
              onClick={fetchReport}
              disabled={isLoading}
              className="rounded-pill border-rule bg-paper-2 text-ink"
            >
              <RefreshCw
                className={`size-3.5 ${isLoading ? "animate-spin" : ""}`}
              />
            </Button>

            <Button
              size="sm"
              onClick={handleExportCsv}
              disabled={!report || isLoading}
              className="rounded-pill bg-signal text-signal-ink hover:bg-signal-hover"
            >
              <Download className="mr-1.5 size-3.5" />
              Xuất CSV
            </Button>
          </div>
        </header>

        {/* KPI Cards */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-card border border-rule bg-paper-2 p-4">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Tổng lượt tưới</span>
              <Power className="size-4 text-signal" />
            </div>
            <div className="num mt-2 font-display text-2xl font-semibold text-ink">
              {summary.totalRuns}
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              Trong {days} ngày gần nhất
            </p>
          </div>

          <div className="rounded-card border border-rule bg-paper-2 p-4">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Tổng thời gian tưới</span>
              <Clock3 className="size-4 text-water" />
            </div>
            <div className="num mt-2 font-display text-2xl font-semibold text-ink">
              {formatDuration(summary.totalDurationSeconds)}
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              Ghi nhận từ nhật ký máy bơm
            </p>
          </div>

          <div className="rounded-card border border-rule bg-paper-2 p-4">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Lượng nước tưới ước tính</span>
              <Droplets className="size-4 text-water" />
            </div>
            <div className="num mt-2 font-display text-2xl font-semibold text-water">
              {formattedWater}
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              Tính theo lưu lượng bơm (L/phút)
            </p>
          </div>

          <div className="rounded-card border border-rule bg-paper-2 p-4">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Điện năng & Chi phí</span>
              <Zap className="size-4 text-warn" />
            </div>
            <div className="num mt-2 font-display text-2xl font-semibold text-ink">
              {summary.totalEnergyKwh} kWh
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              ~{(summary.estimatedEnergyCostVnd || 0).toLocaleString("vi-VN")} đ · Tự động {autoRatio}%
            </p>
          </div>
        </section>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-rule pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("irrigation")}
            className={`inline-flex items-center gap-2 rounded-pill px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "irrigation"
                ? "bg-ink text-paper-2"
                : "border border-rule bg-paper-2 text-ink-2 hover:bg-paper-3"
            }`}
          >
            <Droplets className="size-4" />
            Báo cáo tưới tiêu
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("environment")}
            className={`inline-flex items-center gap-2 rounded-pill px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "environment"
                ? "bg-ink text-paper-2"
                : "border border-rule bg-paper-2 text-ink-2 hover:bg-paper-3"
            }`}
          >
            <Thermometer className="size-4" />
            Xu hướng môi trường
          </button>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center gap-2 rounded-card border border-rule bg-paper-2 py-16 text-sm text-ink-muted">
            <LoaderCircle className="size-5 animate-spin" />
            Đang tổng hợp báo cáo...
          </div>
        ) : activeTab === "irrigation" ? (
          <div className="space-y-5">
            {/* Daily Bar Chart + By Field */}
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="rounded-card border border-rule bg-paper-2 p-4 lg:col-span-2">
                <h2 className="font-display text-base font-semibold text-ink">
                  Lượt tưới & thời lượng theo ngày
                </h2>
                <p className="mb-4 text-xs text-ink-muted">
                  Số lần bật máy bơm và tổng phút tưới mỗi ngày
                </p>

                {pumpDailyData.length === 0 ? (
                  <div className="flex h-60 items-center justify-center text-sm text-ink-muted">
                    Chưa có dữ liệu vận hành máy bơm trong khoảng thời gian này.
                  </div>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={pumpDailyData}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                        <XAxis dataKey="day" fontSize={12} />
                        <YAxis fontSize={12} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "var(--paper-2)",
                            borderColor: "var(--rule-strong)",
                            borderRadius: "10px",
                            color: "var(--ink)",
                            fontSize: "12px",
                          }}
                        />
                        <Legend />
                        <Bar
                          dataKey="runs"
                          name="Lượt bật bơm"
                          fill="#ea580c"
                          radius={[4, 4, 0, 0]}
                        />
                        <Bar
                          dataKey="durationMinutes"
                          name="Thời lượng (phút)"
                          fill="#0284c7"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="rounded-card border border-rule bg-paper-2 p-4">
                <h2 className="font-display text-base font-semibold text-ink">
                  Tổng hợp theo khu vực
                </h2>
                <p className="mb-3 text-xs text-ink-muted">
                  So sánh mức độ tưới giữa các khu vườn
                </p>

                <div className="space-y-2.5">
                  {(report?.pump?.byField ?? []).length === 0 ? (
                    <p className="py-8 text-center text-sm text-ink-muted">
                      Chưa có khu vực nào.
                    </p>
                  ) : (
                    report.pump.byField.map((item) => (
                      <div
                        key={item.fieldId}
                        className="flex items-center justify-between rounded-lg border border-rule bg-paper px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink">
                            {item.fieldName}
                          </p>
                          <p className="text-xs text-ink-muted">
                            {item.deviceCount} thiết bị
                          </p>
                        </div>
                        <div className="num text-right">
                          <p className="text-sm font-semibold text-ink">
                            {item.runs} lượt
                          </p>
                          <p className="text-xs text-ink-muted">
                            {item.durationMinutes} phút
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Pump logs table */}
            <div className="overflow-hidden rounded-card border border-rule bg-paper-2">
              <div className="border-b border-rule px-4 py-3">
                <h2 className="font-display text-base font-semibold text-ink">
                  Nhật ký vận hành máy bơm gần nhất
                </h2>
              </div>

              {(report?.pump?.logs ?? []).length === 0 ? (
                <p className="py-10 text-center text-sm text-ink-muted">
                  Chưa có bản ghi vận hành nào.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-rule bg-paper-3/60 text-xs text-ink-muted">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Thời gian</th>
                        <th className="px-4 py-2.5 font-medium">Khu vực / Thiết bị</th>
                        <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                        <th className="px-4 py-2.5 font-medium">Nguồn</th>
                        <th className="px-4 py-2.5 font-medium">Thời lượng</th>
                        <th className="px-4 py-2.5 font-medium">Ghi chú</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {report.pump.logs.map((log) => (
                        <tr key={log.id} className="hover:bg-paper-3/40">
                          <td className="num whitespace-nowrap px-4 py-2.5 text-xs text-ink-2">
                            {formatDateTime(log.createdAt)}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-ink">
                              {log.deviceName}
                            </div>
                            <div className="text-xs text-ink-muted">
                              {log.fieldName}
                            </div>
                          </td>
                          <td className="px-4 py-2.5">
                            <Badge
                              variant="outline"
                              className={
                                log.action === "on"
                                  ? "border-green-rule bg-green-soft text-green"
                                  : "border-rule bg-paper-3 text-ink-muted"
                              }
                            >
                              {log.action === "on" ? "Bật bơm" : "Tắt bơm"}
                            </Badge>
                          </td>
                          <td className="px-4 py-2.5 text-xs text-ink-2">
                            {SOURCE_LABELS[log.source] || log.source}
                          </td>
                          <td className="num px-4 py-2.5 text-xs text-ink-2">
                            {log.durationSeconds !== null
                              ? `${log.durationSeconds}s`
                              : "--"}
                          </td>
                          <td className="max-w-xs truncate px-4 py-2.5 text-xs text-ink-muted">
                            {log.note || "--"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-card border border-rule bg-paper-2 p-4">
            <h2 className="font-display text-base font-semibold text-ink">
              Biểu đồ nhiệt độ, độ ẩm không khí & độ ẩm đất trung bình theo ngày
            </h2>
            <p className="mb-4 text-xs text-ink-muted">
              Tổng hợp từ dữ liệu cảm biến trong {days} ngày gần nhất
            </p>

            {envChartData.length === 0 ? (
              <div className="flex h-72 items-center justify-center text-sm text-ink-muted">
                Chưa có dữ liệu cảm biến trong khoảng thời gian này.
              </div>
            ) : (
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={envChartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="day" fontSize={12} />
                    <YAxis fontSize={12} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--paper-2)",
                        borderColor: "var(--rule-strong)",
                        borderRadius: "10px",
                        color: "var(--ink)",
                        fontSize: "12px",
                      }}
                    />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="temperature"
                      name="Nhiệt độ (°C)"
                      stroke="#ea580c"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="humidity"
                      name="Độ ẩm KK (%)"
                      stroke="#0284c7"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="soilMoisture"
                      name="Độ ẩm đất (%)"
                      stroke="#16a34a"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
