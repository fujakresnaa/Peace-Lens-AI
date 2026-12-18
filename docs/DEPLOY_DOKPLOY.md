# Panduan Deploy Produksi — Git Workflow + Git Container Registry + Dokploy

Panduan ini menjelaskan alur lengkap merilis **Peace Lens AI** ke lingkungan produksi pada VPS menggunakan **Git Workflow**, **Git Container Registry** (GitHub Container Registry / GHCR), dan **Dokploy (Docker Compose)**.

---

## Arsitektur Alur Rilis Otomatis

```text
Push / Merge ke branch `main`
        │
        ▼
GitHub Actions (.github/workflows/deploy-registry.yml)
  1. Verifikasi (postgres pgvector + migrate + seed + lint + typecheck + test:all)
  2. Build image produksi via Dockerfile (Next.js standalone + migrate.cjs + seed.cjs)
  3. Push image ke Git Registry: ghcr.io/<owner>/<repo>:latest & :sha-xxxxxxx
  4. Panggil DOKPLOY_DEPLOY_WEBHOOK_URL (opsional otomatis)
        │
        ▼
Dokploy (docker-compose.prod.yml)
  1. Pull image terbaru dari Git Registry (`APP_IMAGE`)
  2. Jalankan/pertahankan `app-db` (PostgreSQL + pgvector) & `litellm-redis` & `litellm`
  3. Entrypoint container `app` otomatis menjalankan:
     - `node migrate.cjs` (jika `RUN_MIGRATIONS_ON_BOOT=true`)
     - `node seed.cjs --if-empty` (hanya bila DB masih kosong, `AUTO_SEED_IF_EMPTY=true`)
     - `node server.js` pada port internal `3000` -> HTTPS via Traefik
```

---

## 1. Persiapan Repositori Git & Git Registry

1. Inisialisasi Git dan hubungkan ke repositori GitHub (atau GitLab):
   ```bash
   git init
   git branch -M main
   git add .
   git commit -m "chore: setup production dokploy dan git registry workflow"
   git remote add origin https://github.com/<owner>/<repo>.git
   git push -u origin main
   ```
2. Pastikan GitHub Actions diizinkan mendorong image ke GHCR:
   - Di GitHub repo: **Settings → Actions → General → Workflow permissions** → pilih **Read and write permissions**.
   - Setelah workflow [`deploy-registry.yml`](../.github/workflows/deploy-registry.yml) selesai berjalan pada branch `main`, paket container akan tersedia di `ghcr.io/<owner>/<repo>:latest` *(huruf kecil semua)*.
   - **Jika repositori / GHCR berstatus Private:** buat Personal Access Token (classic) dengan scope `read:packages` agar Dokploy bisa menarik image dari `ghcr.io`.

> **Catatan untuk pengguna GitLab Registry:** apabila memakai GitLab, build image dengan target alamat `registry.gitlab.com/<group>/<project>:latest`, login menggunakan `$CI_REGISTRY_USER` / `$CI_REGISTRY_PASSWORD`, lalu isi `APP_IMAGE` di Dokploy dengan URL image GitLab Registry tersebut.

---

## 2. Setup Stack di Dokploy (Docker Compose)

1. Buka panel **Dokploy** → pilih **Project** → klik **Create Service → Compose**.
2. Pada tab **General / Source**:
   - **Provider**: pilih GitHub (atau Git) yang terhubung ke repositori ini.
   - **Branch**: `main`
   - **Compose Path**: `docker-compose.prod.yml`
   - **Compose Type**: `Docker Compose`
3. Jika image di Git Registry bersifat **Private**, tambahkan kredensial registry di Dokploy:
   - Masuk ke **Dokploy Settings → Registry** (atau tab **Registry** di project) → tambahkan `ghcr.io` dengan username GitHub dan PAT `read:packages`.
