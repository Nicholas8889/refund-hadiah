function getConfig() {
  return {
    webhookUrl: process.env.GSHEET_WEBHOOK_URL || "",
    secret: process.env.GSHEET_SECRET || "secret-santa-2026",
    userPin: process.env.USER_PIN || "2026",
    adminPin: process.env.ADMIN_PIN || "9999"
  };
}

module.exports = async function handler(req, res) {
  const { webhookUrl, secret, userPin, adminPin } = getConfig();

  if (!webhookUrl) {
    return res.status(503).json({
      ok: false,
      configured: false,
      error: "Penyimpanan server belum dikonfigurasi (GSHEET_WEBHOOK_URL belum diset di Vercel)."
    });
  }

  // ADMIN: List all submissions
  if (req.method === "GET") {
    const headerPin = req.headers["x-admin-pin"];
    if (String(headerPin || "") !== String(adminPin)) {
      return res.status(401).json({ ok: false, error: "Unauthorized" });
    }

    try {
      const url = `${webhookUrl}?action=list&secret=${encodeURIComponent(secret)}`;
      const upstream = await fetch(url);
      const data = await upstream.json();
      if (!data.ok) {
        return res.status(502).json({ ok: false, error: data.error || "Upstream error" });
      }
      return res.status(200).json({ ok: true, submissions: data.submissions || [] });
    } catch {
      return res.status(502).json({ ok: false, error: "Gagal mengambil data laporan" });
    }
  }

  // USER: Submit new refund
  if (req.method === "POST") {
    const { pin, nama, phone, ewallet, barang, masalah } = req.body || {};

    if (String(pin || "") !== String(userPin)) {
      return res.status(401).json({ ok: false, error: "Kode akses tidak valid" });
    }

    if (!nama || !phone || !ewallet || !barang || !masalah) {
      return res.status(400).json({ ok: false, error: "Semua field wajib diisi" });
    }

    try {
      const upstream = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "addSubmission",
          secret,
          nama: String(nama).trim(),
          phone: String(phone).trim(),
          ewallet: String(ewallet).trim(),
          barang: String(barang).trim(),
          masalah: String(masalah).trim()
        })
      });
      const data = await upstream.json();
      if (!data.ok) {
        return res.status(502).json({ ok: false, error: data.error || "Gagal menyimpan pengajuan" });
      }
      // Sengaja hanya kembalikan data tiket user (tanpa info sheets/autoMessage internal)
      return res.status(200).json({ ok: true, submission: data.submission });
    } catch {
      return res.status(502).json({ ok: false, error: "Gagal terhubung ke server penyimpanan" });
    }
  }

  // ADMIN: Update ticket status
  if (req.method === "PATCH") {
    const headerPin = req.headers["x-admin-pin"];
    if (String(headerPin || "") !== String(adminPin)) {
      return res.status(401).json({ ok: false, error: "Unauthorized" });
    }

    const { id, status } = req.body || {};
    if (!id || !status) {
      return res.status(400).json({ ok: false, error: "ID dan status wajib diisi" });
    }

    try {
      const upstream = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "updateStatus",
          secret,
          id,
          status
        })
      });
      const data = await upstream.json();
      return res.status(data.ok ? 200 : 400).json(data);
    } catch {
      return res.status(502).json({ ok: false, error: "Gagal memperbarui status" });
    }
  }

  return res.status(405).json({ ok: false, error: "Method not allowed" });
};
