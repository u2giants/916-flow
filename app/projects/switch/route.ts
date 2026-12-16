import { NextResponse } from "next/server";
import { PROJECT_COOKIE } from "@/lib/project";

export async function POST(req: Request) {
  const form = await req.formData();
  const id = String(form.get("projectId") ?? "");
  const back = req.headers.get("referer") ?? "/dashboard";
  const res = NextResponse.redirect(new URL(back, req.url), 303);
  if (id) res.cookies.set(PROJECT_COOKIE, id, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  return res;
}
