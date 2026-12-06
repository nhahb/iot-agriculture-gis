const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

async function runMigration() {
  const uriArg = process.argv.find((arg) => arg.startsWith("--uri="));
  const uri = uriArg ? uriArg.slice("--uri=".length) : process.env.DB_URI;

  let connectionConfig;
  if (uri) {
    const parsed = new URL(uri);
    connectionConfig = {
      host: parsed.hostname,
      port: Number(parsed.port) || 3306,
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: parsed.pathname.replace(/^\//, ""),
      ssl: { rejectUnauthorized: false },
      multipleStatements: true,
    };
  } else {
    connectionConfig = {
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER,
      password: process.env.DB_PASS,
      database: process.env.DB_NAME,
      multipleStatements: true,
    };

    if (String(process.env.DB_SSL || "").toLowerCase() === "true") {
      connectionConfig.ssl = { rejectUnauthorized: false };
    }
  }

  console.log(
    `Connecting to MySQL at ${connectionConfig.host}:${connectionConfig.port}/${connectionConfig.database}...`
  );

  const schemaPath = path.resolve(__dirname, "schema.sql");
  const rawSql = fs.readFileSync(schemaPath, "utf8");

  // Bỏ câu lệnh CREATE DATABASE & USE để chạy thẳng vào database mặc định của Aiven (defaultdb)
  const cleanedSql = rawSql
    .replace(/CREATE\s+DATABASE\s+IF\s+NOT\s+EXISTS[\s\S]*?;/gi, "")
    .replace(/USE\s+\w+\s*;/gi, "")
    .trim();

  const conn = await mysql.createConnection(connectionConfig);
  try {
    await conn.query(cleanedSql);
    const [tables] = await conn.query("SHOW TABLES");
    console.log("Migration completed! Tables in database:");
    tables.forEach((row) => {
      console.log(" -", Object.values(row)[0]);
    });
  } finally {
    await conn.end();
  }
}

runMigration().catch((err) => {
  console.error("Migration failed:", err.message);
  process.exit(1);
});
