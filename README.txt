# 🔮 Mesin Antrean Terawangan LIVE

Paket ini membuat dashboard antrean yang menerima event LIVE secara otomatis melalui TikTool Live WebSocket.

## Aturan bawaan

- 🌹 Rose → REGULER
- ⚡ total 10+ diamond/coin → FAST TRACK
- 🚀 total 30+ diamond/coin → SUPER FAST TRACK
- 👑 Join Fan / Super Fan Join → JALUR ORDAL

> Catatan: event gift dari TikTool menggunakan `diamondCount`. Di dashboard kita menyebutnya "coin" agar sesuai istilah yang kamu pakai. Threshold 10/30 dihitung dari `diamondCount × repeatCount`.

## Yang perlu disiapkan

- Node.js 22 atau lebih baru.
- Akun/API key TikTool. Dokumentasi mereka saat ini menyebut sandbox gratis tanpa kartu untuk pengujian, tetapi batas/fitur dapat berubah.
- Username TikTok LIVE kamu, tanpa `@`.

## Cara menjalankan

### Windows

1. Ekstrak ZIP.
2. Buka foldernya.
3. Salin `.env.example` menjadi `.env`.
4. Isi:

   TIKTOOL_API_KEY=API_KEY_KAMU
   TIKTOK_USERNAME=username_kamu

5. Buka Command Prompt/PowerShell di folder tersebut.
6. Jalankan:

   node server.mjs

7. Buka:

   http://localhost:3000

### HP kedua

Jika server dijalankan di laptop/PC yang satu jaringan Wi-Fi dengan HP:

1. Cari IP lokal komputer, misalnya `192.168.1.20`.
2. Di HP kedua buka:

   http://192.168.1.20:3000

Pastikan firewall mengizinkan Node.js pada port 3000.

## Cara kerja

TikTok LIVE
  ↓
TikTool WebSocket
  ↓
server.mjs
  ↓
aturan gift
  ↓
SSE realtime
  ↓
dashboard HP

Dashboard tidak perlu refresh.

## Join Fan

Dokumentasi event saat ini menyebut event `superFanJoin`. Paket ini memasukkannya sebagai Jalur Ordal.

## Dedup / combo

Gift streak tidak langsung dihitung pada setiap frame. Server menunggu `repeatEnd` dan memakai transaction ID/repeat count bila tersedia untuk mengurangi double-counting.

## Penting

TikTool adalah layanan pihak ketiga, bukan API resmi TikTok. Uji dengan akun LIVE sebelum dipakai pada live utama.

Jangan memasukkan API key ke file HTML yang dibuka publik. API key hanya disimpan di `.env` pada server.

## Tes tanpa LIVE

Kalau mau mengetes dashboard tanpa event TikTok, nanti bisa ditambahkan mode simulator. Versi paket ini sengaja fokus pada koneksi event LIVE nyata.
