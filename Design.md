# Design System — "Cosmic Bento" (Insurance / Fintech Product Showcase)

Dokumen ini mendeskripsikan design system yang diturunkan dari screenshot: sebuah halaman showcase produk asuransi (Business Owners, Startup Management Liability, Parental Leave, Pet Health, Crypto Wallet) dengan layout **bento grid**, nuansa **ruang angkasa (cosmic)**, dan kartu-kartu bergradien indigo-ungu.

> **Catatan:** Screenshot hanya menampilkan **dark mode**. Token dark mode diambil langsung dari visual. Token **light mode** diturunkan secara konsisten (mempertahankan hue indigo/violet, struktur, dan rasio kontras yang sama).

---

## 1. Prinsip Desain

1. **Depth lewat gradien, bukan bayangan keras.** Kartu terlihat "mengambang" di ruang gelap lewat gradien vertikal + border 1px yang berpendar.
2. **Produk adalah pahlawan.** Setiap kartu menampilkan potongan UI/ilustrasi asli (sidebar, chart, tabel, form) yang *terpotong* (cropped) di tepi kartu untuk memberi kesan "ada lebih banyak".
3. **Hierarki sederhana:** ikon kecil + judul besar + deskripsi redup, selalu di bagian bawah kartu.
4. **Aksen terbatas.** Satu warna aksen utama (indigo/violet) + warna semantik per produk (oranye, biru, pink, koral).
5. **Dekorasi halus.** Bintang 4 sudut (sparkle), titik-titik bintang, dan garis grid bercahaya sebagai latar; tidak boleh mengganggu keterbacaan.

---

## 2. Design Tokens

### 2.1 Color — Dark Mode (default)

| Token | Nilai | Kegunaan |
|---|---|---|
| `--bg-0` | `#05050F` | Latar paling gelap (atas halaman) |
| `--bg-1` | `#0B0B24` | Latar tengah |
| `--bg-2` | `#1A1250` | Latar bawah / glow ungu |
| `--surface-card-top` | `#12123A` | Gradien kartu (atas) |
| `--surface-card-bottom` | `#2A1B6E` | Gradien kartu (bawah) |
| `--surface-inset` | `#0C0C22` | Tile ikon, panel UI di dalam kartu |
| `--surface-raised` | `#1B1B42` | Pill label, item aktif sidebar, tooltip |
| `--border-card` | `#3B3A9E` @ 60% | Border kartu 1px |
| `--border-subtle` | `#FFFFFF` @ 8% | Divider tabel, garis grid |
| `--text-primary` | `#FFFFFF` | Judul |
| `--text-secondary` | `#8E8EB8` | Deskripsi, label |
| `--text-tertiary` | `#5E5E88` | Placeholder, axis chart |
| `--accent` | `#5B5FEF` | Tab aktif, header tabel, fokus input |
| `--accent-soft` | `#2F35B8` | Header tabel Pet Health, badge "SHOOR" |
| `--accent-glow` | `#8B7CFF` | Garis neon latar, node bercahaya |
| `--chart-line-1` | `#F08A7A` | Garis utama chart (koral) |
| `--chart-line-2` | `#6E6E9A` @ 70% | Garis sekunder chart |

**Warna produk (ikon 3D):**

| Produk | Gradien |
|---|---|
| Professional Liability | `#F6B24A → #D9822B` (oranye) |
| Property Damage | `#6A6CF5 → #3D3FD6` (biru-indigo) |
| Business Interruption | `#E07BC8 → #B04FA0` (pink-magenta) |

**Latar halaman (dark):**
```css
background:
  radial-gradient(ellipse at 85% 100%, rgba(120, 70, 255, .35), transparent 55%),
  linear-gradient(180deg, #05050F 0%, #0B0B24 50%, #1A1250 100%);
```

### 2.2 Color — Light Mode (turunan)

