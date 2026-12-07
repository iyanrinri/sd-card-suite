# 📋 SD Card Scanner Suite

Aplikasi desktop lintas platform (**macOS & Windows**) untuk memindai folder/drive SD Card lokal, memeriksa durasi video (`.mp4`, `.mov`, `.m4v`, `.mcap`, `.mcap.enc` + sidecar `.json`), mendeteksi file corrupt, mengelola label bisnis/device, menyimpan riwayat scan, serta melakukan sinkronisasi laporan langsung ke **Google Sheets**.

---

## ✨ Fitur Utama
- **Multi-Drive Queue & Edit Massal**: Tambah beberapa folder/drive SD Card sekaligus, edit per baris atau edit massal dengan pilihan checkbox.
- **5 Tab Pemindaian + Riwayat**:
  - `.mcap / .mcap.enc` (membaca `duration_seconds` & metadata dari sidecar `.json`)
  - `Multi Cam` (filter file target, default `recording.mp4`)
  - `Filter Record Time` (filter rentang jam modifikasi)
  - `Wrist Cam` (seluruh file `.mp4`)
  - `Corrupt File` (cek integritas file & export CSV)
  - `Riwayat Scan` (tersimpan lokal di `localStorage`, anti-duplikat / auto-update per hari)
- **Copy Laporan & Copy Hours**: Salin format tab-separated siap tempel ke spreadsheet.
- **Sync ke Google Sheets**: Mengirim data ke sheet **`Hours`** (`B:J`) dan **`SD Card`** (`D:H`) via Google Apps Script.

---

## 🛠️ Prasyarat
- **Node.js** (versi LTS, termasuk `npm`) — [nodejs.org](https://nodejs.org)
- **Python 3.9+** — [python.org](https://www.python.org)

---

## ⚙️ Konfigurasi `.env` & Google Sheets (Opsional)
1. Salin `.env.example` menjadi `.env`:
   ```bash
   cp .env.example .env
   ```
2. Isi `VITE_API_URL` dengan URL Web App Google Apps Script Anda (lihat `AppScript.js`):
   ```env
   VITE_API_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
   ```
3. Pada **Google Sheets → Extensions → Apps Script**:
   - Paste isi file `AppScript.js`.
   - Klik **Deploy → New deployment → Web app**.
   - Set **Execute as: `Me`** dan **Who has access: `Anyone`**.

---

## 🍎 Cara Install & Jalankan di macOS

```bash
# 1. Install dependensi frontend & build
npm install
npm run build

# 2. Buat virtual environment (sertakan --system-site-packages agar python3-gi terbaca) & install dependensi Python
python3 -m venv --system-site-packages .venv
source .venv/bin/activate
pip install -r requirements.txt

# 3. Jalankan aplikasi desktop
python app.py
```

### Build menjadi `.app` (macOS)
```bash
source .venv/bin/activate
pyinstaller --noconfirm --windowed --add-data "dist:dist" --name "SDCardScanner" app.py
```
Hasil aplikasi berada di `dist/SDCardScanner.app`.

---

## 🪟 Cara Install & Jalankan di Windows (PowerShell / CMD)

> Pastikan saat menginstal Python di Windows, opsi **"Add Python to PATH"** dicentang.
> Jika Node.js belum terinstal, jalankan di PowerShell: `winget install OpenJS.NodeJS.LTS` lalu restart terminal.

```powershell
# 1. Install dependensi frontend & build
npm install
npm run build

# 2. Buat virtual environment & install dependensi Python
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt

# 3. Jalankan aplikasi desktop
python app.py
```

### Build menjadi `.exe` (Windows)
```powershell
npm run build
.venv\Scripts\activate
pyinstaller SDCardScanner.spec --noconfirm
```
*(Atau jika build tanpa `.spec`, pastikan menambahkan `--icon="logo.ico"` agar icon aplikasi tetap terpasang: `pyinstaller --noconfirm --windowed --icon="logo.ico" --add-data "dist;dist" --name "SDCardScanner" app.py`)*

Hasil `.exe` berada di `dist\SDCardScanner\SDCardScanner.exe`.

---

## 🐧 Cara Install & Jalankan di Linux (Ubuntu/Debian)

> `pywebview` di Linux membutuhkan GTK dan WebKit2GTK. Install dependensi sistem terlebih dahulu:
> ```bash
> sudo apt update
> sudo apt install -y python3-venv python3-gi python3-gi-cairo gir1.2-gtk-3.0 gir1.2-webkit2-4.1
> ```
> *(Jika `gir1.2-webkit2-4.1` tidak tersedia, gunakan `gir1.2-webkit2-4.0`.)*

```bash
# 1. Install dependensi frontend & build
npm install
npm run build

# 2. Buat virtual environment (sertakan --system-site-packages agar python3-gi terbaca) & install dependensi Python
python3 -m venv --system-site-packages .venv
source .venv/bin/activate
pip install -r requirements.txt

# 3. Jalankan aplikasi desktop
python app.py
```

### Build menjadi Binary Linux
```bash
npm run build
source .venv/bin/activate
pyinstaller --noconfirm --windowed --add-data "dist:dist" --name "SDCardScanner" app.py
```
Hasil aplikasi berada di `dist/SDCardScanner/SDCardScanner`.

### Daftarkan ke Menu Aplikasi Linux (Opsional)
Buat file `~/.local/share/applications/sdcardscanner.desktop`:
```ini
[Desktop Entry]
Name=SD Card Scanner
Comment=Aplikasi reporting SD Card
Exec=/path/lengkap/ke/dist/SDCardScanner/SDCardScanner
Icon=/path/lengkap/ke/logo.jpg
Terminal=false
Type=Application
Categories=Utility;
```
Lalu aktifkan dengan:
```bash
chmod +x ~/.local/share/applications/sdcardscanner.desktop
update-desktop-database ~/.local/share/applications/
```

---

## 📁 Struktur Project
```text
├── app.py              # Entrypoint desktop Python (pywebview + folder picker + MP4 parser)
├── AppScript.js        # Script Google Apps Script untuk sync ke Google Sheets
├── index.html          # Struktur UI utama
├── package.json        # Konfigurasi Vite & TypeScript
├── requirements.txt    # Dependensi Python (pywebview, python-dotenv, pyinstaller)
├── .env                # Konfigurasi URL API / Apps Script
└── src/
    ├── main.ts         # Entrypoint frontend
    ├── config.ts       # Pembacaan VITE_API_URL dari .env
    ├── app-core.js     # Logika scan, riwayat, laporan, dan sync
    └── styles/main.css # Styling UI
```
