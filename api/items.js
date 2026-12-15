const DEFAULT_ITEMS = [
  {
    name: "Barang A",
    autoMessage:
      "AUTO-MESSAGE (Barang A): Barang A dipilih — segera verifikasi kondisi unit dan proses transfer refund Secret Santa Rp 50.000 ke e-wallet user."
  },
  { name: "Barang B", autoMessage: "" },
  { name: "Barang C", autoMessage: "" },
  { name: "Barang D", autoMessage: "" }
];

function getConfig() {
  return {
    webhookUrl: process.env.GSHEET_WEBHOOK_URL || "",
    secret: process.env.GSHEET_SECRET || "secret-santa-2026",
    adminPin: process.env.ADMIN_PIN || "9999"
  };
}

function isAdmin(req) {
  const { adminPin } = getConfig();
  const headerPin = req.headers["x-admin-pin"];
  return String(headerPin || "") === String(adminPin);
}

module.exports = async function handler(req, res) {
  const { webhookUrl, secret } = getConfig();

  if (req.method === "GET") {
    const admin = isAdmin(req);

    if (!webhookUrl) {
      const items = admin
        ? DEFAULT_ITEMS
        : DEFAULT_ITEMS.map(({ name }) => ({ name }));
      return res.status(200).json({ ok: true, items, configured: false });
    }

    try {
      const url = `${webhookUrl}?action=items&secret=${encodeURIComponent(secret)}`;
      const upstream = await fetch(url);
      const data = await upstream.json();
      if (!data.ok) {
        return res.status(502).json({ ok: false, error: data.error || "Upstream error" });
      }
      const items = admin
        ? data.items
        : data.items.map(({ name }) => ({ name }));
      return res.status(200).json({ ok: true, items, configured: true });
    } catch (err) {
      return res.status(502).json({ ok: false, error: "Gagal mengambil daftar barang" });
    }
  }

  if (!isAdmin(req)) {
    return res.status(401).json({ ok: false, error: "Unauthorized" });
  }

  if (!webhookUrl) {
    return res.status(503).json({
      ok: false,
      configured: false,
      error: "GSHEET_WEBHOOK_URL belum diset di Environment Variables Vercel."
    });
  }

  if (req.method === "POST") {
    const { name, autoMessage } = req.body || {};
    try {
      const upstream = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "addItem",
          secret,
          name,
          autoMessage: autoMessage || ""
        })
      });
      const data = await upstream.json();
      return res.status(data.ok ? 200 : 400).json(data);
    } catch {
      return res.status(502).json({ ok: false, error: "Gagal menyimpan barang" });
    }
  }

  if (req.method === "DELETE") {
    const { name } = req.body || {};
    try {
      const upstream = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "deleteItem",
          secret,
          name
        })
      });
      const data = await upstream.json();
      return res.status(data.ok ? 200 : 400).json(data);
    } catch {
      return res.status(502).json({ ok: false, error: "Gagal menghapus barang" });
    }
  }

  return res.status(405).json({ ok: false, error: "Method not allowed" });
};
