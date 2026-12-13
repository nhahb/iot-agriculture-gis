/**
 * Tạo dữ liệu demo (3 khu vườn đa giác thực tế 15–23.5 ha + 16 cảm biến rải đều bên trong đa giác
 * + 24h dữ liệu nhiệt/ẩm/đất cho Heatmap Kriging & Phát lại 24h + lịch sử máy bơm 7 ngày + lịch tưới + cảnh báo)
 * cho tài khoản nhalvf@gmail.com (hoặc --email=...) trên Aiven MySQL / local DB.
 *
 * Ví dụ chạy lên Aiven MySQL:
 *   npm run seed-demo -- --uri="mysql://avnadmin:PASS@HOST:20212/defaultdb?ssl-mode=REQUIRED" --email=nhalvf@gmail.com
 *
 * Xóa toàn bộ dữ liệu demo (chỉ xóa vườn [Demo]* & thiết bị demo_*, không đụng dữ liệu thật):
 *   npm run seed-demo -- --uri="mysql://..." --email=nhalvf@gmail.com --clean
 */

require("dotenv").config();
const mysql = require("mysql2/promise");

const parseArgs = () => {
  const args = {};
  for (const raw of process.argv.slice(2)) {
    if (raw === "--clean") {
      args.clean = true;
      continue;
    }
    const match = raw.match(/^--([^=]+)=(.*)$/);
    if (match) {
      args[match[1]] = match[2];
    }
  }
  return args;
};

const createConnection = async (uri) => {
  if (uri) {
    const parsed = new URL(uri);
    return mysql.createConnection({
      host: parsed.hostname,
      port: Number(parsed.port || 3306),
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: parsed.pathname.replace(/^\//, "") || "defaultdb",
      ssl: { rejectUnauthorized: false },
    });
  }

  return mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "smart_agriculture",
    ssl:
      process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : undefined,
  });
};

const soilPercentToAdc = (pct) => {
  const clamped = Math.max(0, Math.min(100, pct));
  return Math.round(3200 - (clamped / 100) * (3200 - 1300));
};

const formatMysqlDateTime = (date) => {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
};

// Kiểm tra điểm nằm trong đa giác bất kỳ (kể cả đa giác lõm) bằng Ray-casting
const pointInRing = (lng, lat, ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
};

