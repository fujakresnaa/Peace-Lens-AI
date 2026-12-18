import { ContextLibraryPanel } from "@/components/context/context-library-panel";
import { listContextDocuments } from "@/lib/context-service";
import { requirePageSession } from "@/lib/session";

export default async function ContextLibraryPage() {
  const session = await requirePageSession(["admin", "editor", "reviewer"]);
  const ctx = {
    organizationId: session.organizationId,
    userId: session.userId,
    role: session.role,
  };
  const [documents, deletedDocuments] = await Promise.all([
    listContextDocuments(ctx),
    listContextDocuments(ctx, { onlyDeleted: true }),
  ]);

  return (
    <ContextLibraryPanel
      initialDocuments={documents}
      initialDeletedDocuments={deletedDocuments}
      userRole={session.role}
      userName={session.name}
      userOrganizationId={session.organizationId}
    />
  );
}
