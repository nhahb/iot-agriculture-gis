const mysql = require("mysql2/promise");
require("dotenv").config();

const dbConfig = {
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || 20,
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
};

if (String(process.env.DB_SSL || "").toLowerCase() === "true") {
  dbConfig.ssl = { rejectUnauthorized: false };
}

const pool = mysql.createPool(dbConfig);

module.exports = pool;