// Tự động chọn N điểm phân bố đều nằm sâu bên trong đa giác thực tế (tránh sát biên)
const pickEvenPointsInsidePolygon = (ring, targetCount) => {
  let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
  for (const [lng, lat] of ring) {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  const marginLng = (maxLng - minLng) * 0.06;
  const marginLat = (maxLat - minLat) * 0.06;
  const steps = 16;
  const candidates = [];

  for (let r = 1; r < steps; r++) {
    for (let c = 1; c < steps; c++) {
      const lng = minLng + ((maxLng - minLng) * c) / steps;
      const lat = minLat + ((maxLat - minLat) * r) / steps;
      // Kiểm tra cả điểm lẫn 4 điểm lân cận cách biên để chắc chắn nằm gọn trong polygon
      if (
        pointInRing(lng, lat, ring) &&
        pointInRing(lng + marginLng, lat, ring) &&
        pointInRing(lng - marginLng, lat, ring) &&
        pointInRing(lng, lat + marginLat, ring) &&
        pointInRing(lng, lat - marginLat, ring)
      ) {
        candidates.push([Number(lng.toFixed(6)), Number(lat.toFixed(6))]);
      }
    }
  }

  if (candidates.length <= targetCount) {
    return candidates;
  }

  // Farthest-point sampling để các cảm biến rải đều toàn bộ diện tích đa giác (tối ưu Kriging)
  const chosen = [candidates[Math.floor(candidates.length / 2)]];
  while (chosen.length < targetCount) {
    let bestPt = null;
    let bestDist = -1;
    for (const pt of candidates) {
      let minDist = Infinity;
      for (const ch of chosen) {
        const d = (pt[0] - ch[0]) ** 2 + (pt[1] - ch[1]) ** 2;
        if (d < minDist) minDist = d;
      }
      if (minDist > bestDist) {
        bestDist = minDist;
        bestPt = pt;
      }
    }
    if (!bestPt) break;
    chosen.push(bestPt);
  }
  return chosen;
};

// 3 khu vườn đa giác thực tế (15–23.5 ha) quanh Thường Tín & Thanh Oai, Hà Nội
const DEMO_FIELDS = [
  {
    name: "[Demo] Vườn Dưa Lưới Thường Tín",
    address: "Thường Tín, Hà Nội",
    cropType: "Dưa lưới",
    cropStage: "ra_hoa",
    soilType: "Đất cát pha / Giá thể",
    irrigationType: "nho_giot",
    areaM2: 214672,
    notes: "Khu chuyên canh dưa lưới ~21.5 ha (5 đỉnh đa giác thực tế), 6 trạm cảm biến đa điểm cho Heatmap Kriging",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [105.808001, 20.905964],
          [105.812928, 20.903005],
          [105.811617, 20.900884],
          [105.807223, 20.901568],
          [105.806580, 20.901668],
          [105.808001, 20.905964],
        ],
      ],
    },
    devicesMeta: [
      { name: "Trạm Dưa Lưới 01 (Trung tâm)", code: "demo_tt_01", threshold: 38, mode: "auto", status: "online", rssi: -54, flow: 28, power: 750, biasSoil: 6, biasTemp: -0.7, desc: "Khu trung tâm nhà màng" },
      { name: "Trạm Dưa Lưới 02 (Phía Bắc)", code: "demo_tt_02", threshold: 38, mode: "auto", status: "online", rssi: -60, flow: 28, power: 750, biasSoil: -4, biasTemp: 0.6, desc: "Khu luống Bắc đón gió" },
      { name: "Trạm Dưa Lưới 03 (Phía Đông)", code: "demo_tt_03", threshold: 38, mode: "auto", status: "online", rssi: -57, flow: 25, power: 550, biasSoil: -8, biasTemp: 1.4, desc: "Góc Đông thoát nước nhanh" },
      { name: "Trạm Dưa Lưới 04 (Phía Nam)", code: "demo_tt_04", threshold: 38, mode: "manual", status: "online", rssi: -63, flow: 25, power: 550, biasSoil: 3, biasTemp: -0.2, desc: "Gần kênh cấp nước phía Nam" },
      { name: "Trạm Dưa Lưới 05 (Tây Nam)", code: "demo_tt_05", threshold: 38, mode: "auto", status: "online", rssi: -66, flow: 28, power: 750, biasSoil: 8, biasTemp: -0.9, desc: "Khu đất thấp giữ ẩm tốt" },
      { name: "Trạm Dưa Lưới 06 (Đông Nam)", code: "demo_tt_06", threshold: 38, mode: "auto", status: "warning", rssi: -72, flow: 28, power: 750, biasSoil: -11, biasTemp: 1.9, desc: "Góc nắng chiều — hay khô đất sớm" },
    ],
  },
  {
    name: "[Demo] Khu Rau Ăn Lá Thượng Phúc",
    address: "Thượng Phúc, Thường Tín, Hà Nội",
    cropType: "Rau ăn lá",
    cropStage: "sinh_truong",
    soilType: "Đất phù sa thịt nhẹ",
    irrigationType: "phun_suong",
    areaM2: 234694,
    notes: "Cánh đồng rau an toàn ~23.5 ha (6 đỉnh đa giác thực tế), phun sương tự động + bật Rain Skip",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [105.806751, 20.936313],
          [105.812073, 20.933317],
          [105.812073, 20.932618],
          [105.810840, 20.931010],
          [105.806942, 20.930669],
          [105.806475, 20.935807],
          [105.806751, 20.936313],
        ],
      ],
    },
    devicesMeta: [
      { name: "Trạm Rau TP-01", code: "demo_tp_01", threshold: 45, mode: "auto", status: "online", rssi: -55, flow: 35, power: 1100, biasSoil: 7, biasTemp: -0.6, desc: "Giàn phun sương lô trung tâm" },
      { name: "Trạm Rau TP-02", code: "demo_tp_02", threshold: 45, mode: "auto", status: "online", rssi: -61, flow: 35, power: 1100, biasSoil: 2, biasTemp: 0.2, desc: "Giàn phun sương lô Bắc" },
      { name: "Trạm Rau TP-03", code: "demo_tp_03", threshold: 45, mode: "auto", status: "online", rssi: -64, flow: 30, power: 750, biasSoil: -5, biasTemp: 1.0, desc: "Giàn phun sương lô Đông" },
      { name: "Trạm Rau TP-04", code: "demo_tp_04", threshold: 45, mode: "auto", status: "online", rssi: -58, flow: 30, power: 750, biasSoil: 4, biasTemp: -0.4, desc: "Giàn phun sương lô Tây Nam" },
      { name: "Trạm Rau TP-05 (Bảo trì)", code: "demo_tp_05", threshold: 45, mode: "manual", status: "offline", rssi: -83, flow: 30, power: 750, biasSoil: -1, biasTemp: 0.5, desc: "Trạm dự phòng đang bảo trì" },
    ],
  },
  {
    name: "[Demo] Vườn Cà Chua Hữu Cơ Nga My",
    address: "Nga My, Thanh Oai, Hà Nội",
    cropType: "Cà chua",
    cropStage: "ra_hoa",
    soilType: "Đất phù sa cổ",
    irrigationType: "nho_giot",
    areaM2: 149695,
    notes: "Vườn cà chua hữu cơ đa giác chữ L ~15 ha (10 đỉnh thực tế), 5 trạm giám sát độ ẩm đất đa vùng",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [105.755982, 20.881046],
          [105.759516, 20.881068],
          [105.759270, 20.879401],
          [105.758037, 20.879368],
          [105.757943, 20.876878],
          [105.756945, 20.876966],
          [105.756840, 20.875156],
          [105.756100, 20.875210],
          [105.755525, 20.877185],
          [105.755795, 20.877196],
          [105.755982, 20.881046],
        ],
      ],
    },
    devicesMeta: [
      { name: "Trạm Cà Chua NM-01", code: "demo_nm_01", threshold: 35, mode: "auto", status: "online", rssi: -56, flow: 22, power: 550, biasSoil: 4, biasTemp: -0.3, desc: "Khu trung tâm giàn cà chua" },
      { name: "Trạm Cà Chua NM-02", code: "demo_nm_02", threshold: 35, mode: "auto", status: "online", rssi: -62, flow: 22, power: 550, biasSoil: -6, biasTemp: 1.1, desc: "Nhánh Đông Bắc đón nắng" },
      { name: "Trạm Cà Chua NM-03", code: "demo_nm_03", threshold: 35, mode: "auto", status: "online", rssi: -59, flow: 20, power: 550, biasSoil: 6, biasTemp: -0.5, desc: "Khu phía Tây gần mương nước" },
      { name: "Trạm Cà Chua NM-04", code: "demo_nm_04", threshold: 35, mode: "auto", status: "online", rssi: -67, flow: 20, power: 550, biasSoil: -9, biasTemp: 1.5, desc: "Nhánh Nam đất cao khô nhanh" },
      { name: "Trạm Cà Chua NM-05", code: "demo_nm_05", threshold: 35, mode: "manual", status: "online", rssi: -64, flow: 22, power: 550, biasSoil: 1, biasTemp: 0.1, desc: "Khu van tổng điều phối" },
    ],
  },
];

