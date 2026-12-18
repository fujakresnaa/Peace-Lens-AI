# Panduan Serah Terima Teknis & Operasional — Peace Lens AI

Dokumen ini disiapkan untuk tim koordinator Bersinergi dan pengelola server (VPS) saat serah terima proyek Peace Lens AI.

---

## 1. Ringkasan Arsitektur Sistem

| Komponen | Teknologi & Peran | Catatan Isolasi & Kontrol |
| --- | --- | --- |
| **Aplikasi Web & Workflow BFF** | Next.js (App Router, TypeScript, Tailwind CSS) + Better Auth + `src/lib/workflow-engine.ts` | Menjalankan alur Analisis, Draf (RAG + Pedoman Gaya), dan Cek hanya di server. API key tidak pernah dikirim ke browser. |
| **Database Tunggal (`app-db`)** | PostgreSQL 16 + `pgvector` (`pgvector/pgvector:pg16`) + migrasi Drizzle SQL di `drizzle/` | Menampung data kasus, tinjauan, MEL, `style_guides`, serta vektor `context_chunks` dalam satu DB terkelola. Role koneksi aplikasi adalah `peacelens_app` (`NOSUPERUSER NOBYPASSRLS`) dengan `SET LOCAL` per transaksi dan Row Level Security (RLS) per LSM. |
| **Berkas Pustaka Lokal** | Volume Docker `peacelens_context_docs` (`/var/lib/peacelens/context-docs`) | Metadata dan potongan terindeks disimpan di `context_documents` & `context_chunks`. Berkas fisik ikut dicadangkan oleh `scripts/backup-db.sh`. |
| **Artefak AI Terbuka** | Folder `ai/` (`workflows/`, `prompts/`, `checklists/`, `style-guide/`, `test-cases/`) | Menyimpan spesifikasi 3 workflow (`01-analisis.yml`, `02-draf.yml`, `03-cek.yml`), prompt teks biasa, checklist, dan pedoman gaya baku yang dapat diaudit dan diekspor. |
| **Gateway Model** | LiteLLM Proxy (`litellm/config.yaml`) + Redis queue (`litellm-redis`) | Mengekspos alias `analysis-model`, `draft-model`, `check-model`, dan `embedding-model` dengan retry otomatis dan fallback berantai saat error `429`. |

---

## 2. Daftar Berkas Konfigurasi Penting di Repo
- **Orkestrasi kontainer & deploy Dokploy:** `docker-compose.yml`, `docker-compose.prod.yml`, `Dockerfile`, `.dockerignore`, `scripts/docker-entrypoint.sh`, `.env.example`, `.env.production.example`, `.github/workflows/ci.yml`, `.github/workflows/deploy-registry.yml`, `docs/DEPLOY_DOKPLOY.md`
- **Database, `pgvector` & RLS:** `drizzle/0000_initial_schema.sql`, `drizzle/0001_enable_rls.sql`, `drizzle/0002_mel_summary_fn.sql`, `drizzle/0003_native_rag_and_style_guide.sql`, `drizzle/0004_audit_soft_delete_and_prompt_config.sql`, `drizzle/0005_system_core_rules_and_pub_meta.sql`, `scripts/init-app-db.sh`, `scripts/seed.ts`
- **Spesifikasi Workflow YAML:**
  - `ai/workflows/01-analisis.yml`
  - `ai/workflows/02-draf.yml`
  - `ai/workflows/03-cek.yml`
- **Prompt, Checklist & Pedoman Gaya:**
  - `ai/prompts/analisis.system.txt`
  - `ai/prompts/draf.system.txt`
  - `ai/prompts/cek.system.txt`
  - `ai/checklists/checklist-peacelens.txt`
  - `ai/checklists/default-checklist.json`
  - `ai/style-guide/default-style.json`
  - `ai/style-guide/system-core-rules.json`
  - `ai/style-guide/analysis-parameters.json`
- **Gateway LiteLLM:** `litellm/config.yaml`
- **20 Kasus Uji (Indonesia, Cerbon, Prompt Injection):** `ai/test-cases/20-kasus-uji-cirebon.json`

---

## 3. Prosedur Deploy Baru di VPS

### 3.1 Prasyarat Server
- VPS Linux yang ringan dan efisien (disarankan minimal 2 vCPU, 2–4 GB RAM, 20 GB SSD — karena tidak lagi memerlukan stack Dify yang berat)
- Docker Engine & Docker Compose plugin terbaru
- Reverse proxy HTTPS (misal Caddy atau Nginx + Certbot) di depan port `3000` (aplikasi) dan batasi port `4000` (LiteLLM) hanya untuk jaringan internal / IP admin.

### 3.2 Langkah Setup Pertama Kali
1. Salin `.env.example` menjadi `.env`:
   ```bash
   cp .env.example .env
   ```
