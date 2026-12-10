/**
 * Tạo mới hoặc nâng cấp 1 tài khoản lên quyền Admin.
 *
 * Ví dụ chạy trên DB local (.env):
 *   npm run create-admin -- --email=admin@gmail.com --password=MatKhauManh1! --name="Quản trị viên"
 *
 * Ví dụ chạy trực tiếp lên Aiven MySQL:
 *   npm run create-admin -- --uri="mysql://avnadmin:PASS@HOST:20212/defaultdb?ssl-mode=REQUIRED" --email=admin@gmail.com --password=MatKhauManh1!
 *
 * Nếu tài khoản đã tồn tại (đã đăng ký trước trên web), chỉ cần truyền --email=... để nâng cấp lên admin (không bắt buộc --password).
 */

require("dotenv").config();
const mysql = require("mysql2/promise");
const bcrypt = require("bcrypt");

const parseArgs = () => {
  const args = {};
  for (const raw of process.argv.slice(2)) {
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

(async () => {
  const args = parseArgs();
  const email = (args.email || "").trim().toLowerCase();
  const password = args.password || "";
  const name = (args.name || "Quản trị viên").trim();
  const uri = args.uri || "";

  if (!email || !email.includes("@")) {
    console.error(
      "Thiếu --email hợp lệ. VD: npm run create-admin -- --email=admin@gmail.com --password=MatKhau1!"
    );
    process.exit(1);
  }

  const conn = await createConnection(uri);
  try {
    const [rows] = await conn.execute(
      `SELECT id, email, name, role FROM users WHERE LOWER(email) = ? LIMIT 1`,
      [email]
    );

    if (rows.length > 0) {
      const existing = rows[0];
      if (password) {
        if (password.length < 8) {
          throw new Error("Mật khẩu phải có ít nhất 8 ký tự");
        }
        const hashed = await bcrypt.hash(password, 10);
        await conn.execute(
          `UPDATE users SET role = 'admin', password = ? WHERE id = ?`,
          [hashed, existing.id]
        );
        console.log(
          `Đã nâng cấp ${email} (id=${existing.id}) lên quyền ADMIN và cập nhật mật khẩu mới.`
        );
      } else {
        await conn.execute(`UPDATE users SET role = 'admin' WHERE id = ?`, [
          existing.id,
        ]);
        console.log(
          `Đã nâng cấp tài khoản có sẵn ${email} (id=${existing.id}) lên quyền ADMIN.`
        );
      }
    } else {
      if (password.length < 8) {
        throw new Error(
          "Tài khoản chưa tồn tại — cần truyền thêm --password (tối thiểu 8 ký tự) để tạo mới"
        );
      }
      const hashed = await bcrypt.hash(password, 10);
      const [result] = await conn.execute(
        `INSERT INTO users (email, name, password, role) VALUES (?, ?, ?, 'admin')`,
        [email, name, hashed]
      );
      console.log(
        `Đã tạo tài khoản ADMIN mới: ${email} (id=${result.insertId}, name="${name}").`
      );
    }
  } finally {
    await conn.end();
  }
})().catch((err) => {
  console.error("Lỗi tạo tài khoản admin:", err.message);
  process.exit(1);
});
