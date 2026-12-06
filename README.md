# Smart Agriculture IoT Platform

Hệ thống giám sát và điều khiển tưới tiêu nông nghiệp thông minh theo thời gian thực, kết hợp **bản đồ GIS**, **nội suy không gian Ordinary Kriging / IDW**, **ESP32 + MQTT (HiveMQ Cloud)** và **Socket.IO**.

---

## Kiến trúc hệ thống

```mermaid
flowchart LR
  ESP32["ESP32 / Wokwi\n(DHT22, Soil ADC, Relay, OLED)"]
  MQTT["HiveMQ Cloud\n(MQTTS TLS 8883)"]
  API["Node.js + Express 5\n(REST API + Socket.IO + Cron)"]
  DB["MySQL 8\n(Spatial GeoJSON)"]
  WEB["React 19 + Vite\n(MapLibre GL + Kriging Heatmap)"]

  ESP32 <-->|"esp32/{code}/data,status,event,cmd"| MQTT
  MQTT <--> API
  API <--> DB
  API <-->|"JWT REST + Realtime Socket.IO"| WEB
```

## Tính năng chính

- **Bản đồ GIS & quản lý khu vực**: Vẽ/chỉnh sửa vùng canh tác dạng GeoJSON Polygon, tìm kiếm địa chỉ tiếng Việt (OpenStreetMap Nominatim), nhập tọa độ `lat, lng`, định vị GPS, gắn vị trí thiết bị trực tiếp trong khu vực.
- **Bản đồ nhiệt nội suy (Heatmap)**: Nội suy **Ordinary Kriging** (tính trước $K^{-1}$, lưới siêu mịn ~2.000 ô) và **IDW** để trực quan hóa phân bố độ ẩm đất, nhiệt độ, độ ẩm không khí.
- **Điều khiển tưới tiêu thông minh**:
  - 2 chế độ `AUTO` (tự bật/tắt bơm theo ngưỡng ẩm đất + hysteresis 5%, lưu bền vào NVS trên ESP32) và `MANUAL`.
  - **Tự ngắt an toàn** (hẹn tắt sau 5/10/15/30 phút khi bật tay, đếm ngược realtime).
  - **Lịch tưới định kỳ** theo giờ và các ngày trong tuần.
  - **Nhật ký vận hành máy bơm** (ghi nhận nguồn kích hoạt, thời lượng chạy mỗi lượt).
- **Lịch sử & Cảnh báo**: Tổng hợp dữ liệu theo giờ/ngày bằng cron job, biểu đồ Recharts 24h/7d/30d, xuất CSV, nhật ký thông báo realtime có lọc mức độ và xóa.
- **Bảo mật & Quản trị**: JWT + Refresh Token Rotation (cookie `HttpOnly`, `SameSite=None`), rate-limiting, kiểm tra quyền sở hữu tài nguyên, trang quản trị Admin (quản lý tài khoản, giám sát toàn bộ thiết bị & trạng thái MQTT).

---

## Cấu trúc thư mục

```text
final_project/
├── client/                 # Frontend React 19 + Vite 8 + Tailwind CSS v4 + MapLibre GL
│   ├── src/
│   │   ├── components/     # UI, MapAddressSearch, Field/Device panels, AutomationDialog
│   │   ├── map/            # fieldLayers, deviceLayers, heatmapLayers (Kriging/IDW)
│   │   └── pages/          # Dashboard, Device, Notifications, Users, Admin, Login/Register
│   └── vercel.json         # SPA rewrite cho Vercel
├── server/                 # Backend Node.js + Express 5 + Socket.IO + MQTT
│   ├── controllers/        # Auth, User, Field, Device, Notification, Admin
│   ├── database/schema.sql # Schema MySQL 8 chuẩn hóa (Spatial + FK + Index)
│   ├── jobs/               # Cron tổng hợp lịch sử & dọn dữ liệu cũ
│   ├── mqtt/               # HiveMQ client & telemetry/status/event handlers
│   ├── services/           # deviceHistory, irrigationControl, notification
│   └── tests/              # Unit & API tests (node:test)
└── device/Device/          # Firmware ESP32 (PlatformIO) + mô phỏng Wokwi
    ├── include/            # config.h, mqtt_manager.h, pump_controller.h, sensor_manager.h...
    ├── diagram.json        # Sơ đồ mạch Wokwi
    └── wokwi.toml          # Cấu hình mô phỏng + RFC2217 serial port
```

---

## Hướng dẫn cài đặt & chạy local

### 1. Cơ sở dữ liệu (MySQL 8.0+)

```bash
mysql -u root -p < server/database/schema.sql
```

### 2. Backend (`server/`)

Tạo file `server/.env`:

```env
PORT=3000
CLIENT_ORIGIN=http://localhost:5173

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASS=your_password
DB_NAME=smart_agriculture
DB_SSL=false

ACCESS_TOKEN_SECRET=your_access_secret
REFRESH_TOKEN_SECRET=your_refresh_secret

MQTT_URL=mqtts://your-cluster.s1.eu.hivemq.cloud:8883
MQTT_USERNAME=your_mqtt_user
MQTT_PASSWORD=your_mqtt_password
```

Cài đặt và chạy:

```bash
cd server
npm install
npm run dev
```

Kiểm tra sức khỏe server: `GET http://localhost:3000/health`

### 3. Frontend (`client/`)

Tạo file `client/.env` (nếu cần đổi URL backend):

```env
VITE_API_BASE_URL=http://localhost:3000
```

Cài đặt và chạy:

```bash
cd client
npm install
npm run dev
```

### 4. Thiết bị ESP32 / Mô phỏng Wokwi (`device/Device/`)

1. Tạo file `device/Device/secrets.h` (đã nằm trong `.gitignore`) chứa `WIFI_SSID`, `WIFI_PASS`, `MQTT_SERVER`, `MQTT_PORT`, `MQTT_USER`, `MQTT_PASS`.
2. Mở thư mục `device/Device` trong VS Code với **PlatformIO** và **Wokwi Simulator** để build & chạy mô phỏng.

---

## Kiểm thử tự động

```bash
# Chạy unit & API tests phía server (Node.js built-in test runner)
cd server
npm test

# Kiểm tra build production phía client
cd client
npm run build
```

---

## Triển khai miễn phí (Cloud)

1. **MySQL 8**: Tạo database miễn phí trên **Aiven** → import `server/database/schema.sql` → bật `DB_SSL=true`, điền `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`, `DB_NAME`.
2. **Backend**: Deploy thư mục `server/` lên **Render** (Web Service, Build: `npm install`, Start: `npm start`, Health Check Path: `/health`).
3. **Frontend**: Deploy thư mục `client/` lên **Vercel** (đã có sẵn `client/vercel.json`, đặt `VITE_API_BASE_URL` trỏ về URL Render).
4. Cập nhật `CLIENT_ORIGIN` trên Render bằng domain Vercel vừa tạo.
