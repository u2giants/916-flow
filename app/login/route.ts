import { NextResponse, type NextRequest } from "next/server";
import { LOCK_COOKIE, lockToken, publicOrigin, timingSafeEqual } from "@/lib/site-lock";

/**
 * Sign-in page for the site lock. A real HTML form (user name + password
 * fields with autocomplete hints) so password managers such as 1Password
 * can save and fill it, unlike the browser's built-in sign-in box.
 */
function page(next: string, error: boolean) {
  const safeNext = next.replace(/[&<>"']/g, "");
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sign in · HomeBuild</title>
<style>
body{font-family:system-ui,sans-serif;background:#f4f4f2;display:grid;place-items:center;min-height:100vh;margin:0;color:#222}
form{background:#fff;padding:2rem;border-radius:10px;box-shadow:0 2px 12px rgba(0,0,0,.08);width:min(320px,90vw);display:grid;gap:.75rem}
h1{font-size:1.25rem;margin:0 0 .5rem}label{font-size:.85rem;display:grid;gap:.25rem}
input{font:inherit;padding:.55rem .6rem;border:1px solid #ccc;border-radius:6px}
button{font:inherit;padding:.6rem;border:0;border-radius:6px;background:#222;color:#fff;cursor:pointer}
.err{color:#b00020;font-size:.85rem;margin:0}
</style></head><body>
<form method="post" action="/login" autocomplete="on">
<h1>HomeBuild</h1>
${error ? '<p class="err" role="alert">Wrong password. Try again.</p>' : ""}
<input type="hidden" name="next" value="${safeNext}">
<label>User name<input type="text" name="username" id="username" autocomplete="username" value="homebuild"></label>
<label>Password<input type="password" name="password" id="password" autocomplete="current-password" required autofocus></label>
<button type="submit">Sign in</button>
</form></body></html>`;
}

function safePath(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

export function GET(req: NextRequest) {
  const url = req.nextUrl;
  return new NextResponse(page(safePath(url.searchParams.get("next")), url.searchParams.has("error")), {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const next = safePath(String(form.get("next") ?? "/"));
  const given = String(form.get("password") ?? "");
  const password = process.env.APP_PASSWORD;
  const origin = publicOrigin(req.headers, req.nextUrl.origin);
  if (!password || !timingSafeEqual(given, password)) {
    return NextResponse.redirect(new URL(`/login?error=1&next=${encodeURIComponent(next)}`, origin), 303);
  }
  const res = NextResponse.redirect(new URL(next, origin), 303);
  res.cookies.set(LOCK_COOKIE, await lockToken(password), {
    httpOnly: true,
    secure: origin.startsWith("https:"),
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 90,
  });
  return res;
}
