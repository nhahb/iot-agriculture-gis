const express = require("express");
const router = express.Router();
const deviceControllers = require("../controllers/deviceControllers");
const {
  verifyJWT,
  mqttControlLimiter,
  writeApiLimiter,
  readApiLimiter,
} = require("../middlewares/middlewares");

router.post(
  "/batch",
  verifyJWT,
  writeApiLimiter,
  deviceControllers.batchCreateDevices
);
router.post(
  "/batch-action",
  verifyJWT,
  writeApiLimiter,
  deviceControllers.batchDeviceAction
);
router.post(
  "/reconcile-fields",
  verifyJWT,
  writeApiLimiter,
  deviceControllers.reconcileDevicesFields
);
router.get(
  "/schedules/all",
  verifyJWT,
  readApiLimiter,
  deviceControllers.getAllSchedules
);
router.post(
  "/schedules/batch",
  verifyJWT,
  writeApiLimiter,
  deviceControllers.batchCreateSchedules
);
router.get(
  "/reports/overview",
  verifyJWT,
  readApiLimiter,
  deviceControllers.getReportsOverview
);

router.patch(
  "/:deviceId/mode",
  verifyJWT,
  mqttControlLimiter,
  deviceControllers.updateIrrigationMode
);
router.patch(
  "/:deviceId/threshold",
  verifyJWT,
  mqttControlLimiter,
  deviceControllers.updateThreshold
);
router.patch(
  "/:deviceId/pump",
  verifyJWT,
  mqttControlLimiter,
  deviceControllers.controlPump
);

router.get(
  "/:deviceId/history",
  verifyJWT,
  readApiLimiter,
  deviceControllers.getDeviceHistory
);
router.get(
  "/:deviceId/pump-logs",
  verifyJWT,
  readApiLimiter,
  deviceControllers.getPumpLogs
);

router.get("/:deviceId/schedules", verifyJWT, deviceControllers.getSchedules);
router.post(
  "/:deviceId/schedules",
  verifyJWT,
  writeApiLimiter,
  deviceControllers.createSchedule
);
router.patch(
  "/:deviceId/schedules/:scheduleId",
  verifyJWT,
  writeApiLimiter,
  deviceControllers.updateSchedule
);
router.delete(
  "/:deviceId/schedules/:scheduleId",
  verifyJWT,
  writeApiLimiter,
  deviceControllers.deleteSchedule
);

router.put("/:deviceId", verifyJWT, writeApiLimiter, deviceControllers.updateDevice);
router.delete("/:deviceId", verifyJWT, writeApiLimiter, deviceControllers.deleteDevice);
router.get("/all", verifyJWT, deviceControllers.getAllDevice);
router.get("/", verifyJWT, deviceControllers.getDevice);
router.post("/", verifyJWT, writeApiLimiter, deviceControllers.createDevice);

module.exports = router;
