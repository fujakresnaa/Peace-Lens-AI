# Peace Lens AI

Alat kerja terpusat berbantuan AI untuk tim media dan relawan 5 LSM di Cirebon dalam menganalisis narasi ujaran kebencian, intoleransi, dan penyalahgunaan agama, menyusun opsi draf counter-narrative dengan **Pedoman Gaya Bersama** dan pustaka konteks tervalidasi, serta memverifikasi checklist akurasi, etika, GEDSI, dan privasi sebelum publikasi manual.

Dirancang untuk menggantikan alur manual yang tersebar di akun ChatGPT/Claude pribadi dan berkas Word/Excel di Google Drive agar seluruh data kasus, rujukan, tinjauan reviewer, dan gaya bahasa antar-LSM terpusat serta konsisten.

## Prinsip Utama
1. **Manusia yang memutuskan:** AI hanya menyusun analisis awal, opsi draf, dan catatan checklist.
2. **Tanpa auto-posting:** Tidak ada integrasi publikasi otomatis ke media sosial.
3. **Gerbang checklist wajib:** Draf tidak dapat ditandai *Siap Terbit* atau disalin sebagai final sebelum seluruh butir checklist wajib dicentang manusia (dijaga oleh aplikasi dan trigger PostgreSQL).
4. **Arsitektur terpusat & transparan (tanpa Dify):** Spesifikasi alur kerja (`ai/workflows/*.yml`), prompt sistem (`ai/prompts/*.txt`), checklist (`ai/checklists/*`), dan pedoman gaya (`ai/style-guide/default-style.json`) tersimpan rapi sebagai berkas teks/YAML/JSON di repo, dieksekusi dari server Next.js melalui **LiteLLM Proxy** dan **PostgreSQL `pgvector` Hybrid RAG**.
5. **Privasi:** Nama akun, nomor telepon, email, NIK, dan tautan profil disensor sebelum disimpan maupun dikirim ke model AI.

## Prasyarat
- Node.js 22+ dan npm
- Docker + Docker Compose (untuk PostgreSQL `pgvector`, LiteLLM Proxy, dan Redis)

## Menjalankan Infrastruktur (Docker Compose)
1. Salin konfigurasi environment:
   ```bash
   cp .env.example .env
   ```
   Isi rahasia (`BETTER_AUTH_SECRET`, password DB, `LITELLM_MASTER_KEY`, dan minimal satu API key penyedia model seperti `OPENROUTER_API_KEY`, `GEMINI_API_KEY`, atau `GROQ_API_KEY`).
   *(Catatan port lokal: jika port `5432` host sudah terpakai Postgres lain, ubah `APP_DB_PORT=5433` pada `.env` dan sesuaikan `DATABASE_URL` / `DATABASE_MIGRATION_URL`.)*
2. Jalankan infrastruktur database & gateway model:
   ```bash
   docker compose up -d app-db litellm-redis litellm
   ```
3. Terapkan migrasi dan seed data awal (5 LSM Cirebon + Bersinergi, akun awal, template checklist, dan Pedoman Gaya Bersama):
   ```bash
   npm install
   npm run db:migrate
   npm run db:seed
   ```
4. Jalankan aplikasi (mode dev atau build container `app`):
   ```bash
   npm run dev
   # atau jalankan seluruh stack Docker:
   docker compose up -d --build app
   ```

## Konfigurasi Model di LiteLLM (`litellm/config.yaml`)
- Next.js Server memanggil LiteLLM (`LITELLM_BASE_URL`) dengan alias:
  - `analysis-model` (analisis risiko & klasifikasi)
  - `draft-model` (penyusunan 2–3 opsi draf berbasis RAG & Pedoman Gaya)
  - `check-model` (pemeriksaan checklist independen)
  - `embedding-model` (vektorisasi `pgvector` untuk Pustaka Konteks; jika tidak tersedia, sistem otomatis memakai pencarian *full-text* Bahasa Indonesia di PostgreSQL)
- Admin Bersinergi dapat menukar model utama dan urutan fallback (misal memakai model gratis OpenRouter Gemma 4 saat kunci Gemini/Groq belum terisi) langsung dari halaman **`/admin/model`** tanpa mengubah kode.

