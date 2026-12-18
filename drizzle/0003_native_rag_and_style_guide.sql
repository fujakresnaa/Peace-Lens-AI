-- Peace Lens AI - Migrasi 0003: RAG Terpadu (PostgreSQL + pgvector) & Pedoman Gaya Bersama
-- Menghapus ketergantungan Dify dan menambahkan tabel context_chunks serta style_guides dengan RLS.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'vector') THEN
    CREATE EXTENSION IF NOT EXISTS vector;
  END IF;
END
$$;

-- Rapikan kolom penamaan di tabel yang sudah ada (menghapus nama dify_*)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'analyses' AND column_name = 'dify_workflow_run_id'
  ) THEN
    ALTER TABLE analyses RENAME COLUMN dify_workflow_run_id TO workflow_run_id;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'drafts' AND column_name = 'dify_workflow_run_id'
  ) THEN
    ALTER TABLE drafts RENAME COLUMN dify_workflow_run_id TO workflow_run_id;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'checklist_results' AND column_name = 'dify_workflow_run_id'
  ) THEN
    ALTER TABLE checklist_results RENAME COLUMN dify_workflow_run_id TO workflow_run_id;
  END IF;
END
$$;

ALTER TABLE context_documents
  DROP COLUMN IF EXISTS dify_dataset_id,
  DROP COLUMN IF EXISTS dify_document_id,
  ADD COLUMN IF NOT EXISTS chunk_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS indexed_at TIMESTAMPTZ;

-- Tabel potongan teks pustaka konteks untuk RAG (Hybrid pgvector + Indonesian Full-Text)
CREATE TABLE IF NOT EXISTS context_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES context_documents(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  embedding_json JSONB,
  embedding_dim INTEGER NOT NULL DEFAULT 0,
  search_vector TSVECTOR GENERATED ALWAYS AS (to_tsvector('indonesian', content)) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') THEN
    ALTER TABLE context_chunks ADD COLUMN IF NOT EXISTS embedding vector;
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS context_chunks_doc_idx
  ON context_chunks (document_id, chunk_index);
CREATE INDEX IF NOT EXISTS context_chunks_fts_idx
  ON context_chunks USING GIN (search_vector);

-- Tabel Pedoman Gaya Bahasa Bersama (House Style Guide)
-- organization_id = NULL adalah standar bersama seluruh 5 LSM (dikelola Admin Bersinergi)
-- organization_id != NULL adalah tambahan/catatan khusus milik satu LSM
CREATE TABLE IF NOT EXISTS style_guides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  voice_summary TEXT NOT NULL,
  structure_rules TEXT NOT NULL,
  platform_rules JSONB NOT NULL DEFAULT '{}'::jsonb,
  forbidden_phrases JSONB NOT NULL DEFAULT '[]'::jsonb,
  preferred_phrases JSONB NOT NULL DEFAULT '[]'::jsonb,
  sample_examples TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS style_guides_global_unique_idx
  ON style_guides ((organization_id IS NULL))
  WHERE organization_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS style_guides_org_unique_idx
  ON style_guides (organization_id)
  WHERE organization_id IS NOT NULL;

-- Aktifkan RLS pada context_chunks dan style_guides
ALTER TABLE context_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE context_chunks FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS context_chunks_select_policy ON context_chunks;
CREATE POLICY context_chunks_select_policy ON context_chunks
  FOR SELECT
  USING (
    organization_id = current_app_org_id()
    OR EXISTS (
      SELECT 1 FROM context_documents cd
      WHERE cd.id = context_chunks.document_id
        AND cd.status = 'validated'
    )
  );

DROP POLICY IF EXISTS context_chunks_write_policy ON context_chunks;
CREATE POLICY context_chunks_write_policy ON context_chunks
  FOR ALL
  USING (organization_id = current_app_org_id())
  WITH CHECK (organization_id = current_app_org_id());

ALTER TABLE style_guides ENABLE ROW LEVEL SECURITY;
ALTER TABLE style_guides FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS style_guides_select_policy ON style_guides;
CREATE POLICY style_guides_select_policy ON style_guides
  FOR SELECT
  USING (organization_id IS NULL OR organization_id = current_app_org_id());

DROP POLICY IF EXISTS style_guides_write_policy ON style_guides;
CREATE POLICY style_guides_write_policy ON style_guides
  FOR ALL
  USING (
    (organization_id IS NULL AND current_app_role() = 'admin')
    OR (organization_id = current_app_org_id() AND current_app_role() IN ('admin', 'reviewer'))
  )
  WITH CHECK (
    (organization_id IS NULL AND current_app_role() = 'admin')
    OR (organization_id = current_app_org_id() AND current_app_role() IN ('admin', 'reviewer'))
  );

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'peacelens_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO peacelens_app;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO peacelens_app;
  END IF;
END
$$;