| Token | Nilai | Kegunaan |
|---|---|---|
| `--bg-0` | `#FBFAFF` | Latar atas |
| `--bg-1` | `#F1EFFF` | Latar tengah |
| `--bg-2` | `#E4DEFF` | Latar bawah / glow lavender |
| `--surface-card-top` | `#FFFFFF` | Gradien kartu (atas) |
| `--surface-card-bottom` | `#E9E4FF` | Gradien kartu (bawah) |
| `--surface-inset` | `#F4F2FF` | Tile ikon, panel UI di dalam kartu |
| `--surface-raised` | `#FFFFFF` | Pill label, item aktif, tooltip (+ shadow) |
| `--border-card` | `#C9C3F5` | Border kartu 1px |
| `--border-subtle` | `#14143A` @ 8% | Divider |
| `--text-primary` | `#12123A` | Judul |
| `--text-secondary` | `#5B5B85` | Deskripsi |
| `--text-tertiary` | `#8C8CB0` | Placeholder, axis |
| `--accent` | `#4F46E5` | Tab aktif, fokus |
| `--accent-soft` | `#3730A3` | Header tabel, badge |
| `--accent-glow` | `#7C6CFF` | Garis dekoratif |
| `--chart-line-1` | `#E5604C` | Garis utama chart |
| `--chart-line-2` | `#9A9AC0` | Garis sekunder |

**Latar halaman (light):**
```css
background:
  radial-gradient(ellipse at 85% 100%, rgba(140, 110, 255, .25), transparent 55%),
  linear-gradient(180deg, #FBFAFF 0%, #F1EFFF 50%, #E4DEFF 100%);
```

> Dekorasi bintang pada light mode diganti menjadi titik/sparkle berwarna `--accent-glow` dengan opacity 25–40%. Ikon produk 3D tetap memakai gradien yang sama (tidak berubah antar tema).

### 2.3 Implementasi CSS Variables

```css
:root {
  color-scheme: light dark;

  /* Light (default fallback) */
  --bg-0: #FBFAFF;  --bg-1: #F1EFFF;  --bg-2: #E4DEFF;
  --surface-card-top: #FFFFFF;  --surface-card-bottom: #E9E4FF;
  --surface-inset: #F4F2FF;     --surface-raised: #FFFFFF;
  --border-card: #C9C3F5;       --border-subtle: rgba(20,20,58,.08);
  --text-primary: #12123A;  --text-secondary: #5B5B85;  --text-tertiary: #8C8CB0;
  --accent: #4F46E5;  --accent-soft: #3730A3;  --accent-glow: #7C6CFF;
  --chart-line-1: #E5604C;  --chart-line-2: #9A9AC0;
  --shadow-card: 0 12px 40px rgba(79, 70, 229, .12);
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { /* dark tokens */ }
}
:root[data-theme="dark"] {
  --bg-0: #05050F;  --bg-1: #0B0B24;  --bg-2: #1A1250;
  --surface-card-top: #12123A;  --surface-card-bottom: #2A1B6E;
  --surface-inset: #0C0C22;     --surface-raised: #1B1B42;
  --border-card: rgba(59, 58, 158, .6);  --border-subtle: rgba(255,255,255,.08);
  --text-primary: #FFFFFF;  --text-secondary: #8E8EB8;  --text-tertiary: #5E5E88;
  --accent: #5B5FEF;  --accent-soft: #2F35B8;  --accent-glow: #8B7CFF;
  --chart-line-1: #F08A7A;  --chart-line-2: rgba(110,110,154,.7);
  --shadow-card: 0 12px 40px rgba(0, 0, 0, .45);
}
```
Sediakan toggle manual lewat atribut `data-theme="light|dark"` pada `<html>`, dengan default mengikuti `prefers-color-scheme`.

---

## 3. Typography

- **Font family:** Sans-serif geometris modern — `Inter` (fallback: `-apple-system, "Segoe UI", system-ui, sans-serif`).
- Angka besar (mis. "4.41") memakai weight ringan agar terlihat elegan.

