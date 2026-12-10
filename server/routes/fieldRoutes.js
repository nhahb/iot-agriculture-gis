const express = require("express");
const router = express.Router();
const fieldControllers = require("../controllers/fieldControllers");
const {
  verifyJWT,
  writeApiLimiter,
  mqttControlLimiter,
  readApiLimiter,
} = require("../middlewares/middlewares");

router.post(
  "/locate",
  verifyJWT,
  readApiLimiter,
  fieldControllers.locatePointInField
);
router.get(
  "/:id/weather",
  verifyJWT,
  readApiLimiter,
  fieldControllers.getFieldWeather
);
router.get(
  "/:id/heatmap-timeline",
  verifyJWT,
  readApiLimiter,
  fieldControllers.getFieldHeatmapTimeline
);
router.post(
  "/:id/batch-control",
  verifyJWT,
  mqttControlLimiter,
  fieldControllers.batchControlField
);
router.put("/:id", verifyJWT, writeApiLimiter, fieldControllers.updateField);
router.delete("/:id", verifyJWT, writeApiLimiter, fieldControllers.deleteField);
router.get("/", verifyJWT, fieldControllers.fields);
router.post("/", verifyJWT, writeApiLimiter, fieldControllers.createField);

module.exports = router;
