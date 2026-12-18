import { listAnalysisParameters } from "@/lib/analysis-params-service";
import { listCasesForOrg } from "@/lib/case-service";
import { canViewDeletedCases } from "@/lib/permissions";
import { requirePageSession } from "@/lib/session";
import { CasesInbox } from "@/components/cases/cases-inbox";

function mapInboxItem(item: Awaited<ReturnType<typeof listCasesForOrg>>[number]) {
  return {
    id: item.id,
    title: item.title,
    redactedText: item.redactedText,
    sourcePlatform: item.sourcePlatform,
    status: item.status,
    riskLevel: item.riskLevel,
    nveIndication: item.nveIndication,
    checklistDone: item.checklistDone,
    checklistTotal: item.checklistTotal,
    createdBy: item.createdBy,
    createdByName: item.createdByName,
    createdAt: item.createdAt,
    updatedBy: item.updatedBy,
    updatedByName: item.updatedByName,
    updatedAt: item.updatedAt,
    assignedReviewerId: item.assignedReviewerId,
    assignedReviewerName: item.assignedReviewerName,
    deletedAt: item.deletedAt,
    deletedByName: item.deletedByName,
    canDelete: item.canDelete,
    canRestore: item.canRestore,
  };
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const session = await requirePageSession(["admin", "editor", "reviewer"]);
  const resolvedSearchParams = await searchParams;
  const ctx = {
    organizationId: session.organizationId,
    userId: session.userId,
    role: session.role,
  };
  const showDeletedTab = canViewDeletedCases(session.role);

  const [items, deletedItems, analysisParameters] = await Promise.all([
    listCasesForOrg(ctx),
    showDeletedTab ? listCasesForOrg(ctx, { onlyDeleted: true }) : Promise.resolve([]),
    listAnalysisParameters({ activeOnly: true }),
  ]);

  return (
    <CasesInbox
      items={items.map(mapInboxItem)}
      deletedItems={deletedItems.map(mapInboxItem)}
      analysisParameters={analysisParameters}
      organizationName={session.organizationName}
      userRole={session.role}
      openNewOnLoad={resolvedSearchParams.new === "1"}
    />
  );
}
