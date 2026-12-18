-- Peace Lens AI - Fungsi Agregat MEL (Tanpa Membuka Data Mentah Lintas LSM)
-- Hanya mengembalikan angka rekap per LSM; isi kasus/draf tetap terisolasi RLS.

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
    (SELECT COUNT(*)::integer FROM cases c WHERE c.organization_id = o.id) AS case_count,
    (SELECT COUNT(*)::integer FROM drafts d WHERE d.organization_id = o.id) AS draft_count,
    (SELECT COUNT(*)::integer FROM checklist_results cr WHERE cr.organization_id = o.id AND cr.human_checked = true AND cr.checked_by IS NOT NULL) AS checklist_completed_items,
    (SELECT COUNT(*)::integer FROM cases c WHERE c.organization_id = o.id AND c.status IN ('ready_to_publish', 'published')) AS ready_or_published_count,
    (SELECT COUNT(*)::integer FROM publications p WHERE p.organization_id = o.id) AS published_count,
    (SELECT COALESCE(SUM(p.reach_count), 0)::bigint FROM publications p WHERE p.organization_id = o.id) AS total_reach,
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
  END IF;
END
$$;