## Fitur Utama yang Tersedia
- **Alur Kasus (`/`, `/kasus/baru`, `/kasus/[id]`):** Redaksi PII otomatis (`@akun`, telepon/kode area Cirebon, email, NIK, tautan profil), sanitasi tag delimiter anti-*prompt injection*, Analisis AI + koreksi manusia, penyusunan 2–3 opsi draf + pembandingan versi, catatan AI per butir checklist beserta **Auto-Fix AI** terhadap feedback checklist ke versi baru, penguncian *Siap Terbit* / ekspor hingga 100% butir wajib dicentang manusia, penugasan user reviewer & tinjauan (*setujui / kembalikan / komentar*), serta pencatatan publikasi manual & jangkauan.
- **Standar & Aturan AI (`/gaya`):** Admin mengatur karakter suara khas Cirebon, struktur paragraf baku, aturan per platform, frasa terlarang, padanan kata, checklist kelayakan, aturan sistem inti AI, serta **Parameter Analisa Kasus** (tingkat risiko, status rekomendasi respons, taksonomi narasi, teknik manipulasi, dan kriteria NVE) lintas 5 LSM; Reviewer dapat menambahkan catatan penyesuaian opsional per LSM. Setiap aturan menampilkan informasi pembuat/pembaru beserta **Log Audit Perubahan** terintegrasi. Diterapkan langsung saat analisis kasus, penyusunan draf, dan pemeriksaan deterministik `ETK-03`.
- **Pustaka Konteks RAG (`/pustaka`):** Unggah dokumen ke volume lokal + metadata PostgreSQL; saat divalidasi oleh `admin`/`reviewer`, dokumen dipecah dan diindeks ke `context_chunks` (vektor `pgvector` + *full-text* Bahasa Indonesia).
- **Dasbor MEL & Survei Kepuasan (`/mel`):** Rekap jumlah kasus, draf, checklist, konten siap terbit per LSM, target kepuasan `>= 80%` & `10 konten (2 per LSM)`, form survei singkat, serta ekspor CSV (`/api/mel/export`).
- **Admin Model, Akun & Profil (`/admin/model`, `/admin/pengguna`, `/profil`):** Setiap pengguna dapat memperbarui profil pribadi dan kata sandi melalui menu **Profil Saya (`/profil`)**; khusus **Admin Bersinergi** dapat mengelola akun staf 5 LSM (tambah, ubah profil/LSM/peran/status aktif, reset kata sandi) di `/admin/pengguna`, mengubah model utama/urutan fallback LiteLLM tanpa mengubah kode di `/admin/model`, cek model aktif LiteLLM, dan mengunduh paket konfigurasi AI (workflow YAML, prompt, checklist, standar & aturan AI, LiteLLM).
- **20 Kasus Uji Cirebon:** Tersedia di [`ai/test-cases/20-kasus-uji-cirebon.json`](ai/test-cases/20-kasus-uji-cirebon.json) mencakup Bahasa Indonesia, dialek Cerbon, NVE, PII, dan 7 percobaan *prompt injection*.

## Deploy Produksi (Git Workflow + Git Registry + Dokploy)
Untuk rilis otomatis menggunakan CI/CD ke Git Container Registry (`ghcr.io` / GitLab Registry) dan **Dokploy (`docker-compose.prod.yml`)**:
- Pipeline CI & rilis: [`.github/workflows/ci.yml`](.github/workflows/ci.yml) dan [`.github/workflows/deploy-registry.yml`](.github/workflows/deploy-registry.yml)
- Template Compose & Env Produksi: [`docker-compose.prod.yml`](docker-compose.prod.yml) dan [`.env.production.example`](.env.production.example)
- Panduan lengkap langkah demi langkah: [`docs/DEPLOY_DOKPLOY.md`](docs/DEPLOY_DOKPLOY.md)

## Dokumentasi Lengkap
- **Panduan Deploy Dokploy & Git Registry:** [`docs/DEPLOY_DOKPLOY.md`](docs/DEPLOY_DOKPLOY.md)
- **Panduan Pengguna (Tim Media & Relawan LSM):** [`docs/PANDUAN_PENGGUNA.md`](docs/PANDUAN_PENGGUNA.md)
- **Panduan Serah Terima & Operasional VPS:** [`docs/PANDUAN_SERAH_TERIMA.md`](docs/PANDUAN_SERAH_TERIMA.md)
- **Ekspor Paket Konfigurasi AI:** jalankan `npm run export:bundle` atau unduh melalui `/admin/model`.

## Backup Database & Berkas
```bash
chmod +x scripts/backup-db.sh
./scripts/backup-db.sh
```
Script mencadangkan database PostgreSQL tunggal (`app-db` yang mencakup data aplikasi, vektor `pgvector` RAG, dan pedoman gaya) serta volume berkas pustaka konteks lokal ke folder `./backups/`.

## Pengujian
```bash
npm run typecheck
npm test                  # Unit test (redaksi PII, validasi JSON, guard checklist, style guide, 20 kasus uji)
npm run test:integration  # Uji isolasi RLS PostgreSQL, RAG pgvector/FTS, style guide, fallback LiteLLM, & alur penuh Analisis -> Draf -> Cek
npm run build
```
# Peace-Lens-AI
