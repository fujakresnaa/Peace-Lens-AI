import { asc, eq } from "drizzle-orm";
import { AdminUsersPanel } from "@/components/admin/admin-users-panel";
import { db } from "@/db";
import { organizations, users } from "@/db/schema";
import { requirePageSession } from "@/lib/session";

export default async function AdminUsersPage() {
  await requirePageSession(["admin"]);

  const orgList = await db
    .select({ id: organizations.id, name: organizations.name, slug: organizations.slug })
    .from(organizations)
    .orderBy(asc(organizations.name));

  const userList = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      isActive: users.isActive,
      organizationId: users.organizationId,
      organizationName: organizations.name,
    })
    .from(users)
    .innerJoin(organizations, eq(users.organizationId, organizations.id))
    .orderBy(asc(organizations.name), asc(users.name));

  return (
    <AdminUsersPanel
      initialOrganizations={orgList}
      initialUsers={userList}
    />
  );
}
