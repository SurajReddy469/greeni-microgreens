import { NextResponse } from "next/server";
import { supa } from "@/lib/auth";
import { env } from "@/lib/env";
export async function GET(req: Request) {
  const u = new URL(req.url);
  const code = u.searchParams.get("code");
  const client = await supa();
  if (code && !(await client.auth.exchangeCodeForSession(code)).error)
    return NextResponse.redirect(
      new URL(
        u.searchParams.get("flow") === "recovery"
          ? "/reset-password"
          : "/account",
        env.NEXT_PUBLIC_SITE_URL,
      ),
    );
  return NextResponse.redirect(
    new URL("/login?expired=1", env.NEXT_PUBLIC_SITE_URL),
  );
}
