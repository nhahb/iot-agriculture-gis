import "maplibre-gl/dist/maplibre-gl.css";
import "@mapbox/mapbox-gl-draw/dist/mapbox-gl-draw.css";
import * as turf from "@turf/turf";
import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Crosshair, History, Layers, Radio } from "lucide-react";
import { toast } from "sonner";

import useMap from "@/hooks/useMap";
import useAxiosPrivate from "@/hooks/useAxiosPrivate";
import useField from "@/hooks/Field/useField";
import useDevice from "@/hooks/Device/useDevice";
import useSensorSocket from "@/hooks/useSensorSocket";
import { useNotificationContext } from "@/context/NotificationContext";

import FieldSidebar from "@/components/field/FieldSidebar";
import FieldCreateDialog from "@/components/field/FieldCreateDialog";
import FieldEditDialog from "@/components/field/FieldEditDialog";
import FieldInfoPanel from "@/components/field/FieldInfoPanel";
import DeviceCreatePanel from "@/components/device/DeviceCreatePanel";
import DeviceDataPanel from "@/components/device/DeviceDataPanel";
import DeviceHistoryModal from "@/components/device/DeviceHistoryModal";
import MapAddressSearch from "@/components/map/MapAddressSearch";

import { updateFieldLayers } from "@/map/fieldLayers";
import { updateDeviceLayers } from "@/map/deviceLayers";
import {
  updateSensorHeatmapLayer,
  removeSensorHeatmapLayer,
} from "@/map/heatmapLayers";

