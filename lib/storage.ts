import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

/** Where uploaded files live on this machine when no cloud storage is configured. */
export const LOCAL_UPLOAD_ROOT = path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.UPLOAD_DIR ?? ".data/uploads");

/**
 * Saves an uploaded file and returns the URL to show or download it.
 * Hosted (BLOB_READ_WRITE_TOKEN set): Vercel Blob storage.
 * Local: .data/uploads/<projectId>/..., served by app/uploads/[...path].
 */
export async function putFile(projectId: string, file: File, opts: { subdir?: string; name?: string } = {}): Promise<string> {
  const safe = (opts.name ?? file.name).replace(/[^A-Za-z0-9._-]+/g, "_").slice(-120) || "file";
  const rel = [projectId, opts.subdir, `${randomUUID()}-${safe}`].filter(Boolean).join("/");
  const bytes = Buffer.from(await file.arrayBuffer());
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const { put } = await import("@vercel/blob");
    const blob = await put(`uploads/${rel}`, bytes, { access: "public", contentType: file.type || undefined });
    return blob.url;
  }
  const dest = path.join(LOCAL_UPLOAD_ROOT, ...rel.split("/"));
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, bytes);
  return `/uploads/${rel}`;
}
