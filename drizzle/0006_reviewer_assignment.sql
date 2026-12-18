-- Peace Lens AI - Migrasi 0006: Penugasan Reviewer pada Kasus (Stage Tinjauan & Terbit)

ALTER TABLE cases
  ADD COLUMN IF NOT EXISTS assigned_reviewer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_reviewer_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS assigned_reviewer_by TEXT REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS cases_assigned_reviewer_idx
  ON cases (organization_id, assigned_reviewer_id)
  WHERE deleted_at IS NULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'peacelens_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO peacelens_app;
  END IF;
END
$$;
