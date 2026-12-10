import { useState, useEffect, useMemo, useCallback } from "react";
import useAxiosPrivate from "@/hooks/useAxiosPrivate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ShieldCheck,
  Users as UsersIcon,
  MapPin,
  Cpu,
  Trash2,
  Search,
  LoaderCircle,
  Wifi,
  WifiOff,
  RefreshCw,
  Lock,
  Unlock,
  KeyRound,
  ScrollText,
  Copy,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import ConfirmDialog from "@/components/ui/confirm-dialog";

const formatUptime = (seconds) => {
  const s = Number(seconds || 0);
  if (s < 60) return `${s}s`;
  const hours = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
};

const formatDateTime = (value) => {
  if (!value) return "Chưa có dữ liệu";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Không xác định";
  return date.toLocaleString("vi-VN");
};

const Admin = () => {
  const axiosPrivate = useAxiosPrivate();

  const [activeTab, setActiveTab] = useState("users");
  const [users, setUsers] = useState([]);
  const [devices, setDevices] = useState([]);
  const [systemStatus, setSystemStatus] = useState({
    mqttConnected: false,
    uptimeSeconds: 0,
  });
  const [summary, setSummary] = useState({
    totalUsers: 0,
    totalAdmins: 0,
    totalFields: 0,
    totalDevices: 0,
    onlineDevices: 0,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [deviceSearch, setDeviceSearch] = useState("");
  const [deviceStatusFilter, setDeviceStatusFilter] = useState("all");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState(null);
  const [userToDelete, setUserToDelete] = useState(null);
  const [inviteCodes, setInviteCodes] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [newInviteCode, setNewInviteCode] = useState("");
  const [newInviteMaxUses, setNewInviteMaxUses] = useState("5");
  const [newInviteDays, setNewInviteDays] = useState("30");
  const [newInviteNote, setNewInviteNote] = useState("");
  const [isCreatingInvite, setIsCreatingInvite] = useState(false);

  const loadAdminData = useCallback(
    async (signal, silent = false) => {
      try {
        if (!silent) setIsLoading(true);
        else setIsRefreshing(true);

        const [usersRes, devicesRes, invitesRes, auditsRes] = await Promise.all([
          axiosPrivate.get("/admin/userList", { signal }),
          axiosPrivate.get("/admin/devices", { signal }),
          axiosPrivate.get("/admin/invite-codes", { signal }).catch(() => null),
          axiosPrivate.get("/admin/audit-logs", { signal }).catch(() => null),
        ]);

        if (invitesRes?.data?.inviteCodes) {
          setInviteCodes(invitesRes.data.inviteCodes);
        }
        if (auditsRes?.data?.logs) {
          setAuditLogs(auditsRes.data.logs);
        }

        if (Array.isArray(usersRes.data)) {
          setUsers(usersRes.data);
        } else {
          setUsers(usersRes.data?.users || []);
          if (usersRes.data?.summary) {
            setSummary(usersRes.data.summary);
          }
        }

        setDevices(devicesRes.data?.devices || []);
        if (devicesRes.data?.system) {
          setSystemStatus(devicesRes.data.system);
        }
      } catch (err) {
        if (err.name === "CanceledError" || err.code === "ERR_CANCELED") {
          return;
        }
        console.error(err);
        toast.error("Không thể tải dữ liệu quản trị hệ thống");
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [axiosPrivate]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadAdminData(controller.signal);
    return () => controller.abort();
  }, [loadAdminData]);

  const filteredUsers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return users;
    return users.filter(
      (user) =>
        String(user.name || "")
          .toLowerCase()
          .includes(query) ||
        String(user.email || "")
          .toLowerCase()
          .includes(query)
    );
  }, [users, searchQuery]);

  const filteredDevices = useMemo(() => {
    const query = deviceSearch.trim().toLowerCase();
    return devices.filter((device) => {
      const isOnline = ["online", "active"].includes(device.status);
      if (deviceStatusFilter === "online" && !isOnline) return false;
      if (deviceStatusFilter === "offline" && isOnline) return false;

      if (!query) return true;
      return (
        String(device.name || "")
          .toLowerCase()
          .includes(query) ||
        String(device.deviceCode || "")
          .toLowerCase()
          .includes(query) ||
        String(device.ownerName || "")
          .toLowerCase()
          .includes(query) ||
        String(device.fieldName || "")
          .toLowerCase()
          .includes(query)
      );
    });
  }, [devices, deviceSearch, deviceStatusFilter]);

  const handleToggleLockUser = async (user) => {
    const nextActive = !(user.isActive !== false);
    try {
      setUpdatingUserId(user.id);
      const res = await axiosPrivate.patch(`/admin/users/${user.id}/status`, {
        isActive: nextActive,
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.id === user.id ? { ...u, isActive: nextActive } : u
        )
      );
      toast.success(
        res.data?.message ||
          (nextActive ? "Đã mở khóa tài khoản" : "Đã khóa tài khoản")
      );
    } catch (err) {
      toast.error(
        err.response?.data?.message || "Không thể cập nhật trạng thái tài khoản"
      );
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleCreateInviteCode = async (e) => {
    e.preventDefault();
    try {
      setIsCreatingInvite(true);
      const res = await axiosPrivate.post("/admin/invite-codes", {
        code: newInviteCode.trim() || undefined,
        maxUses: Number(newInviteMaxUses) || 5,
        expiresInDays: newInviteDays ? Number(newInviteDays) : null,
        note: newInviteNote.trim() || null,
      });
      if (res.data?.inviteCode) {
        setInviteCodes((prev) => [res.data.inviteCode, ...prev]);
      }
      setNewInviteCode("");
      setNewInviteNote("");
      toast.success(`Đã tạo mã mời: ${res.data?.inviteCode?.code || ""}`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Không thể tạo mã mời");
    } finally {
      setIsCreatingInvite(false);
    }
  };

  const handleDeleteInviteCode = async (id) => {
    try {
      await axiosPrivate.delete(`/admin/invite-codes/${id}`);
      setInviteCodes((prev) => prev.filter((item) => item.id !== id));
      toast.success("Đã xóa mã mời");
    } catch (err) {
      toast.error(err.response?.data?.message || "Không thể xóa mã mời");
    }
  };

  const handleToggleRole = async (user) => {
    const nextRole = user.role === "admin" ? "user" : "admin";

    try {
      setUpdatingUserId(user.id);
      await axiosPrivate.patch(`/admin/users/${user.id}/role`, {
        role: nextRole,
      });

      setUsers((prev) =>
        prev.map((item) =>
          item.id === user.id ? { ...item, role: nextRole } : item
        )
      );

      toast.success(
        `Đã chuyển quyền của ${user.name} sang ${nextRole.toUpperCase()}`
      );
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Không thể cập nhật quyền"
      );
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!userToDelete) return;

    try {
      setUpdatingUserId(userToDelete.id);
      await axiosPrivate.delete(`/admin/users/${userToDelete.id}`);

      setUsers((prev) => prev.filter((item) => item.id !== userToDelete.id));
      toast.success(`Đã xóa tài khoản ${userToDelete.name}`);
      setUserToDelete(null);
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Không thể xóa tài khoản này"
      );
    } finally {
      setUpdatingUserId(null);
    }
  };

  return (
    <main className="min-h-screen bg-paper p-4 text-ink md:p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Header */}
        <header className="flex flex-col justify-between gap-4 border-b border-ink pb-5 sm:flex-row sm:items-end">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-pill bg-signal text-signal-ink">
              <ShieldCheck className="size-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-semibold text-ink">
                Quản trị hệ thống
              </h1>
              <p className="mt-1 text-sm text-ink-muted">
                Quản lý tài khoản người dùng, phân quyền và giám sát toàn bộ
                thiết bị IoT
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className={
                systemStatus.mqttConnected
                  ? "border-green-rule bg-green-soft px-3 py-1 text-xs text-green"
                  : "border-error-rule bg-error-soft px-3 py-1 text-xs text-error"
              }
            >
              {systemStatus.mqttConnected ? (
                <Wifi className="mr-1.5 size-3.5" />
              ) : (
                <WifiOff className="mr-1.5 size-3.5" />
              )}
              MQTT: {systemStatus.mqttConnected ? "Đã kết nối" : "Mất kết nối"}
            </Badge>

            <Badge
              variant="outline"
              className="border-rule-strong bg-paper-2 px-3 py-1 text-xs text-ink-2"
            >
              Uptime: {formatUptime(systemStatus.uptimeSeconds)}
            </Badge>

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isRefreshing}
              onClick={() => loadAdminData(undefined, true)}
              className="furrow-key h-8 px-3 text-xs font-medium hover:bg-paper-3"
            >
              <RefreshCw
                className={`mr-1.5 size-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              />
              Làm mới
            </Button>
          </div>
        </header>

        {/* Summary Strip */}
        <section className="furrow-sheet grid grid-cols-1 divide-y divide-rule overflow-hidden sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
          <div className="p-4">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Tổng người dùng</span>
              <UsersIcon className="size-4 text-ink-muted" />
            </div>
            <p className="num mt-2 text-2xl font-semibold text-ink">
              {users.length || summary.totalUsers}
            </p>
          </div>

          <div className="p-4">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Quản trị viên</span>
              <ShieldCheck className="size-4 text-warn" />
            </div>
            <p className="num mt-2 text-2xl font-semibold text-warn">
              {users.filter((u) => u.role === "admin").length ||
                summary.totalAdmins}
            </p>
          </div>

          <div className="p-4">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Tổng khu vực</span>
              <MapPin className="size-4 text-water" />
            </div>
            <p className="num mt-2 text-2xl font-semibold text-water">
              {summary.totalFields}
            </p>
          </div>

          <div className="p-4">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Thiết bị trực tuyến</span>
              <Cpu className="size-4 text-green" />
            </div>
            <p className="num mt-2 text-2xl font-semibold text-green">
              {summary.onlineDevices} / {summary.totalDevices}
            </p>
          </div>
        </section>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={activeTab === "users" ? "default" : "outline"}
            onClick={() => setActiveTab("users")}
            className={
              activeTab === "users"
                ? "furrow-key-primary h-9 px-4 text-xs font-medium"
                : "furrow-key h-9 px-4 text-xs font-medium hover:bg-paper-3"
            }
          >
            <UsersIcon className="mr-1.5 size-3.5" />
            Quản lý tài khoản ({users.length})
          </Button>

          <Button
            type="button"
            size="sm"
            variant={activeTab === "devices" ? "default" : "outline"}
            onClick={() => setActiveTab("devices")}
            className={
              activeTab === "devices"
                ? "furrow-key-primary h-9 px-4 text-xs font-medium"
                : "furrow-key h-9 px-4 text-xs font-medium hover:bg-paper-3"
            }
          >
            <Cpu className="mr-1.5 size-3.5" />
            Thiết bị toàn hệ thống ({devices.length})
          </Button>

          <Button
            type="button"
            size="sm"
            variant={activeTab === "invites" ? "default" : "outline"}
            onClick={() => setActiveTab("invites")}
            className={
              activeTab === "invites"
                ? "furrow-key-primary h-9 px-4 text-xs font-medium"
                : "furrow-key h-9 px-4 text-xs font-medium hover:bg-paper-3"
            }
          >
            <KeyRound className="mr-1.5 size-3.5" />
            Mã mời đăng ký ({inviteCodes.length})
          </Button>

          <Button
            type="button"
            size="sm"
            variant={activeTab === "audit" ? "default" : "outline"}
            onClick={() => setActiveTab("audit")}
            className={
              activeTab === "audit"
                ? "furrow-key-primary h-9 px-4 text-xs font-medium"
                : "furrow-key h-9 px-4 text-xs font-medium hover:bg-paper-3"
            }
          >
            <ScrollText className="mr-1.5 size-3.5" />
            Nhật ký quản trị ({auditLogs.length})
          </Button>
        </div>

        {activeTab === "users" ? (
          <Card className="furrow-sheet overflow-hidden text-ink shadow-none">
            <CardHeader className="flex flex-col justify-between gap-4 border-b border-ink p-4 sm:flex-row sm:items-center">
              <CardTitle className="font-display text-base font-semibold text-ink">
                Danh sách tài khoản ({filteredUsers.length})
              </CardTitle>

              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm theo tên hoặc email…"
                  className="h-9 rounded-pill border-rule-strong bg-paper pl-9 text-sm text-ink placeholder:text-ink-muted"
                />
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {isLoading ? (
                <div className="flex min-h-56 items-center justify-center text-sm text-ink-muted">
                  <LoaderCircle className="mr-2 size-4 motion-safe:animate-spin" />
                  Đang tải danh sách người dùng…
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="p-8 text-center text-sm text-ink-muted">
                  Không tìm thấy người dùng nào phù hợp.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-rule bg-paper text-xs font-medium text-ink-muted">
                      <tr>
                        <th className="px-4 py-3 font-medium">Mã</th>
                        <th className="px-4 py-3 font-medium">Họ tên</th>
                        <th className="px-4 py-3 font-medium">Email</th>
                        <th className="px-4 py-3 font-medium">Vai trò</th>
                        <th className="px-4 py-3 text-center font-medium">
                          Khu vực
                        </th>
                        <th className="px-4 py-3 text-center font-medium">
                          Thiết bị
                        </th>
                        <th className="px-4 py-3 text-right font-medium">
                          Thao tác
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {filteredUsers.map((user) => (
                        <tr
                          key={user.id}
                          className="transition-colors hover:bg-paper"
                        >
                          <td className="num px-4 py-3 text-ink-muted">
                            #{user.id}
                          </td>
                          <td className="px-4 py-3 font-medium text-ink">
                            {user.name}
                          </td>
                          <td className="px-4 py-3 text-ink-2">{user.email}</td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1">
                              <Badge
                                variant="outline"
                                className={
                                  user.role === "admin"
                                    ? "border-warn-rule bg-warn-soft capitalize text-warn"
                                    : "border-green-rule bg-green-soft capitalize text-green"
                                }
                              >
                                {user.role || "user"}
                              </Badge>
                              {user.isActive === false && (
                                <Badge
                                  variant="outline"
                                  className="border-error-rule bg-error-soft text-error"
                                >
                                  Đã khóa
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="num px-4 py-3 text-center text-ink-2">
                            {user.fieldCount ?? 0}
                          </td>
                          <td className="num px-4 py-3 text-center text-ink-2">
                            {user.deviceCount ?? 0}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={updatingUserId === user.id}
                                onClick={() => handleToggleRole(user)}
                                className="furrow-key h-8 px-3 text-xs font-medium hover:bg-paper-3"
                              >
                                Đổi sang{" "}
                                {user.role === "admin" ? "User" : "Admin"}
                              </Button>

                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                title={
                                  user.isActive === false
                                    ? "Mở khóa tài khoản"
                                    : "Khóa tài khoản"
                                }
                                disabled={updatingUserId === user.id}
                                onClick={() => handleToggleLockUser(user)}
                                className={
                                  user.isActive === false
                                    ? "h-8 rounded-pill border-green-rule bg-green-soft px-2.5 text-xs text-green hover:opacity-90"
                                    : "h-8 rounded-pill border-warn-rule bg-warn-soft px-2.5 text-xs text-warn hover:opacity-90"
                                }
                              >
                                {user.isActive === false ? (
                                  <Unlock className="size-3.5" />
                                ) : (
                                  <Lock className="size-3.5" />
                                )}
                              </Button>

                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                aria-label={`Xóa tài khoản ${user.name}`}
                                disabled={updatingUserId === user.id}
                                onClick={() => setUserToDelete(user)}
                                className="h-8 rounded-pill border-error-rule bg-error-soft px-2.5 text-error hover:opacity-90"
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        ) : activeTab === "devices" ? (
          <Card className="furrow-sheet overflow-hidden text-ink shadow-none">
            <CardHeader className="flex flex-col justify-between gap-4 border-b border-ink p-4 lg:flex-row lg:items-center">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="font-display text-base font-semibold text-ink">
                  Thiết bị toàn hệ thống ({filteredDevices.length})
                </CardTitle>

                <div className="flex gap-1.5">
                  {[
                    { key: "all", label: "Tất cả" },
                    { key: "online", label: "Trực tuyến" },
                    { key: "offline", label: "Ngoại tuyến" },
                  ].map((item) => (
                    <Button
                      key={item.key}
                      type="button"
                      size="sm"
                      variant={
                        deviceStatusFilter === item.key ? "default" : "outline"
                      }
                      onClick={() => setDeviceStatusFilter(item.key)}
                      className={
                        deviceStatusFilter === item.key
                          ? "furrow-key-primary h-7 px-2.5 text-xs"
                          : "furrow-key h-7 px-2.5 text-xs hover:bg-paper-3"
                      }
                    >
                      {item.label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
                <Input
                  value={deviceSearch}
                  onChange={(e) => setDeviceSearch(e.target.value)}
                  placeholder="Tìm thiết bị, mã MQTT, chủ sở hữu…"
                  className="h-9 rounded-pill border-rule-strong bg-paper pl-9 text-sm text-ink placeholder:text-ink-muted"
                />
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {isLoading ? (
                <div className="flex min-h-56 items-center justify-center text-sm text-ink-muted">
                  <LoaderCircle className="mr-2 size-4 motion-safe:animate-spin" />
                  Đang tải danh sách thiết bị…
                </div>
              ) : filteredDevices.length === 0 ? (
                <div className="p-8 text-center text-sm text-ink-muted">
                  Không có thiết bị nào phù hợp bộ lọc.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-rule bg-paper text-xs font-medium text-ink-muted">
                      <tr>
                        <th className="px-4 py-3 font-medium">Thiết bị</th>
                        <th className="px-4 py-3 font-medium">Mã MQTT</th>
                        <th className="px-4 py-3 font-medium">Chủ sở hữu</th>
                        <th className="px-4 py-3 font-medium">Khu vực</th>
                        <th className="px-4 py-3 font-medium">Chế độ</th>
                        <th className="px-4 py-3 font-medium">Trạng thái</th>
                        <th className="px-4 py-3 font-medium">
                          Dữ liệu gần nhất
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {filteredDevices.map((device) => {
                        const isOnline = ["online", "active"].includes(
                          device.status
                        );
                        return (
                          <tr
                            key={device.id}
                            className="transition-colors hover:bg-paper"
                          >
                            <td className="px-4 py-3 font-medium text-ink">
                              {device.name}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-ink-2">
                              {device.deviceCode || "—"}
                            </td>
                            <td className="px-4 py-3">
                              <div className="text-ink">{device.ownerName}</div>
                              <div className="text-xs text-ink-muted">
                                {device.ownerEmail}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-ink-2">
                              {device.fieldName}
                            </td>
                            <td className="px-4 py-3">
                              <Badge
                                variant="outline"
                                className="border-rule-strong bg-paper-2 text-xs uppercase text-ink-2"
                              >
                                {device.irrigationMode} ({device.threshold}%)
                              </Badge>
                            </td>
                            <td className="px-4 py-3">
                              <Badge
                                variant="outline"
                                className={
                                  isOnline
                                    ? "border-green-rule bg-green-soft text-green"
                                    : "border-error-rule bg-error-soft text-error"
                                }
                              >
                                {isOnline ? "Trực tuyến" : "Ngoại tuyến"}
                              </Badge>
                            </td>
                            <td className="num px-4 py-3 text-xs text-ink-muted">
                              {formatDateTime(device.lastTelemetryAt)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        ) : activeTab === "invites" ? (
          <div className="space-y-4">
            <Card className="furrow-sheet text-ink shadow-none">
              <CardHeader className="border-b border-rule p-4">
                <CardTitle className="font-display text-base font-semibold text-ink">
                  Tạo mã mời đăng ký mới
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4">
                <form
                  onSubmit={handleCreateInviteCode}
                  className="grid gap-3 sm:grid-cols-4"
                >
                  <Input
                    value={newInviteCode}
                    onChange={(e) => setNewInviteCode(e.target.value)}
                    placeholder="Để trống để tự sinh mã"
                    className="num h-9 rounded-pill border-rule-strong bg-paper text-xs"
                  />
                  <Input
                    type="number"
                    min="1"
                    max="1000"
                    value={newInviteMaxUses}
                    onChange={(e) => setNewInviteMaxUses(e.target.value)}
                    placeholder="Số lượt tối đa"
                    className="num h-9 rounded-pill border-rule-strong bg-paper text-xs"
                  />
                  <Input
                    type="number"
                    min="1"
                    max="365"
                    value={newInviteDays}
                    onChange={(e) => setNewInviteDays(e.target.value)}
                    placeholder="Hiệu lực (ngày)"
                    className="num h-9 rounded-pill border-rule-strong bg-paper text-xs"
                  />
                  <Button
                    type="submit"
                    disabled={isCreatingInvite}
                    className="furrow-key-primary h-9 gap-1.5 text-xs font-medium"
                  >
                    {isCreatingInvite ? (
                      <LoaderCircle className="size-3.5 animate-spin" />
                    ) : (
                      <Plus className="size-3.5" />
                    )}
                    Tạo mã mời
                  </Button>
                  <div className="sm:col-span-4">
                    <Input
                      value={newInviteNote}
                      onChange={(e) => setNewInviteNote(e.target.value)}
                      placeholder="Ghi chú (VD: Cấp cho HTX Rau Sạch Đà Lạt)"
                      className="h-9 rounded-pill border-rule-strong bg-paper text-xs"
                    />
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card className="furrow-sheet overflow-hidden text-ink shadow-none">
              <CardContent className="p-0">
                {inviteCodes.length === 0 ? (
                  <p className="p-8 text-center text-sm text-ink-muted">
                    Chưa có mã mời động nào trong cơ sở dữ liệu.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-rule bg-paper text-xs text-ink-muted">
                        <tr>
                          <th className="px-4 py-3 font-medium">Mã mời</th>
                          <th className="px-4 py-3 font-medium">Lượt dùng</th>
                          <th className="px-4 py-3 font-medium">Hết hạn</th>
                          <th className="px-4 py-3 font-medium">Ghi chú</th>
                          <th className="px-4 py-3 text-right font-medium">
                            Thao tác
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-rule">
                        {inviteCodes.map((ic) => (
                          <tr key={ic.id} className="hover:bg-paper">
                            <td className="num px-4 py-3 font-semibold text-ink">
                              {ic.code}
                            </td>
                            <td className="num px-4 py-3 text-ink-2">
                              {ic.usedCount} / {ic.maxUses}
                            </td>
                            <td className="num px-4 py-3 text-xs text-ink-muted">
                              {ic.expiresAt
                                ? formatDateTime(ic.expiresAt)
                                : "Không giới hạn"}
                            </td>
                            <td className="px-4 py-3 text-xs text-ink-2">
                              {ic.note || "--"}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="flex justify-end gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(ic.code);
                                    toast.success(`Đã copy mã ${ic.code}`);
                                  }}
                                  className="furrow-key h-8 px-2.5 text-xs"
                                >
                                  <Copy className="size-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleDeleteInviteCode(ic.id)}
                                  className="h-8 rounded-pill border-error-rule bg-error-soft px-2.5 text-error"
                                >
                                  <Trash2 className="size-3.5" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        ) : (
          <Card className="furrow-sheet overflow-hidden text-ink shadow-none">
            <CardHeader className="border-b border-ink p-4">
              <CardTitle className="font-display text-base font-semibold text-ink">
                Nhật ký quản trị & thao tác hệ thống ({auditLogs.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {auditLogs.length === 0 ? (
                <p className="p-8 text-center text-sm text-ink-muted">
                  Chưa có bản ghi nhật ký nào.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-rule bg-paper text-xs text-ink-muted">
                      <tr>
                        <th className="px-4 py-3 font-medium">Thời gian</th>
                        <th className="px-4 py-3 font-medium">Người thực hiện</th>
                        <th className="px-4 py-3 font-medium">Hành động</th>
                        <th className="px-4 py-3 font-medium">Đối tượng</th>
                        <th className="px-4 py-3 font-medium">IP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {auditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-paper">
                          <td className="num whitespace-nowrap px-4 py-2.5 text-xs text-ink-muted">
                            {formatDateTime(log.createdAt)}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-ink">
                              {log.userName}
                            </div>
                            {log.userEmail && (
                              <div className="text-xs text-ink-muted">
                                {log.userEmail}
                              </div>
                            )}
                          </td>
                          <td className="num px-4 py-2.5 text-xs font-medium text-ink">
                            {log.action}
                          </td>
                          <td className="max-w-xs truncate px-4 py-2.5 text-xs text-ink-2">
                            {log.targetType ? `${log.targetType} #${log.targetId || ""}` : "--"}{" "}
                            {log.details ? `· ${log.details}` : ""}
                          </td>
                          <td className="num px-4 py-2.5 text-xs text-ink-muted">
                            {log.ipAddress || "--"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(userToDelete)}
        title="Xóa tài khoản người dùng"
        description={`Bạn có chắc chắn muốn xóa tài khoản "${userToDelete?.name || ""}" (${userToDelete?.email || ""}) không?`}
        confirmLabel="Xóa tài khoản"
        isLoading={Boolean(
          userToDelete && updatingUserId === userToDelete.id
        )}
        onConfirm={handleConfirmDeleteUser}
        onCancel={() => setUserToDelete(null)}
      />
    </main>
  );
};

export default Admin;
