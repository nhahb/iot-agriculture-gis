const { logger } = require("../utils/logger");

const COOLDOWN_MS = 5 * 60 * 1000; // 5 phút chống spam cùng 1 loại cảnh báo
const lastSentMap = new Map();

const isTelegramConfigured = (env = process.env) =>
  Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID);

const escapeHtml = (text) =>
  String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const formatTelegramMessage = ({ severity = "warning", title, message, deviceName }) => {
  const icon =
    severity === "critical" ? "🚨" : severity === "warning" ? "⚠️" : "ℹ️";
  const timeStr = new Date().toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
  });

  const lines = [
    `${icon} <b>${escapeHtml(title || "Cảnh báo AgriMonitor")}</b>`,
    deviceName ? `• Thiết bị: <code>${escapeHtml(deviceName)}</code>` : null,
    message ? `• Chi tiết: ${escapeHtml(message)}` : null,
    `• Thời gian: ${escapeHtml(timeStr)}`,
  ].filter(Boolean);

  return lines.join("\n");
};

const sendTelegramAlert = async ({
  key,
  severity = "warning",
  title,
  message,
  deviceName = null,
}) => {
  if (!isTelegramConfigured()) {
    return { sent: false, reason: "not_configured" };
  }

  const dedupeKey = key || `${severity}:${deviceName || "sys"}:${title}`;
  const now = Date.now();
  const lastSent = lastSentMap.get(dedupeKey);
  if (lastSent && now - lastSent < COOLDOWN_MS) {
    return { sent: false, reason: "cooldown" };
  }

  const token = process.env.TELEGRAM_BOT_TOKEN.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID.trim();
  const text = formatTelegramMessage({ severity, title, message, deviceName });

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
      }
    );

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      logger.warn("Telegram alert failed", {
        status: response.status,
        body: body.slice(0, 200),
      });
      return { sent: false, reason: "http_error" };
    }

    lastSentMap.set(dedupeKey, now);
    // Dọn map tránh phình RAM
    if (lastSentMap.size > 500) {
      for (const [k, ts] of lastSentMap.entries()) {
        if (now - ts > COOLDOWN_MS) lastSentMap.delete(k);
      }
    }

    return { sent: true };
  } catch (error) {
    logger.warn("Telegram alert network error", { error: error.message });
    return { sent: false, reason: "network_error" };
  }
};

module.exports = {
  isTelegramConfigured,
  formatTelegramMessage,
  sendTelegramAlert,
};