const Dashboard = () => {
  const mapContainerRef = useRef(null);
  const mapLoadedRef = useRef(false);
  const isEditingRef = useRef(false);
  const selectedFieldRef = useRef(null);
  const deviceCreateModeRef = useRef(false);
  const batchPlaceModeRef = useRef(false);
  const pendingDeviceDrawIdRef = useRef(null);
  const pendingBatchDrawIdsRef = useRef([]);
  const lastValidDevicePointRef = useRef(null);
  const devicesRef = useRef([]);

  const [pendingFeature, setPendingFeature] = useState(null);
  const [editingFeature, setEditingFeature] = useState(null);
  const [selectedField, setSelectedField] = useState(null);
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [deviceCreateMode, setDeviceCreateMode] = useState(false);
  const [batchPlaceMode, setBatchPlaceMode] = useState(false);
  const [pendingDevicePoints, setPendingDevicePoints] = useState([]);
  const [isCreatingDevice, setIsCreatingDevice] = useState(false);
  const [pendingDevicePoint, setPendingDevicePoint] = useState(null);
  const [deviceName, setDeviceName] = useState("");
  const [deviceCode, setDeviceCode] = useState("");
  const [deviceType, setDeviceType] = useState("sensor");
  const [fieldAddress, setFieldAddress] = useState("");
  const [fieldName, setFieldName] = useState("");
  const [heatmapEnabled, setHeatmapEnabled] = useState(false);
  const [heatmapMetric, setHeatmapMetric] = useState("soilAdc");
  const [heatmapAlgorithm, setHeatmapAlgorithm] = useState("kriging");
  const [heatmapInfo, setHeatmapInfo] = useState(null);
  const [heatmapMode, setHeatmapMode] = useState("live");
  const [timelineFrames, setTimelineFrames] = useState([]);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineIndex, setTimelineIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [basemapMode, setBasemapMode] = useState("satellite");
  const [mapStatusFilter, setMapStatusFilter] = useState("all");
  const [isLocatingUser, setIsLocatingUser] = useState(false);

  const axiosPrivate = useAxiosPrivate();
  const { setNotifications } = useNotificationContext();
  const { mapRef, drawRef } = useMap(mapContainerRef);
  const { fields, fetchFields, createField, updateField, deleteField } =
    useField();
  const {
    devices,
    setDevices,
    createDevice,
    fetchDevices,
    controlPump,
    controlMode,
    controlThreshold,
  } = useDevice();

  useSensorSocket({
    fieldId: selectedField ? selectedField.properties.id : null,
    setDevices,
    setNotifications,
  });

  const isPointInPolygon = (pointFeature) => {
    const currentSelectedField = selectedFieldRef.current;
    if (!currentSelectedField) return false;
    const point = turf.point(pointFeature.geometry.coordinates);
    const polygon = turf.polygon(currentSelectedField.geometry.coordinates);
    return turf.booleanPointInPolygon(point, polygon);
  };

  const handleDrawCreate = (e) => {
    const feature = structuredClone(e.features[0]);

    if (feature.geometry.type === "Polygon") {
      setPendingFeature(feature);
      return;
    }

    if (feature.geometry.type === "Point") {
      if (!deviceCreateModeRef.current) {
        drawRef.current.delete(feature.id);
        return;
      }
      if (!selectedFieldRef.current) {
        toast.error("Vui lòng chọn một khu vực trước khi đặt thiết bị");
        drawRef.current.delete(feature.id);
        return;
      }
      if (!isPointInPolygon(feature)) {
        toast.error("Vị trí thiết bị phải nằm bên trong khu vực đã chọn");
        drawRef.current.delete(feature.id);
        // Mapbox GL Draw tự chuyển về simple_select ngay sau draw.create,
        // nên phải trì hoãn sang tick tiếp theo để giữ lại chế độ draw_point
        setTimeout(() => {
          if (deviceCreateModeRef.current && drawRef.current) {
            drawRef.current.changeMode("draw_point");
          }
        }, 0);
        return;
      }

      if (batchPlaceModeRef.current) {
        pendingBatchDrawIdsRef.current = [
          ...pendingBatchDrawIdsRef.current,
          feature.id,
        ];
        setPendingDevicePoints((prev) => [
          ...prev,
          { drawId: feature.id, geometry: feature.geometry },
        ]);
        setTimeout(() => {
          if (deviceCreateModeRef.current && batchPlaceModeRef.current && drawRef.current) {
            drawRef.current.changeMode("draw_point");
          }
        }, 0);
        return;
      }

      if (pendingDeviceDrawIdRef.current) {
        drawRef.current.delete(pendingDeviceDrawIdRef.current);
      }
      pendingDeviceDrawIdRef.current = feature.id;
      lastValidDevicePointRef.current = feature;
      setPendingDevicePoint(feature);
      setTimeout(() => {
        if (drawRef.current && pendingDeviceDrawIdRef.current === feature.id) {
          drawRef.current.changeMode("simple_select", {
            featureIds: [feature.id],
          });
        }
      }, 0);
      toast.success("Đã chọn vị trí thiết bị mới");
    }
  };

  const handleDrawUpdate = (e) => {
    const feature = structuredClone(e.features[0]);
    if (!feature) return;

    if (feature.geometry.type !== "Point") {
      return;
    }

    if (!deviceCreateModeRef.current) return;
    if (feature.id !== pendingDeviceDrawIdRef.current) return;

    if (!isPointInPolygon(feature)) {
      toast.error("Không thể đặt thiết bị ra ngoài khu vực");
      drawRef.current.delete(feature.id);

      if (lastValidDevicePointRef.current) {
        const oldFeature = structuredClone(lastValidDevicePointRef.current);
        const newIds = drawRef.current.add(oldFeature);
        const newId = newIds[0];

        pendingDeviceDrawIdRef.current = newId;
        const restoredFeature = {
          ...oldFeature,
          id: newId,
        };

        lastValidDevicePointRef.current = restoredFeature;
        setPendingDevicePoint(restoredFeature);

        setTimeout(() => {
          if (drawRef.current) {
            drawRef.current.changeMode("simple_select", {
              featureIds: [newId],
            });
          }
        }, 0);
      } else {
        setTimeout(() => {
          if (deviceCreateModeRef.current && drawRef.current) {
            drawRef.current.changeMode("draw_point");
          }
        }, 0);
      }
      return;
    }

    setPendingDevicePoint(feature);
    lastValidDevicePointRef.current = feature;
  };

  const handleFieldClick = (e) => {
    if (isEditingRef.current) return;
    if (!e.features || e.features.length === 0) return;
    setSelectedField(e.features[0]);
  };

  const handleDeviceClick = (e) => {
    const feature = e.features?.[0];
    if (!feature) return;

    const deviceId = Number(feature.properties?.id);
    if (!Number.isInteger(deviceId)) return;

    const device = devicesRef.current.find(
      (item) => Number(item.id) === deviceId
    );
    if (!device) return;

    setSelectedDevice(device);
  };

  const handleDeviceMouseEnter = () => {
    mapRef.current.getCanvas().style.cursor = "pointer";
  };

  const handleDeviceMouseLeave = () => {
    mapRef.current.getCanvas().style.cursor = "";
  };

  useEffect(() => {
    const loadData = async () => {
      try {
        await fetchFields();
      } catch (err) {
        console.error(err);
        toast.error("Không thể lấy danh sách khu vực");
      }
    };

    loadData();
  }, []);

  useEffect(() => {
    isEditingRef.current = editingFeature;
  }, [editingFeature]);

  useEffect(() => {
    selectedFieldRef.current = selectedField;
  }, [selectedField]);

  useEffect(() => {
    deviceCreateModeRef.current = deviceCreateMode;
  }, [deviceCreateMode]);

  useEffect(() => {
    batchPlaceModeRef.current = batchPlaceMode;
  }, [batchPlaceMode]);

  useEffect(() => {
    devicesRef.current = devices;
  }, [devices]);

  useEffect(() => {
    if (!mapRef.current || !drawRef.current) return;

    const map = mapRef.current;
    const handleMapLoad = () => {
      mapLoadedRef.current = true;
    };

    if (map.loaded() || map.isStyleLoaded()) {
      mapLoadedRef.current = true;
    } else {
      map.once("load", handleMapLoad);
    }

    map.on("draw.create", handleDrawCreate);
    map.on("draw.update", handleDrawUpdate);
    map.on("click", "fields-layer", handleFieldClick);
    map.on("click", "devices-layer", handleDeviceClick);
    map.on("mouseenter", "devices-layer", handleDeviceMouseEnter);
    map.on("mouseleave", "devices-layer", handleDeviceMouseLeave);

    return () => {
      map.off("load", handleMapLoad);
      map.off("draw.create", handleDrawCreate);
      map.off("draw.update", handleDrawUpdate);
      map.off("click", "fields-layer", handleFieldClick);
      map.off("click", "devices-layer", handleDeviceClick);
      map.off("mouseenter", "devices-layer", handleDeviceMouseEnter);
      map.off("mouseleave", "devices-layer", handleDeviceMouseLeave);
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const syncFields = () => {
      mapLoadedRef.current = true;
      updateFieldLayers(map, fields);
    };

    if (mapLoadedRef.current || map.loaded() || map.isStyleLoaded()) {
      syncFields();
      return;
    }

    map.once("load", syncFields);
    return () => {
      map.off("load", syncFields);
    };
  }, [fields]);

  useEffect(() => {
    if (!selectedField) return;
    const loadDevices = async () => {
      try {
        await fetchDevices(selectedField.properties.id);
      } catch (err) {
        console.error(err);
        toast.error("Không thể lấy thông tin thiết bị");
      }
    };

    loadDevices();
  }, [selectedField]);

  const filteredMapDevices = useMemo(() => {
    if (mapStatusFilter === "all") return devices;
    return devices.filter((dev) => {
      const st = String(dev.status || "offline").toLowerCase();
      if (mapStatusFilter === "online") return st === "online" || st === "active";
      if (mapStatusFilter === "offline") return st === "offline" || st === "inactive";
      if (mapStatusFilter === "alert") return st === "warning" || st === "critical";
      return true;
    });
  }, [devices, mapStatusFilter]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const syncDevices = () => {
      mapLoadedRef.current = true;
      updateDeviceLayers(map, filteredMapDevices);
    };

    if (mapLoadedRef.current || map.loaded() || map.isStyleLoaded()) {
      syncDevices();
      return;
    }

    map.once("load", syncDevices);
    return () => {
      map.off("load", syncDevices);
    };
  }, [selectedField, filteredMapDevices]);

  // Chuyển nền bản đồ Vệ tinh <-> Đường phố OSM không làm mất layer GIS/Draw
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const applyBasemap = () => {
      const sourceId = "osm-streets-basemap";
      const layerId = "osm-streets-layer";

      if (basemapMode === "streets") {
        if (!map.getSource(sourceId)) {
          map.addSource(sourceId, {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            attribution: "© OpenStreetMap contributors",
          });
        }
        if (!map.getLayer(layerId)) {
          const beforeId = map.getLayer("fields-layer")
            ? "fields-layer"
            : map.getLayer("devices-layer")
              ? "devices-layer"
              : undefined;
          map.addLayer(
            {
              id: layerId,
              type: "raster",
              source: sourceId,
            },
            beforeId
          );
        }
        map.setLayoutProperty(layerId, "visibility", "visible");
      } else if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, "visibility", "none");
      }
    };

    if (mapLoadedRef.current || map.loaded() || map.isStyleLoaded()) {
      applyBasemap();
    } else {
      map.once("load", applyBasemap);
    }
  }, [basemapMode]);

  const handleLocateMyPosition = () => {
    if (!navigator.geolocation) {
      toast.error("Trình duyệt không hỗ trợ định vị GPS");
      return;
    }
    setIsLocatingUser(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocatingUser(false);
        mapRef.current?.flyTo({
          center: [pos.coords.longitude, pos.coords.latitude],
          zoom: 17,
          duration: 900,
        });
        toast.success("Đã di chuyển tới vị trí hiện tại của bạn");
      },
      () => {
        setIsLocatingUser(false);
        toast.error("Không thể lấy tọa độ GPS (hãy cấp quyền vị trí)");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const fetchHeatmapTimeline = useCallback(
    async (fieldId) => {
      if (!fieldId) return;
      try {
        setTimelineLoading(true);
        const res = await axiosPrivate.get(
          `/field/${fieldId}/heatmap-timeline`,
          { params: { hours: 24 } }
        );
        const frames = Array.isArray(res.data?.frames) ? res.data.frames : [];
        setTimelineFrames(frames);
        setTimelineIndex(frames.length > 0 ? frames.length - 1 : 0);
      } catch (err) {
        console.error("Fetch heatmap timeline error:", err);
        toast.error(
          err.response?.data?.message ||
            "Không thể tải dữ liệu phát lại bản đồ nhiệt 24h"
        );
      } finally {
        setTimelineLoading(false);
      }
    },
    [axiosPrivate]
  );

  // Reset replay state when switching fields or disabling heatmap
  useEffect(() => {
    setIsPlaying(false);
    setHeatmapMode("live");
    setTimelineFrames([]);
    setTimelineIndex(0);
  }, [selectedField?.properties?.id]);

  // Fetch 24h timeline when switching to replay mode
  useEffect(() => {
    if (
      heatmapEnabled &&
      heatmapMode === "replay" &&
      selectedField?.properties?.id
    ) {
      fetchHeatmapTimeline(selectedField.properties.id);
    } else {
      setIsPlaying(false);
    }
  }, [
    heatmapEnabled,
    heatmapMode,
    selectedField?.properties?.id,
    fetchHeatmapTimeline,
  ]);

  // Auto-advance timer during 24h replay
  useEffect(() => {
    if (!isPlaying || heatmapMode !== "replay" || timelineFrames.length < 2) {
      return;
    }
    const intervalMs = Math.max(400, Math.round(1400 / playbackSpeed));
    const timer = setInterval(() => {
      setTimelineIndex((prev) => (prev + 1) % timelineFrames.length);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [isPlaying, heatmapMode, timelineFrames.length, playbackSpeed]);

  const activeReplayFrame =
    heatmapMode === "replay" && timelineFrames.length > 0
      ? timelineFrames[Math.min(timelineIndex, timelineFrames.length - 1)]
      : null;

  const heatmapDevices = useMemo(() => {
    if (heatmapMode !== "replay") {
      return devices;
    }
    if (!activeReplayFrame) {
      return [];
    }
    const readings = activeReplayFrame.readings || {};
    return devices.map((dev) => {
      const reading = readings[String(dev.id)] || null;
      return {
        ...dev,
        latestData: reading,
      };
    });
  }, [devices, heatmapMode, activeReplayFrame]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const renderHeatmap = () => {
      mapLoadedRef.current = true;
      if (!heatmapEnabled || !selectedField) {
        removeSensorHeatmapLayer(map);
        setHeatmapInfo(null);
        return;
      }

      const result = updateSensorHeatmapLayer({
        map,
        field: selectedField,
        devices: heatmapDevices,
        metric: heatmapMetric,
        algorithm: heatmapAlgorithm,
      });

      setHeatmapInfo(result);
    };

    if (mapLoadedRef.current || map.loaded() || map.isStyleLoaded()) {
      renderHeatmap();
      return;
    }

    map.once("load", renderHeatmap);
    return () => {
      map.off("load", renderHeatmap);
    };
  }, [
    selectedField,
    heatmapDevices,
    heatmapEnabled,
    heatmapMetric,
    heatmapAlgorithm,
  ]);

  const handleSelectManualDeviceCoordinates = (lng, lat) => {
    if (!selectedFieldRef.current || !drawRef.current) {
      toast.error("Vui lòng chọn một khu vực trước khi đặt thiết bị");
      return false;
    }

    const pointFeature = {
      type: "Feature",
      properties: {},
      geometry: {
        type: "Point",
        coordinates: [lng, lat],
      },
    };

    if (!isPointInPolygon(pointFeature)) {
      toast.error("Tọa độ nhập vào nằm ngoài ranh giới khu vực đã chọn");
      return false;
    }

    if (pendingDeviceDrawIdRef.current) {
      drawRef.current.delete(pendingDeviceDrawIdRef.current);
    }

    const newIds = drawRef.current.add(pointFeature);
    const newId = newIds[0];
    const placedFeature = {
      ...pointFeature,
      id: newId,
    };

    pendingDeviceDrawIdRef.current = newId;
    lastValidDevicePointRef.current = placedFeature;
    setPendingDevicePoint(placedFeature);

    drawRef.current.changeMode("simple_select", {
      featureIds: [newId],
    });

    if (mapRef.current) {
      mapRef.current.easeTo({
        center: [lng, lat],
        duration: 500,
      });
    }

    toast.success("Đã ghim vị trí thiết bị theo tọa độ");
    return true;
  };

  const handleSaveDevice = async () => {
    if (isCreatingDevice) return;
    if (!selectedField) {
      toast.error("Vui lòng chọn một khu vực trước khi đặt thiết bị");
      return;
    }
    if (!deviceName.trim() || !pendingDevicePoint) {
      return;
    }

    try {
      setIsCreatingDevice(true);
      await createDevice({
        fieldId: selectedField.properties.id,
        name: deviceName.trim(),
        deviceCode: deviceCode.trim() || undefined,
        type: deviceType,
        geometry: pendingDevicePoint.geometry,
      });
      toast.success("Thiết bị đã được tạo");
      if (pendingDeviceDrawIdRef.current) {
        drawRef.current.delete(pendingDeviceDrawIdRef.current);
        pendingDeviceDrawIdRef.current = null;
      }
      setDeviceCreateMode(false);
      setPendingDevicePoint(null);
      setDeviceName("");
      setDeviceCode("");
      setDeviceType("sensor");
      drawRef.current.changeMode("simple_select");
      await fetchDevices(selectedField.properties.id);
    } catch (err) {
      console.error(err);
      toast.error("Tạo thiết bị thất bại");
    } finally {
      setIsCreatingDevice(false);
    }
  };

  const handleToggleBatchPlaceMode = (nextBatchMode) => {
    if (nextBatchMode === batchPlaceMode) return;

    // Dọn các điểm tạm của chế độ cũ
    if (pendingDeviceDrawIdRef.current) {
      drawRef.current?.delete(pendingDeviceDrawIdRef.current);
      pendingDeviceDrawIdRef.current = null;
    }
    for (const id of pendingBatchDrawIdsRef.current) {
      drawRef.current?.delete(id);
    }
    pendingBatchDrawIdsRef.current = [];
    lastValidDevicePointRef.current = null;
    setPendingDevicePoint(null);
    setPendingDevicePoints([]);
    setBatchPlaceMode(nextBatchMode);

    if (drawRef.current) {
      drawRef.current.changeMode("draw_point");
    }
  };

  const handleRemoveBatchPoint = (drawId) => {
    drawRef.current?.delete(drawId);
    pendingBatchDrawIdsRef.current = pendingBatchDrawIdsRef.current.filter(
      (id) => id !== drawId
    );
    setPendingDevicePoints((prev) => prev.filter((pt) => pt.drawId !== drawId));
    if (drawRef.current && deviceCreateModeRef.current) {
      drawRef.current.changeMode("draw_point");
    }
  };

  const handleClearBatchPoints = () => {
    for (const id of pendingBatchDrawIdsRef.current) {
      drawRef.current?.delete(id);
    }
    pendingBatchDrawIdsRef.current = [];
    setPendingDevicePoints([]);
    if (drawRef.current && deviceCreateModeRef.current) {
      drawRef.current.changeMode("draw_point");
    }
  };

  const handleSaveBatchDevices = async ({
    namePrefix,
    codePrefix,
    startIndex,
    type,
  }) => {
    if (isCreatingDevice || !selectedField || pendingDevicePoints.length === 0) {
      return;
    }

    const payloadDevices = pendingDevicePoints.map((pt, idx) => {
      const seq = String(startIndex + idx).padStart(2, "0");
      return {
        name: `${namePrefix} ${seq}`,
        deviceCode: codePrefix ? `${codePrefix}${seq}` : undefined,
        type,
        geometry: pt.geometry,
      };
    });

    try {
      setIsCreatingDevice(true);
      const res = await axiosPrivate.post("/device/batch", {
        fieldId: selectedField.properties.id,
        devices: payloadDevices,
      });

      toast.success(
        res.data?.message || `Đã thêm ${payloadDevices.length} thiết bị`
      );

      for (const id of pendingBatchDrawIdsRef.current) {
        drawRef.current?.delete(id);
      }
      pendingBatchDrawIdsRef.current = [];
      setPendingDevicePoints([]);
      setBatchPlaceMode(false);
      setDeviceCreateMode(false);
      drawRef.current?.changeMode("simple_select");
      await fetchDevices(selectedField.properties.id);
    } catch (err) {
      console.error(err);
      toast.error(
        err.response?.data?.message || "Thêm hàng loạt thiết bị thất bại"
      );
    } finally {
      setIsCreatingDevice(false);
    }
  };

  const handleCancelCreateDevice = () => {
    if (isCreatingDevice) return;
    setDeviceCreateMode(false);
    setBatchPlaceMode(false);
    setPendingDevicePoint(null);
    setPendingDevicePoints([]);
    setDeviceName("");
    setDeviceCode("");
    setDeviceType("sensor");
    if (pendingDeviceDrawIdRef.current) {
      drawRef.current.delete(pendingDeviceDrawIdRef.current);
      pendingDeviceDrawIdRef.current = null;
    }
    for (const id of pendingBatchDrawIdsRef.current) {
      drawRef.current?.delete(id);
    }
    pendingBatchDrawIdsRef.current = [];
    lastValidDevicePointRef.current = null;
    if (drawRef.current) {
      drawRef.current.changeMode("simple_select");
    }
  };

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-paper">
      {/* Map */}
      <div ref={mapContainerRef} className="absolute inset-0 h-full w-full" />

      {/* Top-Center Address Search (hidden while polygon create/edit dialog is open) */}
      {!pendingFeature && !editingFeature && (
        <MapAddressSearch
          mapRef={mapRef}
          onSelectAddress={(addr) => {
            if (!pendingFeature && !editingFeature) {
              setFieldAddress(addr);
            }
          }}
        />
      )}

      {/* Replay Status Banner on Map */}
      {heatmapEnabled && heatmapMode === "replay" && activeReplayFrame && (
        <div className="pointer-events-auto absolute left-1/2 top-16 z-20 -translate-x-1/2 sm:top-[4.25rem]">
          <div className="flex items-center gap-2 rounded-pill border border-ink bg-ink/95 px-3 py-1.5 text-xs text-paper-2 shadow-lg backdrop-blur">
            <span className="size-2 animate-pulse rounded-full bg-signal" />
            <History className="size-3.5 text-signal" />
            <span className="whitespace-nowrap font-medium">
              Phát lại 24h ·{" "}
              <span className="num font-semibold">
                {new Date(activeReplayFrame.hour).toLocaleString("vi-VN", {
                  hour: "2-digit",
                  minute: "2-digit",
                  day: "2-digit",
                  month: "2-digit",
                })}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setHeatmapMode("live");
              }}
              className="ml-1 inline-flex items-center gap-1 rounded-pill bg-signal px-2 py-0.5 text-[11px] font-medium text-signal-ink hover:bg-signal-hover"
            >
              <Radio className="size-3" />
              Trực tiếp
            </button>
          </div>
        </div>
      )}

      {/* Top-Center Polygon Create / Edit Dialogs */}
      <FieldCreateDialog
        pendingFeature={pendingFeature}
        setPendingFeature={setPendingFeature}
        drawRef={drawRef}
        createField={createField}
        fieldName={fieldName}
        setFieldName={setFieldName}
        fieldAddress={fieldAddress}
        setFieldAddress={setFieldAddress}
      />

      <FieldEditDialog
        drawRef={drawRef}
        fieldName={fieldName}
        setFieldName={setFieldName}
        editingFeature={editingFeature}
        setEditingFeature={setEditingFeature}
        updateField={updateField}
        fieldAddress={fieldAddress}
        setFieldAddress={setFieldAddress}
      />

      {/* Right Collapsible Field Drawer */}
      <FieldSidebar
        fields={fields}
        mapRef={mapRef}
        selectedFieldId={selectedField?.properties?.id}
        setSelectedField={(field) => {
          setSelectedField(field);
          setSelectedDevice(null);
        }}
      />

      {/* Unified Left Inspector Card (Field Info + Integrated Heatmap OR Create Device) */}
      {(selectedField || deviceCreateMode) && (
        <div className="pointer-events-auto absolute left-3 right-3 top-16 z-30 max-h-[44dvh] overflow-y-auto sm:left-14 sm:right-auto sm:top-4 sm:w-80 sm:max-h-[calc(100dvh-2rem)]">
          {deviceCreateMode ? (
            <DeviceCreatePanel
              deviceName={deviceName}
              setDeviceName={setDeviceName}
              deviceCode={deviceCode}
              setDeviceCode={setDeviceCode}
              deviceType={deviceType}
              setDeviceType={setDeviceType}
              pendingDevicePoint={pendingDevicePoint}
              batchPlaceMode={batchPlaceMode}
              setBatchPlaceMode={handleToggleBatchPlaceMode}
              pendingDevicePoints={pendingDevicePoints}
              onRemoveBatchPoint={handleRemoveBatchPoint}
              onClearBatchPoints={handleClearBatchPoints}
              onSaveBatch={handleSaveBatchDevices}
              isSubmitting={isCreatingDevice}
              onSelectCoordinates={handleSelectManualDeviceCoordinates}
              onSave={handleSaveDevice}
              onCancel={handleCancelCreateDevice}
            />
          ) : (
            <FieldInfoPanel
              drawRef={drawRef}
              setFieldName={setFieldName}
              setEditingFeature={setEditingFeature}
              selectedField={selectedField}
              setSelectedField={setSelectedField}
              deleteField={deleteField}
              setDeviceCreateMode={setDeviceCreateMode}
              setPendingDevicePoint={setPendingDevicePoint}
              setFieldAddress={setFieldAddress}
              heatmapEnabled={heatmapEnabled}
              setHeatmapEnabled={setHeatmapEnabled}
              heatmapMetric={heatmapMetric}
              setHeatmapMetric={setHeatmapMetric}
              heatmapAlgorithm={heatmapAlgorithm}
              setHeatmapAlgorithm={setHeatmapAlgorithm}
              heatmapInfo={heatmapInfo}
              heatmapMode={heatmapMode}
              setHeatmapMode={setHeatmapMode}
              timelineFrames={timelineFrames}
              timelineLoading={timelineLoading}
              timelineIndex={timelineIndex}
              setTimelineIndex={setTimelineIndex}
              isPlaying={isPlaying}
              setIsPlaying={setIsPlaying}
              playbackSpeed={playbackSpeed}
              setPlaybackSpeed={setPlaybackSpeed}
              onRefreshTimeline={() =>
                selectedField?.properties?.id &&
                fetchHeatmapTimeline(selectedField.properties.id)
              }
            />
          )}
        </div>
      )}

      {/* Map Utility Controls: Basemap Toggle + GPS Locate + Marker Filter */}
      <div className="pointer-events-auto absolute bottom-32 right-3 z-20 flex flex-col items-end gap-2 md:bottom-20 md:right-4">
        {selectedField && devices.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 rounded-pill border border-rule-strong bg-paper/95 p-1 text-[11px] shadow-md backdrop-blur">
            {[
              { key: "all", label: "Tất cả", dot: "bg-ink" },
              { key: "online", label: "Online", dot: "bg-green" },
              { key: "alert", label: "Cảnh báo", dot: "bg-warn" },
              { key: "offline", label: "Offline", dot: "bg-ink-muted" },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setMapStatusFilter(item.key)}
                className={`inline-flex items-center gap-1 rounded-pill px-2 py-0.5 font-medium transition-colors ${
                  mapStatusFilter === item.key
                    ? "bg-ink text-paper-2"
                    : "text-ink-2 hover:bg-paper-3"
                }`}
              >
                <span className={`size-1.5 rounded-full ${item.dot}`} />
                {item.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              setBasemapMode((m) => (m === "satellite" ? "streets" : "satellite"))
            }
            title="Chuyển nền bản đồ Vệ tinh / Đường phố"
            className="furrow-key inline-flex h-9 items-center gap-1.5 bg-paper/95 px-3 text-xs font-medium text-ink shadow-md backdrop-blur hover:bg-paper-3"
          >
            <Layers className="size-3.5 text-signal" />
            {basemapMode === "satellite" ? "Đường phố" : "Vệ tinh"}
          </button>

          <button
            type="button"
            disabled={isLocatingUser}
            onClick={handleLocateMyPosition}
            title="Đi tới vị trí GPS hiện tại của tôi"
            className="furrow-key flex size-9 items-center justify-center bg-paper/95 text-ink shadow-md backdrop-blur hover:bg-paper-3 disabled:opacity-50"
          >
            <Crosshair
              className={`size-4 text-signal ${isLocatingUser ? "animate-spin" : ""}`}
            />
          </button>
        </div>
      </div>

      {/* Bottom Collapsible Device Dock */}
      {selectedField && !selectedDevice && (
        <div className="pointer-events-auto absolute bottom-16 left-3 right-3 z-30 md:bottom-4 md:left-4 md:right-4 lg:left-[24rem] lg:right-[21.5rem]">
          <DeviceDataPanel
            field={selectedField}
            devices={devices}
            selectedDevice={selectedDevice}
            controlPump={controlPump}
            onClose={() => {
              setSelectedField(null);
              setSelectedDevice(null);
              setDevices([]);
            }}
            controlMode={controlMode}
            controlThreshold={controlThreshold}
          />
        </div>
      )}

      {/* Device History Modal */}
      <DeviceHistoryModal
        selectedDevice={selectedDevice}
        onClose={() => setSelectedDevice(null)}
      />
    </div>
  );
};

export default Dashboard;
