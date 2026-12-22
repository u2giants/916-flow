#!/usr/bin/env node
// Read and change project costs without the website. See docs/costs-api.md.
//   node scripts/costs.mjs show [vendor]
//   node scripts/costs.mjs change [--save] < changes.json
// Needs FLOW_PASSWORD (the site password). FLOW_URL defaults to the live site.
const base = new URL(process.env.FLOW_URL ?? "https://916flow.alberthazan.com");
const local = ["localhost", "127.0.0.1"].includes(base.hostname);
const [command, ...args] = process.argv.slice(2);

async function main() {
  if (base.protocol !== "https:" && !local) throw new Error("FLOW_URL must be https");
  if (!process.env.FLOW_PASSWORD && !local) throw new Error("FLOW_PASSWORD is not set");
  const url = new URL("/api/costs", base);
  const headers = { authorization: `Basic ${Buffer.from(`916flow:${process.env.FLOW_PASSWORD ?? ""}`).toString("base64")}` };
  const project = process.env.FLOW_PROJECT;
  let init = { headers };
  if (command === "show" && args.length <= 1) {
    if (project) url.searchParams.set("project", project);
    if (args[0]) url.searchParams.set("vendor", args[0]);
  } else if (command === "change" && args.every((a) => a === "--save")) {
    let text = "";
    for await (const chunk of process.stdin.setEncoding("utf8")) text += chunk;
    const changes = JSON.parse(text);
    if (!Array.isArray(changes)) throw new Error("Input must be a JSON list of changes");
    init = {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ project, changes, save: args.includes("--save") }),
    };
  } else throw new Error("Use: costs.mjs show [vendor]  |  costs.mjs change [--save] < changes.json");

  const res = await fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(30_000) });
  const reply = await res.text();
  if (!res.ok) throw new Error(`${res.status}: ${reply}`);
  console.log(JSON.stringify(JSON.parse(reply), null, 2));
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
