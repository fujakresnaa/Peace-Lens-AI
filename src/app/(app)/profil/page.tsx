import { redirect } from "next/navigation";
import { ProfilePanel } from "@/components/profile/profile-panel";
import { requirePageSession } from "@/lib/session";
import { getOwnProfile } from "@/lib/user-service";

export default async function ProfilePage() {
  const session = await requirePageSession(["admin", "editor", "reviewer"]);
  const profile = await getOwnProfile({
    organizationId: session.organizationId,
    userId: session.userId,
    role: session.role,
  });

  if (!profile) {
    redirect("/");
  }

  return <ProfilePanel initialProfile={profile} />;
}
