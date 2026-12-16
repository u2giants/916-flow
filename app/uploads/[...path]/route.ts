import { readFile } from "node:fs/promises";
import path from "node:path";
import { LOCAL_UPLOAD_ROOT } from "@/lib/storage";

const TYPES: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
  pdf: "application/pdf", glb: "model/gltf-binary", gltf: "model/gltf+json", txt: "text/plain", csv: "text/csv",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

/** Serves files saved locally by lib/storage.ts. */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const parts = (await params).path;
  const file = path.resolve(LOCAL_UPLOAD_ROOT, ...parts);
  if (!file.startsWith(path.resolve(LOCAL_UPLOAD_ROOT) + path.sep)) return new Response("Not found", { status: 404 });
  try {
    const bytes = await readFile(file);
    const ext = (file.split(".").pop() ?? "").toLowerCase();
    const type = TYPES[ext] ?? "application/octet-stream";
    return new Response(new Uint8Array(bytes), {
      headers: {
        "content-type": type,
        "content-disposition": type.startsWith("image/") || type === "application/pdf" ? "inline" : "attachment",
        "x-content-type-options": "nosniff",
        "cache-control": "private, max-age=3600",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
