import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import * as schema from "@/db/schema";

function resolveTrustedOrigins(): string[] {
  const candidates = [
    process.env.BETTER_AUTH_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    ...(process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "").split(","),
  ];

  const origins = new Set<string>();
  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    try {
      origins.add(new URL(trimmed).origin);
    } catch {
      // Abaikan entri origin tidak valid agar build time tidak gagal
    }
  }
  return Array.from(origins);
}

const baseUrl = process.env.BETTER_AUTH_URL || "http://localhost:3000";
const useSecureCookies = baseUrl.startsWith("https://");

export const auth = betterAuth({
  baseURL: baseUrl,
  secret:
    process.env.BETTER_AUTH_SECRET ||
    "dev-only-secret-harus-diganti-min-32-karakter",
  trustedOrigins: resolveTrustedOrigins(),
  advanced: {
    useSecureCookies,
    // Wajib di belakang reverse proxy Traefik/Dokploy agar x-forwarded-host & x-forwarded-proto terbaca
    trustedProxyHeaders: true,
  },
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.users,
      session: schema.sessions,
      account: schema.accounts,
      verification: schema.verifications,
    },
  }),
  emailAndPassword: {
    enabled: true,
    // Akun dibuat oleh admin Bersinergi; registrasi publik dimatikan
    disableSignUp: true,
  },
  user: {
    additionalFields: {
      organizationId: {
        type: "string",
        required: true,
        input: false,
      },
      role: {
        type: "string",
        required: true,
        defaultValue: "editor",
        input: false,
      },
      isActive: {
        type: "boolean",
        required: false,
        defaultValue: true,
        input: false,
      },
    },
  },
  plugins: [nextCookies()],
});
