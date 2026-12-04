// Génération et contrôle du même alias Cloudflare pour le résolveur et les tests.
const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
export function previewSettings(subdomain, workerName = "ecran-prim") {
  if (!label.test(subdomain || "") || !label.test(workerName)) {
    throw new Error("CF_PREVIEW_SUBDOMAIN ou CF_WORKER_NAME invalide (label DNS attendu)");
  }
  return { subdomain, workerName };
}

export function previewUrl(branch, subdomain, workerName = "ecran-prim") {
  previewSettings(subdomain, workerName);
  const alias = (branch || "").toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/^-+|-+$/g, "");
  const hostLabel = alias + "-" + workerName;
  if (!alias || !label.test(hostLabel)) throw new Error("Nom de branche incompatible avec un alias Preview");
  return "https://" + hostLabel + "." + subdomain + ".workers.dev";
}

export function validPreviewUrl(value, subdomain, workerName = "ecran-prim") {
  previewSettings(subdomain, workerName);
  try {
    const url = new URL(value);
    const parts = url.hostname.split(".");
    const suffix = "-" + workerName;
    return url.protocol === "https:" && !url.username && !url.password && !url.port &&
      url.pathname === "/" && !url.search && !url.hash &&
      parts.length === 4 && parts[1] === subdomain && parts[2] === "workers" && parts[3] === "dev" &&
      label.test(parts[0]) && parts[0].endsWith(suffix) &&
      label.test(parts[0].slice(0, -suffix.length));
  } catch {
    return false;
  }
}
