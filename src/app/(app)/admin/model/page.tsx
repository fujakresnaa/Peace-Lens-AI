import { AdminModelsPanel } from "@/components/admin/admin-models-panel";
import { getAdminModelOverview } from "@/lib/model-routing";
import { requirePageSession } from "@/lib/session";

export default async function AdminModelsPage() {
  const session = await requirePageSession(["admin"]);

  const overview = await getAdminModelOverview({
    organizationId: session.organizationId,
    userId: session.userId,
    role: session.role,
  });

  return <AdminModelsPanel initialData={overview} />;
}