2. Isi semua kredensial unik pada `.env`:
   - `BETTER_AUTH_SECRET` (hasilkan dengan `openssl rand -hex 32`)
   - `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, `LITELLM_REDIS_PASSWORD`
   - `LITELLM_MASTER_KEY`
   - Minimal satu API Key penyedia AI (`GEMINI_API_KEY`, `GROQ_API_KEY`, atau `OPENROUTER_API_KEY`)
   - Password awal akun seed (`SEED_ADMIN_PASSWORD`, `SEED_DEFAULT_USER_PASSWORD`)
3. Nyalakan layanan inti (`app-db` dengan `pgvector`, `litellm-redis`, dan `litellm`):
   ```bash
   docker compose up -d app-db litellm-redis litellm
   ```
4. Jalankan migrasi dan seed database aplikasi:
   ```bash
   npm ci
   npm run db:migrate
   npm run db:seed
   ```
   *(Jika hanya `OPENROUTER_API_KEY` yang terisi pada `.env`, `seed` otomatis menyiapkan routing awal ke model Gemma gratis OpenRouter sambil mempertahankan opsi Gemini/Groq sebagai cadangan.)*
5. Bangun dan jalankan kontainer aplikasi Next.js:
   ```bash
   docker compose up -d --build app
   ```

---

## 4. Pengelolaan Model, Pedoman Gaya, & Kuota Tanpa Mengubah Kode
1. Masuk ke halaman **`/admin/model`** sebagai akun **Admin (Bersinergi)**.
2. Gunakan tombol **Cek model aktif** untuk memverifikasi daftar alias/model yang aktif di LiteLLM (`/v1/models`).
3. Admin dapat menukar **Model utama** maupun urutan **Model cadangan** untuk `analysis-model`, `draft-model`, dan `check-model` langsung dari UI—perubahan disimpan ke tabel `model_routing_configs` dan ditulis ke `litellm/config.yaml`.
4. Jika terjadi perubahan **ID model aktual** di penyedia (misalnya versi baru Gemini Flash/Flash-Lite atau model OpenRouter gratis), cukup ubah variabel `GEMINI_FLASH_MODEL`, `GEMINI_FLASH_LITE_MODEL`, `GROQ_FALLBACK_MODEL`, `OPENROUTER_FALLBACK_MODEL`, atau `OPENROUTER_FAST_MODEL` di `.env`, lalu restart container `litellm`:
   ```bash
   docker compose up -d --force-recreate litellm
   ```
5. **Peringatan Embedding:** Jika `GEMINI_EMBEDDING_MODEL` diganti, **seluruh dokumen tervalidasi di `/pustaka` wajib di-index ulang** (kembalikan ke Draf lalu tekan Validasi ulang untuk RAG). Apabila `embedding-model` tidak tersedia, sistem tetap mengindeks potongan teks dan menjalankan pencarian *full-text* Bahasa Indonesia di PostgreSQL.
6. **Standar & Aturan AI (`/gaya`):** Admin Bersinergi dapat mengubah standar suara, struktur paragraf, frasa terlarang, padanan kata, butir checklist, aturan sistem inti AI, serta **Parameter Analisa Kasus** (status respons, tingkat risiko, jenis narasi, teknik manipulasi, dan indikasi NVE) tanpa menyentuh kode; koordinator/reviewer LSM dapat menambahkan catatan lokal LSM masing-masing. Seluruh perubahan tercatat lengkap dengan informasi pembuat, pembaru, dan waktu WIB di tab **Riwayat Perubahan (Log)**.

---

## 5. Ekspor Konfigurasi, Backup, & Pemulihan (Restore)

### 5.1 Ekspor Spesifikasi Workflow YAML, Prompt, Checklist, Pedoman Gaya, & LiteLLM
- Lewat CLI:
  ```bash
  npm run export:bundle
  ```
  Menghasilkan arsip terkompresi di `./exports/peacelens-ai-config-<timestamp>.tar.gz`.
- Lewat UI Admin: klik tombol unduh pada panel **Ekspor konfigurasi AI** di `/admin/model` (mengakses `/api/admin/export-bundle`).

### 5.2 Backup Rutin Harian
Jalankan secara terjadwal lewat `cron` pada server (misal pukul 02.00 WIB setiap hari):
```bash
./scripts/backup-db.sh
```
Folder `./backups/<timestamp>/` akan berisi 2 artefak wajib:
1. `app-db.dump` (database PostgreSQL tunggal: kasus, analisis, draf, checklist, tinjauan, MEL, `style_guides`, `context_chunks` RAG, pengguna)
2. `context-docs.tar.gz` (berkas fisik pustaka konteks)

### 5.3 Prosedur Pemulihan (Restore)
```bash
# 1. Pulihkan database aplikasi + RAG pgvector
docker compose exec -T app-db pg_restore -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" --clean --if-exists < backups/<ts>/app-db.dump

# 2. Pulihkan berkas pustaka konteks
docker compose exec -T app tar -xzf - -C /var/lib/peacelens < backups/<ts>/context-docs.tar.gz
```

---

## 6. Checklist Verifikasi Serah Terima
- [ ] Login berhasil untuk peran `admin` (Bersinergi), `editor` (LSM), dan `reviewer`; jalur pendaftaran publik (`/api/auth/sign-up/*`) mengembalikan HTTP `403`.
- [ ] Uji isolasi RLS: akun LSM A tidak dapat melihat kasus milik LSM B, dan `current_user` di koneksi aplikasi adalah `peacelens_app` (`rolsuper=false`, `rolbypassrls=false`).
- [ ] 1 dokumen di `/pustaka` berhasil diunggah sebagai `Draf`, divalidasi oleh Reviewer/Admin, dan terindeks ke `context_chunks` RAG PostgreSQL.
- [ ] Pedoman Gaya Bersama (`/gaya`) tampil pada alur Draf dan terdeteksi pada butir checklist `ETK-03`.
- [ ] 1 kasus uji berjalan penuh: tempel teks (PII disensor) → Analisis (< 15 dtk) → Draf 2–3 opsi (< 30 dtk) → Cek checklist (hanya manusia bisa mencentang) → Tinjauan Reviewer → Ekspor & Catat Terbit Manual.
- [ ] Tombol *Siap Terbit* dan *Ekspor* terbukti terkunci sebelum 100% butir wajib checklist dicentang manusia.
- [ ] Dasbor MEL (`/mel`) menampilkan rekap per LSM, survei kepuasan tersimpan, dan ekspor CSV berhasil diunduh.
- [ ] Paket ekspor (`npm run export:bundle`) dan backup (`./scripts/backup-db.sh`) berhasil dijalankan dan teruji.
