import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import useAxiosPrivate from "@/hooks/useAxiosPrivate";
import useAuth from "@/hooks/useAuth";

const NotificationContext = createContext(null);

const isNotificationUnread = (notification) => {
  const value = notification.is_read ?? notification.isRead ?? 0;
  return Number(value) === 0;
};

export const NotificationProvider = ({ children }) => {
  const axiosPrivate = useAxiosPrivate();
  const { auth } = useAuth();

  const [notifications, setNotifications] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  const fetchNotifications = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await axiosPrivate.get("/notification");
      const receivedNotifications = response.data.notifications || [];
      setNotifications(receivedNotifications);
      return response.data;
    } finally {
      setIsLoading(false);
    }
  }, [axiosPrivate]);

  const addNotification = useCallback((notification) => {
    if (!notification) return;

    setNotifications((currentNotifications) => {
      const alreadyExists = currentNotifications.some(
        (item) => Number(item.id) === Number(notification.id)
      );

      if (alreadyExists) {
        return currentNotifications;
      }

      return [notification, ...currentNotifications];
    });
  }, []);

  const markAsRead = useCallback(
    async (notificationId) => {
      await axiosPrivate.patch(`/notification/${notificationId}/read`);

      setNotifications((currentNotifications) =>
        currentNotifications.map((notification) => {
          if (Number(notification.id) !== Number(notificationId)) {
            return notification;
          }

          return {
            ...notification,
            is_read: 1,
            isRead: 1,
          };
        })
      );
    },
    [axiosPrivate]
  );

  const markAllAsRead = useCallback(async () => {
    await axiosPrivate.patch("/notification/read-all");

    setNotifications((currentNotifications) =>
      currentNotifications.map((notification) => ({
        ...notification,
        is_read: 1,
        isRead: 1,
      }))
    );
  }, [axiosPrivate]);

  const deleteNotification = useCallback(
    async (notificationId) => {
      await axiosPrivate.delete(`/notification/${notificationId}`);

      setNotifications((currentNotifications) =>
        currentNotifications.filter(
          (notification) => Number(notification.id) !== Number(notificationId)
        )
      );
    },
    [axiosPrivate]
  );

  const deleteReadNotifications = useCallback(async () => {
    const response = await axiosPrivate.delete("/notification/read");

    setNotifications((currentNotifications) =>
      currentNotifications.filter(isNotificationUnread)
    );

    return response.data;
  }, [axiosPrivate]);

  const unreadCount = useMemo(
    () => notifications.filter(isNotificationUnread).length,
    [notifications]
  );

  useEffect(() => {
    if (!auth?.accessToken) {
      setNotifications([]);
      return;
    }

    fetchNotifications().catch((error) => {
      console.error("Không thể tải thông báo:", error);
    });
  }, [auth?.accessToken, fetchNotifications]);

  const value = useMemo(
    () => ({
      notifications,
      setNotifications,
      unreadCount,
      isLoading,
      fetchNotifications,
      addNotification,
      markAsRead,
      markAllAsRead,
      deleteNotification,
      deleteReadNotifications,
    }),
    [
      notifications,
      unreadCount,
      isLoading,
      fetchNotifications,
      addNotification,
      markAsRead,
      markAllAsRead,
      deleteNotification,
      deleteReadNotifications,
    ]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotificationContext = () => {
  const context = useContext(NotificationContext);

  if (!context) {
    throw new Error(
      "useNotificationContext phải được sử dụng bên trong NotificationProvider"
    );
  }

  return context;
};

export default NotificationContext;