| Peran | Ukuran | Weight | Line-height | Warna |
|---|---|---|---|---|
| Card title | 28px | 500 | 1.2 | `--text-primary` |
| Card description | 20px | 400 | 1.4 | `--text-secondary` |
| Big metric ("4.41") | 72px | 300 | 1 | `--text-secondary` (lebih terang) |
| Form heading ("Set Your Rewards") | 22px | 500 | 1.2 | `--text-primary` |
| Form label (Token, Amount, Term) | 20px | 400 | 1.2 | `--text-secondary` |
| Input value | 18px | 400 | 1.2 | `--text-primary` |
| UI nav / table text | 13–14px | 400 | 1.4 | `--text-secondary` |
| Pill label | 13px | 400 | 1 | `--text-secondary` |
| Chart axis | 14–16px | 400 | 1 | `--text-tertiary` |
| Badge / tooltip | 10–12px | 500 | 1.2 | `--text-primary` |

---

## 4. Spacing, Radius, Elevation

**Spacing scale (px):** 4, 8, 12, 16, 24, 32, 40, 48.

| Token | Nilai |
|---|---|
| `--radius-card` | 20px |
| `--radius-tile` | 24px (tile ikon), 20px (ikon dalam tile) |
| `--radius-input` | 10px |
| `--radius-pill` | 999px |
| `--radius-inner-panel` | 12px |

**Elevation:**
- Kartu: border 1px `--border-card` + `--shadow-card` + inner highlight tipis (`inset 0 1px 0 rgba(255,255,255,.06)` pada dark).
- Panel UI dalam kartu: `--surface-inset`, tanpa shadow, border `--border-subtle`.
- Tooltip: `--surface-raised`, radius 8px, shadow lembut.

---

## 5. Layout — Bento Grid

Padding halaman ±40px, gap antar kartu ±40px. Grid 12 kolom.

```
┌─────────────────────┬───────────────────────────────┐
│ Business Owners     │ Startup Management Liability  │  ← baris 1 (tinggi ≈ 550px)
│ (kolom 1–4)         │ (kolom 5–12)                  │
├───────────────────────────────┬─────────────────────┤
│ Parental Leave                │ Crypto Wallet       │
│ (kolom 1–8)                   │ (kolom 9–12,        │  ← baris 2 (≈ 370px)
├───────────────────────────────┤  tinggi 2 baris)    │
│ Pet Health                    │                     │  ← baris 3 (≈ 370px)
│ (kolom 1–8)                   │                     │
└───────────────────────────────┴─────────────────────┘
```

```css
.bento { display: grid; grid-template-columns: repeat(12, 1fr); gap: 40px; padding: 40px; }
.card-business  { grid-column: 1 / 5;  grid-row: 1; }
.card-sml       { grid-column: 5 / 13; grid-row: 1; }
.card-parental  { grid-column: 1 / 9;  grid-row: 2; }
.card-pet       { grid-column: 1 / 9;  grid-row: 3; }
.card-crypto    { grid-column: 9 / 13; grid-row: 2 / span 2; }
```

**Responsif:**
- `≥ 1200px`: bento seperti di atas.
- `768–1199px`: 2 kolom; Crypto Wallet turun ke baris sendiri.
- `< 768px`: 1 kolom, gap 16px, padding 16px; ukuran title 22px, deskripsi 16px.

---

## 6. Komponen

### 6.1 Card (Bento Card)
- Struktur: **Visual area** (atas, `overflow: hidden`) + **Content area** (bawah, padding 32px 36px).
- Background: `linear-gradient(180deg, var(--surface-card-top), var(--surface-card-bottom))`.
- Border 1px `--border-card`, radius 20px.
- Dekorasi: sparkle 4 sudut + titik bintang (opacity 30–60%) di area visual.
- Visual dipotong di tepi kanan/bawah (jangan menampilkan UI utuh).

```html
<article class="card">
  <div class="card__visual">…</div>
  <div class="card__content">
    <h3 class="card__title"><svg class="icon"/> Business Owners</h3>
    <p class="card__desc">Expand your range of products…</p>
  </div>
</article>
```

### 6.2 Card Title
- Ikon outline 20px (stroke 1.5px) di kiri judul, warna `--text-primary`, jarak 12px.
- Judul 28px/500.

