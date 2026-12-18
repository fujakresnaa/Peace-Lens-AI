import { redirect } from "next/navigation";
import { AdminModelsPanel } from "@/components/admin/admin-models-panel";
import { getAdminModelOverview } from "@/lib/model-routing";
import { getCurrentSession } from "@/lib/session";

export default async function AdminModelsPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.role !== "admin") redirect("/");

  const overview = await getAdminModelOverview({
    organizationId: session.organizationId,
    userId: session.userId,
    role: session.role,
  });

  return <AdminModelsPanel initialData={overview} />;
}
