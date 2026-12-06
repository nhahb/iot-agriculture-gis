import * as turf from "@turf/turf";
import { convertSoilAdcToPercent } from "@/config/constants";

const HEATMAP_SOURCE_ID = "sensor-heatmap-source";
const HEATMAP_FILL_LAYER_ID = "sensor-heatmap-fill";
const HEATMAP_LINE_LAYER_ID = "sensor-heatmap-line";

const TARGET_CELLS_INSIDE_FIELD = 2000;
const MAX_BBOX_CELLS = 5500;

const parseGeometry = (geometry) => {
  if (!geometry) return null;
  if (typeof geometry === "string") {
    try {
      return JSON.parse(geometry);
    } catch {
      return null;
    }
  }
  return geometry;
};

const getMetricValue = (device, metric) => {
  const latestData = device?.latestData ?? device?.latest_data;
  if (!latestData) return null;

  if (metric === "soilAdc" || metric === "soilMoisture") {
    const rawPercent = latestData.soilMoisture ?? latestData.soil_moisture;
    if (
      rawPercent !== null &&
      rawPercent !== undefined &&
      rawPercent !== "" &&
      Number.isFinite(Number(rawPercent))
    ) {
      return Number(rawPercent);
    }
    return convertSoilAdcToPercent(latestData.soilAdc ?? latestData.soil_adc);
  }

  const metricMap = {
    temperature: latestData.temperature ?? latestData.temp,
    humidity: latestData.humidity,
    heatIndex: latestData.heatIndexC ?? latestData.heat_index_c,
  };

  const value = Number(metricMap[metric]);
  return Number.isFinite(value) ? value : null;
};

const createSensorPoints = (devices = [], metric) => {
  const features = devices
    .map((device) => {
      const geometry = parseGeometry(device?.geometry ?? device?.location);
      if (!geometry || geometry.type !== "Point") {
        return null;
      }

      const value = getMetricValue(device, metric);
      if (value === null) {
        return null;
      }

      return turf.point(geometry.coordinates, {
        deviceId: device.id,
        deviceName: device.name,
        value,
      });
    })
    .filter(Boolean);

  return turf.featureCollection(features);
};

/**
 * Tính khoảng cách phẳng (km) tối ưu cho quy mô nông trại/khu vườn (nhanh gấp ~50x turf.distance)
 */
const createFastDistanceKm = (refLat) => {
  const kmPerDegLat = 111.32;
  const kmPerDegLng = 111.32 * Math.cos((refLat * Math.PI) / 180);

  return (coordA, coordB) => {
    const dx = (coordA[0] - coordB[0]) * kmPerDegLng;
    const dy = (coordA[1] - coordB[1]) * kmPerDegLat;
    return Math.sqrt(dx * dx + dy * dy);
  };
};

/**
 * Tự động tính kích thước ô lưới siêu mịn (km) dựa trên diện tích thực của khu vực
 * nhằm đạt ~2000 ô bên trong polygon để heatmap chuyển màu mượt mà.
 */
const computeAdaptiveCellSizeKm = (
  bbox,
  fieldFeature,
  targetCells = TARGET_CELLS_INSIDE_FIELD
) => {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  const refLat = (minLat + maxLat) / 2;
  const distKm = createFastDistanceKm(refLat);

  const widthKm = Math.max(distKm([minLng, minLat], [maxLng, minLat]), 0.005);
  const heightKm = Math.max(distKm([minLng, minLat], [minLng, maxLat]), 0.005);
  const bboxAreaKm2 = widthKm * heightKm;

  const fieldAreaKm2 = Math.max(turf.area(fieldFeature) / 1_000_000, 0.00001);

  // Kích thước ô để đạt ~targetCells bên trong polygon
  let cellKm = Math.sqrt(fieldAreaKm2 / targetCells);

  // Giới hạn tổng số ô trong bbox để giữ hiệu năng mượt mà (< 5500 ô)
  const minCellKmForPerf = Math.sqrt(bboxAreaKm2 / MAX_BBOX_CELLS);
  cellKm = Math.max(cellKm, minCellKmForPerf);

  return Math.max(0.0003, Math.min(0.05, cellKm));
};

