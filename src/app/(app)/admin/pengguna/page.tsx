import { AdminUsersPanel } from "@/components/admin/admin-users-panel";
import { requirePageSession } from "@/lib/session";
import { listManagedUsers } from "@/lib/user-service";

export default async function AdminUsersPage() {
  const session = await requirePageSession(["admin"]);
  const { organizations, users } = await listManagedUsers({
    organizationId: session.organizationId,
    userId: session.userId,
    role: session.role,
  });

  return (
    <AdminUsersPanel
      initialOrganizations={organizations}
      initialUsers={users}
      currentUserId={session.userId}
    />
  );
}
