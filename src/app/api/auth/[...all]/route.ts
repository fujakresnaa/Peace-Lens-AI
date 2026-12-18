import { NextResponse } from "next/server";
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

const handler = toNextJsHandler(auth);

function isPublicSignUpRequest(request: Request): boolean {
  const pathname = new URL(request.url).pathname;
  return pathname.includes("/sign-up");
}

export async function GET(request: Request) {
  if (isPublicSignUpRequest(request)) {
    return NextResponse.json(
      { error: "Registrasi publik dinonaktifkan. Akun dibuat oleh admin Bersinergi." },
      { status: 403 },
    );
  }
  return handler.GET(request);
}

export async function POST(request: Request) {
  if (isPublicSignUpRequest(request)) {
    return NextResponse.json(
      { error: "Registrasi publik dinonaktifkan. Akun dibuat oleh admin Bersinergi." },
      { status: 403 },
    );
  }
  return handler.POST(request);
}
