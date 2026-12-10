---
title: AgriMonitor — Tài liệu Toàn diện Hệ thống Nông nghiệp Thông minh IoT & GIS
tags:
  - smart-agriculture
  - iot
  - gis
  - production
  - architecture
  - security
updated: 2026-12-10
version: 2.0.0
repo: https://github.com/nhahb/iot-agriculture-gis
live_frontend: https://iot-agriculture-gis.vercel.app
live_backend: https://iot-agriculture-api.onrender.com
---

# 🌱 AgriMonitor — Tài liệu Hệ thống Toàn diện

> [!abstract] Tổng quan
> **AgriMonitor** là nền tảng **SaaS Nông nghiệp Thông minh tích hợp Bản đồ số (GIS) & IoT thời gian thực**, cho phép quản lý đa khu vực canh tác (Polygon), giám sát cảm biến môi trường (nhiệt độ, độ ẩm không khí, độ ẩm đất, chỉ số nhiệt), nội suy bản đồ nhiệt không gian (Kriging / IDW + Phát lại 24h), điều khiển máy bơm từ xa & tự động theo ngưỡng/lịch trình đồng bộ trực tiếp xuống bộ nhớ flash của vi điều khiển ESP32 (chạy offline như chuẩn LCU).

---

## 📑 Mục lục
1. [[#1. Kiến trúc tổng thể & Tech Stack]]
2. [[#2. Chi tiết 6 Phân hệ Chức năng]]
3. [[#3. Bảo mật, Xác thực & Phòng chống Lỗ hổng]]
4. [[#4. Cơ sở dữ liệu (MySQL 8.4 Spatial — 9 Bảng)]]
5. [[#5. Danh mục API (REST, Socket.IO & MQTT)]]
6. [[#6. Firmware ESP32 (Chuẩn LCU — Chạy lịch Offline)]]
7. [[#7. Hiệu năng, Độ tin cậy & DevOps Production]]
8. [[#8. Biến môi trường & Hướng dẫn Vận hành]]

---

## 1. Kiến trúc tổng thể & Tech Stack

```mermaid
flowchart LR
  subgraph Field["🌿 Ngoài đồng ruộng (Edge IoT)"]
    ESP["ESP32 DevKit v1<br/>DHT + Soil ADC + Relay + OLED<br/>NVS Flash + NTP UTC+7"]
  end

  subgraph Broker["☁️ MQTT Broker"]
    HIVEMQ["HiveMQ Cloud<br/>TLS 8883 (ISRG Root X1)"]
  end

  subgraph Cloud["⚙️ Backend (Render)"]
    API["Node.js / Express 5<br/>REST API + Compression + Rate Limit"]
    WS["Socket.IO Server<br/>Rooms: user:id, field:id"]
    CRON["Cron Jobs<br/>Hourly Backfill + DB Cleanup<br/>Watchdog Offline + Schedule"]
  end

  subgraph DB["🗄️ Database (Aiven)"]
    MYSQL["MySQL 8.4<br/>Spatial POLYGON / POINT<br/>ST_Contains Index"]
  end

  subgraph Client["📱 Frontend (Vercel + PWA)"]
    WEB["React 19 + Vite 8 + Tailwind v4<br/>MapLibre GL + Turf.js + Recharts"]
  end

  subgraph Alert["🔔 Cảnh báo ngoài"]
    TG["Telegram Bot API"]
  end

  ESP <-->|"TLS MQTT<br/>data / cmd / status / event"| HIVEMQ
  HIVEMQ <-->|"QoS 1"| API
  API <--> MYSQL
  CRON <--> MYSQL
  CRON -->|"Alert"| TG
  API <-->|"HTTPS + HttpOnly Cookie"| WEB
  WS <-->|"WebSocket Realtime"| WEB
```

| Tầng | Công nghệ chính | Nơi triển khai |
| :--- | :--- | :--- |
| **Frontend** | React 19, Vite 8 (Code-splitting), Tailwind CSS v4, shadcn/ui, MapLibre GL, Mapbox GL Draw, Turf.js, Recharts, Zod, PWA | **Vercel** (`iot-agriculture-gis.vercel.app`) |
| **Backend** | Node.js, Express 5, Socket.IO, MQTT.js, `mysql2`, `node-cron`, `bcrypt`, `jsonwebtoken`, `compression` | **Render** (`iot-agriculture-api.onrender.com`) |
| **Database** | MySQL 8.4 (InnoDB + Spatial Index `POLYGON` / `POINT`) | **Aiven Cloud** (Free 5 GB, SSL) |
| **MQTT Broker** | HiveMQ Cloud Serverless (TLS port `8883`) | **HiveMQ Cloud** |
| **Thiết bị IoT** | ESP32 DevKit v1, PlatformIO, ArduinoJson 7, PubSubClient, Preferences (NVS), NTP `UTC+7`, Wokwi Simulator | Phần cứng / Wokwi |

---

## 2. Chi tiết 6 Phân hệ Chức năng

Hệ thống được tổ chức theo cấu trúc **6 phân hệ cốt lõi** (học lọc có chọn lọc từ kiến trúc nền tảng IoT Smart Lighting, giữ ngôn ngữ thiết kế **Furrow** sáng/tối và tối ưu di động `100dvh`):

### 2.1. Bản đồ nông trại (GIS) — `/dashboard`
- **Quản lý khu vực canh tác (Polygon)**:
  - Vẽ mới đa giác, kéo chỉnh đỉnh đa giác, tự tính diện tích ($m^2$ / $ha$) bằng Turf.js.
  - Lưu đầy đủ thông tin nông học: *Tên, Địa chỉ, Cây trồng, Giai đoạn sinh trưởng, Loại đất, Kiểu tưới (nhỏ giọt / phun sương / phun mưa / tưới rãnh), Ghi chú*.
  - Tự cảnh báo khi sửa ranh giới khiến thiết bị rơi ra ngoài polygon.
- **Tiện ích bản đồ GIS**:
  - Tìm kiếm địa chỉ bằng **OpenStreetMap Nominatim**.
  - Chuyển đổi tức thì nền **Vệ tinh (Hybrid)** ↔ **Đường phố (OSM)** mà không mất lớp dữ liệu/công cụ vẽ.
  - Nút **GPS Vị trí của tôi** (`navigator.geolocation`) bay camera thẳng tới vị trí hiện tại.
  - Lọc marker thiết bị trên bản đồ (*Tất cả / Online / Cảnh báo / Offline*) kèm chú giải màu.
- **Thêm thiết bị đa chế độ**:
  - **Chấm 1 điểm trên bản đồ** hoặc **Nhập tay / Dán tọa độ Google Maps (`lat, lng`)** hoặc **Lấy GPS điện thoại** — đồng bộ 2 chiều với bản đồ.
  - **Chấm liên tiếp nhiều điểm** (Multi-place Mode): nhập tiền tố tên & mã MQTT, click liên tiếp nhiều vị trí trong vườn rồi lưu 1 lượt.
  - Tự giữ chế độ `draw_point` nếu click nhầm ra ngoài ranh giới vườn.
- **Bản đồ nhiệt không gian (Heatmap) & Phát lại 24h**:
  - Hỗ trợ 2 thuật toán nội suy: **Ordinary Kriging** (~2.000 ô lưới, tối ưu nghịch đảo ma trận $K^{-1}$ một lần + khoảng cách phẳng nhanh, dải màu 7 điểm dừng) và **IDW**.
  - 4 chỉ số: *Độ ẩm đất (%), Nhiệt độ (°C), Độ ẩm không khí (%), Chỉ số nhiệt (°C)*.
  - **Phát lại 24 giờ (Time-lapse Replay)**: thanh trượt theo từng mốc giờ, nút *Phát / Tạm dừng / Lùi / Tiến*, tốc độ `0.5x / 1x / 2x`, badge nổi trên bản đồ và nút quay về **Trực tiếp**.
  - **Dự báo thời tiết Open-Meteo (3 ngày) & Rain Skip**: hiển thị thời tiết, lượng mưa 6h tới, $ET_0$ ngay trong panel khu vườn; tự động hoãn lịch tưới khi sắp mưa (≥ 3mm).
  - **Gợi ý cây trồng (Crop Presets)**: chọn nhanh *Rau ăn lá / Cà chua / Dưa lưới / Cà phê / Lúa* khi tạo khu vườn để tự điền loại đất, kiểu tưới và gợi ý ngưỡng độ ẩm.
- **Điều khiển nhanh trên bản đồ**:
  - Dock thiết bị thu gọn dưới đáy (bật/tắt bơm, hẹn giờ an toàn, đổi chế độ Auto/Manual, chỉnh ngưỡng, xem biểu đồ lịch sử).
  - Cụm **Điều khiển nhanh toàn khu vực** (Bật bơm / Tắt bơm / Tự động cho cả vườn).

### 2.2. Thiết bị IoT — `/user/devices`
- **2 Tab xem**: *Danh sách thiết bị* (tìm kiếm, lọc trạng thái) và *Thống kê theo khu vực* (tổng số, online, cảnh báo, offline, chế độ tự động).
- **Trạng thái không gian (`ST_Contains`)**: mỗi thẻ hiển thị rõ **Trong vùng: `<Tên vườn>`** (xanh) hay **Ngoài ranh giới** (cảnh báo cam kèm tên vườn thực tế).
- **Nút "Đối chiếu vùng vườn"**: quét toàn bộ thiết bị bằng MySQL Spatial `ST_Contains` để tự gán lại đúng vườn chứa tọa độ.
- **Chỉnh sửa chi tiết đầy đủ**: Tên, Mã MQTT, Ngưỡng ẩm đất (`0–95%`), Model, Lưu lượng bơm (`L/phút`), Công suất bơm (`W`), Ghi chú lắp đặt và Tọa độ (`Lat/Lng` có kiểm tra nằm trong vườn).
- **Nhập / Xuất hàng loạt CSV**:
  - **Nhập CSV**: tải file mẫu, upload hoặc dán nội dung CSV (tối đa 50 thiết bị/lần), bước **Kiểm tra & Xem trước (`dryRun`)** tự nhận diện vùng vườn + báo lỗi từng dòng + kiểm tra quota trước khi lưu.
  - **Xuất CSV**: tải toàn bộ danh sách thiết bị (UTF-8 BOM mở chuẩn Excel).
- **Thao tác hàng loạt (Bulk Actions)**: checkbox chọn nhiều thiết bị để *Chuyển Tự động / Thủ công / Xóa đã chọn*.

### 2.3. Tự động hóa & Lịch tưới — `/user/automation`
- **Tab 1 — Lịch tưới tập trung**: xem toàn bộ lịch tưới trên mọi khu vườn, bật/tắt/xóa nhanh, và **Gán lịch hàng loạt** (1 mẫu lịch áp dụng cho cả khu vườn hoặc nhiều thiết bị).
- **Tab 2 — Điều khiển theo vườn (Group Control)**: bật bơm toàn vườn (kèm hẹn giờ tắt an toàn 5/10/15/30 phút), tắt bơm toàn vườn, chuyển Auto/Manual hoặc đặt ngưỡng độ ẩm đất chung cho cả khu vực.
- **Tab 3 — Ngưỡng tự động**: bảng chỉnh nhanh chế độ Auto/Manual và ngưỡng độ ẩm đất cho từng thiết bị.
- Toàn bộ thay đổi lịch tự động đồng bộ qua MQTT xuống **NVS Flash của ESP32 (`UTC+7`)**.

### 2.4. Cảnh báo & Sự kiện — `/user/notifications`
- Tách 2 tab: **Cảnh báo đang mở** (chưa đọc, mức `warning`/`critical`) và **Lịch sử sự kiện**.
- Lọc theo mức độ (*Nghiêm trọng / Cảnh báo / Thông tin*), đánh dấu đã đọc đơn lẻ hoặc tất cả, xóa từng mục hoặc xóa toàn bộ đã đọc.
- Nhận realtime qua Socket.IO kèm toast thông báo tức thì và đẩy cảnh báo quan trọng sang **Telegram Bot**.

### 2.5. Báo cáo & Thống kê — `/user/reports`
- Lọc theo khoảng thời gian (`7 / 14 / 30 / 90 ngày`) và theo từng khu vực canh tác.
- **4 KPI tổng quan**: Tổng lượt tưới, Tổng thời gian tưới, **Tổng lượng nước tưới ($L / m^3$)**, **Điện năng tiêu thụ (kWh) & Chi phí ước tính (VNĐ)** kèm tỷ lệ tưới tự động.
- **Dự đoán thời điểm đất khô** (trong biểu đồ 24h thiết bị): hồi quy tuyến tính ước lượng số giờ còn lại tới ngưỡng tưới.
- **2 Tab biểu đồ (Recharts, hỗ trợ Dark/Light Mode)**:
  - *Báo cáo tưới tiêu*: biểu đồ cột lượt & thời lượng tưới theo ngày, tổng hợp theo khu vực, nhật ký vận hành máy bơm chi tiết.
  - *Xu hướng môi trường*: biểu đồ đường nhiệt độ, độ ẩm không khí & độ ẩm đất trung bình theo ngày.
- Nút **Xuất CSV** cho cả báo cáo tưới tiêu và môi trường.

### 2.6. Tài khoản & Quản trị hệ thống — `/user/account` & `/admin`
- **Tài khoản người dùng**: xem/sửa thông tin cá nhân, **Thanh hạn mức tài khoản (Quota bar)** theo gói dịch vụ (`Free / Pro / Enterprise`), đổi mật khẩu (tự động đăng xuất mọi thiết bị khác).
- **Quản trị hệ thống (chỉ `role = admin`)**: thống kê toàn hệ thống, quản lý người dùng (nâng/hạ quyền, **khóa/mở khóa tài khoản `is_active`** kèm thu hồi phiên ngay lập tức, xóa tài khoản), giám sát toàn bộ thiết bị & trạng thái MQTT, **Quản lý mã mời đăng ký động (`invite_codes`)** (giới hạn lượt dùng & hạn ngày), và **Nhật ký quản trị (`audit_logs`)**.

---

## 3. Bảo mật, Xác thực & Phòng chống Lỗ hổng

> [!shield] Các lớp bảo vệ chuẩn Production đã triển khai

### 3.1. Xác thực & Quản lý phiên (JWT + Refresh Token Rotation)
- **Access Token (JWT)**: thời hạn ngắn (`15 phút`), lưu trong RAM (React state — không lưu `localStorage` để chống XSS đánh cắp token).
- **Refresh Token (JWT)**: thời hạn `1 ngày`, lưu trong **HttpOnly Cookie** (`httpOnly: true`, `secure: true`, `sameSite: "None"`) và lưu bản ghi trong bảng `refresh_tokens`.
- **Token Rotation & Reuse Detection**: mỗi lần gọi `/refreshToken` sẽ hủy token cũ và cấp cặp token mới; nếu phát hiện token cũ bị dùng lại (dấu hiệu bị đánh cắp), hệ thống **xóa sạch toàn bộ `refresh_tokens` của user đó** để buộc đăng nhập lại.
- **Cross-tab Auth Sync (`BroadcastChannel` + `storage` event)**:
  - Khi 1 tab đăng nhập tài khoản khác, các tab cũ tự động **ngắt Socket.IO, xóa phiên cục bộ và chuyển về `/login`** (không xóa cookie phiên mới của tab kia, không bao giờ lẫn dữ liệu giữa 2 tài khoản).
  - Khi 1 tab đăng xuất, mọi tab khác cũng ngắt Socket.IO và đăng xuất đồng thời.
- **Thu hồi phiên chủ động**:
  - Khi người dùng **đổi mật khẩu** → tự động xóa toàn bộ `refresh_tokens` của các thiết bị khác.
  - Khi Admin **thay đổi quyền (role)** của user → thu hồi ngay toàn bộ `refresh_tokens` của user đó.
- **Single-Flight Refresh Lock** ở frontend (`useRefreshToken.jsx` + `useAxiosPrivate.jsx`): chống race condition khi nhiều API hết hạn cùng lúc; không retry vô ích với các lỗi `403` nghiệp vụ (vượt quota, sai mã mời, thiếu quyền).

### 3.2. Kiểm soát truy cập & Chống lạm dụng
- **RBAC (Role-Based Access Control)**: middleware `verifyJWT` + `verifyRole`, frontend `RequireAuth` với `allowedRoles`.
- **Ownership Check nghiêm ngặt**: mọi truy vấn đọc/sửa/xóa `fields`, `devices`, `schedules`, `history`, `pump_logs`, `notifications` và cả `socket.on("field:join")` đều kiểm tra quyền sở hữu `fields.user_id = req.id`.
- **Đăng ký bằng Mã mời (`REGISTER_INVITE_CODE`)**: so sánh bằng `crypto.timingSafeEqual` chống timing attack; hỗ trợ nhiều mã ngăn bởi dấu phẩy; UI tự ẩn/hiện ô mã mời qua `GET /register-config`.
- **SaaS Resource Quota**: giới hạn mặc định mỗi user: **10 khu vườn**, **20 thiết bị**, **12 lịch/thiết bị** (Admin ×5), cấu hình qua env.
- **Rate Limiting đa tầng (theo IP & theo User ID)**:

| Limiter | Phạm vi áp dụng | Giới hạn (User) | Admin |
| :--- | :--- | :--- | :--- |
| Auth IP Limiter | `/login`, `/register` | Chống brute-force theo IP | Theo IP |
| `mqttControlLimiter` | Bật/tắt bơm, đổi mode, đổi ngưỡng, batch-control | **15 req / phút** | ×2 |
| `writeApiLimiter` | Tạo/sửa/xóa vườn, thiết bị, lịch, tài khoản, thông báo | **40 req / phút** | ×2 |
| `readApiLimiter` | Lịch sử, pump-logs, báo cáo, heatmap timeline, locate | **60 req / phút** | ×2 |
| `passwordLimiter` | Đổi mật khẩu (`PATCH /user/password`) | **10 req / 15 phút** | ×1 |

### 3.3. Hardening HTTP & Dữ liệu
- **Security Headers** (`securityHeaders` middleware): `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, ẩn `X-Powered-By`, bật `trust proxy`.
- **CORS chuẩn hóa**: hỗ trợ nhiều origin ngăn bằng dấu phẩy, tự chuẩn hóa bỏ dấu `/` cuối.
- **Giới hạn Payload**: `express.json({ limit: "100kb" })`.
- **Chống SQL Injection**: 100% sử dụng Prepared Statements (`pool.execute(..., [params])`).
- **Validate đầu vào 2 lớp**: Zod trên Frontend + Validators trên Backend (email, mật khẩu mạnh 8–24 ký tự đủ hoa/thường/số/ký tự đặc biệt, GeoJSON Polygon/Point, mã MQTT, ngưỡng `0–95%`).
- **Xác thực không gian `ST_Contains`**: cảm biến tạo mới hoặc đổi tọa độ bắt buộc phải nằm trong polygon khu vườn.

---

## 4. Cơ sở dữ liệu (MySQL 8.4 Spatial — 9 Bảng)

```mermaid
erDiagram
  users ||--o{ refresh_tokens : "has"
  users ||--o{ fields : "owns"
  users ||--o{ notifications : "receives"
  fields ||--o{ devices : "contains (ST_Contains)"
  devices ||--o{ device_data_realtime : "streams"
  devices ||--o{ device_data_hourly : "aggregates"
  devices ||--o{ pump_logs : "records"
  devices ||--o{ irrigation_schedules : "runs"
  devices ||--o{ notifications : "triggers"
```

| Bảng | Vai trò & Các cột chính | Chính sách lưu trữ |
| :--- | :--- | :--- |
| `users` | `id, email (UNIQUE), name, phone, organization, plan (free/pro/enterprise), password (bcrypt), role (user/admin), last_login_at, created_at, updated_at` | Vĩnh viễn |
| `refresh_tokens` | `id, user_id (FK), token, expires_at, created_at` | Tự dọn token hết hạn mỗi 6h |
| `fields` | `id, user_id (FK), name, geometry (POLYGON + SPATIAL INDEX), address, crop_type, crop_stage, soil_type, irrigation_type, area_m2, notes, created_at, updated_at` | Vĩnh viễn |
| `devices` | `id, field_id (FK), name, device_code (UNIQUE), type, model, firmware_version, threshold, irrigation_mode (auto/manual), pump_flow_lpm, pump_power_w, install_date, last_seen_at, description, status, location (POINT + SPATIAL INDEX)` | Vĩnh viễn |
| `device_data_realtime` | `id, device_id (FK), temperature, humidity, heat_index_c, soil_adc, created_at` | Tự dọn sau **7 ngày** |
| `device_data_hourly` | `id, device_id (FK), hour_start, sample_count, avg/min/max (temperature, humidity, soil_adc, heat_index_c)` | Tự dọn sau **90 ngày** |
| `notifications` | `id, user_id, field_id, device_id, type, severity, title, message, value, threshold_value, status, is_read, created_at, resolved_at` | Tự dọn thông báo đã đọc sau **30 ngày** |
| `pump_logs` | `id, device_id, user_id, action (on/off), source (manual/auto/schedule/timer), duration_seconds, water_liters, note, created_at` | Tự dọn sau **90 ngày** |
| `irrigation_schedules` | `id, device_id, user_id, name, start_time (HH:MM), duration_minutes, days_of_week, is_enabled, last_run_at` | Vĩnh viễn (tối đa 12/thiết bị) |

> [!tip] Auto-Migration an toàn
> File `server/model/initTables.js` tự kiểm tra `INFORMATION_SCHEMA.COLUMNS` khi server khởi động để thêm các cột còn thiếu mà không làm mất dữ liệu hiện có trên Aiven.

---

## 5. Danh mục API (REST, Socket.IO & MQTT)

### 5.1. REST API chính
- **Auth & Health**:
  - `GET /health` — Kiểm tra trạng thái DB, MQTT Broker, uptime.
  - `GET /register-config` — Kiểm tra có yêu cầu mã mời không.
  - `POST /register`, `POST /login`, `GET /refreshToken`, `POST /logout`.
- **User**:
  - `GET /user/account`, `PUT /user/account`, `GET /user/summary`, `GET /user/quota`, `PATCH /user/password`.
- **Fields (Khu vực canh tác)**:
  - `GET /field`, `POST /field`, `PUT /field/:id`, `DELETE /field/:id`.
  - `POST /field/locate` — Xác định tọa độ `(lng, lat)` thuộc khu vườn nào (`ST_Contains`).
  - `GET /field/:id/heatmap-timeline?hours=24` — Lấy các khung giờ phát lại heatmap 24h.
  - `POST /field/:id/batch-control` — Điều khiển hàng loạt toàn bộ thiết bị trong khu vườn (`pump_on`, `pump_off`, `mode_auto`, `mode_manual`, `set_threshold`).
- **Devices (Thiết bị IoT)**:
  - `GET /device?fieldId=...`, `GET /device/all`, `POST /device`, `PUT /device/:deviceId`, `DELETE /device/:deviceId`.
  - `POST /device/batch` — Nhập hàng loạt thiết bị (hỗ trợ `dryRun: true` xem trước + `ST_Contains`).
  - `POST /device/batch-action` — Thao tác hàng loạt (`delete`, `mode_auto`, `mode_manual`).
  - `POST /device/reconcile-fields` — Đối chiếu & gán lại đúng vùng vườn cho mọi cảm biến.
  - `PATCH /device/:deviceId/pump`, `PATCH /device/:deviceId/mode`, `PATCH /device/:deviceId/threshold`.
  - `GET /device/:deviceId/history?range=24h|7d|30d`, `GET /device/:deviceId/pump-logs`.
  - `GET /device/schedules/all`, `POST /device/schedules/batch`, `GET/POST /device/:deviceId/schedules`, `PATCH/DELETE /device/:deviceId/schedules/:scheduleId`.
  - `GET /device/reports/overview?days=30&fieldId=all`.
- **Notifications**:
  - `GET /notification`, `PATCH /notification/:id/read`, `PATCH /notification/read-all`, `DELETE /notification/:id`, `DELETE /notification/read`.
- **Admin** (`role = admin`):
  - `GET /admin/users`, `PATCH /admin/users/:userId/role`, `DELETE /admin/users/:userId`, `GET /admin/devices`.

### 5.2. Socket.IO Events (Xác thực bằng JWT)
- Client emit: `field:join` (server verify ownership), `field:leave`.
- Server emit: `sensor:update`, `device:status`, `device:timer`, `notification:new`.

### 5.3. MQTT Topics & Payloads
- `esp32/<device_code>/data` (ESP32 → Server): `temp`, `humidity`, `heat_index`, `adc`, `soil_moisture`, `threshold`, `pump`, `mode`, `uptime`.
- `esp32/<device_code>/status` (ESP32 → Server, LWT): `device (online/offline)`, `pump`, `mode`, `threshold`, `schedule_count`, `time_synced`, `boot`.
- `esp32/<device_code>/event` (ESP32 → Server): `soil_moisture_low`, `soil_moisture_recovered`, `pump_started`, `pump_stopped`, `sensor_error`, `sensor_recovered`.
- `esp32/<device_code>/cmd` (Server → ESP32):
  - `{"pump":"on"|"off"}`, `{"mode":"auto"|"manual"}`, `{"threshold":35}`
  - `{"sync_schedules":[{"id":5,"h":6,"m":30,"d":15,"days":127}]}` (bitmask 7 ngày: `bit 0 = T2 .. bit 6 = CN`).

---

## 6. Firmware ESP32 (Chuẩn LCU — Chạy lịch Offline)

- **Phần cứng & Hiệu chuẩn**:
  - Cảm biến độ ẩm đất analog chân `GPIO 35`: khô = `3200`, ướt = `1300`.
  - Độ trễ trễ (Hysteresis) chống đóng cắt relay liên tục: `5%` → `MAX_SOIL_THRESHOLD = 95%`.
  - Relay máy bơm `GPIO 25`, DHT `GPIO 26`, OLED SSD1306 I2C (`SDA 21`, `SCL 22`).
- **Đồng bộ thời gian & Lưu lịch NVS (`schedule_manager.h`)**:
  - Tự đồng bộ giờ **NTP `UTC+7` (`Asia/Ho_Chi_Minh`)** ngay khi có Wi-Fi.
  - Lưu tối đa **12 lịch tưới** dạng binary blob vào **NVS Flash (`Preferences`)** → mất điện khởi động lại vẫn còn lịch; mất Wi-Fi/MQTT giữa chừng vẫn tự bật & tắt bơm đúng thời lượng.
  - Khi ESP32 khởi động lại (`boot: true`) hoặc online lại, server tự động đồng bộ bảng lịch mới nhất xuống thiết bị.
  - Tự khóa auto cảm biến trong lúc lịch đang tưới; lệnh tắt bơm thủ công luôn ưu tiên hủy lịch đang chạy ngay lập tức.

---

## 7. Hiệu năng, Độ tin cậy & DevOps Production

- **Frontend Code-Splitting**: tách riêng `vendor-map`, `vendor-charts`, `vendor-turf`, `vendor-core` + `React.lazy` theo trang → giảm initial bundle `index.js` từ **2.28 MB (631 KB gzip)** xuống **116.5 KB (33 KB gzip)**.
- **PWA & Resilience**: `manifest.webmanifest` + Service Worker (`sw.js`) hỗ trợ cài đặt app trên điện thoại; `ErrorBoundary` chống trắng trang; `ConnectionBanner` thông báo mất mạng & trạng thái Render Free đang cold-start.
- **Backend Reliability**:
  - Nén gzip (`compression`), Structured JSON Logger (`X-Request-Id`), Global Error Handler, Startup Env Validation.
  - **Graceful Shutdown** (`SIGTERM`/`SIGINT`) đóng sạch HTTP, Socket.IO, MQTT và MySQL pool.
  - **Hourly Backfill + Realtime Merge**: tự tổng hợp bù 48h gần nhất khi server thức dậy và gộp dữ liệu `device_data_realtime` cho biểu đồ `24h/7d/30d` (không bao giờ thiếu mốc giờ khi Render Free ngủ).
  - **Device Shadow Sync đầy đủ**: khi ESP32 gửi `boot: true` hoặc online lại, server tự đồng bộ **mode + threshold + sync_schedules** từ DB xuống thiết bị; đồng thời tự lưu **`firmware_version`** (`v2.2.0`) và tín hiệu **`Wi-Fi RSSI (dBm)`** vào DB.
  - **Device Offline & Pump Anomaly Watchdog**: chạy mỗi 2 phút, tự đánh dấu `offline` nếu thiết bị im lặng quá 5 phút, và phát cảnh báo **`critical` + Telegram** nếu máy bơm bật liên tục ≥ 10 phút mà độ ẩm đất không tăng (phát hiện bơm chạy khô / vỡ ống).
- **CI/CD & Container**:
  - **GitHub Actions** (`.github/workflows/ci.yml`): tự chạy **25/25 unit tests** server + **build production** client trên mỗi push/PR vào `main`.
  - **Docker Compose** (`docker-compose.yml`, `server/Dockerfile`, `client/Dockerfile`, `client/nginx.conf`): dựng trọn bộ stack `MySQL 8.4 + Node 20 + Nginx` bằng 1 lệnh.

---

## 8. Biến môi trường & Hướng dẫn Vận hành

### 8.1. Biến môi trường Backend (`server/.env` hoặc Render Environment)

| Biến | Bắt buộc | Mô tả |
| :--- | :---: | :--- |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL` | ✅ | Kết nối MySQL / Aiven Cloud (`DB_SSL=true`) |
| `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET` | ✅ | Khóa ký JWT (nên ≥ 64 ký tự ngẫu nhiên) |
| `MQTT_URL`, `MQTT_USERNAME`, `MQTT_PASSWORD` | ✅ | Kết nối HiveMQ Cloud TLS |
| `CLIENT_ORIGIN` | ✅ | Origin frontend (VD: `https://iot-agriculture-gis.vercel.app`) |
| `REGISTER_INVITE_CODE` | Khuyên dùng | Mã mời đăng ký (ngăn nhiều mã bằng dấu phẩy) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Tùy chọn | Tự động nâng cấp/tạo tài khoản Admin khi boot |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Tùy chọn | Gửi cảnh báo `warning`/`critical` & thiết bị offline về Telegram |
| `MAX_FIELDS_PER_USER`, `MAX_DEVICES_PER_USER`, `MAX_SCHEDULES_PER_DEVICE` | Tùy chọn | Hạn mức SaaS (mặc định `10 / 20 / 12`) |
| `DEVICE_OFFLINE_TIMEOUT_MIN` | Tùy chọn | Thời gian Watchdog đánh dấu offline (mặc định `5` phút) |
| `APP_TIMEZONE` | Tùy chọn | Múi giờ chạy lịch tưới (mặc định `Asia/Ho_Chi_Minh`) |

### 8.2. Mẹo vận hành Free Tier (Render + Vercel + Aiven)
> [!tip] Giữ server Render Free không bị ngủ
> Tạo 1 monitor miễn phí trên **UptimeRobot** ping `https://iot-agriculture-api.onrender.com/health` mỗi **5 phút** để server luôn thức 24/7, nhận MQTT liên tục và không có độ trễ cold-start.

### 8.3. Lệnh quản trị nhanh
```bash
# Chạy unit test backend (25 tests)
cd server && npm test

# Tạo / nâng cấp tài khoản Admin
cd server && npm run create-admin -- --email=admin@gmail.com --password=MatKhauManh1!

# Build production frontend
cd client && npm run build

# Chạy toàn bộ hệ thống bằng Docker Compose
docker compose up --build -d
```
