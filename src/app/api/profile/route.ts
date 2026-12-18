import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";
import { getOwnProfile, updateOwnProfile } from "@/lib/user-service";

const updateProfileSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  email: z.string().email().optional(),
  currentPassword: z.string().max(128).optional(),
  newPassword: z.string().max(128).optional(),
});

export async function GET() {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const profile = await getOwnProfile({
      organizationId: session.organizationId,
      userId: session.userId,
      role: session.role,
    });
    if (!profile) {
      return NextResponse.json(
        { error: "Profil pengguna tidak ditemukan." },
        { status: 404 },
      );
    }
    return NextResponse.json({ profile });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const body = updateProfileSchema.parse(await request.json());
    const result = await updateOwnProfile(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      body,
    );
    return NextResponse.json({
      profile: result.user,
      passwordUpdated: result.passwordUpdated,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
