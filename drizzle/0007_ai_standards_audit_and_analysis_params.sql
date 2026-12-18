-- Peace Lens AI - Migrasi 0007: Jejak Pembuat/Pembaru Standar AI, Kebijakan Audit Standar AI, & Parameter Analisis Kasus

-- 1. Lengkapi metadata pembuat & pembaru pada tabel aturan Standar AI
ALTER TABLE style_guides
  ADD COLUMN IF NOT EXISTS created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE style_guides
SET
  created_by = COALESCE(created_by, updated_by),
  created_at = COALESCE(created_at, updated_at, now())
WHERE created_by IS NULL;

ALTER TABLE checklist_templates
  ADD COLUMN IF NOT EXISTS created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE checklist_templates
SET
  created_by = COALESCE(created_by, 'usr_admin_bersinergi'),
  updated_by = COALESCE(updated_by, 'usr_admin_bersinergi')
WHERE EXISTS (SELECT 1 FROM users WHERE id = 'usr_admin_bersinergi')
  AND (created_by IS NULL OR updated_by IS NULL);

ALTER TABLE system_core_rules
  ADD COLUMN IF NOT EXISTS created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE system_core_rules
SET
  created_by = COALESCE(created_by, updated_by),
  created_at = COALESCE(created_at, updated_at, now())
WHERE created_by IS NULL;

-- 2. Tabel Konfigurasi Parameter & Status Analisa Kasus (dapat dikelola dari /gaya & disuntikkan ke workflow analisis)
CREATE TABLE IF NOT EXISTS analysis_parameter_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parameter_group TEXT NOT NULL,
  code TEXT NOT NULL,
  label_id TEXT NOT NULL,
  label_en TEXT NOT NULL,
  criteria_id TEXT NOT NULL,
  criteria_en TEXT NOT NULL,
  badge_tone TEXT NOT NULL DEFAULT 'neutral',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_system_enum BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS analysis_parameter_group_code_idx
  ON analysis_parameter_configs (parameter_group, code);

