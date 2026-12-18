import { MelDashboardPanel } from "@/components/mel/mel-dashboard-panel";
import { getMelDashboardData } from "@/lib/mel-service";
import { requirePageSession } from "@/lib/session";

export default async function MelPage() {
  const session = await requirePageSession(["admin", "editor", "reviewer"]);
  const data = await getMelDashboardData({
    organizationId: session.organizationId,
    userId: session.userId,
    role: session.role,
  });

  return <MelDashboardPanel initialData={data} userRole={session.role} />;
}
