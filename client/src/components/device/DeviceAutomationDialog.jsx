import { useCallback, useEffect, useState } from "react";
import {
  CalendarClock,
  History,
  Plus,
  Trash2,
  X,
  LoaderCircle,
  Power,
  Clock3,
  Timer,
} from "lucide-react";
import { toast } from "sonner";
import useAxiosPrivate from "@/hooks/useAxiosPrivate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

const DAY_OPTIONS = [
  { value: 1, label: "T2" },
  { value: 2, label: "T3" },
  { value: 3, label: "T4" },
  { value: 4, label: "T5" },
  { value: 5, label: "T6" },
  { value: 6, label: "T7" },
  { value: 7, label: "CN" },
];

const SOURCE_LABELS = {
  manual: { label: "Thủ công", cls: "border-warn-rule bg-warn-soft text-warn" },
  auto: { label: "Tự động", cls: "border-water-rule bg-water-soft text-water" },
  schedule: {
    label: "Lịch tưới",
    cls: "border-green-rule bg-green-soft text-green",
  },
  timer: {
    label: "Hẹn giờ tắt",
    cls: "border-rule-strong bg-paper-3 text-ink-2",
  },
};

const formatDuration = (seconds) => {
  const s = Number(seconds);
  if (!Number.isFinite(s) || s < 0) return "—";
  if (s < 60) return `${s} giây`;
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (mins < 60) return rem > 0 ? `${mins}p ${rem}s` : `${mins} phút`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hours}h ${remMins}p`;
};

const formatDateTime = (value) => {
  if (!value) return "Chưa có";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Không xác định";
  return d.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    day: "2-digit",
    month: "2-digit",
  });
};

const DeviceAutomationDialog = ({
  device,
  initialTab = "schedules",
  onClose,
}) => {
  const axiosPrivate = useAxiosPrivate();
  const [activeTab, setActiveTab] = useState(initialTab);

  // Schedules state
  const [schedules, setSchedules] = useState([]);
  const [loadingSchedules, setLoadingSchedules] = useState(false);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [schedName, setSchedName] = useState("Tưới sáng");
  const [startTime, setStartTime] = useState("06:00");
  const [durationMinutes, setDurationMinutes] = useState("10");
  const [daysOfWeek, setDaysOfWeek] = useState([1, 2, 3, 4, 5, 6, 7]);

  // Pump logs state
  const [pumpLogs, setPumpLogs] = useState([]);
  const [pumpSummary, setPumpSummary] = useState({
    totalRuns: 0,
    totalDurationSeconds: 0,
    lastRunAt: null,
  });
  const [loadingLogs, setLoadingLogs] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, device?.id]);

  const fetchSchedules = useCallback(async () => {
    if (!device?.id) return;
    setLoadingSchedules(true);
    try {
      const res = await axiosPrivate.get(`/device/${device.id}/schedules`);
      setSchedules(res.data?.schedules || []);
    } catch (error) {
      console.error(error);
      toast.error("Không thể tải lịch tưới");
    } finally {
      setLoadingSchedules(false);
    }
  }, [axiosPrivate, device?.id]);

  const fetchPumpLogs = useCallback(async () => {
    if (!device?.id) return;
    setLoadingLogs(true);
    try {
      const res = await axiosPrivate.get(
        `/device/${device.id}/pump-logs?limit=50`
      );
      setPumpLogs(res.data?.logs || []);
      if (res.data?.summary) {
        setPumpSummary(res.data.summary);
      }
    } catch (error) {
      console.error(error);
      toast.error("Không thể tải nhật ký máy bơm");
    } finally {
      setLoadingLogs(false);
    }
  }, [axiosPrivate, device?.id]);

  useEffect(() => {
    if (!device?.id) return;
    if (activeTab === "schedules") {
      fetchSchedules();
    } else {
      fetchPumpLogs();
    }
  }, [activeTab, device?.id, fetchSchedules, fetchPumpLogs]);

  if (!device) return null;

  const toggleDay = (dayVal) => {
    setDaysOfWeek((prev) =>
      prev.includes(dayVal)
        ? prev.filter((d) => d !== dayVal)
        : [...prev, dayVal].sort((a, b) => a - b)
    );
  };

  const handleCreateSchedule = async (e) => {
    e.preventDefault();
    if (!schedName.trim() || schedName.trim().length < 2) {
      toast.error("Tên lịch tưới phải từ 2 ký tự trở lên");
      return;
    }
    if (daysOfWeek.length === 0) {
      toast.error("Chọn ít nhất 1 ngày trong tuần");
      return;
    }

    setSavingSchedule(true);
    try {
      const res = await axiosPrivate.post(`/device/${device.id}/schedules`, {
        name: schedName.trim(),
        startTime,
        durationMinutes: Number(durationMinutes),
        daysOfWeek,
        isEnabled: true,
      });

      if (res.data?.schedule) {
        setSchedules((prev) => [...prev, res.data.schedule]);
      } else {
        await fetchSchedules();
      }
      toast.success("Đã thêm lịch tưới mới");
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Không thể tạo lịch tưới"
      );
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleToggleSchedule = async (sched) => {
    try {
      const res = await axiosPrivate.patch(
        `/device/${device.id}/schedules/${sched.id}`,
        { isEnabled: !sched.isEnabled }
      );
      setSchedules((prev) =>
        prev.map((item) =>
          item.id === sched.id
            ? res.data?.schedule || { ...item, isEnabled: !item.isEnabled }
            : item
        )
      );
      toast.success(
        !sched.isEnabled ? "Đã bật lịch tưới" : "Đã tạm dừng lịch tưới"
      );
    } catch (error) {
      toast.error("Không thể cập nhật trạng thái lịch tưới");
    }
  };

  const handleDeleteSchedule = async (scheduleId) => {
    try {
      await axiosPrivate.delete(
        `/device/${device.id}/schedules/${scheduleId}`
      );
      setSchedules((prev) => prev.filter((item) => item.id !== scheduleId));
      toast.success("Đã xóa lịch tưới");
    } catch (error) {
      toast.error("Không thể xóa lịch tưới");
    }
  };

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-scrim" onClick={onClose} />

      <div className="furrow-entry relative z-10 flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden text-ink">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-ink px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              {device.name}
            </h2>
            <p className="text-xs text-ink-muted">
              Mã MQTT: {device.deviceCode || device.device_code || "Chưa gán"} ·
              Khu vực: {device.fieldName || device.field_name || "—"}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-pill p-1.5 text-ink-muted transition-colors hover:bg-paper-3 hover:text-ink"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="flex gap-2 border-b border-rule bg-paper px-5 py-3">
          <Button
            type="button"
            size="sm"
            variant={activeTab === "schedules" ? "default" : "outline"}
            onClick={() => setActiveTab("schedules")}
            className={
              activeTab === "schedules"
                ? "furrow-key-primary h-8 px-3.5 text-xs font-medium"
                : "furrow-key h-8 px-3.5 text-xs font-medium hover:bg-paper-3"
            }
          >
            <CalendarClock className="mr-1.5 size-3.5" />
            Lịch tưới định kỳ
          </Button>

          <Button
            type="button"
            size="sm"
            variant={activeTab === "logs" ? "default" : "outline"}
            onClick={() => setActiveTab("logs")}
            className={
              activeTab === "logs"
                ? "furrow-key-primary h-8 px-3.5 text-xs font-medium"
                : "furrow-key h-8 px-3.5 text-xs font-medium hover:bg-paper-3"
            }
          >
            <History className="mr-1.5 size-3.5" />
            Nhật ký máy bơm
          </Button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === "schedules" ? (
            <div className="space-y-5">
              {/* Create Schedule Form */}
              <form
                onSubmit={handleCreateSchedule}
                className="space-y-3 rounded-card border border-rule bg-paper p-4"
              >
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-2">
                  <Plus className="size-3.5 text-signal" />
                  Tạo lịch tưới mới
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label className="text-xs text-ink-muted">Tên lịch</label>
                    <Input
                      value={schedName}
                      onChange={(e) => setSchedName(e.target.value)}
                      placeholder="VD: Tưới sáng"
                      className="h-9 rounded-pill border-rule-strong bg-paper-2 text-xs text-ink"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs text-ink-muted">
                      Giờ bắt đầu
                    </label>
                    <Input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="num h-9 rounded-pill border-rule-strong bg-paper-2 text-xs text-ink"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs text-ink-muted">
                      Thời lượng (phút)
                    </label>
                    <Input
                      type="number"
                      min="1"
                      max="180"
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(e.target.value)}
                      className="num h-9 rounded-pill border-rule-strong bg-paper-2 text-xs text-ink"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap gap-1.5">
                    {DAY_OPTIONS.map((day) => {
                      const active = daysOfWeek.includes(day.value);
                      return (
                        <button
                          key={day.value}
                          type="button"
                          onClick={() => toggleDay(day.value)}
                          className={`h-7 w-9 rounded-pill border text-xs font-medium transition-colors ${
                            active
                              ? "border-signal bg-signal text-signal-ink"
                              : "border-rule-strong bg-paper-2 text-ink-muted hover:bg-paper-3"
                          }`}
                        >
                          {day.label}
                        </button>
                      );
                    })}
                  </div>

                  <Button
                    type="submit"
                    size="sm"
                    disabled={savingSchedule}
                    className="furrow-key-primary h-8 px-4 text-xs font-medium"
                  >
                    {savingSchedule ? (
                      <LoaderCircle className="mr-1.5 size-3.5 animate-spin" />
                    ) : (
                      <Plus className="mr-1.5 size-3.5" />
                    )}
                    Thêm lịch
                  </Button>
                </div>
              </form>

              {/* Schedule List */}
              {loadingSchedules ? (
                <div className="flex items-center justify-center py-8 text-xs text-ink-muted">
                  <LoaderCircle className="mr-2 size-4 animate-spin" />
                  Đang tải lịch tưới…
                </div>
              ) : schedules.length === 0 ? (
                <div className="rounded-card border border-dashed border-rule-strong bg-paper p-8 text-center text-xs text-ink-muted">
                  Chưa có lịch tưới định kỳ nào cho thiết bị này.
                </div>
              ) : (
                <div className="divide-y divide-rule overflow-hidden rounded-card border border-rule bg-paper-2">
                  {schedules.map((sched) => (
                    <div
                      key={sched.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm text-ink">
                            {sched.name}
                          </span>
                          <Badge
                            variant="outline"
                            className="num border-rule-strong bg-paper text-xs text-ink-2"
                          >
                            {sched.startTime} · {sched.durationMinutes} phút
                          </Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                          <span>
                            Ngày:{" "}
                            {sched.daysOfWeek
                              .map(
                                (d) =>
                                  DAY_OPTIONS.find((o) => o.value === d)?.label
                              )
                              .filter(Boolean)
                              .join(", ")}
                          </span>
                          {sched.lastRunAt && (
                            <span>
                              · Chạy gần nhất: {formatDateTime(sched.lastRunAt)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleToggleSchedule(sched)}
                          className={
                            sched.isEnabled
                              ? "h-7 rounded-pill border-green-rule bg-green-soft px-3 text-xs text-green"
                              : "h-7 rounded-pill border-rule-strong bg-paper px-3 text-xs text-ink-muted"
                          }
                        >
                          {sched.isEnabled ? "Đang bật" : "Đã tắt"}
                        </Button>

                        <button
                          type="button"
                          title="Xóa lịch tưới"
                          onClick={() => handleDeleteSchedule(sched.id)}
                          className="rounded-md p-1.5 text-ink-muted transition-colors hover:bg-error-soft hover:text-error"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Summary Strip */}
              <div className="grid grid-cols-3 divide-x divide-rule overflow-hidden rounded-card border border-rule bg-paper">
                <div className="p-3">
                  <div className="text-xs text-ink-muted">Tổng lượt bật</div>
                  <div className="num mt-1 text-lg font-semibold text-ink">
                    {pumpSummary.totalRuns}
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-xs text-ink-muted">
                    Tổng thời gian chạy
                  </div>
                  <div className="num mt-1 text-lg font-semibold text-green">
                    {formatDuration(pumpSummary.totalDurationSeconds)}
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-xs text-ink-muted">Lần bật gần nhất</div>
                  <div className="num mt-1 text-xs font-medium text-ink-2">
                    {formatDateTime(pumpSummary.lastRunAt)}
                  </div>
                </div>
              </div>

              {/* Log list */}
              {loadingLogs ? (
                <div className="flex items-center justify-center py-8 text-xs text-ink-muted">
                  <LoaderCircle className="mr-2 size-4 animate-spin" />
                  Đang tải nhật ký máy bơm…
                </div>
              ) : pumpLogs.length === 0 ? (
                <div className="rounded-card border border-dashed border-rule-strong bg-paper p-8 text-center text-xs text-ink-muted">
                  Chưa có bản ghi bật/tắt máy bơm nào cho thiết bị này.
                </div>
              ) : (
                <div className="divide-y divide-rule overflow-hidden rounded-card border border-rule bg-paper-2">
                  {pumpLogs.map((log) => {
                    const src = SOURCE_LABELS[log.source] || SOURCE_LABELS.manual;
                    const isOn = log.action === "on";
                    return (
                      <div
                        key={log.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                      >
                        <div className="flex items-start gap-2.5">
                          <div
                            className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-pill border ${
                              isOn
                                ? "border-green-rule bg-green-soft text-green"
                                : "border-rule bg-paper-3 text-ink-muted"
                            }`}
                          >
                            <Power className="size-3.5" />
                          </div>

                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-ink">
                                {isOn ? "Bật máy bơm" : "Tắt máy bơm"}
                              </span>
                              <Badge
                                variant="outline"
                                className={`px-2 py-0 text-[11px] ${src.cls}`}
                              >
                                {src.label}
                              </Badge>
                              {!isOn && log.durationSeconds !== null && (
                                <span className="inline-flex items-center gap-1 text-ink-2">
                                  <Timer className="size-3 text-water" />
                                  Chạy {formatDuration(log.durationSeconds)}
                                </span>
                              )}
                            </div>

                            {(log.note || log.userName) && (
                              <p className="mt-0.5 text-ink-muted">
                                {log.note}
                                {log.userName ? ` · bởi ${log.userName}` : ""}
                              </p>
                            )}
                          </div>
                        </div>

                        <span className="num flex items-center gap-1 text-ink-muted">
                          <Clock3 className="size-3" />
                          {formatDateTime(log.createdAt)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DeviceAutomationDialog;
