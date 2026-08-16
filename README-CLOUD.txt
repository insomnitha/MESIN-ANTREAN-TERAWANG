# 🔮 Versi CLOUD — Mesin Antrean Terawangan

Versi ini dirancang agar saat LIVE kamu cukup memakai 2 HP:
HP 1 = TikTok LIVE
HP 2 = dashboard antrean
Backend berjalan di cloud (Render).

## Yang dibutuhkan
1. Akun GitHub.
2. Akun Render.
3. API key TikTool.
4. Username TikTok LIVE.

## Deploy
1. Buat repository GitHub baru, misalnya `mesin-antrean-terawangan`.
2. Upload seluruh isi folder ini ke repository tersebut. Pastikan `server.mjs`, `package.json`, `render.yaml`, dan folder `public` ada di root.
3. Di Render: New → Web Service → hubungkan repository GitHub.
4. Runtime: Node.
5. Build Command: `npm install`
6. Start Command: `node server.mjs`
7. Pilih Free untuk tes.
8. Tambahkan Environment Variables:
   TIKTOOL_API_KEY = API key kamu
   TIKTOK_USERNAME = username TikTok tanpa @
   FAST_TRACK_DIAMONDS = 10
   SUPER_FAST_DIAMONDS = 30
   ROSE_NAME = Rose
9. Deploy.
10. Setelah status Live, buka URL `https://NAMA-SERVICE.onrender.com` di HP kedua.

## Catatan
Render Free cocok untuk tes, tetapi service bisa spin down setelah 15 menit tanpa traffic. Saat menerima pesan WebSocket, Render saat ini mempertahankan service aktif, tetapi free service tetap memiliki batasan dan bisa restart. Jangan jadikan Free sebagai jaminan uptime untuk live penting.
Data `queue.json` di filesystem lokal tidak persisten pada free service. Untuk tes LIVE, antrean dipakai selama service hidup. Untuk versi produksi, pindahkan state ke database/Redis.

## Aturan
🌹 Rose = REGULER
⚡ 10+ diamond = FAST TRACK
🚀 30+ diamond = SUPER FAST TRACK
👑 superFanJoin / Join Fan = JALUR ORDAL

TikTool adalah pihak ketiga dan bukan produk resmi TikTok.
