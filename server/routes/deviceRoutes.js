const express = require('express');
const router = express.Router();
const deviceControllers = require('../controllers/deviceControllers');
const { verifyJWT } = require('../middlewares/middlewares');

router.patch('/:deviceId/mode', verifyJWT, deviceControllers.updateIrrigationMode);
router.patch('/:deviceId/threshold', verifyJWT, deviceControllers.updateThreshold);
router.patch('/:deviceId/pump', verifyJWT, deviceControllers.controlPump);
router.get('/:deviceId/history', verifyJWT, deviceControllers.getDeviceHistory);
router.get('/:deviceId/pump-logs', verifyJWT, deviceControllers.getPumpLogs);
router.get('/:deviceId/schedules', verifyJWT, deviceControllers.getSchedules);
router.post('/:deviceId/schedules', verifyJWT, deviceControllers.createSchedule);
router.patch('/:deviceId/schedules/:scheduleId', verifyJWT, deviceControllers.updateSchedule);
router.delete('/:deviceId/schedules/:scheduleId', verifyJWT, deviceControllers.deleteSchedule);
router.put('/:deviceId', verifyJWT, deviceControllers.updateDevice);
router.delete('/:deviceId', verifyJWT, deviceControllers.deleteDevice);
router.get('/all', verifyJWT, deviceControllers.getAllDevice);
router.get('/', verifyJWT, deviceControllers.getDevice);
router.post('/', verifyJWT, deviceControllers.createDevice);

module.exports = router;
