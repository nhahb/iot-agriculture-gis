import { useState } from "react";
import useAxiosPrivate from "@/hooks/useAxiosPrivate";

const useDevice = () => {
  const axiosPrivate = useAxiosPrivate();
  const [devices, setDevices] = useState([]);

  const createDevice = async (deviceData) => {
    const response = await axiosPrivate.post("/device", deviceData);
    const created = response.data.device;
    setDevices((prevDevices) => [...prevDevices, created]);
    return created;
  };

  const fetchDevices = async (fieldId) => {
    if (!fieldId) {
      setDevices([]);
      return [];
    }

    const response = await axiosPrivate.get("/device", {
      params: { fieldId },
    });

    const fetchedDevices = response.data.devices ?? [];
    setDevices(fetchedDevices);
    return fetchedDevices;
  };

  const updateDevice = async (deviceId, deviceData) => {
    const response = await axiosPrivate.put(`/device/${deviceId}`, deviceData);
    const updatedDevice = response.data.device;

    setDevices((previousDevices) =>
      previousDevices.map((device) =>
        Number(device.id) === Number(deviceId)
          ? { ...device, ...updatedDevice }
          : device
      )
    );

    return updatedDevice;
  };

  const deleteDevice = async (deviceId) => {
    await axiosPrivate.delete(`/device/${deviceId}`);
    setDevices((previousDevices) =>
      previousDevices.filter(
        (device) => Number(device.id) !== Number(deviceId)
      )
    );
  };

  const controlPump = async (deviceId, nextPumpState) => {
    const pump = nextPumpState ? "on" : "off";
    const response = await axiosPrivate.patch(`/device/${deviceId}/pump`, {
      pump,
    });
    return response.data;
  };

  const controlMode = async (deviceId, mode) => {
    const response = await axiosPrivate.patch(`/device/${deviceId}/mode`, {
      mode,
    });

    const updatedDevice = response.data.device;

    setDevices((previousDevices) =>
      previousDevices.map((device) =>
        Number(device.id) === Number(deviceId)
          ? {
              ...device,
              irrigation_mode: updatedDevice.irrigation_mode,
            }
          : device
      )
    );

    return updatedDevice;
  };

  const controlThreshold = async (deviceId, threshold) => {
    const response = await axiosPrivate.patch(
      `/device/${deviceId}/threshold`,
      { threshold }
    );

    const updatedDevice = response.data.device;

    setDevices((previousDevices) =>
      previousDevices.map((device) =>
        Number(device.id) === Number(deviceId)
          ? {
              ...device,
              threshold: updatedDevice.threshold,
            }
          : device
      )
    );

    return updatedDevice;
  };

  return {
    devices,
    setDevices,
    createDevice,
    fetchDevices,
    updateDevice,
    deleteDevice,
    controlPump,
    controlMode,
    controlThreshold,
  };
};

export default useDevice;
