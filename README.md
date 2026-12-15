# Refund Hadiah — Swiss & Editorial Portal

Website form sederhana untuk pengajuan **refund hadiah Secret Santa**, lengkap dengan gerbang kode akses **4 digit (PIN)** untuk sisi User dan sisi Admin, informasi balasan refund **Rp 50.000 via E-Wallet**, aturan **Auto-Message** otomatis saat User memilih **Barang A**, serta **Dashboard Admin** untuk menambah daftar barang dan melihat pesan pengajuan.

## Fitur Utama

### Sisi User (`index.html`)
- **Gerbang PIN 4 Digit** (Kode demo: `2026`, dengan batas 5x percobaan salah)
- **Informasi Secret Santa Rp 50.000** — pengajuan refund akan dibalas via transfer saldo Rp 50.000 ke e-wallet user
- **Form Pengajuan Refund**:
  - Nama Penerima
  - Nomor Telepon / HP
  - E-Wallet (`GoPay`, `OVO`, `DANA`, `ShopeePay`, `LinkAja`)
  - Pilih Barang Hadiah (dropdown, otomatis sinkron dengan daftar barang dari Admin)
  - Masalah / Keluhan
- **Tiket Konfirmasi** setelah pengajuan terkirim

### Sisi Admin (`admin.html`)
- **Gerbang PIN Admin 4 Digit** (PIN demo: `9999`)
- **Form Tambah Barang Singkat** — tambah barang baru beserta aturan *Auto-Message* opsional ke dropdown User
- **Form Lihat Message Singkat** — pilih tiket atau klik laporan untuk melihat detail pengajuan (termasuk No. Telepon, E-Wallet tujuan Rp 50.000, pesan user, **Auto-Message** khusus **Barang A**, dan ubah status `Baru` / `Diproses` / `Selesai`)
- **Daftar Pengajuan Masuk** dengan filter per barang

## Desain
Mengusung gaya **Swiss + Editorial** edisi Natal:
- Base warna utama: Putih (`#FFFFFF`)
- Warna kedua: Merah Natal (`#B91C1C`)
- Warna ketiga: Hijau Natal (`#14532D`)
- Teks: Hitam (`#111111`)
