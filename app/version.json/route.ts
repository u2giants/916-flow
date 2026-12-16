/** Which commit is running; used to prove a deploy landed. */
export function GET() {
  return Response.json(
    { git_sha: process.env.GIT_SHA ?? "dev", built_at: process.env.BUILT_AT ?? null },
    { headers: { "cache-control": "no-store" } },
  );
}
