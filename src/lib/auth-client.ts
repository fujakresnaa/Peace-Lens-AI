"use client";

import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  // Gunakan origin browser saat runtime agar satu image Docker dari Git Registry
  // bisa dipakai lintas domain/staging/produksi tanpa build ulang NEXT_PUBLIC_*.
  baseURL:
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || "",
});
