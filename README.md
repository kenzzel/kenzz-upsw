# WhatsApp Status Uploader v2 — Native Vercel Architecture

Dibangun ulang dari awal menggunakan **Native Vercel Serverless Functions** (`api/*.js`) dan **Static CDN** (`public/`), tanpa Express wrapper dan tanpa `pino` agar bebas dari error `FUNCTION_INVOCATION_FAILED`.

## Struktur File
- `public/index.html`, `public/app.js`, `public/style.css` -> Halaman dashboard statis (langsung dilayani CDN Vercel tanpa menyentuh Serverless Function).
- `api/_wa.js` -> Pengelola koneksi Baileys & penyimpanan state sementara di `globalThis` + `/tmp`.
- `api/login.js` -> Autentikasi password dashboard.
- `api/state.js` -> Mengecek status koneksi & riwayat.
- `api/pair.js` -> Membuat pairing code WhatsApp.
- `api/status.js` -> Mengunggah foto, video (maks. 4 MB), atau status teks mandiri ke `status@broadcast`.
- `api/logout.js` -> Memutus koneksi & menghapus sesi.

## Cara Deploy
1. Buat repositori GitHub baru (atau hapus seluruh file lama di repo Anda, lalu upload semua isi folder ini ke **root** repo).
2. Di Vercel, masuk ke **Settings -> Environment Variables**, tambahkan:
   - `DASHBOARD_PASSWORD` = password pilihan Anda
3. Klik **Deploy**.