/**
 * Nghịch đảo ma trận vuông (n x n) bằng Gauss-Jordan có Partial Pivoting.
 * Tính 1 lần duy nhất cho toàn bộ lưới -> tăng tốc Kriging gấp hàng chục lần.
 */
const invertMatrix = (matrix) => {
  const n = matrix.length;
  const aug = matrix.map((row, i) => {
    const identityRow = new Array(n).fill(0);
    identityRow[i] = 1;
    return [...row, ...identityRow];
  });

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(aug[col][col]);

    for (let row = col + 1; row < n; row++) {
      const absVal = Math.abs(aug[row][col]);
      if (absVal > maxAbs) {
        maxAbs = absVal;
        pivotRow = row;
      }
    }

    if (maxAbs < 1e-10) {
      return null;
    }

    if (pivotRow !== col) {
      const temp = aug[col];
      aug[col] = aug[pivotRow];
      aug[pivotRow] = temp;
    }

    const pivot = aug[col][col];
    for (let j = 0; j < 2 * n; j++) {
      aug[col][j] /= pivot;
    }

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = aug[row][col];
      if (Math.abs(factor) < 1e-12) continue;
      for (let j = 0; j < 2 * n; j++) {
        aug[row][j] -= factor * aug[col][j];
      }
    }
  }

  return aug.map((row) => row.slice(n));
};

/**
 * Xây dựng bộ dự đoán Ordinary Kriging (Exponential Covariance) với ma trận K^-1 tính sẵn
 */
const createOrdinaryKrigingPredictor = (sensorFeatures, bbox, distKm) => {
  const n = sensorFeatures.length;
  const coords = sensorFeatures.map((f) => f.geometry.coordinates);
  const values = sensorFeatures.map((f) => Number(f.properties.value));

  const mean = values.reduce((sum, v) => sum + v, 0) / n;
  const sampleVariance =
    values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / Math.max(1, n - 1);

  const sill = Math.max(sampleVariance, 1.0);
  const nugget = sill * 0.02;
  const partialSill = sill - nugget;

  const [minLng, minLat, maxLng, maxLat] = bbox;
  const diagonalKm = Math.max(
    0.01,
    distKm([minLng, minLat], [maxLng, maxLat])
  );
  const effectiveRangeKm = Math.max(0.01, diagonalKm * 0.65);

  const covariance = (distanceKm) => {
    if (distanceKm <= 1e-7) {
      return sill;
    }
    return partialSill * Math.exp((-3 * distanceKm) / effectiveRangeKm);
  };

  // Ma trận Kriging (n + 1) x (n + 1)
  const size = n + 1;
  const K = Array.from({ length: size }, () => new Array(size).fill(0));

  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      const dist = i === j ? 0 : distKm(coords[i], coords[j]);
      const cov = covariance(dist);
      K[i][j] = cov;
      K[j][i] = cov;
    }
    K[i][n] = 1;
    K[n][i] = 1;
  }
  K[n][n] = 0;

  const KInv = invertMatrix(K);
  const k0 = new Float64Array(size);
  const weights = new Float64Array(size);

  return {
    predict(targetCoord) {
      if (!KInv) {
        let weightedSum = 0;
        let weightTotal = 0;
        for (let i = 0; i < n; i++) {
          const d = Math.max(0.0002, distKm(targetCoord, coords[i]));
          const w = 1 / (d * d);
          weightedSum += w * values[i];
          weightTotal += w;
        }
        return {
          value: weightTotal > 0 ? weightedSum / weightTotal : mean,
          variance: sill,
        };
      }

      for (let i = 0; i < n; i++) {
        k0[i] = covariance(distKm(targetCoord, coords[i]));
      }
      k0[n] = 1;

      for (let row = 0; row < size; row++) {
        const invRow = KInv[row];
        let sum = 0;
        for (let col = 0; col < size; col++) {
          sum += invRow[col] * k0[col];
        }
        weights[row] = sum;
      }

      let estimate = 0;
      let explainedCovariance = weights[n];
      for (let i = 0; i < n; i++) {
        estimate += weights[i] * values[i];
        explainedCovariance += weights[i] * k0[i];
      }

      const krigingVariance = Math.max(0, sill - explainedCovariance);

      return {
        value: estimate,
        variance: krigingVariance,
      };
    },
  };
};

