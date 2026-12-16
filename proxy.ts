import { NextResponse, type NextRequest } from "next/server";
import { LOCK_COOKIE, lockToken, publicOrigin, timingSafeEqual } from "@/lib/site-lock";

/**
 * Optional site lock. When APP_PASSWORD is set, browsers are sent to the
 * /login form (which password managers can fill); scripts may still send
 * the password as Basic auth. Unset = open, for local use.
 */
export async function proxy(req: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password) return NextResponse.next();

  const cookie = req.cookies.get(LOCK_COOKIE)?.value;
  if (cookie && timingSafeEqual(cookie, await lockToken(password))) return NextResponse.next();

  const header = req.headers.get("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    try {
      const decoded = atob(header.slice(6));
      if (timingSafeEqual(decoded.slice(decoded.indexOf(":") + 1), password)) return NextResponse.next();
    } catch {
      // fall through
    }
  }

  const accepts = req.headers.get("accept") ?? "";
  if (req.method === "GET" && accepts.includes("text/html")) {
    const login = new URL("/login", publicOrigin(req.headers, req.nextUrl.origin));
    login.searchParams.set("next", req.nextUrl.pathname + req.nextUrl.search);
    return NextResponse.redirect(login);
  }
  return new NextResponse("Sign-in required", { status: 401 });
}

export const config = { matcher: "/((?!_next/static|_next/image|favicon.ico|version.json|login).*)" };
