import "dotenv/config";
import { describe, expect, it } from "vitest";
import { POST as authPost } from "@/app/api/auth/[...all]/route";
import { auth } from "@/lib/auth";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("Better Auth 3 Peran & Penonaktifan Registrasi Publik", () => {
  it("menolak registrasi publik pada /api/auth/sign-up/email", async () => {
    const req = new Request("http://localhost:3000/api/auth/sign-up/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Pendaftar Liar",
        email: "liar@contoh.id",
        password: "Password12345!",
      }),
    });

    const res = await authPost(req);
    expect(res.status).toBe(403);
  });

  it("mengizinkan login untuk 3 peran (admin, editor, reviewer) dan menolak kata sandi salah", async () => {
    const adminPassword =
      process.env.SEED_ADMIN_PASSWORD || "GantiPasswordAdmin2026!";
    const staffPassword =
      process.env.SEED_DEFAULT_USER_PASSWORD || "GantiPasswordStaf2026!";

    const accountsToVerify = [
      {
        email: process.env.SEED_ADMIN_EMAIL || "admin@bersinergi.or.id",
        password: adminPassword,
        expectedRole: "admin",
      },
      {
        email: "editor@pelitacirebon.or.id",
        password: staffPassword,
        expectedRole: "editor",
      },
      {
        email: "reviewer@pelitacirebon.or.id",
        password: staffPassword,
        expectedRole: "reviewer",
      },
    ];

    for (const acc of accountsToVerify) {
      const signInRes = await authPost(
        new Request("http://localhost:3000/api/auth/sign-in/email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: acc.email,
            password: acc.password,
          }),
        }),
      );

      expect(signInRes.status).toBe(200);
      const setCookie = signInRes.headers.get("set-cookie");
      expect(setCookie).toBeTruthy();

      const session = await auth.api.getSession({
        headers: new Headers({ cookie: setCookie! }),
      });

      expect(session?.user?.email).toBe(acc.email);
      expect((session?.user as { role?: string })?.role).toBe(acc.expectedRole);
      expect((session?.user as { organizationId?: string })?.organizationId).toBeTruthy();
    }

    const badLogin = await authPost(
      new Request("http://localhost:3000/api/auth/sign-in/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "editor@pelitacirebon.or.id",
          password: "SalahPassword999",
        }),
      }),
    );
    expect(badLogin.status).toBeGreaterThanOrEqual(400);
  });
});