### 6.3 Icon Tile Carousel (Business Owners)
- Tile: 110×110px, `--surface-inset`, radius 24px, border `--border-subtle`.
- Ikon: 76×76px, radius 20px, gradien warna produk, highlight atas + bayangan bawah berwarna (glow 20px, opacity 35%).
- Di bawah tile: **pill label** (padding 8×16px, `--surface-raised`, text 13px).
- Tile di tepi kiri/kanan terpotong (peek) untuk menandakan bisa digeser.
- **Pagination dots:** 5 titik, diameter 8px, gap 10px; aktif = `--text-primary` @ 80%, non-aktif = `--text-tertiary` @ 40%.

### 6.4 Sidebar Navigation (preview UI di kartu SML)
- Lebar ±240px, `--surface-inset`, item tinggi 36px, teks 14px.
- Section header (Product, Annuities, Tools): ikon + label + chevron (up/down).
- Sub-item dengan indent 24px; ikon 16px.
- **Item aktif:** background `--surface-raised`, radius 8px, tombol "⋯" di kanan, ikon & teks berwarna `--accent`.
- Drag handle (⠿) muncul di kiri item saat hover/aktif.

### 6.5 Tabs + Badge
- Tab: teks 15px; aktif = `--accent` + underline 2px `--accent`; non-aktif = `--text-primary`.
- Badge hitungan: pill 22×18px, background `--surface-raised`, teks 11px.

### 6.6 Info Tile (Clients / Investors / Landlords / Regulators)
- Grid 2×2, gap 16px. Ikon outline 18px + judul 15px/500 + deskripsi 13px `--text-secondary`.
- Tile terpilih: background `--surface-raised` @ 60%, radius 12px, padding 16px.
- Warna ikon berbeda per tile (biru-abu, oranye, kuning, ungu-biru).

### 6.7 Line Chart (Parental Leave)
- Dua garis; utama `--chart-line-1` stroke 1.5px, sekunder `--chart-line-2`.
- Grid horizontal putus-putus/tipis `--border-subtle`; label Y: 0%, 10%, 20%, 30%; label X: 2016–2023.
- Titik hover: lingkaran 6px koral + garis vertikal putus-putus.
- **Tooltip:** `--surface-raised`, radius 8px, 3 baris (judul "Paid Maternity", tahun dengan ikon kalender, badge "24%" + keterangan).
- Chart memudar (gradient mask) ke bawah di belakang teks deskripsi agar teks tetap terbaca.
- **Segmented toolbar kecil** (3 ikon layout, 36×32px) melayang di tengah kartu; tombol "⋯" bundar di kanan.

### 6.8 Comparison Table (Pet Health)
- Header: background `--accent-soft`, teks putih 12px; kolom "Puppy (up to 12 months)" dan "Dog (any age)".
- Baris tinggi 44px, divider `--border-subtle`, teks 12px `--text-secondary`.
- Indikator ✓ = **dot** 12px `--accent`, rata tengah di kolom.
- Badge "SHOOR": pill `--accent-soft`, teks putih 14px/500; di sampingnya teks periode "2022 - 2023".
- Angka besar "4.41" + caption "Million Pets Insured with Shoor Insuretech" (14px, `--text-tertiary`).
- Area bawah tabel memudar (fade) agar menyatu dengan konten teks.

### 6.9 Crypto Token Grid
- Grid 3×2 tile, ukuran 100×100px, gap 16px, `--surface-inset`, radius 20px.
- Logo koin berukuran 52px berwarna asli (MetaMask, Dash, Solana, Ethereum, FTX, Bitcoin); kolom ke-4 terpotong.

### 6.9a Form "Set Your Rewards"
- Panel `--surface-inset`, radius 16px, padding 24px; heading + **step badge** ("3 steps", pill `--surface-raised`).
- Baris form: label kiri (20px, `--text-secondary`), input kanan.
- Input: tinggi 44px, radius 10px, background `--surface-inset`, border 1px `--border-subtle`; **fokus/aktif** = border `--accent` + glow `0 0 0 3px rgba(91,95,239,.25)`.
- Field: Token (select, "USD Coin"), Amount (USD) (number, "0"), Term (select, "3 Months"). Input terpotong di tepi kanan kartu.