INSERT INTO analysis_parameter_configs (
  parameter_group, code, label_id, label_en, criteria_id, criteria_en, badge_tone, sort_order, is_system_enum, is_active, created_by, updated_by
)
VALUES
  ('risk_level', 'rendah', 'Rendah', 'Low', 'Konten keliru ringan atau opini berbeda tanpa hasutan, tanpa pelabelan merendahkan, dan tanpa indikasi ekstremisme.', 'Mild misinformation or differing opinion with no incitement, demeaning labels, or extremism indicators.', 'positive', 1, true, true, NULL, NULL),
  ('risk_level', 'sedang', 'Sedang', 'Medium', 'Mengandung framing negatif, disinformasi, atau provokasi identitas yang berisiko memicu gesekan warga bila dibiarkan meluas.', 'Contains negative framing, disinformation, or identity provocation risking social friction if left unaddressed.', 'warning', 2, true, true, NULL, NULL),
  ('risk_level', 'tinggi', 'Tinggi', 'High', 'Ujaran kebencian eksplisit, stigmatisasi kelompok rentan/minoritas, atau penyalahgunaan dalil agama untuk menghasut penolakan sosial.', 'Explicit hate speech, stigmatization of vulnerable groups/minorities, or religious misuse to incite exclusion.', 'danger', 3, true, true, NULL, NULL),
  ('risk_level', 'ekstrem', 'Ekstrem', 'Extreme', 'Mengarah pada ancaman keselamatan, ajakan persekusi/kekerasan, doxxing identitas warga, atau indikasi kuat NVE/ekstremisme kekerasan.', 'Involves safety threats, persecution/violence incitement, doxxing, or strong NVE/violent extremism indicators.', 'danger', 4, true, true, NULL, NULL),
  ('response_status', 'perlu', 'Perlu ditanggapi', 'Response recommended', 'Isu aktif di ruang publik Cirebon, berdampak ke kerukunan warga, dan dapat diluruskan dengan counter-narrative sejuk berbasis rujukan.', 'Active issue in Cirebon public space affecting social cohesion that can be countered with empathetic, sourced messaging.', 'positive', 1, true, true, NULL, NULL),
  ('response_status', 'pantau', 'Pantau terlebih dahulu', 'Monitor first', 'Jangkauan masih terbatas atau konteks lapangan belum utuh; hindari memberi panggung sebelum diverifikasi lebih lanjut.', 'Limited reach or incomplete local context; avoid amplifying before further human verification.', 'warning', 2, true, true, NULL, NULL),
  ('response_status', 'abaikan', 'Abaikan (tidak perlu diperbesar)', 'Ignore (do not amplify)', 'Akun spam/bot berdaya sebar sangat kecil atau pancingan emosi (rage-bait) yang justru membesar jika dibalas.', 'Low-reach spam/bot accounts or pure rage-bait that would only gain visibility from a reply.', 'neutral', 3, true, true, NULL, NULL),
  ('narrative_category', 'NAR-01', 'Disinformasi bermuatan agama', 'Religion-framed disinformation', 'Memelintir dalil, fatwa, atau keterangan keagamaan untuk menyebarkan kabar palsu maupun kebencian.', 'Distorts religious texts, fatwas, or teachings to spread falsehoods or hostility.', 'accent', 1, false, true, NULL, NULL),
  ('narrative_category', 'NAR-02', 'Provokasi berbasis identitas', 'Identity-based provocation', 'Membenturkan warga berdasarkan identitas agama, etnis, gender, atau latar belakang sosial di tingkat lokal.', 'Pits communities against each other based on religion, ethnicity, gender, or social identity.', 'warning', 2, false, true, NULL, NULL),
  ('narrative_category', 'NAR-03', 'Intoleransi ruang ibadah & tradisi', 'Worship space & tradition intolerance', 'Menolak atau menuding sesat aktivitas ibadah, hari besar keagamaan, maupun tradisi budaya antarwarga Cirebon.', 'Rejects or vilifies worship spaces, religious holidays, or interfaith cultural traditions.', 'danger', 3, false, true, NULL, NULL),
  ('narrative_category', 'NAR-04', 'Ujaran kebencian antarkelompok', 'Intergroup hate speech', 'Menyerang martabat, merendahkan, atau mengkambinghitamkan kelompok rentan maupun minoritas.', 'Demeans, scapegoats, or attacks the dignity of minority or vulnerable communities.', 'danger', 4, false, true, NULL, NULL),
  ('manipulation_technique', 'TEK-01', 'Cherry-picking dalil', 'Scripture cherry-picking', 'Memotong ayat, hadis, atau ucapan tokoh secara sepihak tanpa konteks sejarah maupun tafsir rujukan.', 'Selectively quotes scripture or speeches out of context to justify hostility.', 'neutral', 1, false, true, NULL, NULL),
  ('manipulation_technique', 'TEK-02', 'Generalisasi kelompok', 'Blanket generalization', 'Menggeneralisasi kesalahan oknum seakan mewakili seluruh umat atau komunitas tertentu.', 'Paints an entire religious or social community using the actions of isolated individuals.', 'neutral', 2, false, true, NULL, NULL),
  ('manipulation_technique', 'TEK-03', 'Framing ancaman', 'Threat framing', 'Membingkai aktivitas warga lain sebagai ancaman eksistensial agar publik merasa terancam dan reaktif.', 'Frames ordinary civic or religious activities as an existential threat to provoke backlash.', 'warning', 3, false, true, NULL, NULL),
  ('manipulation_technique', 'TEK-04', 'Emosi ketakutan & amarah', 'Fear & outrage appeal', 'Memakai diksi panik, konspirasi, atau ajakan boikot emosional tanpa bukti fakta.', 'Uses alarmist rhetoric, conspiracy claims, or emotional calls to outrage without evidence.', 'warning', 4, false, true, NULL, NULL),
  ('nve_indicator', 'NVE-01', 'Dehumanisasi & pelabelan musuh', 'Dehumanization & enemy labeling', 'Setel nve_indication = true bila narasi merendahkan martabat manusia sebagai hama/musuh iman atau melabeli kelompok lain layak disingkirkan.', 'Set nve_indication = true when posts dehumanize groups or label neighbors as enemies to exclude.', 'danger', 1, false, true, NULL, NULL),
  ('nve_indicator', 'NVE-02', 'Seruan intimidasi & persekusi', 'Intimidation & persecution call', 'Setel nve_indication = true bila memuat ajakan pengusiran, sweeping, pembubaran paksa, atau ancaman kekerasan fisik maupun digital.', 'Set nve_indication = true when posts incite expulsion, forced shutdowns, doxxing, or violence.', 'danger', 2, false, true, NULL, NULL)
ON CONFLICT (parameter_group, code) DO NOTHING;

-- 3. Kebijakan RLS audit_logs: seluruh 5 LSM dapat melihat log perubahan Standar AI bersama (tanpa membocorkan log internal LSM lain)
DROP POLICY IF EXISTS audit_logs_select_policy ON audit_logs;
CREATE POLICY audit_logs_select_policy ON audit_logs
  FOR SELECT
  USING (
    organization_id = current_app_org_id()
    OR current_app_role() = 'admin'
    OR entity_type IN ('checklist_template', 'system_core_rule', 'analysis_parameter')
    OR (entity_type = 'style_guide' AND COALESCE(metadata->>'scope', 'global') = 'global')
  );

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'peacelens_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO peacelens_app;
  END IF;
END
$$;
