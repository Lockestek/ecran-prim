import { appendFileSync } from "node:fs";

const { GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_API_URL, PR_NUMBER, COMMIT_SHA, GITHUB_OUTPUT } = process.env;
if (!GITHUB_TOKEN || !/^\d+$/.test(PR_NUMBER || "") || !/^[a-f0-9]{40}$/.test(COMMIT_SHA || "")) {
  throw new Error("Contexte Preview GitHub incomplet");
}
const root = GITHUB_API_URL + "/repos/" + GITHUB_REPOSITORY;
async function get(path) {
  const response = await fetch(root + path, {
    headers: { Authorization: "Bearer " + GITHUB_TOKEN, Accept: "application/vnd.github+json" },
    redirect: "error", signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error("GitHub API HTTP " + response.status);
  return response.json();
}
const deadline = Date.now() + 10 * 60 * 1000;
while (Date.now() < deadline) {
  const { check_runs } = await get("/commits/" + COMMIT_SHA + "/check-runs?check_name=" + encodeURIComponent("Workers Builds: ecran-prim"));
  const build = check_runs.find(c => c.app?.slug === "cloudflare-workers-and-pages" && c.head_sha === COMMIT_SHA);
  if (build?.status === "completed" && build.conclusion !== "success") {
    throw new Error("Build Cloudflare échoué : " + build.conclusion);
  }
  if (build?.conclusion === "success") {
    for (let page = 1; ; page++) {
      const comments = await get("/issues/" + PR_NUMBER + "/comments?per_page=100&page=" + page);
      for (const comment of comments) {
        if (comment.user?.login !== "cloudflare-workers-and-pages[bot]" || comment.user?.id !== 73139402) continue;
        const encoded = comment.body?.match(/\[cloudflare-bot-data\]: #([A-Za-z0-9+/=]+)/)?.[1];
        if (!encoded) continue;
        let metadata;
        try { metadata = JSON.parse(Buffer.from(encoded, "base64").toString("utf8")); } catch { continue; }
        if (metadata.worker_name !== "ecran-prim") continue;
        const row = metadata.rows?.find(r => r.commit_hash === COMMIT_SHA && r.status === "Deployed");
        const url = row?.deployment_urls?.find(u => /^https:\/\/[a-f0-9]{8}-ecran-prim\.helloscript\.workers\.dev\/?$/.test(u));
        if (url) {
          console.log("Preview du commit " + COMMIT_SHA + " : " + url);
          appendFileSync(GITHUB_OUTPUT, "url=" + url + "\n");
          process.exit(0);
        }
      }
      if (comments.length < 100) break;
    }
  }
  console.log("Attente du Preview Cloudflare pour " + COMMIT_SHA);
  await new Promise(resolve => setTimeout(resolve, 10000));
}
throw new Error("Aucun Preview immuable confirmé pour le commit " + COMMIT_SHA);
