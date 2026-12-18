import { notFound } from "next/navigation";
import { CaseWorkspace } from "@/components/cases/case-workspace";
import { getCaseWorkspace } from "@/lib/case-service";
import { requirePageSession } from "@/lib/session";

export default async function CaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requirePageSession(["admin", "editor", "reviewer"]);
  const { id } = await params;

  const workspace = await getCaseWorkspace(
    {
      organizationId: session.organizationId,
      userId: session.userId,
      role: session.role,
    },
    id,
  );

  if (!workspace) {
    notFound();
  }

  return <CaseWorkspace initialData={workspace} userRole={session.role} />;
}
