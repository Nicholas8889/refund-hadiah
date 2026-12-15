module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const { role, pin } = req.body || {};
  const userPin = process.env.USER_PIN || "2026";
  const adminPin = process.env.ADMIN_PIN || "9999";

  if (role === "admin") {
    if (String(pin) === String(adminPin)) {
      return res.status(200).json({ ok: true, role: "admin" });
    }
    return res.status(401).json({ ok: false, error: "PIN Admin salah" });
  }

  if (role === "user") {
    if (String(pin) === String(userPin)) {
      return res.status(200).json({ ok: true, role: "user" });
    }
    return res.status(401).json({ ok: false, error: "Kode 4 angka salah" });
  }

  return res.status(400).json({ ok: false, error: "Role tidak valid" });
};
