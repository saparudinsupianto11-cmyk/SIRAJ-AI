# SIRAJ AI — starter Cloudflare Pages + Supabase

## Isi folder
- `index.html` — halaman utama.
- `styles.css` — tampilan responsif.
- `app.js` — Supabase Auth, riwayat percakapan, dan pemanggilan endpoint AI.
- `supabase.sql` — tabel dan Row Level Security.

## 1. Siapkan Supabase
1. Buat project di https://supabase.com.
2. Buka SQL Editor, jalankan seluruh isi `supabase.sql`.
3. Buka Project Settings > API, salin Project URL dan `anon`/publishable key.
4. Buka Authentication > Providers, aktifkan Email.
5. Pada Authentication > URL Configuration, isi Site URL dengan alamat Cloudflare Pages Anda dan tambahkan URL preview yang diperlukan ke Redirect URLs.

## 2. Isi konfigurasi browser
Buka `app.js`, ganti:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`

Gunakan hanya anon/publishable key di browser. **Jangan pernah** masukkan `service_role`, secret API model, atau kredensial server ke `app.js`.

## 3. Deploy ke Cloudflare Pages
1. Buat repository GitHub dan unggah empat file ini ke root repository.
2. Cloudflare Dashboard > Workers & Pages > Create > Pages > Connect to Git.
3. Pilih repository. Framework preset: None. Build command kosong; output directory `/` (root).
4. Deploy. Setiap push ke branch produksi akan memicu deploy baru.

## 4. Endpoint AI wajib dibuat di server
Frontend mengirim POST ke `/api/chat` dengan JSON `{ chat_id, message }` dan header `Authorization: Bearer <Supabase access token>`. Buat Cloudflare Pages Function pada `functions/api/chat.js` (atau Worker terpisah) untuk:
- memvalidasi access token ke Supabase Auth (`/auth/v1/user`) menggunakan anon key;
- memeriksa batas pemakaian pengguna;
- mengirim prompt ke penyedia model AI memakai secret yang disimpan sebagai Cloudflare secret;
- mengembalikan JSON `{ "answer": "..." }`.

Jangan menghubungkan browser langsung ke penyedia AI dengan API secret. Endpoint belum disertakan karena pilihan penyedia/model AI dan format rujukan agama perlu ditetapkan serta diamankan di server.

## 5. Uji
- Buka website, daftar akun, lalu masuk.
- Kirim pertanyaan. Login dan penyimpanan riwayat sudah terhubung setelah konfigurasi Supabase.
- Chat AI belum menghasilkan jawaban sampai endpoint `/api/chat` dibuat dan secret penyedia AI dikonfigurasi.

## Catatan produk
Untuk jawaban keagamaan, desain prompt server agar membedakan dalil Al-Qur'an, hadis, pendapat ulama, dan penjelasan umum; jangan membuat nomor hadis/rujukan jika tidak yakin. Sediakan anjuran verifikasi kepada sumber tepercaya. Menu donasi pada starter ini masih informasi placeholder—hubungkan ke kanal pembayaran resmi setelah tata kelola dan pelaporannya siap.
