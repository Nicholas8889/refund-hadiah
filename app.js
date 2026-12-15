/**
 * Logika Gerbang PIN 4 Angka, Form User, dan Dashboard Admin.
 * Semua request dikirim ke Serverless API (/api/auth, /api/items, /api/refund)
 * sehingga endpoint penyimpanan eksternal tidak pernah terlihat oleh user.
 */

(function () {
  const MAX_ATTEMPTS = 5;
  const LOCKOUT_SECONDS = 15;

  const root = document.querySelector("[data-pin-gate]");
  if (!root) return;

  const role = root.getAttribute("data-role") === "admin" ? "admin" : "user";
  const pinStorageKey = `refund_hadiah_pin_${role}`;

  function getSavedPin() {
    return sessionStorage.getItem(pinStorageKey) || "";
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

  async function apiJson(url, options = {}) {
    const res = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    });
    const data = await res.json().catch(() => ({ ok: false, error: "Respon server tidak valid" }));
    return { status: res.status, ...data };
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

  // Editorial / Intro elements (User side)
  const editorialKicker = root.querySelector("[data-editorial-kicker]");
  const editorialTitle = root.querySelector("[data-editorial-title]");
  const editorialLead = root.querySelector("[data-editorial-lead]");
  const metaVal1 = root.querySelector("[data-meta-value-1]");
  const metaVal2 = root.querySelector("[data-meta-value-2]");

  let isMasked = true;
  let failedAttempts = 0;
  let lockoutTimer = null;
  let lockoutRemaining = 0;
  let isVerifyingPin = false;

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
    submitBtn.disabled = !complete || lockoutRemaining > 0 || isVerifyingPin;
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
      editorialKicker.textContent = "🎅 Merry Christmas • Ho Ho Ho! 🎄";
      editorialTitle.innerHTML = "Ada kendala sama kado <em>Secret Santa</em>-mu?";
      editorialLead.innerHTML =
        "Santai aja! Masukin kode 4 angka yang ada di kartu kado, terus ceritain kendalanya. Nanti Secret Santa bakal kirim balasan <strong>Rp 50.000</strong> langsung ke e-wallet kamu.";
      metaVal1.innerHTML = '<span class="cozy-dot cozy-dot--red" aria-hidden="true"></span>🔑 Akses 4 Digit PIN';
      metaVal2.innerHTML = '<span class="cozy-dot cozy-dot--green" aria-hidden="true"></span>💸 Refund Rp 50.000 via E-Wallet';
    } else if (step === "form") {
      editorialKicker.textContent = "🎁 Step 2 • Form Refund Natal 🎄";
      editorialTitle.innerHTML = "Isi data <em>e-wallet</em> &amp; ceritain kendalanya";
      editorialLead.innerHTML =
        "Tulis nama, nomor HP, e-wallet tujuan, sama barang hadiahnya ya. Secret Santa bakal transfer balasan <strong>Rp 50.000</strong> ke e-wallet kamu.";
      metaVal1.innerHTML = '<span class="cozy-dot cozy-dot--red" aria-hidden="true"></span>🎁 Pilih via Dropdown';
      metaVal2.innerHTML = '<span class="cozy-dot cozy-dot--green" aria-hidden="true"></span>💸 Balasan Rp 50.000';
    } else if (step === "receipt") {
      editorialKicker.textContent = "🎄 Makasih Ya • Merry Christmas! 🎅";
      editorialTitle.innerHTML = "Laporanmu udah <em>terkirim</em> ke Secret Santa!";
      editorialLead.innerHTML =
        "Duduk santai aja dulu, laporan dan info e-wallet kamu udah diterima Admin untuk diproses transfer <strong>Rp 50.000</strong>.";
      metaVal1.innerHTML = '<span class="cozy-dot cozy-dot--green" aria-hidden="true"></span>✅ Status: Terkirim';
      metaVal2.innerHTML = '<span class="cozy-dot cozy-dot--red" aria-hidden="true"></span>💸 Balasan Rp 50.000';
    }
  }

  function showUnlocked(pinCode) {
    if (pinCode) {
      sessionStorage.setItem(pinStorageKey, pinCode);
    }
    entryPanel.hidden = true;
    if (headerLockBtn) headerLockBtn.hidden = false;

    if (role === "user" && formPanel) {
      loadUserDropdown();
      formPanel.hidden = false;
      if (receiptPanel) receiptPanel.hidden = true;
      setUserEditorialCopy("form");
      const namaInput = document.getElementById("refund-nama");
      if (namaInput) namaInput.focus();
    } else if (role === "admin" && unlockedPanel) {
      if (adminMainWrap) adminMainWrap.classList.add("editorial-wrap--top");
      unlockedPanel.hidden = false;
      refreshAdminDashboard();
    }
  }

  function showLocked() {
    sessionStorage.removeItem(pinStorageKey);
    if (headerLockBtn) headerLockBtn.hidden = true;
    if (unlockedPanel) unlockedPanel.hidden = true;
    if (formPanel) formPanel.hidden = true;
    if (receiptPanel) receiptPanel.hidden = true;
    if (adminMainWrap) adminMainWrap.classList.remove("editorial-wrap--top");

    entryPanel.hidden = false;
    setUserEditorialCopy("locked");
    setFeedback(
      role === "admin"
        ? "Masukkan 4 digit PIN Admin untuk melanjutkan."
        : "Ketik 4 angka dari kartu hadiahmu buat lanjut ya.",
      null
    );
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

  pinForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (lockoutRemaining > 0 || isVerifyingPin) return;

    const code = getPinValue();
    if (code.length !== 4) return;

    isVerifyingPin = true;
    const origText = submitBtn.textContent;
    submitBtn.textContent = "Memeriksa...";
    updateButtonState();

    try {
      const res = await apiJson("/api/auth", {
        method: "POST",
        body: JSON.stringify({ role, pin: code })
      });

      if (res.ok) {
        failedAttempts = 0;
        setFeedback("Kode valid. Membuka halaman...", "success");
        showUnlocked(code);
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
    } catch {
      setFeedback("Gagal terhubung ke server. Coba lagi sebentar.", "error");
    } finally {
      isVerifyingPin = false;
      submitBtn.textContent = origText;
      updateButtonState();
    }
  });

  logoutBtns.forEach((btn) => btn.addEventListener("click", showLocked));

  // ==========================================
  // USER SIDE: REFUND FORM & API SUBMIT
  // ==========================================
  const barangSelectEl = document.getElementById("refund-barang");

  async function loadUserDropdown() {
    if (!barangSelectEl) return;
    const current = barangSelectEl.value;
    try {
      const res = await apiJson("/api/items", { method: "GET" });
      if (res.ok && Array.isArray(res.items)) {
        barangSelectEl.innerHTML =
          '<option value="" selected disabled>Pilih barang dari daftar</option>';
        res.items.forEach((item) => {
          const opt = document.createElement("option");
          opt.value = item.name;
          opt.textContent = item.name;
          barangSelectEl.appendChild(opt);
        });
        if (current && res.items.some((i) => i.name === current)) {
          barangSelectEl.value = current;
        }
      }
    } catch {
      // Keep default fallback options already in HTML
    }
  }

  const refundForm = root.querySelector("[data-refund-form]");
  if (refundForm) {
    const namaInput = document.getElementById("refund-nama");
    const phoneInput = document.getElementById("refund-phone");
    const ewalletSelect = document.getElementById("refund-ewallet");
    const masalahInput = document.getElementById("refund-masalah");
    const refundSubmitBtn = document.getElementById("refund-submit-btn");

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

    refundForm.addEventListener("submit", async (event) => {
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

      const origBtnText = refundSubmitBtn.textContent;
      refundSubmitBtn.disabled = true;
      refundSubmitBtn.textContent = "Mengirim...";

      try {
        const res = await apiJson("/api/refund", {
          method: "POST",
          body: JSON.stringify({
            pin: getSavedPin(),
            nama,
            phone: rawPhone,
            ewallet,
            barang,
            masalah
          })
        });

        if (!res.ok) {
          setFieldError(masalahInput, errMasalah, res.error || "Gagal mengirim pengajuan.");
          return;
        }

        const sub = res.submission || {};
        receiptPanel.querySelector("[data-receipt-id]").textContent = `TIKET #${sub.id || "RF"}`;
        receiptPanel.querySelector("[data-receipt-nama]").textContent = nama;
        receiptPanel.querySelector("[data-receipt-phone]").textContent = rawPhone;
        receiptPanel.querySelector("[data-receipt-ewallet]").textContent = `${ewallet} (Rp 50.000)`;
        receiptPanel.querySelector("[data-receipt-barang]").textContent = barang;
        receiptPanel.querySelector("[data-receipt-masalah]").textContent = masalah;
        receiptPanel.querySelector("[data-receipt-time]").textContent = formatTimestamp(
          sub.createdAt || new Date()
        );

        formPanel.hidden = true;
        receiptPanel.hidden = false;
        setUserEditorialCopy("receipt");
      } catch {
        setFieldError(masalahInput, errMasalah, "Koneksi bermasalah. Coba kirim ulang ya.");
      } finally {
        refundSubmitBtn.disabled = false;
        refundSubmitBtn.textContent = origBtnText;
      }
    });

    if (newRefundBtn) {
      newRefundBtn.addEventListener("click", () => {
        refundForm.reset();
        loadUserDropdown();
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
  let adminItems = [];
  let adminSubmissions = [];
  let selectedTicketId = null;

  async function refreshAdminDashboard() {
    if (role !== "admin") return;
    const pin = getSavedPin();
    if (!pin) return;

    const listEl = document.getElementById("admin-submission-list");
    if (listEl) {
      listEl.innerHTML = '<div class="empty-box" style="border: 0;">Memuat data dari server...</div>';
    }

    const [itemsRes, subRes] = await Promise.all([
      apiJson("/api/items", { headers: { "x-admin-pin": pin } }),
      apiJson("/api/refund", { headers: { "x-admin-pin": pin } })
    ]);

    if (itemsRes.ok && Array.isArray(itemsRes.items)) {
      adminItems = itemsRes.items;
    }

    if (subRes.ok && Array.isArray(subRes.submissions)) {
      adminSubmissions = subRes.submissions;
    } else if (!subRes.ok) {
      adminSubmissions = [];
      if (listEl) {
        listEl.innerHTML = `<div class="empty-box" style="border: 0; color: var(--red); font-weight: 600;">${
          subRes.error || "Gagal memuat data"
        }</div>`;
      }
    }

    if (!selectedTicketId && adminSubmissions.length > 0) {
      selectedTicketId = adminSubmissions[0].id;
    }

    renderAdminUI(subRes.ok ? null : subRes.error);
  }

  function renderAdminUI(errorNotice) {
    const statTotal = document.getElementById("stat-total");
    const statAuto = document.getElementById("stat-auto");
    const statItems = document.getElementById("stat-items");
    if (statTotal) statTotal.textContent = String(adminSubmissions.length);
    if (statAuto) {
      statAuto.textContent = String(adminSubmissions.filter((s) => Boolean(s.autoMessage)).length);
    }
    if (statItems) statItems.textContent = String(adminItems.length);

    // 1. Active Item Chips
    const itemListEl = document.getElementById("admin-item-list");
    if (itemListEl) {
      itemListEl.innerHTML = "";
      adminItems.forEach((item) => {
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
        delBtn.addEventListener("click", async () => {
          const res = await apiJson("/api/items", {
            method: "DELETE",
            headers: { "x-admin-pin": getSavedPin() },
            body: JSON.stringify({ name: item.name })
          });
          const feedback = document.getElementById("add-item-feedback");
          if (!res.ok) {
            if (feedback) {
              feedback.textContent = res.error || "Gagal menghapus barang.";
              feedback.className = "feedback is-error";
            }
            return;
          }
          refreshAdminDashboard();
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
      adminItems.forEach((item) => {
        const opt = document.createElement("option");
        opt.value = item.name;
        opt.textContent = item.name;
        filterBarangEl.appendChild(opt);
      });
      filterBarangEl.value = adminItems.some((i) => i.name === prevFilter) ? prevFilter : "ALL";
    }

    const selectTicketEl = document.getElementById("select-ticket");
    if (selectTicketEl) {
      selectTicketEl.innerHTML = '<option value="">-- Pilih tiket untuk lihat pesan --</option>';
      adminSubmissions.forEach((sub) => {
        const opt = document.createElement("option");
        opt.value = sub.id;
        opt.textContent = `#${sub.id} — ${sub.nama} (${sub.ewallet || "-"} • ${sub.barang})`;
        selectTicketEl.appendChild(opt);
      });
      if (selectedTicketId && adminSubmissions.some((s) => s.id === selectedTicketId)) {
        selectTicketEl.value = selectedTicketId;
      }
    }

    renderSubmissionList(errorNotice);
    renderMessageViewer();
  }

  function renderSubmissionList(errorNotice) {
    const listEl = document.getElementById("admin-submission-list");
    const filterEl = document.getElementById("filter-barang");
    if (!listEl) return;

    if (errorNotice) {
      listEl.innerHTML = `<div class="empty-box" style="border: 0; color: var(--red); font-weight: 600;">${errorNotice}</div>`;
      return;
    }

    const filterVal = filterEl ? filterEl.value : "ALL";
    const rows = adminSubmissions.filter((s) =>
      filterVal === "ALL" ? true : s.barang === filterVal
    );

    listEl.innerHTML = "";
    if (rows.length === 0) {
      listEl.innerHTML =
        '<div class="empty-box" style="border: 0;">Belum ada pengajuan refund masuk.</div>';
      return;
    }

    rows.forEach((sub) => {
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

    const sub = adminSubmissions.find((s) => s.id === selectedTicketId);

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

    select.addEventListener("change", async () => {
      const nextStatus = select.value;
      select.disabled = true;
      const res = await apiJson("/api/refund", {
        method: "PATCH",
        headers: { "x-admin-pin": getSavedPin() },
        body: JSON.stringify({ id: sub.id, status: nextStatus })
      });
      select.disabled = false;
      if (res.ok) {
        refreshAdminDashboard();
      }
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

    if (resetDemoBtn) {
      resetDemoBtn.textContent = "Refresh Data";
      resetDemoBtn.addEventListener("click", refreshAdminDashboard);
    }

    if (addItemForm) {
      newItemName.addEventListener("input", () => {
        newItemName.classList.remove("has-error");
        errNewItem.hidden = true;
      });

      addItemForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = newItemName.value.trim();
        const autoMessage = newItemAuto.value.trim();

        if (name.length < 2) {
          newItemName.classList.add("has-error");
          errNewItem.textContent = "Isi nama barang minimal 2 karakter.";
          errNewItem.hidden = false;
          return;
        }

        const addBtn = document.getElementById("add-item-btn");
        if (addBtn) addBtn.disabled = true;

        const res = await apiJson("/api/items", {
          method: "POST",
          headers: { "x-admin-pin": getSavedPin() },
          body: JSON.stringify({ name, autoMessage })
        });

        if (addBtn) addBtn.disabled = false;

        if (!res.ok) {
          newItemName.classList.add("has-error");
          errNewItem.textContent = res.error || "Gagal menambah barang.";
          errNewItem.hidden = false;
          return;
        }

        addItemForm.reset();
        addItemFeedback.textContent = `"${name}" ditambahkan ke daftar barang.`;
        addItemFeedback.className = "feedback is-success";
        refreshAdminDashboard();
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
      filterBarangEl.addEventListener("change", () => renderSubmissionList());
    }
  }

  // Initial setup
  updateInputMask();
  if (getSavedPin()) {
    showUnlocked();
  } else {
    updateButtonState();
    inputs[0]?.focus();
  }
})();
