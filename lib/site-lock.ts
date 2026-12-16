/** Shared helpers for the optional site lock (APP_PASSWORD). */
export const LOCK_COOKIE = "homebuild_session";

/** Cookie value: a hash of the password, so the password itself never sits in the browser. */
export async function lockToken(password: string) {
  const data = new TextEncoder().encode(`homebuild-site-lock:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** The address the visitor actually used (behind the proxy, req.nextUrl is the internal one). */
export function publicOrigin(headers: Headers, fallback: string) {
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  if (!host) return fallback;
  const proto = headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? "https";
  return `${proto}://${host}`;
}
