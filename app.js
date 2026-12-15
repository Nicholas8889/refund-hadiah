/**
 * Logika Gerbang PIN 4 Angka, Form User (dengan No. Telepon & E-Wallet Secret Santa Rp 50.000),
 * dan Dashboard Admin (Tambah Barang + Lihat Message Singkat).
 */

(function () {
  const DEMO_PINS = {
    user: "2026",
    admin: "9999"
  };

  const STORAGE_KEY_SUBMISSIONS = "refund_hadiah_submissions_v1";
  const STORAGE_KEY_ITEMS = "refund_hadiah_items_v1";
  const MAX_ATTEMPTS = 5;
  const LOCKOUT_SECONDS = 15;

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

  const DEFAULT_SUBMISSIONS = [
    {
      id: "RF-001",
      nama: "Raka Mahendra",
      phone: "081234567890",
      ewallet: "GoPay",
      barang: "Barang A",
      masalah: "Kemasan luar penyok dan tutup bagian atas retak saat paket diterima.",
      autoMessage:
        "AUTO-MESSAGE (Barang A): Barang A dipilih — segera verifikasi kondisi unit dan proses transfer refund Secret Santa Rp 50.000 ke e-wallet user.",
      status: "Baru",
      createdAt: new Date(Date.now() - 3600 * 1000 * 2).toISOString()
    },
    {
      id: "RF-002",
      nama: "Sinta Wijaya",
      phone: "085712349876",
      ewallet: "DANA",
      barang: "Barang B",
      masalah: "Warna yang dikirim tidak sesuai dengan kartu hadiah.",
      autoMessage: null,
      status: "Diproses",
      createdAt: new Date(Date.now() - 3600 * 1000 * 5).toISOString()
    }
  ];

  const root = document.querySelector("[data-pin-gate]");
  if (!root) return;

  const role = root.getAttribute("data-role") === "admin" ? "admin" : "user";
  const sessionKey = `refund_hadiah_unlocked_${role}`;

  // Shared Storage Helpers
  function loadItems() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_ITEMS);
      if (!raw) {
        localStorage.setItem(STORAGE_KEY_ITEMS, JSON.stringify(DEFAULT_ITEMS));
        return [...DEFAULT_ITEMS];
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length ? parsed : [...DEFAULT_ITEMS];
    } catch {
      return [...DEFAULT_ITEMS];
    }
  }

  function saveItems(items) {
    localStorage.setItem(STORAGE_KEY_ITEMS, JSON.stringify(items));
  }

  function loadSubmissions() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_SUBMISSIONS);
      if (!raw) {
        localStorage.setItem(STORAGE_KEY_SUBMISSIONS, JSON.stringify(DEFAULT_SUBMISSIONS));
        return [...DEFAULT_SUBMISSIONS];
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.map((item) => ({
        phone: "-",
        ewallet: "-",
        ...item
      }));
    } catch {
      return [];
    }
  }

  function saveSubmissions(list) {
    localStorage.setItem(STORAGE_KEY_SUBMISSIONS, JSON.stringify(list));
  }

  function addSubmission(entry) {
    const list = loadSubmissions();
    list.unshift(entry);
    saveSubmissions(list);
  }

  function formatTimestamp(isoOrDate) {
    const date = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(date);
  }

  // Common Elements
  const entryPanel = root.querySelector("[data-entry-panel]");
  const unlockedPanel = root.querySelector("[data-unlocked-panel]");
  const formPanel = root.querySelector("[data-form-panel]");
  const receiptPanel = root.querySelector("[data-receipt-panel]");
  const headerLockBtn = root.querySelector("#header-lock-btn");
  const adminMainWrap = document.getElementById("admin-main-wrap");

  const pinForm = root.querySelector("[data-pin-form]");
  const pinGrid = root.querySelector("[data-pin-grid]");
  const inputs = Array.from(root.querySelectorAll(".pin-box"));
  const submitBtn = root.querySelector("[data-submit-btn]");
  const toggleBtn = root.querySelector("[data-toggle-visibility]");
  const feedbackEl = root.querySelector("[data-feedback]");
  const logoutBtns = Array.from(root.querySelectorAll("[data-logout-btn]"));

  // Editorial left-column elements (User side)
  const editorialKicker = root.querySelector("[data-editorial-kicker]");
  const editorialTitle = root.querySelector("[data-editorial-title]");
  const editorialLead = root.querySelector("[data-editorial-lead]");
  const metaVal1 = root.querySelector("[data-meta-value-1]");
  const metaVal2 = root.querySelector("[data-meta-value-2]");

  let isMasked = true;
  let failedAttempts = 0;
  let lockoutTimer = null;
  let lockoutRemaining = 0;

  function setFeedback(message, type) {
    feedbackEl.textContent = message;
    feedbackEl.classList.remove("is-error", "is-success");
    if (type) {
      feedbackEl.classList.add(type === "error" ? "is-error" : "is-success");
    }
  }

  function updateInputMask() {
    inputs.forEach((input) => {
      input.type = isMasked ? "password" : "text";
      input.setAttribute("inputmode", "numeric");
    });
    toggleBtn.textContent = isMasked ? "Tampilkan kode" : "Sembunyikan";
    toggleBtn.setAttribute("aria-pressed", String(!isMasked));
  }

  function getPinValue() {
    return inputs.map((i) => i.value).join("");
  }

  function updateButtonState() {
    const complete = getPinValue().length === 4;
    submitBtn.disabled = !complete || lockoutRemaining > 0;
  }

  function clearInputs(focusFirst = true) {
    inputs.forEach((input) => {
      input.value = "";
      input.classList.remove("is-filled", "is-error");
    });
    updateButtonState();
    if (focusFirst && inputs[0]) {
      inputs[0].focus();
    }
  }

  function triggerShake() {
    pinGrid.classList.remove("shake");
    void pinGrid.offsetWidth;
    pinGrid.classList.add("shake");
    inputs.forEach((input) => input.classList.add("is-error"));
  }

  function startLockout() {
    lockoutRemaining = LOCKOUT_SECONDS;
    inputs.forEach((input) => {
      input.disabled = true;
    });
    updateButtonState();

    const tick = () => {
      if (lockoutRemaining <= 0) {
        clearInterval(lockoutTimer);
        lockoutTimer = null;
        failedAttempts = 0;
        inputs.forEach((input) => {
          input.disabled = false;
        });
        setFeedback("Silakan coba masukkan kode 4 angka lagi.", null);
        clearInputs(true);
        return;
      }
      setFeedback(
        `Terlalu banyak percobaan salah. Tunggu ${lockoutRemaining} detik.`,
        "error"
      );
      lockoutRemaining -= 1;
    };

    tick();
    lockoutTimer = setInterval(tick, 1000);
  }

  function setUserEditorialCopy(step) {
    if (role !== "user" || !editorialKicker) return;
    if (step === "locked") {
      editorialKicker.textContent = "Merry Christmas • Edisi Santai";
      editorialTitle.innerHTML = "Ada kendala sama kado <em>Secret Santa</em>-mu?";
      editorialLead.innerHTML =
        "Santai aja! Masukin kode 4 angka yang ada di kartu kado, terus ceritain kendalanya. Nanti Secret Santa bakal kirim balasan <strong>Rp 50.000</strong> langsung ke e-wallet kamu.";
      metaVal1.innerHTML = '<span class="cozy-dot cozy-dot--red" aria-hidden="true"></span>Akses 4 Digit PIN';
      metaVal2.innerHTML = '<span class="cozy-dot cozy-dot--green" aria-hidden="true"></span>Refund Rp 50.000 via E-Wallet';
    } else if (step === "form") {
      editorialKicker.textContent = "Step 2 • Form Refund Hadiah";
      editorialTitle.innerHTML = "Isi data <em>e-wallet</em> &amp; ceritain kendalanya";
      editorialLead.innerHTML =
        "Tulis nama, nomor HP, e-wallet tujuan, sama barang hadiahnya ya. Secret Santa bakal transfer balasan <strong>Rp 50.000</strong> ke e-wallet kamu.";
      metaVal1.innerHTML = '<span class="cozy-dot cozy-dot--red" aria-hidden="true"></span>Pilih via Dropdown';
      metaVal2.innerHTML = '<span class="cozy-dot cozy-dot--green" aria-hidden="true"></span>Balasan Rp 50.000';
    } else if (step === "receipt") {
      editorialKicker.textContent = "Makasih Ya • Happy Holidays";
      editorialTitle.innerHTML = "Laporanmu udah <em>terkirim</em> ke Secret Santa!";
      editorialLead.innerHTML =
        "Duduk santai aja dulu, laporan dan info e-wallet kamu udah diterima Admin untuk diproses transfer <strong>Rp 50.000</strong>.";
      metaVal1.innerHTML = '<span class="cozy-dot cozy-dot--green" aria-hidden="true"></span>Status: Terkirim';
      metaVal2.innerHTML = '<span class="cozy-dot cozy-dot--red" aria-hidden="true"></span>Balasan Rp 50.000';
    }
  }

  function showUnlocked() {
    sessionStorage.setItem(sessionKey, "1");
    entryPanel.hidden = true;
    if (headerLockBtn) headerLockBtn.hidden = false;

    if (role === "user" && formPanel) {
      renderUserDropdown();
      formPanel.hidden = false;
      if (receiptPanel) receiptPanel.hidden = true;
      setUserEditorialCopy("form");
      const namaInput = document.getElementById("refund-nama");
      if (namaInput) namaInput.focus();
    } else if (role === "admin" && unlockedPanel) {
      if (adminMainWrap) adminMainWrap.classList.add("editorial-wrap--top");
      unlockedPanel.hidden = false;
      renderAdminDashboard();
    }
  }

  function showLocked() {
    sessionStorage.removeItem(sessionKey);
    if (headerLockBtn) headerLockBtn.hidden = true;
    if (unlockedPanel) unlockedPanel.hidden = true;
    if (formPanel) formPanel.hidden = true;
    if (receiptPanel) receiptPanel.hidden = true;
    if (adminMainWrap) adminMainWrap.classList.remove("editorial-wrap--top");

    entryPanel.hidden = false;
    setUserEditorialCopy("locked");
    setFeedback("Masukkan 4 digit angka untuk melanjutkan.", null);
    clearInputs(true);
  }

  // PIN Input Interactions
  function handlePinInput(index) {
    const input = inputs[index];
    const digits = input.value.replace(/\D/g, "");

    if (digits.length > 1) {
      digits
        .slice(0, 4)
        .split("")
        .forEach((char, offset) => {
          if (inputs[offset]) {
            inputs[offset].value = char;
            inputs[offset].classList.add("is-filled");
            inputs[offset].classList.remove("is-error");
          }
        });
      const focusIdx = Math.min(digits.length, 3);
      inputs[focusIdx].focus();
      updateButtonState();
      return;
    }

    input.value = digits;
    input.classList.toggle("is-filled", Boolean(digits));
    inputs.forEach((el) => el.classList.remove("is-error"));

    if (digits && index < inputs.length - 1) {
      inputs[index + 1].focus();
    }

    updateButtonState();
  }

  function handleKeyDown(index, event) {
    if (event.key === "Backspace" && !inputs[index].value && index > 0) {
      inputs[index - 1].value = "";
      inputs[index - 1].classList.remove("is-filled");
      inputs[index - 1].focus();
      updateButtonState();
    } else if (event.key === "ArrowLeft" && index > 0) {
      inputs[index - 1].focus();
    } else if (event.key === "ArrowRight" && index < inputs.length - 1) {
      inputs[index + 1].focus();
    }
  }

  function handlePaste(event) {
    const pasted = (event.clipboardData || window.clipboardData)
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 4);

    if (!pasted) return;
    event.preventDefault();

    pasted.split("").forEach((char, idx) => {
      if (inputs[idx]) {
        inputs[idx].value = char;
        inputs[idx].classList.add("is-filled");
        inputs[idx].classList.remove("is-error");
      }
    });

    const nextIdx = Math.min(pasted.length, 3);
    inputs[nextIdx].focus();
    updateButtonState();
  }

  inputs.forEach((input, idx) => {
    input.addEventListener("input", () => handlePinInput(idx));
    input.addEventListener("keydown", (e) => handleKeyDown(idx, e));
    input.addEventListener("paste", handlePaste);
    input.addEventListener("focus", () => input.select());
  });

  toggleBtn.addEventListener("click", () => {
    isMasked = !isMasked;
    updateInputMask();
  });

  pinForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (lockoutRemaining > 0) return;

    const code = getPinValue();
    if (code.length !== 4) return;

    if (code === DEMO_PINS[role]) {
      failedAttempts = 0;
      setFeedback("Kode valid. Membuka halaman...", "success");
      showUnlocked();
    } else {
      failedAttempts += 1;
      triggerShake();
      const remaining = MAX_ATTEMPTS - failedAttempts;
      if (remaining <= 0) {
        startLockout();
      } else {
        setFeedback(
          `Kode 4 angka salah. Sisa percobaan: ${remaining} kali.`,
          "error"
        );
        setTimeout(() => clearInputs(true), 240);
      }
    }
  });

  logoutBtns.forEach((btn) => btn.addEventListener("click", showLocked));

  // ==========================================
  // USER SIDE: REFUND FORM & DROPDOWN SYNC
  // ==========================================
  const barangSelectEl = document.getElementById("refund-barang");

  function renderUserDropdown() {
    if (!barangSelectEl) return;
    const items = loadItems();
    const current = barangSelectEl.value;
    barangSelectEl.innerHTML =
      '<option value="" selected disabled>-- Pilih barang dari daftar --</option>';

    items.forEach((item) => {
      const opt = document.createElement("option");
      opt.value = item.name;
      opt.textContent = item.name;
      barangSelectEl.appendChild(opt);
    });

    if (current && items.some((i) => i.name === current)) {
      barangSelectEl.value = current;
    }
  }

  const refundForm = root.querySelector("[data-refund-form]");
  if (refundForm) {
    const namaInput = document.getElementById("refund-nama");
    const phoneInput = document.getElementById("refund-phone");
    const ewalletSelect = document.getElementById("refund-ewallet");
    const masalahInput = document.getElementById("refund-masalah");

    const errNama = document.getElementById("err-nama");
    const errPhone = document.getElementById("err-phone");
    const errEwallet = document.getElementById("err-ewallet");
    const errBarang = document.getElementById("err-barang");
    const errMasalah = document.getElementById("err-masalah");
    const newRefundBtn = root.querySelector("[data-new-refund]");

    function setFieldError(inputEl, errEl, message) {
      if (!inputEl || !errEl) return;
      if (message) {
        inputEl.classList.add("has-error");
        errEl.textContent = message;
        errEl.hidden = false;
      } else {
        inputEl.classList.remove("has-error");
        errEl.textContent = "";
        errEl.hidden = true;
      }
    }

    namaInput.addEventListener("input", () => setFieldError(namaInput, errNama, ""));
    phoneInput.addEventListener("input", () => setFieldError(phoneInput, errPhone, ""));
    ewalletSelect.addEventListener("change", () => setFieldError(ewalletSelect, errEwallet, ""));
    barangSelectEl.addEventListener("change", () => setFieldError(barangSelectEl, errBarang, ""));
    masalahInput.addEventListener("input", () => setFieldError(masalahInput, errMasalah, ""));

    refundForm.addEventListener("submit", (event) => {
      event.preventDefault();

      const nama = namaInput.value.trim();
      const rawPhone = phoneInput.value.trim();
      const phoneDigits = rawPhone.replace(/\D/g, "");
      const ewallet = ewalletSelect.value;
      const barang = barangSelectEl.value;
      const masalah = masalahInput.value.trim();

      let valid = true;
      if (nama.length < 2) {
        setFieldError(namaInput, errNama, "Isi nama penerima minimal 2 huruf.");
        valid = false;
      }
      if (phoneDigits.length < 9 || phoneDigits.length > 15) {
        setFieldError(phoneInput, errPhone, "Isi nomor telepon valid (9–15 digit).");
        valid = false;
      }
      if (!ewallet) {
        setFieldError(ewalletSelect, errEwallet, "Pilih e-wallet tujuan transfer.");
        valid = false;
      }
      if (!barang) {
        setFieldError(barangSelectEl, errBarang, "Pilih salah satu barang dari dropdown.");
        valid = false;
      }
      if (masalah.length < 5) {
        setFieldError(masalahInput, errMasalah, "Jelaskan masalahnya secara singkat (min. 5 karakter).");
        valid = false;
      }

      if (!valid) return;

      const items = loadItems();
      const matchedItem = items.find((i) => i.name === barang);
      const autoMessage =
        matchedItem && matchedItem.autoMessage ? matchedItem.autoMessage : null;

      const existingCount = loadSubmissions().length + 1;
      const ticketId = `RF-${String(existingCount).padStart(3, "0")}`;
      const now = new Date();

      addSubmission({
        id: ticketId,
        nama,
        phone: rawPhone,
        ewallet,
        barang,
        masalah,
        autoMessage,
        status: "Baru",
        createdAt: now.toISOString()
      });

      receiptPanel.querySelector("[data-receipt-id]").textContent = `TIKET #${ticketId}`;
      receiptPanel.querySelector("[data-receipt-nama]").textContent = nama;
      receiptPanel.querySelector("[data-receipt-phone]").textContent = rawPhone;
      receiptPanel.querySelector("[data-receipt-ewallet]").textContent = `${ewallet} (Rp 50.000)`;
      receiptPanel.querySelector("[data-receipt-barang]").textContent = barang;
      receiptPanel.querySelector("[data-receipt-masalah]").textContent = masalah;
      receiptPanel.querySelector("[data-receipt-time]").textContent = formatTimestamp(now);

      formPanel.hidden = true;
      receiptPanel.hidden = false;
      setUserEditorialCopy("receipt");
    });

    if (newRefundBtn) {
      newRefundBtn.addEventListener("click", () => {
        refundForm.reset();
        renderUserDropdown();
        setFieldError(namaInput, errNama, "");
        setFieldError(phoneInput, errPhone, "");
        setFieldError(ewalletSelect, errEwallet, "");
        setFieldError(barangSelectEl, errBarang, "");
        setFieldError(masalahInput, errMasalah, "");
        receiptPanel.hidden = true;
        formPanel.hidden = false;
        setUserEditorialCopy("form");
        namaInput.focus();
      });
    }
  }

  // ==========================================
  // ADMIN SIDE: TAMBAH BARANG & LIHAT MESSAGE SINGKAT
  // ==========================================
  let selectedTicketId = null;

  function renderAdminDashboard() {
    if (role !== "admin") return;

    const items = loadItems();
    const submissions = loadSubmissions();

    if (!selectedTicketId && submissions.length > 0) {
      selectedTicketId = submissions[0].id;
    }

    const statTotal = document.getElementById("stat-total");
    const statAuto = document.getElementById("stat-auto");
    const statItems = document.getElementById("stat-items");
    if (statTotal) statTotal.textContent = String(submissions.length);
    if (statAuto) statAuto.textContent = String(submissions.filter((s) => Boolean(s.autoMessage)).length);
    if (statItems) statItems.textContent = String(items.length);

    // 1. Active Item Chips
    const itemListEl = document.getElementById("admin-item-list");
    if (itemListEl) {
      itemListEl.innerHTML = "";
      items.forEach((item) => {
        const chip = document.createElement("span");
        chip.className = `item-chip${item.autoMessage ? " item-chip--auto" : ""}`;

        const nameSpan = document.createElement("span");
        nameSpan.textContent = item.name;
        chip.appendChild(nameSpan);

        if (item.autoMessage) {
          const badge = document.createElement("span");
          badge.className = "item-chip-badge";
          badge.textContent = "Auto-Msg";
          chip.appendChild(badge);
        }

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "item-chip-del";
        delBtn.setAttribute("aria-label", `Hapus ${item.name}`);
        delBtn.textContent = "×";
        delBtn.addEventListener("click", () => {
          const next = loadItems().filter((i) => i.name !== item.name);
          if (next.length === 0) return;
          saveItems(next);
          renderAdminDashboard();
        });
        chip.appendChild(delBtn);

        itemListEl.appendChild(chip);
      });
    }

    // 2. Filter & Select Ticket Dropdown
    const filterBarangEl = document.getElementById("filter-barang");
    if (filterBarangEl) {
      const prevFilter = filterBarangEl.value || "ALL";
      filterBarangEl.innerHTML = '<option value="ALL">Semua Barang</option>';
      items.forEach((item) => {
        const opt = document.createElement("option");
        opt.value = item.name;
        opt.textContent = item.name;
        filterBarangEl.appendChild(opt);
      });
      filterBarangEl.value = items.some((i) => i.name === prevFilter) ? prevFilter : "ALL";
    }

    const selectTicketEl = document.getElementById("select-ticket");
    if (selectTicketEl) {
      selectTicketEl.innerHTML = '<option value="">-- Pilih tiket untuk lihat pesan --</option>';
      submissions.forEach((sub) => {
        const opt = document.createElement("option");
        opt.value = sub.id;
        opt.textContent = `#${sub.id} — ${sub.nama} (${sub.ewallet || "-"} • ${sub.barang})`;
        selectTicketEl.appendChild(opt);
      });
      if (selectedTicketId && submissions.some((s) => s.id === selectedTicketId)) {
        selectTicketEl.value = selectedTicketId;
      }
    }

    renderSubmissionList();
    renderMessageViewer();
  }

  function renderSubmissionList() {
    const listEl = document.getElementById("admin-submission-list");
    const filterEl = document.getElementById("filter-barang");
    if (!listEl) return;

    const filterVal = filterEl ? filterEl.value : "ALL";
    const submissions = loadSubmissions().filter((s) =>
      filterVal === "ALL" ? true : s.barang === filterVal
    );

    listEl.innerHTML = "";
    if (submissions.length === 0) {
      listEl.innerHTML =
        '<div class="empty-box" style="border: 0;">Belum ada pengajuan refund untuk filter ini.</div>';
      return;
    }

    submissions.forEach((sub) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `submission-row${sub.id === selectedTicketId ? " is-selected" : ""}`;
      btn.addEventListener("click", () => {
        selectedTicketId = sub.id;
        const selectEl = document.getElementById("select-ticket");
        if (selectEl) selectEl.value = sub.id;
        renderSubmissionList();
        renderMessageViewer();
      });

      const top = document.createElement("div");
      top.className = "submission-row-top";

      const nameEl = document.createElement("span");
      nameEl.className = "submission-name";
      nameEl.textContent = sub.nama;

      const badges = document.createElement("span");
      badges.className = "submission-badges";

      const walletPill = document.createElement("span");
      walletPill.className = "pill";
      walletPill.textContent = `${sub.ewallet || "-"} • Rp 50k`;
      badges.appendChild(walletPill);

      const itemPill = document.createElement("span");
      itemPill.className = "pill";
      itemPill.textContent = sub.barang;
      badges.appendChild(itemPill);

      if (sub.autoMessage) {
        const autoPill = document.createElement("span");
        autoPill.className = "pill pill--red";
        autoPill.textContent = "Auto-Message";
        badges.appendChild(autoPill);
      }

      const statusPill = document.createElement("span");
      statusPill.className = `pill${sub.status === "Selesai" ? " pill--green" : ""}`;
      statusPill.textContent = sub.status;
      badges.appendChild(statusPill);

      top.appendChild(nameEl);
      top.appendChild(badges);

      const snippet = document.createElement("p");
      snippet.className = "submission-snippet";
      snippet.textContent = sub.masalah;

      const meta = document.createElement("div");
      meta.className = "submission-meta";
      const leftMeta = document.createElement("span");
      leftMeta.textContent = `#${sub.id} • ${sub.phone || "-"}`;
      const rightMeta = document.createElement("span");
      rightMeta.textContent = formatTimestamp(sub.createdAt);
      meta.appendChild(leftMeta);
      meta.appendChild(rightMeta);

      btn.appendChild(top);
      btn.appendChild(snippet);
      btn.appendChild(meta);
      listEl.appendChild(btn);
    });
  }

  function renderMessageViewer() {
    const bodyEl = document.getElementById("message-viewer-body");
    if (!bodyEl) return;

    const submissions = loadSubmissions();
    const sub = submissions.find((s) => s.id === selectedTicketId);

    if (!sub) {
      bodyEl.innerHTML =
        '<div class="empty-box">Pilih salah satu pengajuan di daftar atau dari dropdown di atas untuk melihat pesan lengkapnya.</div>';
      return;
    }

    bodyEl.innerHTML = "";

    const card = document.createElement("div");
    card.className = "receipt-card";
    card.style.marginBottom = "0";

    const head = document.createElement("div");
    head.className = "receipt-head";
    head.innerHTML = `
      <span class="receipt-id">TIKET #${sub.id}</span>
      <span class="receipt-badge${sub.autoMessage ? " receipt-badge--red" : ""}">${sub.status}</span>
    `;

    const rows = document.createElement("div");
    rows.className = "receipt-rows";

    const rowData = [
      ["Nama", sub.nama],
      ["No. Telepon", sub.phone || "-"],
      ["E-Wallet", `${sub.ewallet || "-"} (Rp 50.000)`],
      ["Barang", sub.barang],
      ["Pesan User", sub.masalah],
      ["Waktu", formatTimestamp(sub.createdAt)]
    ];

    rowData.forEach(([k, v]) => {
      const row = document.createElement("div");
      row.className = "receipt-row";
      const keySpan = document.createElement("span");
      keySpan.className = "receipt-key";
      keySpan.textContent = k;
      const valSpan = document.createElement("span");
      valSpan.className = "receipt-val";
      valSpan.textContent = v;
      row.appendChild(keySpan);
      row.appendChild(valSpan);
      rows.appendChild(row);
    });

    card.appendChild(head);
    card.appendChild(rows);
    bodyEl.appendChild(card);

    if (sub.autoMessage) {
      const callout = document.createElement("div");
      callout.className = "auto-msg-callout";
      const title = document.createElement("p");
      title.className = "auto-msg-callout-title";
      title.textContent = "Pesan Otomatis Sistem";
      const text = document.createElement("p");
      text.className = "auto-msg-callout-text";
      text.textContent = sub.autoMessage;
      callout.appendChild(title);
      callout.appendChild(text);
      bodyEl.appendChild(callout);
    }

    const statusRow = document.createElement("div");
    statusRow.className = "field-group";
    statusRow.style.marginTop = "14px";

    const label = document.createElement("label");
    label.className = "field-label";
    label.setAttribute("for", "viewer-status-select");
    label.textContent = "Ubah Status Pengajuan";

    const select = document.createElement("select");
    select.id = "viewer-status-select";
    select.className = "field-select";
    ["Baru", "Diproses", "Selesai"].forEach((st) => {
      const opt = document.createElement("option");
      opt.value = st;
      opt.textContent = st;
      if (sub.status === st) opt.selected = true;
      select.appendChild(opt);
    });

    select.addEventListener("change", () => {
      const all = loadSubmissions().map((item) =>
        item.id === sub.id ? { ...item, status: select.value } : item
      );
      saveSubmissions(all);
      renderAdminDashboard();
    });

    statusRow.appendChild(label);
    statusRow.appendChild(select);
    bodyEl.appendChild(statusRow);
  }

  // Bind Admin Forms & Controls
  if (role === "admin") {
    const addItemForm = document.getElementById("add-item-form");
    const newItemName = document.getElementById("new-item-name");
    const newItemAuto = document.getElementById("new-item-auto");
    const errNewItem = document.getElementById("err-new-item");
    const addItemFeedback = document.getElementById("add-item-feedback");
    const selectTicketEl = document.getElementById("select-ticket");
    const filterBarangEl = document.getElementById("filter-barang");
    const resetDemoBtn = document.getElementById("reset-demo-btn");

    if (addItemForm) {
      newItemName.addEventListener("input", () => {
        newItemName.classList.remove("has-error");
        errNewItem.hidden = true;
      });

      addItemForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const name = newItemName.value.trim();
        const autoMessage = newItemAuto.value.trim();

        if (name.length < 2) {
          newItemName.classList.add("has-error");
          errNewItem.textContent = "Isi nama barang minimal 2 karakter.";
          errNewItem.hidden = false;
          return;
        }

        const currentItems = loadItems();
        if (currentItems.some((i) => i.name.toLowerCase() === name.toLowerCase())) {
          newItemName.classList.add("has-error");
          errNewItem.textContent = "Barang tersebut sudah ada di daftar.";
          errNewItem.hidden = false;
          return;
        }

        currentItems.push({ name, autoMessage });
        saveItems(currentItems);

        addItemForm.reset();
        addItemFeedback.textContent = `"${name}" ditambahkan ke dropdown User.`;
        addItemFeedback.className = "feedback is-success";
        renderAdminDashboard();
      });
    }

    if (selectTicketEl) {
      selectTicketEl.addEventListener("change", () => {
        selectedTicketId = selectTicketEl.value || null;
        renderSubmissionList();
        renderMessageViewer();
      });
    }

    if (filterBarangEl) {
      filterBarangEl.addEventListener("change", renderSubmissionList);
    }

    if (resetDemoBtn) {
      resetDemoBtn.addEventListener("click", () => {
        saveItems(DEFAULT_ITEMS);
        saveSubmissions(DEFAULT_SUBMISSIONS);
        selectedTicketId = DEFAULT_SUBMISSIONS[0].id;
        if (addItemFeedback) addItemFeedback.textContent = "";
        renderAdminDashboard();
      });
    }

    window.addEventListener("storage", (event) => {
      if (event.key === STORAGE_KEY_SUBMISSIONS || event.key === STORAGE_KEY_ITEMS) {
        if (sessionStorage.getItem(sessionKey) === "1") {
          renderAdminDashboard();
        }
      }
    });
  }

  // Initial setup
  updateInputMask();
  if (sessionStorage.getItem(sessionKey) === "1") {
    showUnlocked();
  } else {
    updateButtonState();
    inputs[0]?.focus();
  }
})();