### 6.10 Dekorasi Latar
- **Grid garis:** garis tipis `--border-subtle` membentuk kotak, memudar ke arah kanan.
- **Neon trace:** garis 1.5px `--accent-glow` mengikuti sudut siku (L-shaped), berujung node bulat bercahaya (blur 12px) dan sparkle 4 sudut berwarna putih.
- **Sparkle:** bentuk bintang 4 sudut (ukuran 8–24px), opacity 30–80%, animasi twinkle lambat.

---

## 7. Iconography

- Ikon UI: **outline, stroke 1.5px**, ukuran 16/18/20px, ujung rounded (gaya Lucide/Phosphor).
- Ikon produk: **3D rounded-square** dengan gradien, glyph putih di tengah (kopor medis, rumah/gedung, clipboard).
- Ikon kripto: logo resmi berwarna.
- Warna ikon mengikuti `currentColor` kecuali ikon produk dan kripto.

---

## 8. Motion

| Elemen | Animasi | Durasi / Easing |
|---|---|---|
| Hover kartu | translateY(-4px) + border lebih terang | 200ms, `ease-out` |
| Carousel | slide horizontal, snap | 350ms, `cubic-bezier(.4,0,.2,1)` |
| Sparkle | opacity 0.3 ↔ 1 | 3–5 s, loop, `ease-in-out` |
| Neon trace | glow pulse | 4 s, loop |
| Tab underline | slide ke tab aktif | 200ms |
| Pergantian tema | transisi `background-color`, `color`, `border-color` | 250ms |

Hormati `prefers-reduced-motion: reduce` → nonaktifkan loop sparkle/pulse dan hover translate.

---

## 9. Aksesibilitas

- Kontras teks: `--text-primary` pada kartu ≥ 7:1; `--text-secondary` ≥ 4.5:1 di kedua tema (cek ulang jika gradien diubah).
- Deskripsi 20px di atas gradien ungu harus tetap ≥ 4.5:1; tambahkan overlay gelap/terang bila chart/tabel berada di belakang teks.
- Elemen interaktif punya focus ring 2px `--accent` + offset 2px.
- Carousel: tombol prev/next dapat diakses keyboard, dots memiliki `aria-label` ("Slide 3 dari 5"), `aria-roledescription="carousel"`.
- Tabel Pet Health: gunakan `<table>` semantik; dot ✓ disertai teks tersembunyi `Included` / `Not included`.
- Chart: sediakan ringkasan teks/`aria-label` dan tabel data alternatif.
- Jangan mengandalkan warna saja untuk membedakan dua garis chart (gunakan label/legend atau pola).

---

## 10. Do & Don't

**Do**
- Gunakan gradien vertikal halus pada kartu dan crop konten visual di tepi.
- Pertahankan satu aksen utama; warna lain hanya untuk ikon produk dan data.
- Jaga ruang kosong yang lega antar kartu (≥ 40px desktop).

**Don't**
- Jangan memakai shadow hitam pekat di light mode (gunakan shadow ungu transparan).
- Jangan menaruh teks langsung di atas chart/tabel tanpa fade/overlay.
- Jangan mencampur gaya ikon (outline vs filled) dalam satu konteks.
- Jangan menambah warna aksen baru di luar palet.

---

## 11. Catatan Implementasi

- Stack yang disarankan: React/Next.js + Tailwind CSS (map token ke `theme.extend.colors` memakai CSS variables) atau CSS Modules.
- Simpan preferensi tema di `localStorage` dan terapkan `data-theme` sebelum render pertama untuk menghindari *flash* tema.
- Gunakan SVG untuk sparkle, neon trace, dan ikon; gunakan `backdrop-filter` hanya secukupnya untuk performa.
- Ikon produk 3D sebaiknya diekspor sebagai SVG/WebP @2x.