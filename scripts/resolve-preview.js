import { appendFileSync } from "node:fs";

const { GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_API_URL, BRANCH_NAME, COMMIT_SHA, GITHUB_OUTPUT } = process.env;
const alias = (BRANCH_NAME || "").toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/^-+|-+$/g, "");
if (!/^[a-z][a-z0-9-]{0,51}$/.test(alias) || !/^[a-f0-9]{40}$/.test(COMMIT_SHA || "") || !GITHUB_TOKEN) {
  throw new Error("Nom de branche ou contexte GitHub incompatible avec un alias Preview");
}
const url = "https://" + alias + "-ecran-prim.helloscript.workers.dev";
console.log("Preview de branche : " + url);
const endpoint = GITHUB_API_URL + "/repos/" + GITHUB_REPOSITORY + "/commits/" + COMMIT_SHA + "/check-runs";
const deadline = Date.now() + 10 * 60 * 1000;
while (Date.now() < deadline) {
  const response = await fetch(endpoint, {
    headers: { Authorization: "Bearer " + GITHUB_TOKEN, Accept: "application/vnd.github+json" },
    redirect: "error", signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error("GitHub API HTTP " + response.status);
  const { check_runs } = await response.json();
  const build = check_runs.find(c => c.name === "Workers Builds: ecran-prim" && c.app?.slug === "cloudflare-workers-and-pages" && c.head_sha === COMMIT_SHA);
  if (build?.status === "completed") {
    if (build.conclusion !== "success") throw new Error("Build Cloudflare échoué : " + build.conclusion);
    console.log("Build Cloudflare réussi pour " + COMMIT_SHA);
    appendFileSync(GITHUB_OUTPUT, "url=" + url + "\n");
    process.exit(0);
  }
  console.log("Build Cloudflare : " + (build?.status || "non publié"));
  await new Promise(resolve => setTimeout(resolve, 10000));
}
throw new Error("Build Cloudflare non confirmé pour " + COMMIT_SHA);
