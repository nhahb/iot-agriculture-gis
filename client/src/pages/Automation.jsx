import { useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  Check,
  Clock3,
  Droplets,
  Layers,
  LoaderCircle,
  Plus,
  Power,
  RefreshCw,
  Sliders,
  Sprout,
  Timer,
  Trash2,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import useAxiosPrivate from "@/hooks/useAxiosPrivate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { MAX_SOIL_THRESHOLD } from "@/config/constants";

const DAY_LABELS = [
  { value: 1, label: "T2" },
  { value: 2, label: "T3" },
  { value: 3, label: "T4" },
  { value: 4, label: "T5" },
  { value: 5, label: "T6" },
  { value: 6, label: "T7" },
  { value: 7, label: "CN" },
];

const TIMER_PRESETS = [
  { label: "Không hẹn", value: "" },
  { label: "5 phút", value: "5" },
  { label: "10 phút", value: "10" },
  { label: "15 phút", value: "15" },
  { label: "30 phút", value: "30" },
];

const TABS = [
  { key: "schedules", label: "Lịch tưới tập trung", icon: CalendarClock },
  { key: "groups", label: "Điều khiển theo vườn", icon: Layers },
  { key: "rules", label: "Ngưỡng tự động", icon: Sliders },
];

const formatDays = (days) => {
  if (!Array.isArray(days) || days.length === 0) return "--";
  if (days.length === 7) return "Hàng ngày";
  return days
    .map((d) => DAY_LABELS.find((item) => item.value === Number(d))?.label)
    .filter(Boolean)
    .join(", ");
};

const normalizeStatus = (status) => {
  const raw = String(status || "offline").toLowerCase();
  if (raw === "active") return "online";
  if (raw === "inactive") return "offline";
  return raw;
};

export default function Automation() {
  const axiosPrivate = useAxiosPrivate();

  const [activeTab, setActiveTab] = useState("schedules");
  const [schedules, setSchedules] = useState([]);
  const [devices, setDevices] = useState([]);
  const [fields, setFields] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fieldFilter, setFieldFilter] = useState("all");
  const [busyKey, setBusyKey] = useState(null);

  // Batch schedule form
  const [showBatchForm, setShowBatchForm] = useState(false);
  const [batchName, setBatchName] = useState("Tưới sáng tự động");
  const [batchTime, setBatchTime] = useState("06:00");
  const [batchDuration, setBatchDuration] = useState("10");
  const [batchDays, setBatchDays] = useState([1, 2, 3, 4, 5, 6, 7]);
  const [targetType, setTargetType] = useState("field");
  const [targetFieldId, setTargetFieldId] = useState("");
  const [targetDeviceIds, setTargetDeviceIds] = useState([]);
  const [isSubmittingBatch, setIsSubmittingBatch] = useState(false);

  // Group control per field
  const [fieldTimers, setFieldTimers] = useState({});
  const [fieldThresholds, setFieldThresholds] = useState({});

  // Threshold inline values for rules tab
  const [deviceThresholds, setDeviceThresholds] = useState({});

  const fetchAll = async () => {
    try {
      setIsLoading(true);
      const [schedRes, devRes, fieldRes] = await Promise.all([
        axiosPrivate.get("/device/schedules/all"),
        axiosPrivate.get("/device/all"),
        axiosPrivate.get("/field"),
      ]);

      const nextSchedules = schedRes.data?.schedules ?? [];
      const nextDevices = devRes.data?.devices ?? devRes.data ?? [];
      const nextFields = fieldRes.data?.fields ?? [];

      setSchedules(Array.isArray(nextSchedules) ? nextSchedules : []);
      setDevices(Array.isArray(nextDevices) ? nextDevices : []);
      setFields(Array.isArray(nextFields) ? nextFields : []);

      if (nextFields.length > 0 && !targetFieldId) {
        setTargetFieldId(String(nextFields[0].id));
      }

      const nextThresholds = {};
      for (const dev of nextDevices) {
        nextThresholds[dev.id] = String(dev.threshold ?? 30);
      }
      setDeviceThresholds(nextThresholds);
    } catch (error) {
      console.error("Load automation error:", error);
      toast.error(
        error.response?.data?.message || "Không thể tải dữ liệu tự động hóa"
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, [axiosPrivate]);

  const filteredSchedules = useMemo(() => {
    if (fieldFilter === "all") return schedules;
    return schedules.filter((s) => String(s.fieldId) === String(fieldFilter));
  }, [schedules, fieldFilter]);

  const devicesByField = useMemo(() => {
    const map = new Map();
    for (const f of fields) {
      map.set(f.id, {
        field: f,
        devices: [],
      });
    }
    for (const d of devices) {
      const fId = d.field_id;
      if (!map.has(fId)) {
        map.set(fId, {
          field: { id: fId, name: d.field_name || `Khu vực #${fId}` },
          devices: [],
        });
      }
      map.get(fId).devices.push(d);
    }
    return Array.from(map.values());
  }, [fields, devices]);

  const stats = useMemo(() => {
    const enabledSchedules = schedules.filter((s) => s.isEnabled).length;
    const autoDevices = devices.filter(
      (d) => (d.irrigation_mode || "manual") === "auto"
    ).length;
    return {
      totalSchedules: schedules.length,
      enabledSchedules,
      autoDevices,
      totalDevices: devices.length,
    };
  }, [schedules, devices]);

  const toggleBatchDay = (day) => {
    setBatchDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  };

  const toggleTargetDevice = (deviceId) => {
    setTargetDeviceIds((prev) =>
      prev.includes(deviceId)
        ? prev.filter((id) => id !== deviceId)
        : [...prev, deviceId]
    );
  };

  const handleBatchCreate = async (e) => {
    e.preventDefault();
    if (!batchName.trim() || batchDays.length === 0) {
      toast.error("Vui lòng nhập tên lịch và chọn ít nhất 1 ngày");
      return;
    }

    const payload = {
      name: batchName.trim(),
      startTime: batchTime,
      durationMinutes: Number(batchDuration),
      daysOfWeek: batchDays,
      isEnabled: true,
    };

    if (targetType === "field") {
      if (!targetFieldId) {
        toast.error("Vui lòng chọn khu vực áp dụng");
        return;
      }
      payload.fieldId = Number(targetFieldId);
    } else {
      if (targetDeviceIds.length === 0) {
        toast.error("Vui lòng chọn ít nhất 1 thiết bị");
        return;
      }
      payload.deviceIds = targetDeviceIds;
    }

    try {
      setIsSubmittingBatch(true);
      const res = await axiosPrivate.post("/device/schedules/batch", payload);
      const created = res.data?.schedules ?? [];
      setSchedules((prev) => [...created, ...prev]);
      toast.success(res.data?.message || "Đã gán lịch tưới hàng loạt");
      setShowBatchForm(false);
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Không thể gán lịch tưới hàng loạt"
      );
    } finally {
      setIsSubmittingBatch(false);
    }
  };

  const handleToggleSchedule = async (schedule) => {
    const key = `toggle-${schedule.id}`;
    try {
      setBusyKey(key);
      const res = await axiosPrivate.patch(
        `/device/${schedule.deviceId}/schedules/${schedule.id}`,
        { isEnabled: !schedule.isEnabled }
      );
      const updated = res.data?.schedule;
      setSchedules((prev) =>
        prev.map((item) =>
          item.id === schedule.id
            ? { ...item, isEnabled: updated?.isEnabled ?? !schedule.isEnabled }
            : item
        )
      );
      toast.success(
        !schedule.isEnabled ? "Đã bật lịch tưới" : "Đã tạm dừng lịch tưới"
      );
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Không thể cập nhật trạng thái lịch"
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteSchedule = async (schedule) => {
    const key = `delete-${schedule.id}`;
    try {
      setBusyKey(key);
      await axiosPrivate.delete(
        `/device/${schedule.deviceId}/schedules/${schedule.id}`
      );
      setSchedules((prev) => prev.filter((item) => item.id !== schedule.id));
      toast.success("Đã xóa lịch tưới");
    } catch (error) {
      toast.error(error.response?.data?.message || "Không thể xóa lịch tưới");
    } finally {
      setBusyKey(null);
    }
  };

  const handleFieldBatchControl = async (fieldId, action) => {
    const key = `field-${fieldId}-${action}`;
    const payload = { action };

    if (action === "pump_on") {
      const timerVal = fieldTimers[fieldId];
      if (timerVal) {
        payload.durationMinutes = Number(timerVal);
      }
    }

    if (action === "set_threshold") {
      const thresholdVal = Number(fieldThresholds[fieldId] ?? 35);
      if (
        !Number.isFinite(thresholdVal) ||
        thresholdVal < 0 ||
        thresholdVal > MAX_SOIL_THRESHOLD
      ) {
        toast.error(`Ngưỡng độ ẩm đất phải từ 0 đến ${MAX_SOIL_THRESHOLD}%`);
        return;
      }
      payload.threshold = thresholdVal;
    }

    try {
      setBusyKey(key);
      const res = await axiosPrivate.post(
        `/field/${fieldId}/batch-control`,
        payload
      );
      toast.success(res.data?.message || "Đã gửi lệnh điều khiển khu vực");

      if (action === "mode_auto" || action === "mode_manual") {
        const nextMode = action === "mode_auto" ? "auto" : "manual";
        setDevices((prev) =>
          prev.map((d) =>
            Number(d.field_id) === Number(fieldId)
              ? { ...d, irrigation_mode: nextMode }
              : d
          )
        );
      } else if (action === "set_threshold") {
        setDevices((prev) =>
          prev.map((d) =>
            Number(d.field_id) === Number(fieldId)
              ? { ...d, threshold: payload.threshold }
              : d
          )
        );
      }
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Không thể điều khiển khu vực"
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeviceModeChange = async (device, nextMode) => {
    const key = `mode-${device.id}`;
    try {
      setBusyKey(key);
      await axiosPrivate.patch(`/device/${device.id}/mode`, { mode: nextMode });
      setDevices((prev) =>
        prev.map((d) =>
          d.id === device.id ? { ...d, irrigation_mode: nextMode } : d
        )
      );
      toast.success(
        `Đã chuyển ${device.name} sang ${
          nextMode === "auto" ? "Tự động" : "Thủ công"
        }`
      );
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Không thể đổi chế độ tưới"
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeviceThresholdSave = async (device) => {
    const val = Number(deviceThresholds[device.id]);
    if (!Number.isFinite(val) || val < 0 || val > MAX_SOIL_THRESHOLD) {
      toast.error(`Ngưỡng phải từ 0 đến ${MAX_SOIL_THRESHOLD}%`);
      return;
    }

    const key = `threshold-${device.id}`;
    try {
      setBusyKey(key);
      await axiosPrivate.patch(`/device/${device.id}/threshold`, {
        threshold: val,
      });
      setDevices((prev) =>
        prev.map((d) => (d.id === device.id ? { ...d, threshold: val } : d))
      );
      toast.success(`Đã cập nhật ngưỡng ${val}% cho ${device.name}`);
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Không thể cập nhật ngưỡng độ ẩm"
      );
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <main className="min-h-[100dvh] bg-paper p-4 pb-20 text-ink md:p-6 md:pb-6">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Header */}
        <header className="flex flex-col justify-between gap-4 border-b border-ink pb-5 sm:flex-row sm:items-end">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-pill bg-signal text-signal-ink">
              <CalendarClock className="size-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-semibold text-ink">
                Tự động hóa & Lịch tưới
              </h1>
              <p className="mt-1 text-sm text-ink-muted">
                <span className="num font-medium text-ink">
                  {stats.enabledSchedules}/{stats.totalSchedules}
                </span>{" "}
                lịch đang hoạt động ·{" "}
                <span className="num font-medium text-ink">
                  {stats.autoDevices}/{stats.totalDevices}
                </span>{" "}
                thiết bị ở chế độ tự động ·{" "}
                <span className="font-medium text-green">
                  Đồng bộ ESP32 (UTC+7)
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchAll}
              disabled={isLoading}
              className="rounded-pill border-rule bg-paper-2 text-ink hover:bg-paper-3"
            >
              <RefreshCw
                className={`mr-1.5 size-3.5 ${isLoading ? "animate-spin" : ""}`}
              />
              Làm mới
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setActiveTab("schedules");
                setShowBatchForm((v) => !v);
              }}
              className="rounded-pill bg-signal text-signal-ink hover:bg-signal-hover"
            >
              <Plus className="mr-1.5 size-4" />
              Gán lịch hàng loạt
            </Button>
          </div>
        </header>

        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-rule pb-3">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 rounded-pill px-4 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-ink text-paper-2"
                    : "border border-rule bg-paper-2 text-ink-2 hover:bg-paper-3 hover:text-ink"
                }`}
              >
                <Icon className="size-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Batch Schedule Drawer/Card */}
        {showBatchForm && activeTab === "schedules" && (
          <form
            onSubmit={handleBatchCreate}
            className="space-y-4 rounded-xl border border-ink bg-paper-2 p-4 md:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-ink">
                  Tạo mẫu lịch tưới & gán hàng loạt
                </h2>
                <p className="text-xs text-ink-muted">
                  Áp dụng cùng một lịch tưới cho toàn bộ thiết bị trong khu vườn
                  hoặc các thiết bị được chọn.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowBatchForm(false)}
              >
                Đóng
              </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-ink-2">
                  Tên lịch tưới
                </label>
                <Input
                  value={batchName}
                  onChange={(e) => setBatchName(e.target.value)}
                  placeholder="VD: Tưới sáng khu A"
                  className="bg-paper"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-ink-2">
                  Giờ bắt đầu
                </label>
                <Input
                  type="time"
                  value={batchTime}
                  onChange={(e) => setBatchTime(e.target.value)}
                  className="num bg-paper"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-ink-2">
                  Thời lượng (phút)
                </label>
                <Input
                  type="number"
                  min={1}
                  max={180}
                  value={batchDuration}
                  onChange={(e) => setBatchDuration(e.target.value)}
                  className="num bg-paper"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-ink-2">
                Ngày lặp lại trong tuần
              </label>
              <div className="flex flex-wrap gap-1.5">
                {DAY_LABELS.map((day) => {
                  const selected = batchDays.includes(day.value);
                  return (
                    <button
                      key={day.value}
                      type="button"
                      onClick={() => toggleBatchDay(day.value)}
                      className={`rounded-pill px-3 py-1 text-xs font-medium transition-colors ${
                        selected
                          ? "bg-signal text-signal-ink"
                          : "border border-rule bg-paper text-ink-2 hover:bg-paper-3"
                      }`}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 border-t border-rule pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-ink-2">
                  Phạm vi áp dụng:
                </span>
                <button
                  type="button"
                  onClick={() => setTargetType("field")}
                  className={`rounded-pill px-3 py-1 text-xs font-medium ${
                    targetType === "field"
                      ? "bg-ink text-paper-2"
                      : "border border-rule bg-paper text-ink-2"
                  }`}
                >
                  Cả khu vực canh tác
                </button>
                <button
                  type="button"
                  onClick={() => setTargetType("devices")}
                  className={`rounded-pill px-3 py-1 text-xs font-medium ${
                    targetType === "devices"
                      ? "bg-ink text-paper-2"
                      : "border border-rule bg-paper text-ink-2"
                  }`}
                >
                  Chọn từng thiết bị
                </button>
              </div>

              {targetType === "field" ? (
                <select
                  value={targetFieldId}
                  onChange={(e) => setTargetFieldId(e.target.value)}
                  className="h-9 w-full max-w-sm rounded-md border border-rule bg-paper px-3 text-sm text-ink"
                >
                  {fields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {devices.map((dev) => {
                    const checked = targetDeviceIds.includes(dev.id);
                    return (
                      <button
                        key={dev.id}
                        type="button"
                        onClick={() => toggleTargetDevice(dev.id)}
                        className={`inline-flex items-center gap-1.5 rounded-pill border px-3 py-1 text-xs transition-colors ${
                          checked
                            ? "border-signal bg-signal text-signal-ink"
                            : "border-rule bg-paper text-ink-2 hover:bg-paper-3"
                        }`}
                      >
                        {checked && <Check className="size-3" />}
                        {dev.name}
                        <span className="opacity-70">({dev.field_name})</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="submit"
                disabled={isSubmittingBatch}
                className="rounded-pill bg-signal text-signal-ink hover:bg-signal-hover"
              >
                {isSubmittingBatch && (
                  <LoaderCircle className="mr-1.5 size-4 animate-spin" />
                )}
                Xác nhận gán lịch
              </Button>
            </div>
          </form>
        )}

        {/* Loading state */}
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 rounded-card border border-rule bg-paper-2 py-16 text-sm text-ink-muted">
            <LoaderCircle className="size-5 animate-spin" />
            Đang tải dữ liệu tự động hóa...
          </div>
        ) : (
          <>
            {/* TAB 1: SCHEDULES */}
            {activeTab === "schedules" && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-ink-muted">
                      Lọc khu vực:
                    </span>
                    <select
                      value={fieldFilter}
                      onChange={(e) => setFieldFilter(e.target.value)}
                      className="h-9 rounded-pill border border-rule bg-paper-2 px-3 text-sm text-ink"
                    >
                      <option value="all">Tất cả khu vực ({schedules.length})</option>
                      {fields.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {filteredSchedules.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-rule bg-paper-2 px-6 py-14 text-center">
                    <CalendarClock className="mx-auto mb-3 size-8 text-ink-muted" />
                    <p className="font-medium text-ink">
                      Chưa có lịch tưới nào được thiết lập
                    </p>
                    <p className="mt-1 text-sm text-ink-muted">
                      Nhấn &quot;Gán lịch hàng loạt&quot; để tạo mẫu lịch tưới cho
                      cả khu vườn.
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {filteredSchedules.map((schedule) => {
                      const isToggling = busyKey === `toggle-${schedule.id}`;
                      const isDeleting = busyKey === `delete-${schedule.id}`;
                      return (
                        <article
                          key={schedule.id}
                          className="flex flex-col justify-between gap-3 rounded-card border border-rule bg-paper-2 p-4 transition-colors hover:border-ink/40"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="truncate font-display text-base font-semibold text-ink">
                                  {schedule.name}
                                </h3>
                                <Badge
                                  variant="outline"
                                  className={
                                    schedule.isEnabled
                                      ? "border-green-rule bg-green-soft text-green"
                                      : "border-rule bg-paper-3 text-ink-muted"
                                  }
                                >
                                  {schedule.isEnabled ? "Đang bật" : "Tạm dừng"}
                                </Badge>
                              </div>
                              <p className="mt-1 text-xs text-ink-muted">
                                {schedule.fieldName} ·{" "}
                                <span className="font-medium text-ink-2">
                                  {schedule.deviceName}
                                </span>
                              </p>
                            </div>

                            <div className="num rounded-lg border border-rule bg-paper px-2.5 py-1 text-right">
                              <div className="text-base font-semibold text-ink">
                                {schedule.startTime}
                              </div>
                              <div className="text-[11px] text-ink-muted">
                                {schedule.durationMinutes} phút
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-3 text-xs">
                            <span className="inline-flex items-center gap-1.5 text-ink-muted">
                              <Clock3 className="size-3.5" />
                              {formatDays(schedule.daysOfWeek)}
                            </span>

                            <div className="flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isToggling || isDeleting}
                                onClick={() => handleToggleSchedule(schedule)}
                                className="h-8 rounded-pill border-rule bg-paper text-xs"
                              >
                                {isToggling ? (
                                  <LoaderCircle className="size-3.5 animate-spin" />
                                ) : schedule.isEnabled ? (
                                  "Tạm dừng"
                                ) : (
                                  "Kích hoạt"
                                )}
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                disabled={isDeleting}
                                onClick={() => handleDeleteSchedule(schedule)}
                                className="size-8 rounded-pill text-ink-muted hover:bg-error-soft hover:text-error"
                                title="Xóa lịch tưới"
                              >
                                {isDeleting ? (
                                  <LoaderCircle className="size-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="size-3.5" />
                                )}
                              </Button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* TAB 2: GROUP CONTROL BY FIELD */}
            {activeTab === "groups" && (
              <section className="grid gap-4 lg:grid-cols-2">
                {devicesByField.length === 0 ? (
                  <div className="col-span-full rounded-xl border border-dashed border-rule bg-paper-2 py-14 text-center text-sm text-ink-muted">
                    Bạn chưa có khu vực canh tác nào.
                  </div>
                ) : (
                  devicesByField.map(({ field, devices: fieldDevices }) => {
                    const onlineCount = fieldDevices.filter(
                      (d) => normalizeStatus(d.status) === "online"
                    ).length;
                    const autoCount = fieldDevices.filter(
                      (d) => d.irrigation_mode === "auto"
                    ).length;
                    const disabled = fieldDevices.length === 0;

                    return (
                      <article
                        key={field.id}
                        className="flex flex-col justify-between gap-4 rounded-card border border-rule bg-paper-2 p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <Sprout className="size-4 text-green" />
                              <h3 className="font-display text-base font-semibold text-ink">
                                {field.name}
                              </h3>
                            </div>
                            <p className="mt-1 text-xs text-ink-muted">
                              <span className="num font-medium text-ink">
                                {fieldDevices.length}
                              </span>{" "}
                              thiết bị ·{" "}
                              <span className="num font-medium text-green">
                                {onlineCount}
                              </span>{" "}
                              online ·{" "}
                              <span className="num font-medium text-ink">
                                {autoCount}
                              </span>{" "}
                              tự động
                            </p>
                          </div>
                          <Badge
                            variant="outline"
                            className="num border-rule bg-paper text-ink-2"
                          >
                            Lô #{field.id}
                          </Badge>
                        </div>

                        {/* Pump batch control */}
                        <div className="space-y-2 rounded-lg border border-rule bg-paper p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-2">
                              <Timer className="size-3.5 text-ink-muted" />
                              Tưới nhanh toàn khu vực
                            </span>
                            <select
                              value={fieldTimers[field.id] ?? ""}
                              onChange={(e) =>
                                setFieldTimers((prev) => ({
                                  ...prev,
                                  [field.id]: e.target.value,
                                }))
                              }
                              className="h-7 rounded-pill border border-rule bg-paper-2 px-2.5 text-xs text-ink"
                            >
                              {TIMER_PRESETS.map((p) => (
                                <option key={p.value} value={p.value}>
                                  {p.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <Button
                              size="sm"
                              disabled={
                                disabled ||
                                busyKey === `field-${field.id}-pump_on`
                              }
                              onClick={() =>
                                handleFieldBatchControl(field.id, "pump_on")
                              }
                              className="rounded-pill bg-signal text-signal-ink hover:bg-signal-hover"
                            >
                              <Power className="mr-1.5 size-3.5" />
                              Bật tất cả bơm
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={
                                disabled ||
                                busyKey === `field-${field.id}-pump_off`
                              }
                              onClick={() =>
                                handleFieldBatchControl(field.id, "pump_off")
                              }
                              className="rounded-pill border-rule bg-paper-2 text-ink hover:bg-paper-3"
                            >
                              Tắt tất cả bơm
                            </Button>
                          </div>
                        </div>

                        {/* Mode + Threshold batch control */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-3">
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={
                                disabled ||
                                busyKey === `field-${field.id}-mode_auto`
                              }
                              onClick={() =>
                                handleFieldBatchControl(field.id, "mode_auto")
                              }
                              className="h-8 rounded-pill border-rule bg-paper text-xs"
                            >
                              <Zap className="mr-1 size-3.5 text-green" />
                              Tất cả Tự động
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={
                                disabled ||
                                busyKey === `field-${field.id}-mode_manual`
                              }
                              onClick={() =>
                                handleFieldBatchControl(field.id, "mode_manual")
                              }
                              className="h-8 rounded-pill border-rule bg-paper text-xs"
                            >
                              Thủ công
                            </Button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <Input
                              type="number"
                              min={0}
                              max={MAX_SOIL_THRESHOLD}
                              value={fieldThresholds[field.id] ?? "35"}
                              onChange={(e) =>
                                setFieldThresholds((prev) => ({
                                  ...prev,
                                  [field.id]: e.target.value,
                                }))
                              }
                              className="num h-8 w-16 bg-paper text-xs"
                              title="Ngưỡng độ ẩm đất chung (%)"
                            />
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={
                                disabled ||
                                busyKey === `field-${field.id}-set_threshold`
                              }
                              onClick={() =>
                                handleFieldBatchControl(
                                  field.id,
                                  "set_threshold"
                                )
                              }
                              className="h-8 rounded-pill border-rule bg-paper text-xs"
                            >
                              Đặt ngưỡng %
                            </Button>
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}
              </section>
            )}

            {/* TAB 3: AUTO THRESHOLD RULES */}
            {activeTab === "rules" && (
              <section className="overflow-hidden rounded-card border border-rule bg-paper-2">
                {devices.length === 0 ? (
                  <div className="py-14 text-center text-sm text-ink-muted">
                    Chưa có thiết bị nào.
                  </div>
                ) : (
                  <div className="divide-y divide-rule">
                    {devices.map((device) => {
                      const mode = device.irrigation_mode || "manual";
                      const isModeBusy = busyKey === `mode-${device.id}`;
                      const isThresholdBusy =
                        busyKey === `threshold-${device.id}`;

                      return (
                        <div
                          key={device.id}
                          className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-ink">
                                {device.name}
                              </span>
                              <span className="num text-xs text-ink-muted">
                                {device.device_code}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-ink-muted">
                              Khu vực: {device.field_name || "--"}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <div className="inline-flex rounded-pill border border-rule bg-paper p-0.5">
                              <button
                                type="button"
                                disabled={isModeBusy}
                                onClick={() =>
                                  handleDeviceModeChange(device, "auto")
                                }
                                className={`rounded-pill px-3 py-1 text-xs font-medium transition-colors ${
                                  mode === "auto"
                                    ? "bg-signal text-signal-ink"
                                    : "text-ink-2 hover:text-ink"
                                }`}
                              >
                                Tự động
                              </button>
                              <button
                                type="button"
                                disabled={isModeBusy}
                                onClick={() =>
                                  handleDeviceModeChange(device, "manual")
                                }
                                className={`rounded-pill px-3 py-1 text-xs font-medium transition-colors ${
                                  mode === "manual"
                                    ? "bg-ink text-paper-2"
                                    : "text-ink-2 hover:text-ink"
                                }`}
                              >
                                Thủ công
                              </button>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <Droplets className="size-3.5 text-water" />
                              <Input
                                type="number"
                                min={0}
                                max={MAX_SOIL_THRESHOLD}
                                value={deviceThresholds[device.id] ?? "30"}
                                onChange={(e) =>
                                  setDeviceThresholds((prev) => ({
                                    ...prev,
                                    [device.id]: e.target.value,
                                  }))
                                }
                                className="num h-8 w-20 bg-paper text-xs"
                              />
                              <span className="text-xs text-ink-muted">%</span>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isThresholdBusy}
                                onClick={() =>
                                  handleDeviceThresholdSave(device)
                                }
                                className="h-8 rounded-pill border-rule bg-paper text-xs"
                              >
                                {isThresholdBusy ? (
                                  <LoaderCircle className="size-3.5 animate-spin" />
                                ) : (
                                  "Lưu"
                                )}
                              </Button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
