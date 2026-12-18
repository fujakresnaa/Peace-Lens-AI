import { StyleGuidePanel } from "@/components/style/style-guide-panel";
import { listChecklistTemplates } from "@/lib/checklist-service";
import { requireSession } from "@/lib/session";
import {
  getEffectiveStyleGuide,
  getStyleGuideSettings,
} from "@/lib/style-guide-service";
import { listSystemCoreRules } from "@/lib/system-rules-service";

export default async function StyleGuidePage() {
  const session = await requireSession(["admin", "editor", "reviewer"]);
  const ctx = {
    organizationId: session.organizationId,
    userId: session.userId,
    role: session.role,
  };

  const [settings, effective, checklists, coreRules] = await Promise.all([
    getStyleGuideSettings(ctx),
    getEffectiveStyleGuide(ctx),
    listChecklistTemplates(ctx),
    listSystemCoreRules(),
  ]);

  return (
    <StyleGuidePanel
      initialGlobal={settings.globalGuide}
      initialOrg={settings.orgGuide}
      initialEffective={effective}
      initialChecklists={checklists}
      initialCoreRules={coreRules}
      userRole={session.role}
      organizationName={session.organizationName}
    />
  );
}