/**
 * Dự đoán theo thuật toán IDW (Inverse Distance Weighting)
 */
const predictIDW = (coords, values, targetCoord, distKm, power = 2) => {
  let weightedSum = 0;
  let weightTotal = 0;

  for (let i = 0; i < coords.length; i++) {
    const d = distKm(targetCoord, coords[i]);
    if (d < 0.0001) {
      return values[i];
    }

    const weight = 1 / Math.pow(d, power);
    weightedSum += weight * values[i];
    weightTotal += weight;
  }

  return weightTotal > 0 ? weightedSum / weightTotal : 0;
};

export const buildSensorHeatmap = ({
  field,
  devices,
  metric = "temperature",
  algorithm = "kriging",
  cellSizeKm,
}) => {
  const fieldGeometry = parseGeometry(field?.geometry);
  if (!fieldGeometry) {
    return {
      ok: false,
      reason: "FIELD_NOT_FOUND",
    };
  }

  const fieldFeature = {
    type: "Feature",
    geometry: fieldGeometry,
    properties: field?.properties || {},
  };

  const sensorPoints = createSensorPoints(devices, metric);

  if (sensorPoints.features.length < 2) {
    return {
      ok: false,
      reason: "NOT_ENOUGH_SENSOR_DATA",
      sensorCount: sensorPoints.features.length,
    };
  }

  const fieldBoundingBox = turf.bbox(fieldFeature);
  const [minLng, minLat, maxLng, maxLat] = fieldBoundingBox;
  const distKm = createFastDistanceKm((minLat + maxLat) / 2);

  const resolvedCellSizeKm =
    cellSizeKm && cellSizeKm > 0
      ? cellSizeKm
      : computeAdaptiveCellSizeKm(fieldBoundingBox, fieldFeature);

  // Tạo lưới ô vuông siêu mịn (squareGrid) khít nhau hoàn toàn, không kẽ hở
  const candidateGrid = turf.squareGrid(fieldBoundingBox, resolvedCellSizeKm, {
    units: "kilometers",
  });

  const cellsInsideField = [];
  for (let i = 0; i < candidateGrid.features.length; i++) {
    const cell = candidateGrid.features[i];
    const ring = cell.geometry.coordinates[0];
    // Tâm ô vuông tính trực tiếp từ 2 đỉnh đối diện (nhanh hơn turf.centroid)
    const centerLng = (ring[0][0] + ring[2][0]) * 0.5;
    const centerLat = (ring[0][1] + ring[2][1]) * 0.5;

    if (turf.booleanPointInPolygon([centerLng, centerLat], fieldFeature)) {
      cell._center = [centerLng, centerLat];
      cellsInsideField.push(cell);
    }
  }

  const sensorCoords = sensorPoints.features.map((f) => f.geometry.coordinates);
  const sensorValues = sensorPoints.features.map((f) =>
    Number(f.properties.value)
  );

  let minVal = Math.min(...sensorValues);
  let maxVal = Math.max(...sensorValues);
  let sumValues = 0;

  const useKriging = String(algorithm).toLowerCase() !== "idw";
  const krigingPredictor = useKriging
    ? createOrdinaryKrigingPredictor(
        sensorPoints.features,
        fieldBoundingBox,
        distKm
      )
    : null;

  for (let i = 0; i < cellsInsideField.length; i++) {
    const cell = cellsInsideField[i];
    const centerCoord = cell._center;
    delete cell._center;

    let predictedValue;
    if (useKriging && krigingPredictor) {
      const prediction = krigingPredictor.predict(centerCoord);
      predictedValue = prediction.value;
      cell.properties.stdError = Number(
        Math.sqrt(prediction.variance).toFixed(2)
      );
    } else {
      predictedValue = predictIDW(
        sensorCoords,
        sensorValues,
        centerCoord,
        distKm,
        2
      );
    }

    cell.properties.value = Number(predictedValue.toFixed(2));
    sumValues += predictedValue;

    if (predictedValue < minVal) minVal = predictedValue;
    if (predictedValue > maxVal) maxVal = predictedValue;
  }

  const range = maxVal - minVal;
  for (let i = 0; i < cellsInsideField.length; i++) {
    const cell = cellsInsideField[i];
    const val = Number(cell.properties.value);
    const normalized = range < 1e-6 ? 0.5 : (val - minVal) / range;
    cell.properties.normalized = Math.max(0, Math.min(1, normalized));
  }

  const heatmap = turf.featureCollection(cellsInsideField);
  const averageVal =
    cellsInsideField.length > 0
      ? Number((sumValues / cellsInsideField.length).toFixed(1))
      : Number(((minVal + maxVal) / 2).toFixed(1));

  return {
    ok: true,
    algorithm: useKriging ? "kriging" : "idw",
    data: heatmap,
    sensorCount: sensorPoints.features.length,
    cellCount: heatmap.features.length,
    minimum: Number(minVal.toFixed(1)),
    average: averageVal,
    maximum: Number(maxVal.toFixed(1)),
  };
};

