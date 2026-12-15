/**
 * Google Apps Script untuk Backend Google Sheets (Secret Santa Refund Hadiah).
 *
 * Cara pasang (2 menit):
 * 1. Buka Google Sheets baru di akun Google kamu.
 * 2. Klik menu: Extensions -> Apps Script.
 * 3. Hapus semua kode bawaan, lalu paste seluruh kode di file ini.
 * 4. (Opsional) Ubah SHARED_SECRET di bawah, samakan dengan env var GSHEET_SECRET di Vercel.
 * 5. Klik Deploy -> New deployment -> pilih Type: Web app.
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 6. Klik Deploy, salin Web App URL-nya, lalu masukkan ke Environment Variable Vercel:
 *    GSHEET_WEBHOOK_URL = <Web App URL kamu>
 */

const SHARED_SECRET = "secret-santa-2026";
const SHEET_SUBMISSIONS = "Submissions";
const SHEET_ITEMS = "Items";

function getOrCreateSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let subSheet = ss.getSheetByName(SHEET_SUBMISSIONS);
  if (!subSheet) {
    subSheet = ss.insertSheet(SHEET_SUBMISSIONS);
    subSheet.appendRow([
      "ID",
      "Nama",
      "No_Telepon",
      "E_Wallet",
      "Barang",
      "Masalah",
      "Auto_Message",
      "Status",
      "Created_At"
    ]);
  }

  let itemSheet = ss.getSheetByName(SHEET_ITEMS);
  if (!itemSheet) {
    itemSheet = ss.insertSheet(SHEET_ITEMS);
    itemSheet.appendRow(["Nama_Barang", "Auto_Message"]);
    itemSheet.appendRow([
      "Barang A",
      "AUTO-MESSAGE (Barang A): Barang A dipilih — segera verifikasi kondisi unit dan proses transfer refund Secret Santa Rp 50.000 ke e-wallet user."
    ]);
    itemSheet.appendRow(["Barang B", ""]);
    itemSheet.appendRow(["Barang C", ""]);
    itemSheet.appendRow(["Barang D", ""]);
  }

  return { subSheet, itemSheet };
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  if (params.secret !== SHARED_SECRET) {
    return jsonOut({ ok: false, error: "Unauthorized" });
  }

  const { subSheet, itemSheet } = getOrCreateSheets();
  const action = params.action || "list";

  if (action === "items") {
    const rows = itemSheet.getDataRange().getValues();
    const items = rows.slice(1).filter((r) => r[0]).map((r) => ({
      name: String(r[0]),
      autoMessage: r[1] ? String(r[1]) : ""
    }));
    return jsonOut({ ok: true, items });
  }

  if (action === "list") {
    const rows = subSheet.getDataRange().getValues();
    const submissions = rows
      .slice(1)
      .filter((r) => r[0])
      .map((r) => ({
        id: String(r[0]),
        nama: String(r[1] || ""),
        phone: String(r[2] || "-"),
        ewallet: String(r[3] || "-"),
        barang: String(r[4] || ""),
        masalah: String(r[5] || ""),
        autoMessage: r[6] ? String(r[6]) : null,
        status: String(r[7] || "Baru"),
        createdAt: r[8] ? String(r[8]) : new Date().toISOString()
      }))
      .reverse();
    return jsonOut({ ok: true, submissions });
  }

  return jsonOut({ ok: false, error: "Unknown action" });
}

function doPost(e) {
  let body = {};
  try {
    body = JSON.parse(e.postData.contents || "{}");
  } catch {
    return jsonOut({ ok: false, error: "Invalid JSON" });
  }

  if (body.secret !== SHARED_SECRET) {
    return jsonOut({ ok: false, error: "Unauthorized" });
  }

  const { subSheet, itemSheet } = getOrCreateSheets();
  const action = body.action;

  if (action === "addSubmission") {
    const lastRow = subSheet.getLastRow();
    const nextNum = Math.max(1, lastRow);
    const id = "RF-" + String(nextNum).padStart(3, "0");
    const createdAt = new Date().toISOString();

    // Cek aturan auto-message dari tab Items
    const itemRows = itemSheet.getDataRange().getValues().slice(1);
    const matched = itemRows.find((r) => String(r[0]) === String(body.barang));
    const autoMessage = matched && matched[1] ? String(matched[1]) : "";

    subSheet.appendRow([
      id,
      body.nama || "",
      body.phone || "",
      body.ewallet || "",
      body.barang || "",
      body.masalah || "",
      autoMessage,
      "Baru",
      createdAt
    ]);

    return jsonOut({
      ok: true,
      submission: {
        id,
        nama: body.nama,
        phone: body.phone,
        ewallet: body.ewallet,
        barang: body.barang,
        masalah: body.masalah,
        status: "Baru",
        createdAt
      }
    });
  }

  if (action === "updateStatus") {
    const rows = subSheet.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][0]) === String(body.id)) {
        subSheet.getRange(i + 1, 8).setValue(body.status || "Baru");
        return jsonOut({ ok: true });
      }
    }
    return jsonOut({ ok: false, error: "Ticket not found" });
  }

  if (action === "addItem") {
    const name = String(body.name || "").trim();
    const autoMessage = String(body.autoMessage || "").trim();
    if (!name) return jsonOut({ ok: false, error: "Name required" });

    const rows = itemSheet.getDataRange().getValues().slice(1);
    if (rows.some((r) => String(r[0]).toLowerCase() === name.toLowerCase())) {
      return jsonOut({ ok: false, error: "Barang sudah ada" });
    }

    itemSheet.appendRow([name, autoMessage]);
    return jsonOut({ ok: true });
  }

  if (action === "deleteItem") {
    const rows = itemSheet.getDataRange().getValues();
    if (rows.length <= 2) {
      return jsonOut({ ok: false, error: "Minimal harus ada 1 barang" });
    }
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][0]) === String(body.name)) {
        itemSheet.deleteRow(i + 1);
        return jsonOut({ ok: true });
      }
    }
    return jsonOut({ ok: false, error: "Item not found" });
  }

  return jsonOut({ ok: false, error: "Unknown action" });
}
