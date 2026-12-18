import { StyleGuidePanel } from "@/components/style/style-guide-panel";
import { listAiStandardsAuditLogs } from "@/lib/ai-standards-audit";
import { listAnalysisParameters } from "@/lib/analysis-params-service";
import { listChecklistTemplates } from "@/lib/checklist-service";
import { requirePageSession } from "@/lib/session";
import {
  getEffectiveStyleGuide,
  getStyleGuideSettings,
} from "@/lib/style-guide-service";
import { listSystemCoreRules } from "@/lib/system-rules-service";

export default async function StyleGuidePage() {
  const session = await requirePageSession(["admin", "editor", "reviewer"]);
  const ctx = {
    organizationId: session.organizationId,
    userId: session.userId,
    role: session.role,
  };

  const [
    settings,
    effective,
    checklists,
    coreRules,
    analysisParameters,
    auditLogs,
  ] = await Promise.all([
    getStyleGuideSettings(ctx),
    getEffectiveStyleGuide(ctx),
    listChecklistTemplates(ctx),
    listSystemCoreRules(),
    listAnalysisParameters(),
    listAiStandardsAuditLogs(ctx, 120),
  ]);

  return (
    <StyleGuidePanel
      initialGlobal={settings.globalGuide}
      initialOrg={settings.orgGuide}
      initialEffective={effective}
      initialChecklists={checklists}
      initialCoreRules={coreRules}
      initialAnalysisParameters={analysisParameters}
      initialAuditLogs={auditLogs}
      userRole={session.role}
      organizationName={session.organizationName}
    />
  );
}
