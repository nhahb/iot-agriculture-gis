require("dotenv").config();

const express = require("express");
const cors = require("cors");
const compression = require("compression");
const cookieParser = require("cookie-parser");
const http = require("http");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");

const { validateEnv } = require("./config/env");
const {
  logger,
  requestLoggerMiddleware,
  notFoundHandler,
  errorHandler,
} = require("./utils/logger");
const route = require("./routes/index");
const { connectMqtt, getMqttClient } = require("./mqtt/mqttClient");
const pool = require("./model/db");
const fieldModel = require("./model/field.model");
const startHistoryAggregationJob = require("./jobs/historyAggregation");
const { startDeviceWatchdogJob } = require("./jobs/deviceWatchdog");
const { initExtraTables } = require("./model/initTables");
const {
  startIrrigationScheduleJob,
} = require("./services/irrigationControl.service");
const { securityHeaders } = require("./middlewares/middlewares");

const envCheck = validateEnv();
if (!envCheck.ok) {
  logger.error("Missing required environment variables", {
    missing: envCheck.missing,
  });
  process.exit(1);
}
for (const warning of envCheck.warnings) {
  logger.warn(warning);
}

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);

const server = http.createServer(app);

const PORT = process.env.PORT || 3000;
const RAW_CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const ALLOWED_ORIGINS = RAW_CLIENT_ORIGIN.split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);
const CLIENT_ORIGIN =
  ALLOWED_ORIGINS.length === 1 ? ALLOWED_ORIGINS[0] : ALLOWED_ORIGINS;

const corsOptions = {
  origin: CLIENT_ORIGIN,
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
  allowedHeaders: ["Content-Type", "Authorization"],
};

// ================= MIDDLEWARE =================

app.use(securityHeaders);
app.use(requestLoggerMiddleware);
app.use(compression());
app.use(cors(corsOptions));
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));
app.use(cookieParser());

// ================= HEALTH CHECK =================

app.get("/health", async (req, res) => {
  let dbHealthy = false;
  try {
    await pool.query("SELECT 1");
    dbHealthy = true;
  } catch (err) {
    console.error("Healthcheck DB error:", err.message);
  }

  const mqttConnected = Boolean(getMqttClient()?.connected);
  const status = dbHealthy ? "ok" : "degraded";

  return res.status(dbHealthy ? 200 : 503).json({
    status,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    services: {
      database: dbHealthy ? "up" : "down",
      mqtt: mqttConnected ? "connected" : "disconnected",
    },
  });
});

// ================= ROUTES =================

route(app);

app.use(notFoundHandler);
app.use(errorHandler);

// ================= SOCKET.IO =================

const io = new Server(server, {
  cors: corsOptions,
});
app.set("io", io);

io.use((socket, next) => {
  const rawToken =
    socket.handshake.auth?.token ||
    socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, "");

  if (!rawToken) {
    return next(new Error("Unauthorized: missing token"));
  }

  jwt.verify(rawToken, process.env.ACCESS_TOKEN_SECRET, (err, decoded) => {
    if (err || !decoded?.id) {
      return next(new Error("Unauthorized: invalid token"));
    }

    socket.user = {
      id: decoded.id,
      role: decoded.role,
    };
    return next();
  });
});

io.on("connection", (socket) => {
  console.log("Socket connected:", socket.id, "user:", socket.user.id);

  // Tự động đưa người dùng vào room thông báo riêng của chính họ
  socket.join(`user:${socket.user.id}`);

  socket.on("field:join", async (fieldId) => {
    const parsedFieldId = Number(fieldId);

    if (!Number.isInteger(parsedFieldId) || parsedFieldId <= 0) {
      console.warn("Invalid field ID:", fieldId);
      return;
    }

    try {
      const ownedField = await fieldModel.findFieldByIdAndUserId(
        parsedFieldId,
        socket.user.id
      );
      if (!ownedField) {
        console.warn(
          `Socket ${socket.id} (user ${socket.user.id}) denied access to field:${parsedFieldId}`
        );
        return;
      }

      const room = `field:${parsedFieldId}`;
      socket.join(room);
      console.log(`${socket.id} joined ${room}`);
    } catch (err) {
      console.error("Error verifying field ownership on socket join:", err);
    }
  });

  socket.on("field:leave", (fieldId) => {
    const parsedFieldId = Number(fieldId);

    if (!Number.isInteger(parsedFieldId) || parsedFieldId <= 0) {
      return;
    }

    const room = `field:${parsedFieldId}`;
    socket.leave(room);
    console.log(`${socket.id} left ${room}`);
  });

  socket.on("disconnect", () => {
    console.log("Socket disconnected:", socket.id);
  });
});

// ================= MQTT =================

connectMqtt(io);

// ================= START SERVER =================

server.listen(PORT, async () => {
  logger.info("Server started", {
    port: PORT,
    env: process.env.NODE_ENV || "development",
  });
  await initExtraTables();
  startHistoryAggregationJob();
  startIrrigationScheduleJob(io);
  startDeviceWatchdogJob(io);
});

// ================= GRACEFUL SHUTDOWN =================

let isShuttingDown = false;
const gracefulShutdown = async (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info("Graceful shutdown initiated", { signal });

  const forceExitTimer = setTimeout(() => {
    logger.error("Graceful shutdown timed out, forcing exit");
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  try {
    await new Promise((resolve) => server.close(resolve));
    io.close();

    const mqttClient = getMqttClient();
    if (mqttClient) {
      await new Promise((resolve) => mqttClient.end(false, {}, resolve));
    }

    await pool.end();
    logger.info("All connections closed cleanly");
    process.exit(0);
  } catch (err) {
    logger.error("Error during graceful shutdown", { error: err.message });
    process.exit(1);
  }
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));
