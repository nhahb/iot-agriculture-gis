const crypto = require("crypto");
const pool = require("./db");

const generateRandomCode = () => {
  return `AGRI-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
};

const listInviteCodes = async () => {
  const [rows] = await pool.execute(
    `
    SELECT
      ic.id,
      ic.code,
      ic.max_uses,
      ic.used_count,
      ic.expires_at,
      ic.is_active,
      ic.note,
      ic.created_at,
      u.name AS creator_name,
      u.email AS creator_email
    FROM invite_codes ic
    LEFT JOIN users u ON u.id = ic.created_by
    ORDER BY ic.id DESC
    `
  );

  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    maxUses: Number(r.max_uses ?? 1),
    usedCount: Number(r.used_count ?? 0),
    expiresAt: r.expires_at,
    isActive: Boolean(r.is_active),
    note: r.note || null,
    createdAt: r.created_at,
    creatorName: r.creator_name || null,
    creatorEmail: r.creator_email || null,
  }));
};

const createInviteCode = async ({
  code,
  maxUses = 5,
  expiresAt = null,
  createdBy = null,
  note = null,
}) => {
  const finalCode = (code ? String(code).trim() : generateRandomCode()).slice(
    0,
    64
  );
  const safeMaxUses = Math.min(Math.max(Number(maxUses) || 1, 1), 1000);

  const [result] = await pool.execute(
    `
    INSERT INTO invite_codes (code, max_uses, expires_at, created_by, note)
    VALUES (?, ?, ?, ?, ?)
    `,
    [finalCode, safeMaxUses, expiresAt || null, createdBy, note || null]
  );

  return {
    id: result.insertId,
    code: finalCode,
    maxUses: safeMaxUses,
    usedCount: 0,
    expiresAt: expiresAt || null,
    isActive: true,
    note: note || null,
  };
};

const deleteInviteCode = async (id) => {
  const [result] = await pool.execute(`DELETE FROM invite_codes WHERE id = ?`, [
    id,
  ]);
  return result;
};

const countActiveDbInviteCodes = async () => {
  try {
    const [[row]] = await pool.execute(
      `
      SELECT COUNT(*) AS cnt
      FROM invite_codes
      WHERE is_active = 1
        AND used_count < max_uses
        AND (expires_at IS NULL OR expires_at > NOW())
      `
    );
    return Number(row?.cnt ?? 0);
  } catch {
    return 0;
  }
};

const consumeDbInviteCode = async (candidateCode) => {
  const trimmed = typeof candidateCode === "string" ? candidateCode.trim() : "";
  if (!trimmed) return false;

  try {
    const [result] = await pool.execute(
      `
      UPDATE invite_codes
      SET used_count = used_count + 1
      WHERE code = ?
        AND is_active = 1
        AND used_count < max_uses
        AND (expires_at IS NULL OR expires_at > NOW())
      `,
      [trimmed]
    );
    return result.affectedRows > 0;
  } catch {
    return false;
  }
};

module.exports = {
  generateRandomCode,
  listInviteCodes,
  createInviteCode,
  deleteInviteCode,
  countActiveDbInviteCodes,
  consumeDbInviteCode,
};
