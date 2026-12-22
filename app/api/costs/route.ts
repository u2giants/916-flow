import { revalidatePath } from "next/cache";
import { CostsError, changeCosts, readCosts } from "@/lib/costs-api";

// Protected by the site lock in proxy.ts, like every page. See docs/costs-api.md.
const headers = { "cache-control": "no-store" };
const refuse = (error: string, status: number) => Response.json({ error }, { status, headers });

async function answer(work: () => Promise<unknown>) {
  try {
    return Response.json(await work(), { headers });
  } catch (e) {
    if (e instanceof CostsError) return refuse(e.message, 400);
    console.error("costs api", e);
    return refuse("Something went wrong on the server.", 500);
  }
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  return answer(() => readCosts(q.get("project") ?? undefined, q.get("vendor") ?? undefined));
}

export async function POST(req: Request) {
  // Requiring JSON also stops other websites from posting here with the owner's cookie.
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return refuse("Send JSON", 415);
  const body = await req.json().catch(() => undefined);
  return answer(async () => {
    const result = await changeCosts(body);
    if (result.saved) revalidatePath("/", "layout");
    return result;
  });
}
