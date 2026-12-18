import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { AdminUsersPanel } from "@/components/admin/admin-users-panel";
import { db } from "@/db";
import { organizations, users } from "@/db/schema";
import { getCurrentSession } from "@/lib/session";

export default async function AdminUsersPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.role !== "admin") redirect("/");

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
