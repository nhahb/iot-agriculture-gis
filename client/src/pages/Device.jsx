import { useEffect, useMemo, useState } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Thermometer,
  Droplets,
  MapPin,
  Sprout,
  Power,
  Cpu,
  Clock3,
  LoaderCircle,
  Pencil,
  Trash2,
  Search,
  Check,
  X,
  AlertCircle,
  CalendarClock,
  Download,
  History,
  Timer,
  Upload,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import useAxiosPrivate from "@/hooks/useAxiosPrivate";
import useAuth from "@/hooks/useAuth";
import socket from "@/api/socket";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import DeviceAutomationDialog from "@/components/device/DeviceAutomationDialog";
import DeviceImportDialog from "@/components/device/DeviceImportDialog";
import {
  convertSoilAdcToPercent,
  MAX_SOIL_THRESHOLD,
} from "@/config/constants";
import { deviceEditSchema, validateWithSchema } from "@/lib/validations";

const formatValue = (value, unit = "") => {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    return "--";
  }
  return `${numericValue.toFixed(1)}${unit}`;
};

const formatDate = (value) => {
  if (!value) {
    return "Chưa có dữ liệu";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Không xác định";
  }

  return date.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

const normalizeStatus = (status) => {
  const raw = String(status || "offline").toLowerCase();
  if (raw === "active") return "online";
  if (raw === "inactive") return "offline";
  return raw;
};

const statusStyles = {
  online: "border-green-rule bg-green-soft text-green",
  warning: "border-warn-rule bg-warn-soft text-warn",
  critical: "border-error-rule bg-error-soft text-error",
  offline: "border-rule bg-paper-3 text-ink-muted",
};

const statusLabels = {
  online: "Online",
  warning: "Cảnh báo",
  critical: "Nghiêm trọng",
  offline: "Offline",
};

const Device = () => {
  const axiosPrivate = useAxiosPrivate();
  const { auth } = useAuth();

  const [devices, setDevices] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [viewTab, setViewTab] = useState("list");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Action loading states
  const [busyDeviceId, setBusyDeviceId] = useState(null);
  const [isReconciling, setIsReconciling] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  // Inline editing state
  const [editingDeviceId, setEditingDeviceId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editCode, setEditCode] = useState("");
  const [editThreshold, setEditThreshold] = useState("30");
  const [editModel, setEditModel] = useState("");
  const [editPumpFlow, setEditPumpFlow] = useState("");
  const [editPumpPower, setEditPumpPower] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editLat, setEditLat] = useState("");
  const [editLng, setEditLng] = useState("");
  const [editErrors, setEditErrors] = useState({});
  const [deviceToDelete, setDeviceToDelete] = useState(null);

  // Bulk selection state
  const [selectedDeviceIds, setSelectedDeviceIds] = useState([]);
  const [isBulkBusy, setIsBulkBusy] = useState(false);
  const [confirmBulkDeleteOpen, setConfirmBulkDeleteOpen] = useState(false);

  // Safety timer selection per device & automation dialog
  const [timerMinutesByDevice, setTimerMinutesByDevice] = useState({});
  const [automationModal, setAutomationModal] = useState({
    device: null,
    tab: "schedules",
  });
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    let isMounted = true;

    const fetchDevices = async () => {
      try {
        setIsLoading(true);
        const response = await axiosPrivate.get("/device/all");
        const receivedDevices =
          response.data.devices ?? response.data ?? [];

        if (isMounted && Array.isArray(receivedDevices)) {
          setDevices(receivedDevices);
        }
      } catch (error) {
        console.error("Fetch devices error:", error);
        if (isMounted) {
          toast.error(
            error.response?.data?.message ||
              "Không thể tải danh sách thiết bị"
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    fetchDevices();

    return () => {
      isMounted = false;
    };
  }, [axiosPrivate]);

  // Realtime updates via Socket.IO
  useEffect(() => {
    if (!auth?.accessToken) return;

    const tokenChanged = socket.auth?.token !== auth.accessToken;
    socket.auth = { token: auth.accessToken };
    if (socket.connected && tokenChanged) {
      socket.disconnect().connect();
    }

    const handleSensorUpdate = (sensorData) => {
      setDevices((currentDevices) =>
        currentDevices.map((device) => {
          if (Number(device.id) !== Number(sensorData.deviceId)) {
            return device;
          }

          return {
            ...device,
            status: "online",
            latestData: {
              ...device.latestData,
              temperature: sensorData.temperature,
              humidity: sensorData.humidity,
              heatIndexC: sensorData.heatIndexC,
              soilAdc: sensorData.soilAdc,
              soilMoisture: sensorData.soilMoisture ?? null,
              created_at: sensorData.created_at,
            },
          };
        })
      );
    };

    const handleDeviceStatus = (statusData) => {
      setDevices((currentDevices) =>
        currentDevices.map((device) => {
          if (Number(device.id) !== Number(statusData.deviceId)) {
            return device;
          }

          return {
            ...device,
            status: statusData.deviceStatus || device.status,
            pumpStatus: statusData.pumpStatus,
            irrigation_mode:
              statusData.irrigationMode || device.irrigation_mode,
            threshold:
              statusData.threshold !== null &&
              statusData.threshold !== undefined
                ? statusData.threshold
                : device.threshold,
            latestData: {
              ...device.latestData,
              pumpStatus: statusData.pumpStatus,
              threshold: statusData.threshold,
              offThreshold: statusData.offThreshold,
            },
          };
        })
      );
    };

    const handleDeviceTimer = (timerData) => {
      setDevices((currentDevices) =>
        currentDevices.map((device) => {
          if (Number(device.id) !== Number(timerData.deviceId)) {
            return device;
          }
          return {
            ...device,
            activeTimer: timerData.endsAt
              ? {
                  endsAt: timerData.endsAt,
                  durationMinutes: timerData.durationMinutes,
                  source: timerData.source,
                }
              : null,
          };
        })
      );
    };

    socket.on("sensor:update", handleSensorUpdate);
    socket.on("device:status", handleDeviceStatus);
    socket.on("device:timer", handleDeviceTimer);

    if (!socket.connected) {
      socket.connect();
    }

    return () => {
      socket.off("sensor:update", handleSensorUpdate);
      socket.off("device:status", handleDeviceStatus);
      socket.off("device:timer", handleDeviceTimer);
    };
  }, [auth?.accessToken]);

  const filteredDevices = useMemo(() => {
    return devices.filter((device) => {
      const normalized = normalizeStatus(device.status);
      if (statusFilter !== "all" && normalized !== statusFilter) {
        return false;
      }

      const query = searchQuery.trim().toLowerCase();
      if (!query) return true;

      const nameMatch = String(device.name || "")
        .toLowerCase()
        .includes(query);
      const codeMatch = String(
        device.deviceCode || device.device_code || ""
      )
        .toLowerCase()
        .includes(query);
      const fieldMatch = String(
        device.fieldName || device.field_name || ""
      )
        .toLowerCase()
        .includes(query);

      return nameMatch || codeMatch || fieldMatch;
    });
  }, [devices, searchQuery, statusFilter]);

  const handleTogglePump = async (device, isPumpOn) => {
    const nextPump = isPumpOn ? "off" : "on";
    const selectedDuration =
      nextPump === "on"
        ? Number(timerMinutesByDevice[device.id] ?? 10)
        : 0;

    try {
      setBusyDeviceId(device.id);
      const response = await axiosPrivate.patch(`/device/${device.id}/pump`, {
        pump: nextPump,
        durationMinutes: selectedDuration,
      });

      const returnedTimer = response.data?.activeTimer ?? null;

      setDevices((prev) =>
        prev.map((item) =>
          item.id === device.id
            ? {
                ...item,
                pumpStatus: nextPump,
                activeTimer: nextPump === "on" ? returnedTimer : null,
                latestData: {
                  ...item.latestData,
                  pumpStatus: nextPump,
                },
              }
            : item
        )
      );

      toast.success(
        response.data?.message ||
          (nextPump === "on"
            ? `Đã gửi lệnh bật máy bơm (${device.name})`
            : `Đã gửi lệnh tắt máy bơm (${device.name})`)
      );
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
          "Không thể gửi lệnh điều khiển máy bơm"
      );
    } finally {
      setBusyDeviceId(null);
    }
  };

  const handleToggleMode = async (device) => {
    const currentMode =
      String(device.irrigation_mode || "auto").toLowerCase() === "manual"
        ? "manual"
        : "auto";
    const nextMode = currentMode === "auto" ? "manual" : "auto";

    try {
      setBusyDeviceId(device.id);
      await axiosPrivate.patch(`/device/${device.id}/mode`, {
        mode: nextMode,
      });

      setDevices((prev) =>
        prev.map((item) =>
          item.id === device.id
            ? { ...item, irrigation_mode: nextMode }
            : item
        )
      );

      toast.success(
        `Đã chuyển ${device.name} sang chế độ ${nextMode.toUpperCase()}`
      );
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Không thể đổi chế độ tưới"
      );
    } finally {
      setBusyDeviceId(null);
    }
  };

  const startEditingDevice = (device) => {
    setEditingDeviceId(device.id);
    setEditName(device.name || "");
    setEditCode(device.deviceCode ?? device.device_code ?? "");
    setEditThreshold(String(device.threshold ?? 30));
    setEditModel(device.model || "");
    setEditPumpFlow(
      device.pumpFlowLpm !== null && device.pumpFlowLpm !== undefined
        ? String(device.pumpFlowLpm)
        : ""
    );
    setEditPumpPower(
      device.pumpPowerW !== null && device.pumpPowerW !== undefined
        ? String(device.pumpPowerW)
        : ""
    );
    setEditDescription(device.description || "");
    const coords = device.geometry?.coordinates || device.location?.coordinates;
    if (Array.isArray(coords) && coords.length >= 2) {
      setEditLng(Number(coords[0]).toFixed(6));
      setEditLat(Number(coords[1]).toFixed(6));
    } else {
      setEditLng("");
      setEditLat("");
    }
    setEditErrors({});
  };

  const handleSaveEdit = async (device) => {
    const validation = validateWithSchema(deviceEditSchema, {
      name: editName,
      deviceCode: editCode || "",
      threshold: editThreshold,
    });

    if (!validation.success) {
      setEditErrors(validation.errors);
      return;
    }

    const parsedThreshold = validation.data.threshold;
    let nextGeometry = undefined;
    if (editLat.trim() !== "" && editLng.trim() !== "") {
      const latNum = Number(editLat.trim().replace(",", "."));
      const lngNum = Number(editLng.trim().replace(",", "."));
      if (
        !Number.isFinite(latNum) ||
        !Number.isFinite(lngNum) ||
        latNum < -90 ||
        latNum > 90 ||
        lngNum < -180 ||
        lngNum > 180
      ) {
        setEditErrors({ location: "Tọa độ Lat/Lng không hợp lệ" });
        return;
      }
      nextGeometry = { type: "Point", coordinates: [lngNum, latNum] };
    }

    try {
      setBusyDeviceId(device.id);
      setEditErrors({});
      const response = await axiosPrivate.put(`/device/${device.id}`, {
        name: validation.data.name,
        deviceCode: validation.data.deviceCode || "",
        threshold: parsedThreshold,
        model: editModel.trim() || null,
        pumpFlowLpm: editPumpFlow.trim() !== "" ? Number(editPumpFlow) : null,
        pumpPowerW: editPumpPower.trim() !== "" ? Number(editPumpPower) : null,
        description: editDescription.trim() || null,
        ...(nextGeometry ? { geometry: nextGeometry } : {}),
      });

      const updated = response.data?.device || {};

      setDevices((prev) =>
        prev.map((item) =>
          item.id === device.id
            ? {
                ...item,
                name: updated.name ?? validation.data.name,
                deviceCode:
                  updated.deviceCode ?? (validation.data.deviceCode || ""),
                device_code:
                  updated.device_code ?? (validation.data.deviceCode || ""),
                threshold: parsedThreshold,
                model: editModel.trim() || null,
                pumpFlowLpm:
                  editPumpFlow.trim() !== "" ? Number(editPumpFlow) : null,
                pumpPowerW:
                  editPumpPower.trim() !== "" ? Number(editPumpPower) : null,
                description: editDescription.trim() || null,
                ...(nextGeometry
                  ? {
                      geometry: nextGeometry,
                      location: nextGeometry,
                      isInsideField: true,
                    }
                  : {}),
              }
            : item
        )
      );

      toast.success("Đã cập nhật thông tin thiết bị");
      setEditingDeviceId(null);
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Cập nhật thiết bị thất bại"
      );
    } finally {
      setBusyDeviceId(null);
    }
  };

  const handleExportDevicesCsv = () => {
    if (devices.length === 0) {
      toast.info("Chưa có thiết bị nào để xuất CSV");
      return;
    }

    const escapeCsv = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const rows = [
      [
        "name",
        "device_code",
        "type",
        "field_name",
        "lat",
        "lng",
        "threshold",
        "mode",
        "status",
        "model",
        "pump_flow_lpm",
        "pump_power_w",
        "description",
      ],
      ...devices.map((d) => {
        const coords = d.geometry?.coordinates || d.location?.coordinates || [];
        return [
          d.name || "",
          d.deviceCode ?? d.device_code ?? "",
          d.type || "sensor",
          d.fieldName ?? d.field_name ?? "",
          coords[1] ?? "",
          coords[0] ?? "",
          d.threshold ?? 30,
          d.irrigation_mode || "auto",
          d.status || "offline",
          d.model || "",
          d.pumpFlowLpm ?? "",
          d.pumpPowerW ?? "",
          d.description || "",
        ];
      }),
    ];

    const csvContent =
      "\uFEFF" + rows.map((r) => r.map(escapeCsv).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `danh-sach-thiet-bi-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Đã xuất ${devices.length} thiết bị ra file CSV`);
  };

  const toggleSelectDevice = (deviceId) => {
    setSelectedDeviceIds((prev) =>
      prev.includes(deviceId)
        ? prev.filter((id) => id !== deviceId)
        : [...prev, deviceId]
    );
  };

  const handleBulkAction = async (action) => {
    if (selectedDeviceIds.length === 0) return;
    try {
      setIsBulkBusy(true);
      const res = await axiosPrivate.post("/device/batch-action", {
        deviceIds: selectedDeviceIds,
        action,
      });
      toast.success(res.data?.message || "Đã thực hiện thao tác hàng loạt");

      if (action === "delete") {
        const idSet = new Set(selectedDeviceIds);
        setDevices((prev) => prev.filter((d) => !idSet.has(d.id)));
        setSelectedDeviceIds([]);
        setConfirmBulkDeleteOpen(false);
      } else {
        const nextMode = action === "mode_auto" ? "auto" : "manual";
        const idSet = new Set(selectedDeviceIds);
        setDevices((prev) =>
          prev.map((d) =>
            idSet.has(d.id) ? { ...d, irrigation_mode: nextMode } : d
          )
        );
        setSelectedDeviceIds([]);
      }
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Thao tác hàng loạt thất bại"
      );
    } finally {
      setIsBulkBusy(false);
    }
  };

  const handleReconcileFields = async () => {
    try {
      setIsReconciling(true);
      const res = await axiosPrivate.post("/device/reconcile-fields");
      const { reassigned = [], outsideDevices = [], totalChecked = 0 } = res.data || {};
      if (reassigned.length > 0) {
        toast.success(`Đã tự động cập nhật vùng vườn cho ${reassigned.length}/${totalChecked} thiết bị`);
      } else if (outsideDevices.length > 0) {
        toast.warning(`Có ${outsideDevices.length} thiết bị đang nằm ngoài ranh giới các khu vườn`);
      } else {
        toast.success(`Tất cả ${totalChecked} thiết bị đều nằm đúng trong vùng vườn`);
      }
      const reloadRes = await axiosPrivate.get("/device/all");
      setDevices(reloadRes.data?.devices ?? reloadRes.data ?? []);
    } catch (error) {
      toast.error(error.response?.data?.message || "Không thể đối chiếu vùng vườn");
    } finally {
      setIsReconciling(false);
    }
  };

  const handleConfirmDeleteDevice = async () => {
    if (!deviceToDelete) return;
    try {
      setBusyDeviceId(deviceToDelete.id);
      await axiosPrivate.delete(`/device/${deviceToDelete.id}`);
      setDevices((prev) =>
        prev.filter((item) => item.id !== deviceToDelete.id)
      );
      toast.success(`Đã xóa thiết bị "${deviceToDelete.name}"`);
      setDeviceToDelete(null);
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Không thể xóa thiết bị"
      );
    } finally {
      setBusyDeviceId(null);
    }
  };

  const deviceOverview = useMemo(() => {
    const counts = {
      total: devices.length,
      online: 0,
      offline: 0,
      alert: 0,
      auto: 0,
    };
    const fieldMap = new Map();

    for (const d of devices) {
      const st = normalizeStatus(d.status);
      if (st === "online") counts.online += 1;
      else if (st === "warning" || st === "critical") counts.alert += 1;
      else counts.offline += 1;

      if ((d.irrigation_mode || "manual") === "auto") counts.auto += 1;

      const fKey = d.field_id ?? "unassigned";
      if (!fieldMap.has(fKey)) {
        fieldMap.set(fKey, {
          fieldId: fKey,
          fieldName: d.field_name || "Chưa gán khu vực",
          total: 0,
          online: 0,
          offline: 0,
          alert: 0,
          auto: 0,
        });
      }
      const entry = fieldMap.get(fKey);
      entry.total += 1;
      if (st === "online") entry.online += 1;
      else if (st === "warning" || st === "critical") entry.alert += 1;
      else entry.offline += 1;
      if ((d.irrigation_mode || "manual") === "auto") entry.auto += 1;
    }

    return {
      counts,
      byField: Array.from(fieldMap.values()),
    };
  }, [devices]);

  return (
    <main className="min-h-screen bg-paper p-4 pb-20 text-ink md:p-6 md:pb-6">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* HEADER */}
        <header className="flex flex-col justify-between gap-4 border-b border-ink pb-5 sm:flex-row sm:items-end">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-pill bg-signal text-signal-ink">
              <Cpu className="size-5" />
            </div>

            <div>
              <h1 className="font-display text-2xl font-semibold text-ink">
                Thiết bị IoT
              </h1>

              <p className="mt-1 text-sm text-ink-muted">
                Theo dõi dữ liệu cảm biến thời gian thực và điều khiển từ xa
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {viewTab === "list" && (
              <>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm tên, mã thiết bị, khu vực…"
                    className="h-9 rounded-pill border-rule-strong bg-paper-2 pl-9 text-sm text-ink placeholder:text-ink-muted"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  {["all", "online", "offline"].map((filterKey) => (
                    <Button
                      key={filterKey}
                      type="button"
                      size="sm"
                      variant={statusFilter === filterKey ? "default" : "outline"}
                      onClick={() => setStatusFilter(filterKey)}
                      className={
                        statusFilter === filterKey
                          ? "furrow-key-primary h-9 px-3 text-xs font-medium"
                          : "furrow-key h-9 px-3 text-xs font-medium hover:bg-paper-3"
                      }
                    >
                      {filterKey === "all"
                        ? "Tất cả"
                        : filterKey === "online"
                          ? "Online"
                          : "Offline"}
                    </Button>
                  ))}
                </div>
              </>
            )}
          </div>
        </header>

        {/* VIEW TABS */}
        <div className="flex flex-wrap items-center gap-2 border-b border-rule pb-3">
          <button
            type="button"
            onClick={() => setViewTab("list")}
            className={`inline-flex items-center gap-2 rounded-pill px-4 py-1.5 text-sm font-medium transition-colors ${
              viewTab === "list"
                ? "bg-ink text-paper-2"
                : "border border-rule bg-paper-2 text-ink-2 hover:bg-paper-3"
            }`}
          >
            <Cpu className="size-4" />
            Danh sách thiết bị ({devices.length})
          </button>
          <button
            type="button"
            onClick={() => setViewTab("stats")}
            className={`inline-flex items-center gap-2 rounded-pill px-4 py-1.5 text-sm font-medium transition-colors ${
              viewTab === "stats"
                ? "bg-ink text-paper-2"
                : "border border-rule bg-paper-2 text-ink-2 hover:bg-paper-3"
            }`}
          >
            <Sprout className="size-4" />
            Thống kê theo khu vực
          </button>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => setImportModalOpen(true)}
              className="furrow-key-primary h-8 gap-1.5 px-3 text-xs font-medium"
            >
              <Upload className="size-3.5" />
              Nhập CSV
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={devices.length === 0}
              onClick={handleExportDevicesCsv}
              className="furrow-key h-8 gap-1.5 px-3 text-xs font-medium hover:bg-paper-3"
            >
              <Download className="size-3.5" />
              Xuất CSV
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isReconciling || devices.length === 0}
              onClick={handleReconcileFields}
              title="Dùng tọa độ GPS đối chiếu lại thiết bị đang thuộc vùng vườn nào"
              className="furrow-key h-8 gap-1.5 px-3 text-xs font-medium hover:bg-paper-3"
            >
              {isReconciling ? (
                <LoaderCircle className="size-3.5 animate-spin" />
              ) : (
                <MapPin className="size-3.5 text-signal" />
              )}
              Đối chiếu vùng vườn
            </Button>
          </div>
        </div>

        {/* Bulk Action Toolbar */}
        {viewTab === "list" && selectedDeviceIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-ink bg-paper-2 px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-medium text-ink">
                Đã chọn{" "}
                <span className="num font-semibold text-signal">
                  {selectedDeviceIds.length}
                </span>{" "}
                thiết bị
              </span>
              <button
                type="button"
                onClick={() =>
                  setSelectedDeviceIds(filteredDevices.map((d) => d.id))
                }
                className="text-ink-muted underline hover:text-ink"
              >
                Chọn tất cả ({filteredDevices.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedDeviceIds([])}
                className="text-ink-muted underline hover:text-ink"
              >
                Bỏ chọn
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isBulkBusy}
                onClick={() => handleBulkAction("mode_auto")}
                className="furrow-key h-7 gap-1 px-2.5 text-xs"
              >
                <Zap className="size-3 text-green" />
                Chuyển Tự động
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isBulkBusy}
                onClick={() => handleBulkAction("mode_manual")}
                className="furrow-key h-7 gap-1 px-2.5 text-xs"
              >
                Chuyển Thủ công
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isBulkBusy}
                onClick={() => setConfirmBulkDeleteOpen(true)}
                className="h-7 gap-1 rounded-pill border border-error-rule bg-error-soft px-2.5 text-xs font-medium text-error hover:opacity-90"
              >
                <Trash2 className="size-3" />
                Xóa đã chọn
              </Button>
            </div>
          </div>
        )}

        {/* LOADING */}
        {isLoading ? (
          <div className="furrow-sheet flex min-h-64 items-center justify-center">
            <div className="flex items-center gap-2 text-sm text-ink-muted">
              <LoaderCircle className="size-4 motion-safe:animate-spin" />
              Đang tải thiết bị…
            </div>
          </div>
        ) : viewTab === "stats" ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border border-rule bg-paper-2 p-4">
                <p className="text-xs text-ink-muted">Tổng thiết bị</p>
                <p className="num mt-1.5 font-display text-2xl font-semibold text-ink">
                  {deviceOverview.counts.total}
                </p>
              </div>
              <div className="rounded-xl border border-rule bg-paper-2 p-4">
                <p className="text-xs text-ink-muted">Đang trực tuyến (Online)</p>
                <p className="num mt-1.5 font-display text-2xl font-semibold text-green">
                  {deviceOverview.counts.online}
                </p>
              </div>
              <div className="rounded-xl border border-rule bg-paper-2 p-4">
                <p className="text-xs text-ink-muted">Cảnh báo / Lỗi</p>
                <p className="num mt-1.5 font-display text-2xl font-semibold text-warn">
                  {deviceOverview.counts.alert}
                </p>
              </div>
              <div className="rounded-xl border border-rule bg-paper-2 p-4">
                <p className="text-xs text-ink-muted">Chế độ tự động</p>
                <p className="num mt-1.5 font-display text-2xl font-semibold text-ink">
                  {deviceOverview.counts.auto} / {deviceOverview.counts.total}
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-rule bg-paper-2">
              <div className="border-b border-rule px-4 py-3">
                <h2 className="font-display text-base font-semibold text-ink">
                  Phân bổ thiết bị theo khu vực canh tác
                </h2>
              </div>
              {deviceOverview.byField.length === 0 ? (
                <p className="py-10 text-center text-sm text-ink-muted">
                  Chưa có dữ liệu thiết bị.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-rule bg-paper-3/60 text-xs text-ink-muted">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Khu vực</th>
                        <th className="px-4 py-2.5 font-medium">Tổng</th>
                        <th className="px-4 py-2.5 font-medium">Online</th>
                        <th className="px-4 py-2.5 font-medium">Cảnh báo</th>
                        <th className="px-4 py-2.5 font-medium">Offline</th>
                        <th className="px-4 py-2.5 font-medium">Tự động</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {deviceOverview.byField.map((row) => (
                        <tr key={row.fieldId} className="hover:bg-paper-3/40">
                          <td className="px-4 py-2.5 font-medium text-ink">
                            {row.fieldName}
                          </td>
                          <td className="num px-4 py-2.5">{row.total}</td>
                          <td className="num px-4 py-2.5 text-green">
                            {row.online}
                          </td>
                          <td className="num px-4 py-2.5 text-warn">
                            {row.alert}
                          </td>
                          <td className="num px-4 py-2.5 text-ink-muted">
                            {row.offline}
                          </td>
                          <td className="num px-4 py-2.5">{row.auto}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : filteredDevices.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center rounded-card border border-dashed border-rule-strong bg-paper-2 p-8 text-center">
            <Cpu className="mb-3 size-8 text-ink-muted" />
            <p className="font-medium text-ink">Không tìm thấy thiết bị</p>
            <p className="mt-1 text-sm text-ink-muted">
              Hãy thêm thiết bị từ bản đồ Dashboard hoặc đổi bộ lọc tìm kiếm.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filteredDevices.map((device) => {
              const latestData =
                device.latestData ?? device.latest_data ?? {};

              const normalizedStatus = normalizeStatus(device.status);
              const statusClass =
                statusStyles[normalizedStatus] || statusStyles.offline;
              const statusLabel =
                statusLabels[normalizedStatus] || "Offline";

              const rawSoilMoisture =
                latestData.soilMoisture ?? latestData.soil_moisture;
              const soilPercentage =
                rawSoilMoisture !== null &&
                rawSoilMoisture !== undefined &&
                rawSoilMoisture !== "" &&
                Number.isFinite(Number(rawSoilMoisture))
                  ? Math.round(
                      Math.min(100, Math.max(0, Number(rawSoilMoisture)))
                    )
                  : convertSoilAdcToPercent(
                      latestData.soilAdc ?? latestData.soil_adc
                    );

              const rawPumpStatus =
                latestData.pumpStatus ??
                latestData.pump_status ??
                device.pumpStatus ??
                device.pump_status ??
                "off";

              const isPumpOn =
                rawPumpStatus === true ||
                rawPumpStatus === 1 ||
                rawPumpStatus === "1" ||
                String(rawPumpStatus).toLowerCase() === "on";

              const mode =
                String(device.irrigation_mode || "auto").toLowerCase() ===
                "manual"
                  ? "manual"
                  : "auto";

              const updatedAt =
                latestData.created_at ??
                latestData.recordedAt ??
                latestData.updated_at ??
                device.updated_at;

              const fieldName =
                device.fieldName ??
                device.field_name ??
                "Chưa xác định khu vực";

              const deviceCode =
                device.deviceCode ??
                device.device_code ??
                `Device #${device.id}`;

              const isEditing = editingDeviceId === device.id;
              const isBusy = busyDeviceId === device.id;
              const soilRatio =
                soilPercentage !== null
                  ? Math.max(0, Math.min(1, soilPercentage / 100))
                  : 0;

              return (
                <Card
                  key={device.id}
                  className="furrow-sheet overflow-hidden text-ink shadow-none transition-colors hover:border-rule-strong"
                >
                  <CardHeader className="border-b border-rule p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={selectedDeviceIds.includes(device.id)}
                          onChange={() => toggleSelectDevice(device.id)}
                          aria-label={`Chọn ${device.name}`}
                          className="size-4 shrink-0 cursor-pointer accent-signal"
                        />
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-pill bg-paper-3 text-ink">
                          <Cpu className="size-4.5" />
                        </div>

                        <div className="min-w-0">
                          <CardTitle className="truncate font-display text-base text-ink">
                            {device.name || "Thiết bị chưa đặt tên"}
                          </CardTitle>
                          <p className="num mt-0.5 truncate text-xs text-ink-muted">
                            Mã MQTT: {deviceCode}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                            {device.isInsideField === false ? (
                              <span className="inline-flex items-center gap-1 rounded-pill border border-warn-rule bg-warn-soft px-2 py-0.5 font-medium text-warn">
                                <MapPin className="size-3" />
                                Ngoài ranh giới
                                {device.detectedFieldName
                                  ? ` (đang ở: ${device.detectedFieldName})`
                                  : ""}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-pill border border-green-rule bg-green-soft px-2 py-0.5 text-green">
                                <MapPin className="size-3" />
                                Trong vùng: {fieldName}
                              </span>
                            )}
                            {device.rssi !== null && device.rssi !== undefined && (
                              <span className="num rounded-pill border border-rule bg-paper px-2 py-0.5 text-ink-muted">
                                Wi-Fi {device.rssi} dBm
                              </span>
                            )}
                            {device.firmwareVersion && (
                              <span className="num rounded-pill border border-rule bg-paper px-2 py-0.5 text-ink-muted">
                                v{device.firmwareVersion}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <Badge variant="outline" className={statusClass}>
                          {statusLabel}
                        </Badge>

                        <button
                          type="button"
                          title="Chỉnh sửa thiết bị"
                          aria-label="Chỉnh sửa thiết bị"
                          onClick={() => startEditingDevice(device)}
                          className="rounded-pill p-1.5 text-ink-muted transition-colors hover:bg-paper-3 hover:text-ink"
                        >
                          <Pencil className="size-3.5" />
                        </button>

                        <button
                          type="button"
                          title="Xóa thiết bị"
                          aria-label="Xóa thiết bị"
                          disabled={isBusy}
                          onClick={() => setDeviceToDelete(device)}
                          className="rounded-pill p-1.5 text-error transition-colors hover:bg-error-soft disabled:opacity-50"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-xs text-ink-muted">
                      <div className="flex items-center gap-1.5 truncate">
                        <MapPin className="size-3.5 shrink-0" />
                        <span className="truncate">{fieldName}</span>
                      </div>

                      <span className="num shrink-0 font-medium text-ink-2">
                        Ngưỡng: {device.threshold ?? 30}%
                      </span>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4 p-4">
                    {isEditing ? (
                      <div className="space-y-3 rounded-pill border border-rule-strong bg-paper p-3">
                        <div className="space-y-1">
                          <label className="text-xs font-medium text-ink-2">
                            Tên thiết bị
                          </label>
                          <Input
                            value={editName}
                            onChange={(e) => {
                              setEditName(e.target.value);
                              if (editErrors.name)
                                setEditErrors((prev) => ({
                                  ...prev,
                                  name: "",
                                }));
                            }}
                            className={`h-8 rounded-pill bg-paper-2 text-xs text-ink ${
                              editErrors.name
                                ? "border-error"
                                : "border-rule-strong"
                            }`}
                          />
                          {editErrors.name && (
                            <p className="flex items-center gap-1 text-xs text-error">
                              <AlertCircle className="size-3" />
                              {editErrors.name}
                            </p>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-xs font-medium text-ink-2">
                              Mã MQTT
                            </label>
                            <Input
                              value={editCode}
                              placeholder="unit01"
                              onChange={(e) => {
                                setEditCode(e.target.value);
                                if (editErrors.deviceCode)
                                  setEditErrors((prev) => ({
                                    ...prev,
                                    deviceCode: "",
                                  }));
                              }}
                              className={`num h-8 rounded-pill bg-paper-2 text-xs text-ink ${
                                editErrors.deviceCode
                                  ? "border-error"
                                  : "border-rule-strong"
                              }`}
                            />
                            {editErrors.deviceCode && (
                              <p className="flex items-center gap-1 text-xs text-error">
                                <AlertCircle className="size-3" />
                                {editErrors.deviceCode}
                              </p>
                            )}
                          </div>

                          <div className="space-y-1">
                            <label className="text-xs font-medium text-ink-2">
                              Ngưỡng ẩm (0-{MAX_SOIL_THRESHOLD}%)
                            </label>
                            <Input
                              type="number"
                              min="0"
                              max={MAX_SOIL_THRESHOLD}
                              value={editThreshold}
                              onChange={(e) => {
                                setEditThreshold(e.target.value);
                                if (editErrors.threshold)
                                  setEditErrors((prev) => ({
                                    ...prev,
                                    threshold: "",
                                  }));
                              }}
                              className={`num h-8 rounded-pill bg-paper-2 text-xs text-ink ${
                                editErrors.threshold
                                  ? "border-error"
                                  : "border-rule-strong"
                              }`}
                            />
                            {editErrors.threshold && (
                              <p className="flex items-center gap-1 text-xs text-error">
                                <AlertCircle className="size-3" />
                                {editErrors.threshold}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Extended Specs & Coordinates */}
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-xs font-medium text-ink-2">
                              Model thiết bị
                            </label>
                            <Input
                              value={editModel}
                              placeholder="ESP32-DevKit-V1"
                              onChange={(e) => setEditModel(e.target.value)}
                              className="h-8 rounded-pill border-rule-strong bg-paper-2 text-xs text-ink"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-medium text-ink-2">
                              Lưu lượng bơm (L/phút)
                            </label>
                            <Input
                              type="number"
                              step="0.5"
                              min="0"
                              value={editPumpFlow}
                              placeholder="VD: 15"
                              onChange={(e) => setEditPumpFlow(e.target.value)}
                              className="num h-8 rounded-pill border-rule-strong bg-paper-2 text-xs text-ink"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-xs font-medium text-ink-2">
                              Công suất bơm (W)
                            </label>
                            <Input
                              type="number"
                              min="0"
                              value={editPumpPower}
                              placeholder="VD: 370"
                              onChange={(e) => setEditPumpPower(e.target.value)}
                              className="num h-8 rounded-pill border-rule-strong bg-paper-2 text-xs text-ink"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-medium text-ink-2">
                              Ghi chú lắp đặt
                            </label>
                            <Input
                              value={editDescription}
                              placeholder="Đầu luống 1..."
                              onChange={(e) => setEditDescription(e.target.value)}
                              className="h-8 rounded-pill border-rule-strong bg-paper-2 text-xs text-ink"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-xs font-medium text-ink-2">
                              Vĩ độ (Lat)
                            </label>
                            <Input
                              value={editLat}
                              onChange={(e) => setEditLat(e.target.value)}
                              className="num h-8 rounded-pill border-rule-strong bg-paper-2 text-xs text-ink"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-medium text-ink-2">
                              Kinh độ (Lng)
                            </label>
                            <Input
                              value={editLng}
                              onChange={(e) => setEditLng(e.target.value)}
                              className="num h-8 rounded-pill border-rule-strong bg-paper-2 text-xs text-ink"
                            />
                          </div>
                        </div>
                        {editErrors.location && (
                          <p className="flex items-center gap-1 text-xs text-error">
                            <AlertCircle className="size-3" />
                            {editErrors.location}
                          </p>
                        )}

                        <div className="flex gap-2 pt-1">
                          <Button
                            type="button"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => handleSaveEdit(device)}
                            className="furrow-key-primary h-8 flex-1 text-xs font-medium"
                          >
                            <Check className="mr-1 size-3.5" />
                            Lưu
                          </Button>

                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingDeviceId(null)}
                            className="furrow-key h-8 px-3 text-xs font-medium hover:bg-paper-3"
                          >
                            <X className="mr-1 size-3.5" />
                            Hủy
                          </Button>
                        </div>
                      </div>
                    ) : null}

                    {/* TEMPERATURE & HUMIDITY */}
                    <div className="grid grid-cols-2 divide-x divide-rule overflow-hidden rounded-pill border border-rule bg-paper">
                      <div className="flex items-center justify-between p-3">
                        <div className="flex items-center gap-1.5 text-xs text-ink-muted">
                          <Thermometer className="size-3.5 text-error" />
                          Nhiệt độ
                        </div>
                        <span className="num text-sm font-medium text-ink">
                          {formatValue(latestData.temperature, "°C")}
                        </span>
                      </div>

                      <div className="flex items-center justify-between p-3">
                        <div className="flex items-center gap-1.5 text-xs text-ink-muted">
                          <Droplets className="size-3.5 text-water" />
                          Độ ẩm KK
                        </div>
                        <span className="num text-sm font-medium text-ink">
                          {formatValue(latestData.humidity, "%")}
                        </span>
                      </div>
                    </div>

                    {/* SOIL MOISTURE */}
                    <div className="rounded-pill border border-rule bg-paper p-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs text-ink-muted">
                          <Sprout className="size-4 text-green" />
                          Độ ẩm đất
                        </div>

                        <span className="num text-sm font-semibold text-ink">
                          {soilPercentage !== null
                            ? `${soilPercentage}%`
                            : "--"}
                        </span>
                      </div>

                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper-3">
                        <div
                          className={`h-full w-full origin-left rounded-full transition-transform duration-200 ${
                            soilPercentage === null
                              ? "bg-rule-strong"
                              : soilPercentage < (device.threshold ?? 30)
                                ? "bg-error"
                                : soilPercentage < 50
                                  ? "bg-warn"
                                  : "bg-green"
                          }`}
                          style={{
                            transform: `scaleX(${soilRatio})`,
                          }}
                        />
                      </div>
                    </div>

                    {/* PUMP & MODE CONTROLS */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isBusy || mode !== "manual"}
                        onClick={() => handleTogglePump(device, isPumpOn)}
                        title={
                          mode !== "manual"
                            ? "Chuyển sang thủ công để bật hoặc tắt bơm"
                            : "Nhấn để bật hoặc tắt máy bơm"
                        }
                        className={`flex items-center justify-between rounded-pill border p-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                          isPumpOn
                            ? "border-green-rule bg-green-soft"
                            : "border-rule-strong bg-paper hover:bg-paper-3"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs text-ink-2">
                          <Power
                            className={`size-3.5 ${
                              isPumpOn ? "text-green" : "text-ink-muted"
                            }`}
                          />
                          Máy bơm
                        </div>

                        <Badge
                          variant="outline"
                          className={
                            isPumpOn
                              ? "border-green-rule bg-green-soft text-green"
                              : "border-rule bg-paper-3 text-ink-muted"
                          }
                        >
                          {isPumpOn ? "Bật" : "Tắt"}
                        </Badge>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleMode(device)}
                        className={`flex items-center justify-between rounded-pill border p-2.5 text-left transition-colors disabled:opacity-50 ${
                          mode === "auto"
                            ? "border-water-rule bg-water-soft"
                            : "border-warn-rule bg-warn-soft"
                        }`}
                      >
                        <span className="text-xs text-ink-2">Chế độ</span>
                        <span
                          className={`text-xs font-medium ${
                            mode === "auto" ? "text-water" : "text-warn"
                          }`}
                        >
                          {mode === "auto" ? "Tự động" : "Thủ công"}
                        </span>
                      </button>
                    </div>

                    {/* SAFETY TIMER & AUTOMATION ACTIONS */}
                    {mode === "manual" && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-pill border border-rule bg-paper px-3 py-2 text-xs">
                        <span className="flex items-center gap-1.5 text-ink-muted">
                          <Timer className="size-3.5 text-water" />
                          Tự tắt bơm sau:
                        </span>

                        {device.activeTimer?.endsAt &&
                        new Date(device.activeTimer.endsAt).getTime() >
                          nowTick ? (
                          <Badge
                            variant="outline"
                            className="num border-green-rule bg-green-soft text-xs text-green"
                          >
                            Còn{" "}
                            {(() => {
                              const remSec = Math.max(
                                0,
                                Math.ceil(
                                  (new Date(
                                    device.activeTimer.endsAt
                                  ).getTime() -
                                    nowTick) /
                                    1000
                                )
                              );
                              const m = Math.floor(remSec / 60);
                              const s = String(remSec % 60).padStart(2, "0");
                              return `${m}:${s}`;
                            })()}
                          </Badge>
                        ) : (
                          <div className="flex gap-1">
                            {[
                              { value: 0, label: "Không" },
                              { value: 5, label: "5p" },
                              { value: 10, label: "10p" },
                              { value: 15, label: "15p" },
                              { value: 30, label: "30p" },
                            ].map((opt) => {
                              const currentVal = Number(
                                timerMinutesByDevice[device.id] ?? 10
                              );
                              const isSelected = currentVal === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() =>
                                    setTimerMinutesByDevice((prev) => ({
                                      ...prev,
                                      [device.id]: opt.value,
                                    }))
                                  }
                                  className={`rounded-pill px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                    isSelected
                                      ? "bg-signal text-signal-ink"
                                      : "bg-paper-3 text-ink-muted hover:text-ink"
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setAutomationModal({ device, tab: "schedules" })
                        }
                        className="furrow-key h-8 text-xs font-medium hover:bg-paper-3"
                      >
                        <CalendarClock className="mr-1.5 size-3.5 text-water" />
                        Lịch tưới
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setAutomationModal({ device, tab: "logs" })
                        }
                        className="furrow-key h-8 text-xs font-medium hover:bg-paper-3"
                      >
                        <History className="mr-1.5 size-3.5 text-green" />
                        Nhật ký bơm
                      </Button>
                    </div>

                    {/* LAST UPDATE */}
                    <div className="flex items-center justify-between border-t border-rule pt-3 text-xs text-ink-muted">
                      <span className="flex items-center gap-1.5">
                        <Clock3 className="size-3.5 shrink-0" />
                        Cập nhật gần nhất
                      </span>
                      <span className="num text-ink-2">
                        {formatDate(updatedAt)}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <DeviceAutomationDialog
        device={automationModal.device}
        initialTab={automationModal.tab}
        onClose={() => setAutomationModal({ device: null, tab: "schedules" })}
      />

      <ConfirmDialog
        open={Boolean(deviceToDelete)}
        title="Xóa thiết bị IoT"
        description={`Bạn có chắc chắn muốn xóa thiết bị "${deviceToDelete?.name || ""}" không? Dữ liệu cảm biến gắn với thiết bị này sẽ không còn hiển thị.`}
        confirmLabel="Xóa thiết bị"
        isLoading={Boolean(
          deviceToDelete && busyDeviceId === deviceToDelete.id
        )}
        onConfirm={handleConfirmDeleteDevice}
        onCancel={() => setDeviceToDelete(null)}
      />
      <ConfirmDialog
        open={confirmBulkDeleteOpen}
        title="Xóa hàng loạt thiết bị"
        description={`Bạn có chắc muốn xóa ${selectedDeviceIds.length} thiết bị đã chọn? Toàn bộ lịch sử và lịch tưới liên quan sẽ bị xóa.`}
        confirmLabel={`Xóa ${selectedDeviceIds.length} thiết bị`}
        isLoading={isBulkBusy}
        onConfirm={() => handleBulkAction("delete")}
        onCancel={() => setConfirmBulkDeleteOpen(false)}
      />

      <DeviceImportDialog
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImported={async () => {
          try {
            const res = await axiosPrivate.get("/device/all");
            setDevices(res.data?.devices ?? res.data ?? []);
          } catch {}
        }}
      />
    </main>
  );
};

export default Device;