4. Buka tab **Environment** pada service Compose di Dokploy, salin isi [`.env.production.example`](../.env.production.example), lalu ubah seluruh nilai penting:
   - `APP_IMAGE=ghcr.io/<owner-huruf-kecil>/<repo-huruf-kecil>:latest`
   - `NEXT_PUBLIC_APP_URL=https://peacelens.domain-anda.org`
   - `BETTER_AUTH_URL=https://peacelens.domain-anda.org`
   - `BETTER_AUTH_SECRET` → buat baru lewat `openssl rand -hex 32`
   - `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, `LITELLM_REDIS_PASSWORD`, `LITELLM_MASTER_KEY` → masing-masing unik & kuat
   - `SEED_ADMIN_PASSWORD` dan `SEED_DEFAULT_USER_PASSWORD` → ganti dari nilai contoh sebelum deploy perdana
   - Minimal satu API Key AI (`OPENROUTER_API_KEY`, `GEMINI_API_KEY`, atau `GROQ_API_KEY`)
5. Buka tab **Domains** pada service Compose Dokploy:
   - **Service Name**: `app`
   - **Container Port**: `3000`
   - **Host / Domain**: `peacelens.domain-anda.org`
   - **HTTPS**: aktifkan (Let's Encrypt)
   *(Catatan keamanan: `app-db`, `litellm-redis`, dan `litellm` sengaja tidak diberi `ports:` di `docker-compose.prod.yml` sehingga terisolasi di jaringan Docker internal.)*
6. Klik **Deploy** untuk rilis perdana.

---

## 3. Menghubungkan Auto-Deploy (GitHub → Dokploy)

Agar setiap push ke `main` otomatis me-redeploy Dokploy **setelah** image baru selesai masuk Git Registry, tersedia dua cara di workflow [`.github/workflows/deploy-registry.yml`](../.github/workflows/deploy-registry.yml):

### Opsi A (Direkomendasikan — REST API `/api/compose.deploy`, bebas error `Branch Not Match`)

Opsi ini langsung memicu deploy Compose tanpa pengecekan branch webhook, sehingga tetap berjalan baik ketika Compose di Dokploy memakai **Provider `Raw`**, **Provider `Git`**, maupun saat **Auto Deploy** dimatikan (untuk mencegah deploy ganda sebelum build GHCR selesai).

1. Di Dokploy → **Settings → Profile → API/CLI Keys**, buat/salin API Key.
2. Catat **Compose ID** (terlihat di URL atau pengaturan service Compose di Dokploy).
3. Di GitHub repository → **Settings → Secrets and variables → Actions → New repository secret**, tambahkan:
   - `DOKPLOY_API_KEY`: API key Dokploy.
   - `DOKPLOY_COMPOSE_ID`: ID service Compose di Dokploy.
   - `DOKPLOY_URL`: URL dasar Dokploy (mis. `http://<IP-VPS>:3000` atau `https://dokploy.domainanda.id`). *(Opsional jika `DOKPLOY_DEPLOY_WEBHOOK_URL` sudah ada — origin URL akan diekstrak otomatis dari URL webhook).*

### Opsi B (Webhook `/api/deploy/compose/<token>`)

Digunakan otomatis bila `DOKPLOY_API_KEY` dan `DOKPLOY_COMPOSE_ID` tidak diset.

1. Di Dokploy service Compose → tab **General / Deployments**:
   - Pastikan Compose memakai **Provider Git / GitHub** (bukan `Raw`), isi **Branch = `main`**, dan pastikan toggle **Auto Deploy** dalam keadaan **ON**. *(Jika provider `Raw` atau branch masih `master`/kosong, Dokploy akan membalas HTTP `301 {"message":"Branch Not Match"}`.)*
   - Salin **Webhook URL** (`/api/deploy/compose/<token>`).
   - **Penting:** jangan memasang webhook Dokploy langsung di **GitHub Repo → Settings → Webhooks**, dan pilih **Source: Git (Custom/HTTPS URL)** apabila tidak ingin GitHub App Dokploy memicu deploy ganda sebelum build image GHCR di GitHub Actions selesai.
2. Di GitHub repository → **Settings → Secrets and variables → Actions → New repository secret**:
   - Name: `DOKPLOY_DEPLOY_WEBHOOK_URL`
   - Value: tempel Webhook URL dari Dokploy *(jangan pernah menuliskan URL webhook rahasia atau API key ini langsung di berkas workflow repo)*.

*(Jika Anda menjalankan CI untuk arsitektur ARM64 VPS seperti Oracle Ampere/Hetzner CAX, tambahkan Repository Variable `DOCKER_PLATFORMS=linux/arm64` atau `linux/amd64,linux/arm64`.)*

---

## 4. Verifikasi Setelah Deploy Perdana

1. Periksa log container `app` di Dokploy: pastikan terlihat urutan:
   - `[migrate] Berhasil menerapkan 0000_initial_schema.sql` s.d. `0005_system_core_rules_and_pub_meta.sql`
   - `[seed] Selesai mengisi data awal Peace Lens AI.`
   - `[entrypoint] Memulai server Next.js Peace Lens AI...`
2. Buka `https://peacelens.domain-anda.org/api/health` → harus mengembalikan HTTP `200` `{"ok":true,"service":"peace-lens-ai"}`.
3. Masuk sebagai **Admin Bersinergi** di `/login`, lalu ubah password default pengguna atau buat akun 5 LSM melalui `/admin/pengguna`.
4. Uji coba singkat: buka `/admin/model` → **Cek model aktif** untuk memastikan komunikasi internal `app -> http://litellm:4000` berjalan lancar.

---

## 5. Backup & Rollback Produksi

### Backup Terjadwal di VPS Host
```bash
COMPOSE_FILE=docker-compose.prod.yml ./scripts/backup-db.sh
```
Arsip tersimpan di `./backups/<timestamp>/` (`app-db.dump` + `context-docs.tar.gz`).

### Rollback Cepat ke Versi Sebelumnya
Cukup ubah `APP_IMAGE` di Dokploy Environment ke tag SHA / rilis sebelumnya (misal `ghcr.io/<owner>/<repo>:sha-abc1234` atau `:v1.0.0`), lalu klik **Deploy**.
