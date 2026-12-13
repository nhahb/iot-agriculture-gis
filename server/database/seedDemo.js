/**
 * Tạo dữ liệu demo (2 khu vườn + 10 cảm biến + 24h dữ liệu nhiệt/ẩm/đất cho Heatmap & Phát lại 24h
 * + lịch sử máy bơm 7 ngày + lịch tưới + cảnh báo) cho 1 tài khoản trên DB local hoặc Aiven MySQL.
 *
 * Ví dụ chạy lên Aiven MySQL:
 *   npm run seed-demo -- --uri="mysql://avnadmin:PASS@HOST:20212/defaultdb?ssl-mode=REQUIRED" --email=admin@gmail.com
 *
 * Xóa toàn bộ dữ liệu demo (chỉ xóa các vườn/thiết bị mang tiền tố [Demo] / demo_*, không đụng dữ liệu thật):
 *   npm run seed-demo -- --uri="mysql://..." --email=admin@gmail.com --clean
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

// 2 khu vườn mẫu có tọa độ thực tế tại khu nông nghiệp ngoại thành Hà Nội
const DEMO_FIELDS = [
  {
    name: "[Demo] Vườn Dưa Lưới Nhà Kính A1",
    address: "Khu Nông nghiệp Công nghệ cao, Hoài Đức, Hà Nội",
    cropType: "Dưa lưới",
    cropStage: "ra_hoa",
    soilType: "Giá thể / Đất cát pha",
    irrigationType: "nho_giot",
    areaM2: 1850.5,
    notes: "Khu nhà kính 6 trạm cảm biến đa điểm — tối ưu cho Heatmap Kriging & Phát lại 24h",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [105.7120, 21.0450],
          [105.7130, 21.0450],
          [105.7130, 21.0460],
          [105.7120, 21.0460],
          [105.7120, 21.0450],
        ],
      ],
    },
    devices: [
      {
        name: "Trạm A1 - Tây Bắc",
        code: "demo_a1_01",
        lng: 105.71222,
        lat: 21.04578,
        threshold: 38,
        mode: "auto",
        status: "online",
        rssi: -54,
        flow: 18,
        power: 550,
        biasSoil: 6, // ẩm hơn trung bình
        biasTemp: -0.8,
        desc: "Đầu luống 1, gần bồn tưới chính",
      },
      {
        name: "Trạm A1 - Đông Bắc",
        code: "demo_a1_02",
        lng: 105.71278,
        lat: 21.04578,
        threshold: 38,
        mode: "auto",
        status: "online",
        rssi: -61,
        flow: 18,
        power: 550,
        biasSoil: -4,
        biasTemp: 0.7,
        desc: "Góc đón nắng sáng",
      },
      {
        name: "Trạm A1 - Trung Tâm Tây",
        code: "demo_a1_03",
        lng: 105.71225,
        lat: 21.04550,
        threshold: 38,
        mode: "auto",
        status: "online",
        rssi: -52,
        flow: 15,
        power: 370,
        biasSoil: 2,
        biasTemp: 0.0,
        desc: "Giữa luống 3",
      },
      {
        name: "Trạm A1 - Trung Tâm Đông",
        code: "demo_a1_04",
        lng: 105.71275,
        lat: 21.04550,
        threshold: 38,
        mode: "manual",
        status: "online",
        rssi: -58,
        flow: 15,
        power: 370,
        biasSoil: -7, // vùng khô hơn để heatmap nổi rõ gradient
        biasTemp: 1.3,
        desc: "Giữa luống 5, thoát nước nhanh",
      },
      {
        name: "Trạm A1 - Tây Nam",
        code: "demo_a1_05",
        lng: 105.71222,
        lat: 21.04522,
        threshold: 38,
        mode: "auto",
        status: "online",
        rssi: -65,
        flow: 18,
        power: 550,
        biasSoil: 4,
        biasTemp: -0.4,
        desc: "Cuối luống 2",
      },
      {
        name: "Trạm A1 - Đông Nam",
        code: "demo_a1_06",
        lng: 105.71278,
        lat: 21.04522,
        threshold: 38,
        mode: "auto",
        status: "warning",
        rssi: -71,
        flow: 18,
        power: 550,
        biasSoil: -10, // khô nhất để hiện vùng nóng/khô trên heatmap
        biasTemp: 1.8,
        desc: "Góc cuối đón nắng chiều",
      },
    ],
  },
  {
    name: "[Demo] Khu Rau Ăn Lá B2",
    address: "Khu Nông nghiệp Công nghệ cao, Hoài Đức, Hà Nội",
    cropType: "Rau ăn lá",
    cropStage: "sinh_truong",
    soilType: "Đất thịt nhẹ",
    irrigationType: "phun_suong",
    areaM2: 2420.0,
    notes: "Khu phun sương tự động theo lịch sáng/chiều, bật Rain Skip",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [105.7134, 21.0450],
          [105.7146, 21.0450],
          [105.7146, 21.0460],
          [105.7134, 21.0460],
          [105.7134, 21.0450],
        ],
      ],
    },
    devices: [
      {
        name: "Trạm B2 - Luống 1",
        code: "demo_b2_01",
        lng: 105.71370,
        lat: 21.04575,
        threshold: 45,
        mode: "auto",
        status: "online",
        rssi: -59,
        flow: 25,
        power: 750,
        biasSoil: 8,
        biasTemp: -0.5,
        desc: "Giàn phun sương khu Bắc",
      },
      {
        name: "Trạm B2 - Luống 2",
        code: "demo_b2_02",
        lng: 105.71430,
        lat: 21.04575,
        threshold: 45,
        mode: "auto",
        status: "online",
        rssi: -63,
        flow: 25,
        power: 750,
        biasSoil: 3,
        biasTemp: 0.3,
        desc: "Giàn phun sương khu Đông Bắc",
      },
      {
        name: "Trạm B2 - Luống 3",
        code: "demo_b2_03",
        lng: 105.71375,
        lat: 21.04525,
        threshold: 45,
        mode: "auto",
        status: "online",
        rssi: -67,
        flow: 25,
        power: 750,
        biasSoil: -2,
        biasTemp: 0.8,
        desc: "Giàn phun sương khu Nam",
      },
      {
        name: "Trạm B2 - Dự Phòng",
        code: "demo_b2_04",
        lng: 105.71430,
        lat: 21.04525,
        threshold: 45,
        mode: "manual",
        status: "offline",
        rssi: -82,
        flow: 20,
        power: 550,
        biasSoil: 0,
        biasTemp: 0.4,
        desc: "Trạm dự phòng đang bảo trì",
      },
    ],
  },
];

(async () => {
  const args = parseArgs();
  const uri = args.uri || "";
  const targetEmail = (args.email || "").trim().toLowerCase();
  const cleanOnly = Boolean(args.clean);

  const conn = await createConnection(uri);
  try {
    // 1. Tìm tài khoản đích
    let user;
    if (targetEmail) {
      const [rows] = await conn.execute(
        `SELECT id, email, name, role FROM users WHERE LOWER(email) = ? LIMIT 1`,
        [targetEmail]
      );
      if (rows.length === 0) {
        throw new Error(
          `Không tìm thấy tài khoản với email "${targetEmail}" trong database.`
        );
      }
      user = rows[0];
    } else {
      const [rows] = await conn.execute(
        `SELECT id, email, name, role FROM users ORDER BY (role = 'admin') DESC, id ASC LIMIT 1`
      );
      if (rows.length === 0) {
        throw new Error("Database chưa có tài khoản nào. Hãy đăng ký trước.");
      }
      user = rows[0];
    }

    console.log(`Tài khoản đích: ${user.email} (id=${user.id}, role=${user.role})`);

    // 2. Xóa dữ liệu demo cũ của user (nếu đã từng seed trước đó) để tránh trùng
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

    // 3. Tạo 2 khu vườn & 10 thiết bị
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

      for (const d of f.devices) {
        const pointGeo = { type: "Point", coordinates: [d.lng, d.lat] };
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
        });
      }
    }

    // 4. Tạo 24 giờ dữ liệu hourly + 3 bản ghi realtime gần nhất cho từng thiết bị
    let hourlyInserted = 0;
    let realtimeInserted = 0;

    for (const dev of createdDevices) {
      const baseHour = new Date(now);
      baseHour.setMinutes(0, 0, 0);

      for (let h = 23; h >= 0; h--) {
        const hourDate = new Date(baseHour.getTime() - h * 3600 * 1000);
        const hourOfDay = hourDate.getHours();

        // Chu kỳ nhiệt độ tự nhiên trong ngày (thấp nhất 5h sáng, cao nhất 14h chiều)
        const diurnal = Math.sin(((hourOfDay - 8) / 24) * 2 * Math.PI);
        const avgTemp = Number((27.5 + diurnal * 4.8 + dev.biasTemp).toFixed(2));
        const avgHum = Number(
          Math.max(45, Math.min(92, 72 - diurnal * 14 - dev.biasTemp * 1.2)).toFixed(2)
        );
        const avgHeat = Number((avgTemp + (avgHum > 70 ? 2.1 : 1.0)).toFixed(2));

        // Độ ẩm đất giảm dần tự nhiên từ 24h trước (68% -> 42%) để Dry-down Forecast hoạt động đẹp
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

        // Chèn bản ghi realtime mới nhất cho giờ hiện tại (h = 0)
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

    // 5. Tạo lịch sử máy bơm 7 ngày gần nhất (có water_liters + nhiều nguồn)
    let pumpLogsInserted = 0;
    const sources = ["schedule", "auto", "manual"];
    for (let dayOffset = 6; dayOffset >= 0; dayOffset--) {
      for (const dev of createdDevices.slice(0, 6)) {
        const start = new Date(now.getTime() - dayOffset * 24 * 3600 * 1000);
        start.setHours(6, 15 + (dev.id % 20), 0, 0);
        const durationSec = 480 + ((dev.id * 97 + dayOffset * 53) % 420); // 8–15 phút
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
            `Tưới định kỳ khu ${dev.fieldName}`,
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

    // 6. Tạo 4 lịch tưới mẫu
    const sampleSchedules = [
      { dev: createdDevices[0], name: "Tưới nhỏ giọt sáng A1", time: "06:00", dur: 12, days: "1,2,3,4,5,6,7" },
      { dev: createdDevices[1], name: "Tưới nhỏ giọt chiều A1", time: "17:00", dur: 10, days: "1,3,5,7" },
      { dev: createdDevices[6], name: "Phun sương sáng B2", time: "06:30", dur: 8, days: "1,2,3,4,5,6,7" },
      { dev: createdDevices[7], name: "Phun sương trưa làm mát B2", time: "12:30", dur: 5, days: "1,2,3,4,5,6,7" },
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
        title: "Độ ẩm đất thấp tại góc Đông Nam A1",
        message: `${createdDevices[5].name} ghi nhận độ ẩm đất 34%, thấp hơn ngưỡng 38%.`,
        value: "34",
        threshold: 38,
        status: "active",
        isRead: 0,
      },
      {
        dev: createdDevices[9],
        type: "device_connection",
        severity: "critical",
        title: "Thiết bị mất tín hiệu (Watchdog)",
        message: `${createdDevices[9].name} không gửi dữ liệu quá 5 phút — vui lòng kiểm tra nguồn và sóng Wi-Fi.`,
        value: "offline",
        threshold: null,
        status: "active",
        isRead: 0,
      },
      {
        dev: createdDevices[0],
        type: "pump_status",
        severity: "info",
        title: "Hoàn thành lịch tưới tự động",
        message: `${createdDevices[0].name} đã hoàn thành lịch tưới sáng (12 phút · ~216L).`,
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