const COLOR_RAMP_EXPRESSION = [
  "interpolate",
  ["linear"],
  ["get", "normalized"],
  0,
  "#1d4ed8",
  0.18,
  "#06b6d4",
  0.36,
  "#10b981",
  0.54,
  "#84cc16",
  0.72,
  "#facc15",
  0.86,
  "#f97316",
  1,
  "#ef4444",
];

export const updateSensorHeatmapLayer = ({
  map,
  field,
  devices,
  metric = "temperature",
  algorithm = "kriging",
  cellSizeKm,
}) => {
  if (!map) {
    return {
      ok: false,
      reason: "MAP_NOT_FOUND",
    };
  }

  const result = buildSensorHeatmap({
    field,
    devices,
    metric,
    algorithm,
    cellSizeKm,
  });

  if (!result.ok) {
    removeSensorHeatmapLayer(map);
    return result;
  }

  const existingSource = map.getSource(HEATMAP_SOURCE_ID);

  if (existingSource) {
    existingSource.setData(result.data);
  } else {
    map.addSource(HEATMAP_SOURCE_ID, {
      type: "geojson",
      data: result.data,
    });
  }

  // Xóa lớp viền trắng cũ nếu còn tồn tại để bề mặt heatmap mịn liền mạch
  if (map.getLayer(HEATMAP_LINE_LAYER_ID)) {
    map.removeLayer(HEATMAP_LINE_LAYER_ID);
  }

  if (!map.getLayer(HEATMAP_FILL_LAYER_ID)) {
    const beforeLayer = map.getLayer("devices-layer")
      ? "devices-layer"
      : undefined;

    map.addLayer(
      {
        id: HEATMAP_FILL_LAYER_ID,
        type: "fill",
        source: HEATMAP_SOURCE_ID,
        paint: {
          "fill-color": COLOR_RAMP_EXPRESSION,
          "fill-outline-color": COLOR_RAMP_EXPRESSION,
          "fill-opacity": 0.76,
        },
      },
      beforeLayer
    );
  }

  return result;
};

export const removeSensorHeatmapLayer = (map) => {
  if (!map) return;

  if (map.getLayer(HEATMAP_LINE_LAYER_ID)) {
    map.removeLayer(HEATMAP_LINE_LAYER_ID);
  }

  if (map.getLayer(HEATMAP_FILL_LAYER_ID)) {
    map.removeLayer(HEATMAP_FILL_LAYER_ID);
  }

  if (map.getSource(HEATMAP_SOURCE_ID)) {
    map.removeSource(HEATMAP_SOURCE_ID);
  }
};
