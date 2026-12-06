import { useEffect } from "react";
import { toast } from "sonner";

import socket from "@/api/socket";
import useAuth from "@/hooks/useAuth";

const useSensorSocket = ({ fieldId, setDevices, setNotifications }) => {
  const { auth } = useAuth();

  useEffect(() => {
    if (!fieldId || !auth?.accessToken) return;

    const roomFieldId = Number(fieldId);
    if (!Number.isInteger(roomFieldId) || roomFieldId <= 0) {
      return;
    }

    const tokenChanged = socket.auth?.token !== auth.accessToken;
    socket.auth = { token: auth.accessToken };
    if (socket.connected && tokenChanged) {
      socket.disconnect().connect();
    }

    const joinFieldRoom = () => {
      socket.emit("field:join", roomFieldId);
    };

    const handleSensorUpdate = (sensorData) => {
      if (Number(sensorData.fieldId) !== roomFieldId) {
        return;
      }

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
      if (Number(statusData.fieldId) !== roomFieldId) {
        return;
      }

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
              irrigationMode: statusData.irrigationMode,
              threshold: statusData.threshold,
              offThreshold: statusData.offThreshold,
            },
          };
        })
      );
    };

    const handleNotification = (notification) => {
      const notificationFieldId = Number(
        notification.fieldId ?? notification.field_id
      );

      if (notificationFieldId !== roomFieldId) {
        return;
      }

      if (typeof setNotifications === "function") {
        setNotifications((currentNotifications) => {
          const alreadyExists = currentNotifications.some(
            (item) => Number(item.id) === Number(notification.id)
          );
          if (alreadyExists) return currentNotifications;
          return [notification, ...currentNotifications];
        });
      }

      const message =
        notification.message || notification.title || "Có thông báo mới";

      switch (notification.severity) {
        case "critical":
          toast.error(message);
          break;
        case "warning":
          toast.warning(message);
          break;
        default:
          toast.info(message);
          break;
      }
    };

    const handleConnect = () => {
      joinFieldRoom();
    };

    socket.on("connect", handleConnect);
    socket.on("sensor:update", handleSensorUpdate);
    socket.on("device:status", handleDeviceStatus);
    socket.on("notification:new", handleNotification);

    if (!socket.connected) {
      socket.connect();
    } else {
      joinFieldRoom();
    }

    return () => {
      socket.emit("field:leave", roomFieldId);
      socket.off("sensor:update", handleSensorUpdate);
      socket.off("device:status", handleDeviceStatus);
      socket.off("notification:new", handleNotification);
      socket.off("connect", handleConnect);
    };
  }, [fieldId, auth?.accessToken, setDevices, setNotifications]);
};

export default useSensorSocket;