const ensureColumn = async (conn, tableName, columnName, columnDefinition) => {
  const [rows] = await conn.execute(
    `
    SELECT 1
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = ?
      AND COLUMN_NAME = ?
    LIMIT 1
    `,
    [tableName, columnName]
  );
  if (rows.length === 0) {
    await conn.execute(
      `ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${columnDefinition}`
    );
  }
};

(async () => {
  const args = parseArgs();
  const uri = args.uri || "";
  const targetEmail = (args.email || "nhalvf@gmail.com").trim().toLowerCase();
  const cleanOnly = Boolean(args.clean);

  const conn = await createConnection(uri);
  try {
    // Đảm bảo các cột mới tồn tại nếu server chưa kịp khởi động lại trên Render
    const requiredColumns = [
      ["fields", "crop_type", "VARCHAR(80) NULL"],
      ["fields", "crop_stage", "VARCHAR(64) NULL"],
      ["fields", "soil_type", "VARCHAR(64) NULL"],
      ["fields", "irrigation_type", "VARCHAR(48) NULL"],
      ["fields", "rain_skip_enabled", "TINYINT(1) NOT NULL DEFAULT 1"],
      ["fields", "area_m2", "DECIMAL(12,2) NULL"],
      ["fields", "notes", "TEXT NULL"],
      ["devices", "type", "VARCHAR(32) NOT NULL DEFAULT 'sensor'"],
      ["devices", "model", "VARCHAR(64) NULL"],
      ["devices", "firmware_version", "VARCHAR(32) NULL"],
      ["devices", "pump_flow_lpm", "DECIMAL(6,2) NULL"],
      ["devices", "pump_power_w", "INT NULL"],
      ["devices", "last_seen_at", "DATETIME NULL"],
      ["devices", "rssi", "INT NULL"],
      ["devices", "description", "VARCHAR(255) NULL"],
      ["pump_logs", "water_liters", "DECIMAL(10,2) NULL"],
    ];
    for (const [tbl, col, def] of requiredColumns) {
      await ensureColumn(conn, tbl, col, def);
    }

    // 1. Tìm tài khoản đích
    const [rows] = await conn.execute(
      `SELECT id, email, name, role FROM users WHERE LOWER(email) = ? LIMIT 1`,
      [targetEmail]
    );
    if (rows.length === 0) {
      throw new Error(
        `Không tìm thấy tài khoản với email "${targetEmail}" trong database.`
      );
    }
    const user = rows[0];
    console.log(`Tài khoản đích: ${user.email} (id=${user.id}, role=${user.role})`);

    // 2. Xóa dữ liệu demo cũ để tránh trùng
    const [delFields] = await conn.execute(
      `DELETE FROM fields WHERE user_id = ? AND name LIKE '[Demo]%'`,
      [user.id]
    );
    const [delOrphanDevices] = await conn.execute(
      `DELETE FROM devices WHERE device_code LIKE 'demo_%'`
    );
    console.log(
      `Đã dọn dữ liệu demo cũ: ${delFields.affectedRows} vườn, ${delOrphanDevices.affectedRows} thiết bị.`
    );

    if (cleanOnly) {
      console.log("Hoàn tất xóa dữ liệu demo (--clean).");
      return;
    }

    const now = new Date();
    const createdFieldIds = [];
    const createdDevices = [];

    // 3. Tạo 3 khu vườn đa giác thực tế & 16 thiết bị nằm gọn bên trong
    for (const f of DEMO_FIELDS) {
      const [fRes] = await conn.execute(
        `
        INSERT INTO fields (
          user_id, name, geometry, address,
          crop_type, crop_stage, soil_type, irrigation_type,
          rain_skip_enabled, area_m2, notes
        )
        VALUES (?, ?, ST_GeomFromGeoJSON(?), ?, ?, ?, ?, ?, 1, ?, ?)
        `,
        [
          user.id,
          f.name,
          JSON.stringify(f.geometry),
          f.address,
          f.cropType,
          f.cropStage,
          f.soilType,
          f.irrigationType,
          f.areaM2,
          f.notes,
        ]
      );
      const fieldId = fRes.insertId;
      createdFieldIds.push(fieldId);

      const ring = f.geometry.coordinates[0];
      const coordsList = pickEvenPointsInsidePolygon(ring, f.devicesMeta.length);

      for (let i = 0; i < f.devicesMeta.length; i++) {
        const d = f.devicesMeta[i];
        const pt = coordsList[i] || coordsList[0];
        const pointGeo = { type: "Point", coordinates: pt };

        const [dRes] = await conn.execute(
          `
          INSERT INTO devices (
            field_id, name, device_code, type, model, firmware_version,
            threshold, irrigation_mode, pump_flow_lpm, pump_power_w,
            last_seen_at, rssi, description, status, location
          )
          VALUES (?, ?, ?, 'sensor', 'ESP32-DevKit-V1', '2.2.0', ?, ?, ?, ?, NOW(), ?, ?, ?, ST_GeomFromGeoJSON(?))
          `,
          [
            fieldId,
            d.name,
            d.code,
            d.threshold,
            d.mode,
            d.flow,
            d.power,
            d.rssi,
            d.desc,
            d.status,
            JSON.stringify(pointGeo),
          ]
        );
        createdDevices.push({
          ...d,
          id: dRes.insertId,
          fieldId,
          fieldName: f.name,
          lng: pt[0],
          lat: pt[1],
        });
      }
    }

    // Kiểm tra xác nhận 100% cảm biến nằm gọn trong đa giác bằng MySQL ST_Contains
    const [[spatialCheck]] = await conn.execute(
      `
      SELECT
        COUNT(*) AS total,
        SUM(ST_Contains(f.geometry, d.location)) AS inside_count
      FROM devices d
      INNER JOIN fields f ON f.id = d.field_id
      WHERE d.device_code LIKE 'demo_%'
      `
    );
    console.log(
      `Kiểm tra không gian ST_Contains: ${spatialCheck.inside_count}/${spatialCheck.total} thiết bị nằm bên trong đa giác.`
    );

    // 4. Tạo 24 giờ dữ liệu hourly + bản ghi realtime gần nhất cho 16 thiết bị
    let hourlyInserted = 0;
    let realtimeInserted = 0;

    for (const dev of createdDevices) {
      const baseHour = new Date(now);
      baseHour.setMinutes(0, 0, 0);

      for (let h = 23; h >= 0; h--) {
        const hourDate = new Date(baseHour.getTime() - h * 3600 * 1000);
        const hourOfDay = hourDate.getHours();

        const diurnal = Math.sin(((hourOfDay - 8) / 24) * 2 * Math.PI);
        const avgTemp = Number((27.5 + diurnal * 4.8 + dev.biasTemp).toFixed(2));
        const avgHum = Number(
          Math.max(45, Math.min(92, 72 - diurnal * 14 - dev.biasTemp * 1.2)).toFixed(2)
        );
        const avgHeat = Number((avgTemp + (avgHum > 70 ? 2.1 : 1.0)).toFixed(2));

        const hoursElapsed = 23 - h;
        const soilPct = Math.max(
          18,
          Math.min(88, 66 - hoursElapsed * 0.95 + dev.biasSoil)
        );
        const avgAdc = soilPercentToAdc(soilPct);

        await conn.execute(
          `
          INSERT INTO device_data_hourly (
            device_id, hour_start, sample_count,
            avg_temperature, min_temperature, max_temperature,
            avg_humidity, min_humidity, max_humidity,
            avg_soil_adc, min_soil_adc, max_soil_adc,
            avg_heat_index_c, min_heat_index_c, max_heat_index_c
          )
          VALUES (?, ?, 60, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `,
          [
            dev.id,
            formatMysqlDateTime(hourDate),
            avgTemp,
            Number((avgTemp - 0.6).toFixed(2)),
            Number((avgTemp + 0.7).toFixed(2)),
            avgHum,
            Number((avgHum - 2.0).toFixed(2)),
            Number((avgHum + 2.0).toFixed(2)),
            avgAdc,
            avgAdc - 35,
            avgAdc + 35,
            avgHeat,
            Number((avgHeat - 0.5).toFixed(2)),
            Number((avgHeat + 0.6).toFixed(2)),
          ]
        );
        hourlyInserted++;

        if (h === 0) {
          const rtDate = new Date(now.getTime() - 60 * 1000);
          await conn.execute(
            `
            INSERT INTO device_data_realtime (device_id, temperature, humidity, heat_index_c, soil_adc, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            `,
            [
              dev.id,
              avgTemp,
              avgHum,
              avgHeat,
              avgAdc,
              formatMysqlDateTime(rtDate),
            ]
          );
          realtimeInserted++;
        }
      }
    }

    // 5. Tạo lịch sử máy bơm 7 ngày cho cả 3 khu vườn (tính water_liters + kWh)
    let pumpLogsInserted = 0;
    const sources = ["schedule", "auto", "manual"];
    const pumpSampleDevices = [
      createdDevices[0],
      createdDevices[1],
      createdDevices[3],
      createdDevices[6],
      createdDevices[7],
      createdDevices[8],
      createdDevices[11],
      createdDevices[12],
      createdDevices[14],
    ].filter(Boolean);

    for (let dayOffset = 6; dayOffset >= 0; dayOffset--) {
      for (const dev of pumpSampleDevices) {
        const start = new Date(now.getTime() - dayOffset * 24 * 3600 * 1000);
        start.setHours(6, 10 + (dev.id % 25), 0, 0);
        const durationSec = 480 + ((dev.id * 97 + dayOffset * 53) % 480); // 8–16 phút
        const end = new Date(start.getTime() + durationSec * 1000);
        const source = sources[(dayOffset + dev.id) % sources.length];
        const waterLiters = Number(((durationSec / 60) * dev.flow).toFixed(2));

        await conn.execute(
          `INSERT INTO pump_logs (device_id, user_id, action, source, duration_seconds, water_liters, note, created_at)
           VALUES (?, ?, 'on', ?, NULL, NULL, ?, ?)`,
          [
            dev.id,
            user.id,
            source,
            `Tưới định kỳ ${dev.fieldName}`,
            formatMysqlDateTime(start),
          ]
        );
        await conn.execute(
          `INSERT INTO pump_logs (device_id, user_id, action, source, duration_seconds, water_liters, note, created_at)
           VALUES (?, ?, 'off', ?, ?, ?, ?, ?)`,
          [
            dev.id,
            user.id,
            source,
            durationSec,
            waterLiters,
            `Hoàn tất tưới (${Math.round(durationSec / 60)} phút · ${waterLiters}L)`,
            formatMysqlDateTime(end),
          ]
        );
        pumpLogsInserted += 2;
      }
    }

    // 6. Tạo 6 lịch tưới mẫu cho cả 3 khu vườn
    const sampleSchedules = [
      { dev: createdDevices[0], name: "Tưới nhỏ giọt sáng — Thường Tín", time: "06:00", dur: 12, days: "1,2,3,4,5,6,7" },
      { dev: createdDevices[2], name: "Tưới bổ sung chiều — Thường Tín", time: "17:00", dur: 10, days: "1,3,5,7" },
      { dev: createdDevices[6], name: "Phun sương sáng — Thượng Phúc", time: "06:30", dur: 8, days: "1,2,3,4,5,6,7" },
      { dev: createdDevices[7], name: "Phun sương làm mát trưa — Thượng Phúc", time: "12:30", dur: 5, days: "1,2,3,4,5,6,7" },
      { dev: createdDevices[11], name: "Tưới gốc cà chua sáng — Nga My", time: "06:15", dur: 15, days: "1,2,3,4,5,6,7" },
      { dev: createdDevices[14], name: "Tưới bổ sung chiều — Nga My", time: "16:45", dur: 10, days: "2,4,6" },
    ];
    for (const s of sampleSchedules) {
      await conn.execute(
        `
        INSERT INTO irrigation_schedules (device_id, user_id, name, start_time, duration_minutes, days_of_week, is_enabled)
        VALUES (?, ?, ?, ?, ?, ?, 1)
        `,
        [s.dev.id, user.id, s.name, s.time, s.dur, s.days]
      );
    }

    // 7. Tạo thông báo mẫu đủ mức severity
    const sampleNotifs = [
      {
        dev: createdDevices[5],
        type: "soil_moisture_low",
        severity: "warning",
        title: "Độ ẩm đất thấp tại góc Đông Nam — Thường Tín",
        message: `${createdDevices[5].name} ghi nhận độ ẩm đất 33%, thấp hơn ngưỡng 38%.`,
        value: "33",
        threshold: 38,
        status: "active",
        isRead: 0,
      },
      {
        dev: createdDevices[10],
        type: "device_connection",
        severity: "critical",
        title: "Thiết bị mất tín hiệu (Watchdog)",
        message: `${createdDevices[10].name} không gửi dữ liệu quá 5 phút — vui lòng kiểm tra nguồn và sóng Wi-Fi.`,
        value: "offline",
        threshold: null,
        status: "active",
        isRead: 0,
      },
      {
        dev: createdDevices[14],
        type: "soil_moisture_low",
        severity: "warning",
        title: "Độ ẩm đất giảm nhanh tại nhánh Nam — Nga My",
        message: `${createdDevices[14].name} đạt 35.5%, dự kiến chạm ngưỡng tưới trong ít giờ tới.`,
        value: "35.5",
        threshold: 35,
        status: "active",
        isRead: 0,
      },
      {
        dev: createdDevices[0],
        type: "pump_status",
        severity: "info",
        title: "Hoàn thành lịch tưới tự động",
        message: `${createdDevices[0].name} đã hoàn thành lịch tưới sáng (12 phút · ~336L).`,
        value: "off",
        threshold: null,
        status: "resolved",
        isRead: 1,
      },
    ];
    for (const n of sampleNotifs) {
      await conn.execute(
        `
        INSERT INTO notifications (user_id, field_id, device_id, type, severity, title, message, value, threshold_value, status, is_read)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          user.id,
          n.dev.fieldId,
          n.dev.id,
          n.type,
          n.severity,
          n.title,
          n.message,
          n.value,
          n.threshold,
          n.status,
          n.isRead,
        ]
      );
    }

    console.log("========================================");
    console.log("SEED DEMO THÀNH CÔNG!");
    console.log({
      account: user.email,
      fieldsCreated: createdFieldIds.length,
      devicesCreated: createdDevices.length,
      insidePolygonVerified: `${spatialCheck.inside_count}/${spatialCheck.total}`,
      hourlyRows: hourlyInserted,
      realtimeRows: realtimeInserted,
      pumpLogs: pumpLogsInserted,
      schedules: sampleSchedules.length,
      notifications: sampleNotifs.length,
    });
    console.log("========================================");
  } finally {
    await conn.end();
  }
})().catch((err) => {
  console.error("Seed demo lỗi:", err.message);
  process.exit(1);
});
