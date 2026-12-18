-- Peace Lens AI - Migrasi 0004: Audit User, Soft Delete, dan Konfigurasi Output Token/Prompting

-- 1. Kolom audit pengubah terakhir & soft delete pada cases
ALTER TABLE cases
  ADD COLUMN IF NOT EXISTS updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by TEXT REFERENCES users(id) ON DELETE SET NULL;

UPDATE cases
SET updated_by = created_by
WHERE updated_by IS NULL;

CREATE INDEX IF NOT EXISTS cases_org_deleted_updated_idx
  ON cases (organization_id, deleted_at, updated_at DESC);

-- 2. Kolom soft delete pada context_documents
ALTER TABLE context_documents
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by TEXT REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS context_documents_org_deleted_idx
  ON context_documents (organization_id, deleted_at, created_at DESC);

-- 3. Konfigurasi prompting/workflow: status aktif, max output tokens, target output tokens
ALTER TABLE model_routing_configs
  ADD COLUMN IF NOT EXISTS is_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS max_output_tokens INTEGER NOT NULL DEFAULT 2000,
  ADD COLUMN IF NOT EXISTS output_token_target INTEGER;

UPDATE model_routing_configs
SET
  max_output_tokens = CASE alias_name
    WHEN 'analysis-model' THEN 2000
    WHEN 'draft-model' THEN 3200
    WHEN 'check-model' THEN 2800
    ELSE max_output_tokens
  END,
  output_token_target = CASE alias_name
    WHEN 'analysis-model' THEN 900
    WHEN 'draft-model' THEN 1800
    WHEN 'check-model' THEN 1400
    ELSE output_token_target
  END
WHERE output_token_target IS NULL;

-- 4. Perbarui kebijakan RLS dokumen konteks agar lintas LSM hanya membaca dokumen aktif & tervalidasi
DROP POLICY IF EXISTS context_docs_select_policy ON context_documents;
CREATE POLICY context_docs_select_policy ON context_documents
  FOR SELECT
  USING (
    organization_id = current_app_org_id()
    OR (status = 'validated' AND deleted_at IS NULL)
  );

DROP POLICY IF EXISTS context_chunks_select_policy ON context_chunks;
CREATE POLICY context_chunks_select_policy ON context_chunks
  FOR SELECT
  USING (
    organization_id = current_app_org_id()
    OR EXISTS (
      SELECT 1 FROM context_documents cd
      WHERE cd.id = context_chunks.document_id
        AND cd.status = 'validated'
        AND cd.deleted_at IS NULL
    )
  );

-- 5. Perbarui agregat MEL agar kasus yang di-soft-delete tidak dihitung
CREATE OR REPLACE FUNCTION get_mel_org_summary()
RETURNS TABLE (
  organization_id UUID,
  organization_name TEXT,
  organization_slug TEXT,
  is_coordinator BOOLEAN,
  case_count INTEGER,
  draft_count INTEGER,
  checklist_completed_items INTEGER,
  ready_or_published_count INTEGER,
  published_count INTEGER,
  total_reach BIGINT,
  survey_count INTEGER,
  avg_rating NUMERIC,
  avg_ease_score NUMERIC
)
SECURITY DEFINER
SET search_path = public
LANGUAGE SQL
STABLE
AS $$
  SELECT
    o.id AS organization_id,
    o.name AS organization_name,
    o.slug AS organization_slug,
    o.is_coordinator,
    (
      SELECT COUNT(*)::integer
      FROM cases c
      WHERE c.organization_id = o.id AND c.deleted_at IS NULL
    ) AS case_count,
    (
      SELECT COUNT(*)::integer
      FROM drafts d
      JOIN cases c ON c.id = d.case_id
      WHERE d.organization_id = o.id AND c.deleted_at IS NULL
    ) AS draft_count,
    (
      SELECT COUNT(*)::integer
      FROM checklist_results cr
      JOIN draft_versions dv ON dv.id = cr.draft_version_id
      JOIN drafts d ON d.id = dv.draft_id
      JOIN cases c ON c.id = d.case_id
      WHERE cr.organization_id = o.id
        AND c.deleted_at IS NULL
        AND cr.human_checked = true
        AND cr.checked_by IS NOT NULL
    ) AS checklist_completed_items,
    (
      SELECT COUNT(*)::integer
      FROM cases c
      WHERE c.organization_id = o.id
        AND c.deleted_at IS NULL
        AND c.status IN ('ready_to_publish', 'published')
    ) AS ready_or_published_count,
    (
      SELECT COUNT(*)::integer
      FROM publications p
      JOIN cases c ON c.id = p.case_id
      WHERE p.organization_id = o.id AND c.deleted_at IS NULL
    ) AS published_count,
    (
      SELECT COALESCE(SUM(p.reach_count), 0)::bigint
      FROM publications p
      JOIN cases c ON c.id = p.case_id
      WHERE p.organization_id = o.id AND c.deleted_at IS NULL
    ) AS total_reach,
    (SELECT COUNT(*)::integer FROM surveys s WHERE s.organization_id = o.id) AS survey_count,
    (SELECT ROUND(AVG(s.rating)::numeric, 2) FROM surveys s WHERE s.organization_id = o.id) AS avg_rating,
    (SELECT ROUND(AVG(s.ease_score)::numeric, 2) FROM surveys s WHERE s.organization_id = o.id) AS avg_ease_score
  FROM organizations o
  WHERE current_app_role() = 'admin' OR o.id = current_app_org_id()
  ORDER BY o.is_coordinator ASC, o.name ASC;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'peacelens_app') THEN
    GRANT EXECUTE ON FUNCTION get_mel_org_summary() TO peacelens_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO peacelens_app;
  END IF;
END
$$;
