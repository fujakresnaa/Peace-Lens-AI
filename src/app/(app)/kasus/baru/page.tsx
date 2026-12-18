import { redirect } from "next/navigation";
import { requireSession } from "@/lib/session";

export default async function NewCaseRedirectPage() {
  await requireSession(["admin", "editor", "reviewer"]);
  redirect("/?new=1");
}
