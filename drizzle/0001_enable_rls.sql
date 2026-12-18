-- Peace Lens AI - Row Level Security (RLS) & Guardrails Wajib
-- Aplikasi terhubung menggunakan role non-owner (peacelens_app).

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'peacelens_app') THEN
    GRANT USAGE ON SCHEMA public TO peacelens_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO peacelens_app;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO peacelens_app;
  END IF;
END
$$;

-- Helper aman membaca session setting transaksi (SET LOCAL)
CREATE OR REPLACE FUNCTION current_app_org_id() RETURNS UUID AS $$
  SELECT NULLIF(current_setting('app.current_org_id', true), '')::uuid;
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION current_app_role() RETURNS TEXT AS $$
  SELECT COALESCE(current_setting('app.current_user_role', true), '');
$$ LANGUAGE SQL STABLE;

-- Tabel tenant yang wajib terisolasi ketat per LSM
ALTER TABLE cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE cases FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS cases_org_isolation ON cases;
CREATE POLICY cases_org_isolation ON cases
  USING (organization_id = current_app_org_id())
  WITH CHECK (organization_id = current_app_org_id());

ALTER TABLE analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE analyses FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS analyses_org_isolation ON analyses;
CREATE POLICY analyses_org_isolation ON analyses
  USING (organization_id = current_app_org_id())
  WITH CHECK (organization_id = current_app_org_id());

ALTER TABLE drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE drafts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS drafts_org_isolation ON drafts;
CREATE POLICY drafts_org_isolation ON drafts
  USING (organization_id = current_app_org_id())
  WITH CHECK (organization_id = current_app_org_id());

ALTER TABLE draft_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE draft_versions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS draft_versions_org_isolation ON draft_versions;
CREATE POLICY draft_versions_org_isolation ON draft_versions
  USING (organization_id = current_app_org_id())
  WITH CHECK (organization_id = current_app_org_id());

ALTER TABLE checklist_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE checklist_results FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS checklist_results_org_isolation ON checklist_results;
CREATE POLICY checklist_results_org_isolation ON checklist_results
  USING (organization_id = current_app_org_id())
  WITH CHECK (organization_id = current_app_org_id());

ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS reviews_org_isolation ON reviews;
CREATE POLICY reviews_org_isolation ON reviews
  USING (organization_id = current_app_org_id())
  WITH CHECK (organization_id = current_app_org_id());

ALTER TABLE publications ENABLE ROW LEVEL SECURITY;
ALTER TABLE publications FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS publications_org_isolation ON publications;
CREATE POLICY publications_org_isolation ON publications
  USING (organization_id = current_app_org_id())
  WITH CHECK (organization_id = current_app_org_id());

ALTER TABLE context_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE context_documents FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS context_docs_select_policy ON context_documents;
CREATE POLICY context_docs_select_policy ON context_documents
  FOR SELECT
  USING (organization_id = current_app_org_id() OR status = 'validated');
DROP POLICY IF EXISTS context_docs_write_policy ON context_documents;
CREATE POLICY context_docs_write_policy ON context_documents
  FOR ALL
  USING (organization_id = current_app_org_id())
  WITH CHECK (organization_id = current_app_org_id());

ALTER TABLE surveys ENABLE ROW LEVEL SECURITY;
ALTER TABLE surveys FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS surveys_select_policy ON surveys;
CREATE POLICY surveys_select_policy ON surveys
  FOR SELECT
  USING (organization_id = current_app_org_id() OR current_app_role() = 'admin');
DROP POLICY IF EXISTS surveys_insert_policy ON surveys;
CREATE POLICY surveys_insert_policy ON surveys
  FOR INSERT
  WITH CHECK (organization_id = current_app_org_id());

ALTER TABLE model_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE model_usage_logs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS model_usage_select_policy ON model_usage_logs;
CREATE POLICY model_usage_select_policy ON model_usage_logs
  FOR SELECT
  USING (organization_id = current_app_org_id() OR current_app_role() = 'admin');
DROP POLICY IF EXISTS model_usage_insert_policy ON model_usage_logs;
CREATE POLICY model_usage_insert_policy ON model_usage_logs
  FOR INSERT
  WITH CHECK (organization_id = current_app_org_id());

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS audit_logs_select_policy ON audit_logs;
CREATE POLICY audit_logs_select_policy ON audit_logs
  FOR SELECT
  USING (organization_id = current_app_org_id() OR current_app_role() = 'admin');
DROP POLICY IF EXISTS audit_logs_insert_policy ON audit_logs;
CREATE POLICY audit_logs_insert_policy ON audit_logs
  FOR INSERT
  WITH CHECK (organization_id = current_app_org_id());

-- Prinsip Wajib #3 (Database-level Guardrail):
-- Draf tidak bisa ditandai "Siap Terbit" atau "Terbit" sebelum seluruh checklist wajib dicentang manusia.
CREATE OR REPLACE FUNCTION enforce_checklist_before_ready()
RETURNS TRIGGER AS $$
DECLARE
  required_count INTEGER;
  checked_count INTEGER;
BEGIN
  IF NEW.status IN ('ready_to_publish', 'published') THEN
    IF NEW.selected_draft_version_id IS NULL THEN
      RAISE EXCEPTION 'CHECKLIST_INCOMPLETE: Versi draf terpilih belum ditentukan sebelum Siap Terbit';
    END IF;

    SELECT COUNT(*) INTO required_count
    FROM checklist_templates
    WHERE is_active = true AND is_required = true;

    SELECT COUNT(*) INTO checked_count
    FROM checklist_results cr
    JOIN checklist_templates ct ON ct.id = cr.template_id
    WHERE cr.draft_version_id = NEW.selected_draft_version_id
      AND ct.is_active = true
      AND ct.is_required = true
      AND cr.human_checked = true
      AND cr.checked_by IS NOT NULL;

    IF required_count = 0 OR checked_count < required_count THEN
      RAISE EXCEPTION 'CHECKLIST_INCOMPLETE: Semua butir checklist wajib (% / %) harus dicentang manusia sebelum Siap Terbit', checked_count, required_count;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_enforce_checklist_before_ready ON cases;
CREATE TRIGGER trg_enforce_checklist_before_ready
  BEFORE INSERT OR UPDATE OF status, selected_draft_version_id ON cases
  FOR EACH ROW
  EXECUTE FUNCTION enforce_checklist_before_ready();
