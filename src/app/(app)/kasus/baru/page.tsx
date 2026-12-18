import { redirect } from "next/navigation";
import { requirePageSession } from "@/lib/session";

export default async function NewCaseRedirectPage() {
  await requirePageSession(["admin", "editor", "reviewer"]);
  redirect("/?new=1");
}
