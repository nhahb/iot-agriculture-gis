import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CircleAlert,
  Info,
  Trash2,
} from "lucide-react";

import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { useNotificationContext } from "@/context/NotificationContext";

const severityStyles = {
  critical: {
    icon: CircleAlert,
    label: "Nghiêm trọng",
    iconClass: "border-error-rule bg-error-soft text-error",
    badge: "border-error-rule bg-error-soft text-error",
  },
  warning: {
    icon: AlertTriangle,
    label: "Cảnh báo",
    iconClass: "border-warn-rule bg-warn-soft text-warn",
    badge: "border-warn-rule bg-warn-soft text-warn",
  },
  info: {
    icon: Info,
    label: "Thông tin",
    iconClass: "border-water-rule bg-water-soft text-water",
    badge: "border-water-rule bg-water-soft text-water",
  },
};

const SEVERITY_FILTERS = [
  { key: "all", label: "Tất cả mức độ" },
  { key: "critical", label: "Nghiêm trọng" },
  { key: "warning", label: "Cảnh báo" },
  { key: "info", label: "Thông tin" },
];

const formatDate = (value) => {
  if (!value) return "Không xác định";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Không xác định";

  return date.toLocaleString("vi-VN");
};

const Notifications = () => {
  const {
    notifications,
    unreadCount,
    isLoading,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    deleteReadNotifications,
  } = useNotificationContext();

  const [alarmTab, setAlarmTab] = useState("all");
  const [readFilter, setReadFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [confirmClearReadOpen, setConfirmClearReadOpen] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const readCount = useMemo(
    () => notifications.length - unreadCount,
    [notifications.length, unreadCount]
  );

  const activeAlarmCount = useMemo(
    () =>
      notifications.filter((n) => {
        const isRead = Boolean(n.is_read ?? n.isRead);
        const sev = String(n.severity || "info").toLowerCase();
        return !isRead && (sev === "critical" || sev === "warning");
      }).length,
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    return notifications.filter((notification) => {
      const isRead = Boolean(notification.is_read ?? notification.isRead);
      const sev = String(notification.severity || "info").toLowerCase();

      if (alarmTab === "active") {
        if (isRead || (sev !== "critical" && sev !== "warning")) return false;
      }

      if (readFilter === "unread" && isRead) {
        return false;
      }

      if (severityFilter !== "all" && sev !== severityFilter) {
        return false;
      }

      return true;
    });
  }, [notifications, alarmTab, readFilter, severityFilter]);

  const handleMarkAsRead = async (notification) => {
    const isRead = Boolean(notification.is_read ?? notification.isRead);
    if (isRead) return;

    try {
      await markAsRead(notification.id);
    } catch (error) {
      console.error(error);
      toast.error("Không thể cập nhật thông báo");
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await markAllAsRead();
      toast.success("Đã đánh dấu tất cả là đã đọc");
    } catch (error) {
      console.error(error);
      toast.error("Không thể cập nhật thông báo");
    }
  };

  const handleDeleteOne = async (event, notificationId) => {
    event.stopPropagation();
    setDeletingId(notificationId);
    try {
      await deleteNotification(notificationId);
      toast.success("Đã xóa thông báo");
    } catch (error) {
      console.error(error);
      toast.error("Không thể xóa thông báo");
    } finally {
      setDeletingId(null);
    }
  };

  const handleClearRead = async () => {
    try {
      const result = await deleteReadNotifications();
      const count = result?.deletedCount ?? readCount;
      toast.success(`Đã xóa ${count} thông báo đã đọc`);
    } catch (error) {
      console.error(error);
      toast.error("Không thể xóa thông báo đã đọc");
    } finally {
      setConfirmClearReadOpen(false);
    }
  };

  return (
    <main className="min-h-screen bg-paper p-4 text-ink md:p-6">
      <div className="mx-auto max-w-5xl space-y-5">
        <header className="flex flex-col justify-between gap-4 border-b border-ink pb-5 sm:flex-row sm:items-end">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-pill bg-signal text-signal-ink">
              <Bell className="size-5" />
            </div>

            <div>
              <h1 className="font-display text-2xl font-semibold text-ink">
                Cảnh báo & Sự kiện
              </h1>

              <p className="mt-1 text-sm text-ink-muted">
                <span className="num font-medium text-error">
                  {activeAlarmCount}
                </span>{" "}
                cảnh báo đang mở ·{" "}
                <span className="num font-medium text-ink">{unreadCount}</span>{" "}
                chưa đọc ·{" "}
                <span className="num font-medium text-ink">
                  {notifications.length}
                </span>{" "}
                tổng cộng
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={unreadCount === 0}
              onClick={handleMarkAllAsRead}
              className="furrow-key h-9 px-3.5 text-xs font-medium hover:bg-paper-3"
            >
              <CheckCheck className="mr-1.5 size-4" />
              Đánh dấu tất cả đã đọc
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={readCount === 0}
              onClick={() => setConfirmClearReadOpen(true)}
              className="furrow-key h-9 px-3.5 text-xs font-medium text-error hover:bg-error-soft"
            >
              <Trash2 className="mr-1.5 size-4" />
              Xóa đã đọc ({readCount})
            </Button>
          </div>
        </header>

        {/* Alarm View Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-rule pb-3">
          <button
            type="button"
            onClick={() => setAlarmTab("active")}
            className={`inline-flex items-center gap-2 rounded-pill px-4 py-1.5 text-sm font-medium transition-colors ${
              alarmTab === "active"
                ? "bg-ink text-paper-2"
                : "border border-rule bg-paper-2 text-ink-2 hover:bg-paper-3"
            }`}
          >
            <AlertTriangle className="size-4" />
            Cảnh báo đang mở ({activeAlarmCount})
          </button>
          <button
            type="button"
            onClick={() => setAlarmTab("all")}
            className={`inline-flex items-center gap-2 rounded-pill px-4 py-1.5 text-sm font-medium transition-colors ${
              alarmTab === "all"
                ? "bg-ink text-paper-2"
                : "border border-rule bg-paper-2 text-ink-2 hover:bg-paper-3"
            }`}
          >
            <Bell className="size-4" />
            Lịch sử sự kiện ({notifications.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant={readFilter === "all" ? "default" : "outline"}
              onClick={() => setReadFilter("all")}
              className={
                readFilter === "all"
                  ? "furrow-key-primary h-9 px-3.5 text-xs font-medium"
                  : "furrow-key h-9 px-3.5 text-xs font-medium hover:bg-paper-3"
              }
            >
              Tất cả
            </Button>

            <Button
              type="button"
              size="sm"
              variant={readFilter === "unread" ? "default" : "outline"}
              onClick={() => setReadFilter("unread")}
              className={
                readFilter === "unread"
                  ? "furrow-key-primary h-9 px-3.5 text-xs font-medium"
                  : "furrow-key h-9 px-3.5 text-xs font-medium hover:bg-paper-3"
              }
            >
              Chưa đọc ({unreadCount})
            </Button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SEVERITY_FILTERS.map((item) => (
              <Button
                key={item.key}
                type="button"
                size="sm"
                variant={severityFilter === item.key ? "default" : "outline"}
                onClick={() => setSeverityFilter(item.key)}
                className={
                  severityFilter === item.key
                    ? "furrow-key-primary h-8 px-3 text-xs font-medium"
                    : "furrow-key h-8 px-3 text-xs font-medium hover:bg-paper-3"
                }
              >
                {item.label}
              </Button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="furrow-sheet p-10 text-center text-sm text-ink-muted">
            Đang tải thông báo…
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center rounded-card border border-dashed border-rule-strong bg-paper-2 p-8 text-center">
            <Bell className="mb-3 size-8 text-ink-muted" />

            <p className="font-medium text-ink">
              Không có thông báo phù hợp bộ lọc
            </p>

            <p className="mt-1 text-sm text-ink-muted">
              Các cảnh báo và sự kiện từ thiết bị sẽ xuất hiện tại đây.
            </p>
          </div>
        ) : (
          <div className="furrow-ruled divide-y divide-rule overflow-hidden rounded-b-card border-x border-b border-rule bg-paper-2">
            {filteredNotifications.map((notification) => {
              const severity =
                severityStyles[notification.severity] || severityStyles.info;
              const SeverityIcon = severity.icon;
              const isRead = Boolean(
                notification.is_read ?? notification.isRead
              );

              return (
                <div
                  key={notification.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleMarkAsRead(notification)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleMarkAsRead(notification);
                    }
                  }}
                  className={`relative flex w-full cursor-pointer items-start gap-3.5 px-4 py-4 text-left transition-colors hover:bg-paper-3 ${
                    isRead ? "bg-paper-2" : "bg-signal-soft/45"
                  }`}
                >
                  {!isRead && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 w-1 bg-signal"
                    />
                  )}

                  <div
                    className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-pill border ${severity.iconClass}`}
                  >
                    <SeverityIcon className="size-4.5" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-sm font-semibold text-ink">
                          {notification.title}
                        </h2>

                        <span
                          className={`rounded-pill border px-2 py-0.5 text-xs font-medium ${severity.badge}`}
                        >
                          {severity.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="num text-xs text-ink-muted">
                          {formatDate(
                            notification.created_at ?? notification.createdAt
                          )}
                        </span>

                        <button
                          type="button"
                          title="Xóa thông báo"
                          disabled={deletingId === notification.id}
                          onClick={(e) => handleDeleteOne(e, notification.id)}
                          className="rounded-md p-1 text-ink-muted transition-colors hover:bg-error-soft hover:text-error disabled:opacity-50"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-1 text-sm leading-6 text-ink-2">
                      {notification.message}
                    </p>

                    {(notification.field_name || notification.device_name) && (
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
                        {notification.field_name && (
                          <span>Khu vực: {notification.field_name}</span>
                        )}

                        {notification.device_name && (
                          <span>Thiết bị: {notification.device_name}</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmClearReadOpen}
        title="Xóa thông báo đã đọc?"
        description={`Bạn sắp xóa vĩnh viễn ${readCount} thông báo đã đọc. Các thông báo chưa đọc vẫn được giữ lại.`}
        confirmLabel="Xóa đã đọc"
        onConfirm={handleClearRead}
        onCancel={() => setConfirmClearReadOpen(false)}
      />
    </main>
  );
};

export default Notifications;
