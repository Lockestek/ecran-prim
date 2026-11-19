import { GROUPS } from "../../shared/services.js";
import { normalizeRef, parsePassages } from "../../shared/siri.js";

const PRIM = "https://prim.iledefrance-mobilites.fr/marketplace";
const allowed = new Set(GROUPS.map(g => g.id));
const json = (payload, status = 200, ttl = 0) => new Response(JSON.stringify(payload), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": ttl ? `public, max-age=${ttl}` : "no-store",
    "X-Content-Type-Options": "nosniff"
  }
});
const problem = (error, status = 400) => json({ error }, status);

async function primFetch(url, env) {
  if (!env.PRIM_API_KEY) throw Object.assign(new Error("PRIM_API_KEY_ABSENTE"), { status: 503 });
  const response = await fetch(url, {
    headers: { apikey: env.PRIM_API_KEY, accept: "application/json" },
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) {
    const err = new Error(`PRIM_HTTP_${response.status}`);
    err.status = response.status === 429 ? 429 : 502;
    throw err;
  }
  return response.json();
}

function candidatesFromNavitia(data) {
  const candidates = [];
  for (const item of data.places || []) {
    const point = item.stop_point || (item.embedded_type === "stop_point" ? item[item.embedded_type] : null);
    if (!point) continue;
    const id = point.id || item.id || "";
    const m = String(id).match(/(?:^|:)IDFM:([0-9]+)$/i);
    if (!m) continue;
    const ref = normalizeRef(`IDFM:${m[1]}`);
    const name = point.name || item.name || "Arrêt sans nom";
    const municipality = point.administrative_regions?.[0]?.name || "";
    if (ref && !candidates.some(c => c.ref === ref)) {
      candidates.push({ ref, name, municipality, navitiaId: id });
    }
  }
  return candidates.slice(0, 40);
}

async function cached(request, ctx, ttl, producer) {
  const cache = caches.default;
  const stored = await cache.match(request);
  if (stored) return stored;
  const response = await producer();
  if (response.ok && ttl > 0) ctx.waitUntil(cache.put(request, response.clone()));
  return response;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) {
      return env.ASSETS ? env.ASSETS.fetch(request) : problem("ASSETS_NON_CONFIGURES", 503);
    }
    try {
      if (url.pathname === "/api/config") {
        return json({ groups: GROUPS, refreshSeconds: 180, keyConfigured: !!env.PRIM_API_KEY });
      }
      if (url.pathname === "/api/discover") {
        const group = GROUPS.find(g => g.id === url.searchParams.get("group"));
        if (!group) return problem("GROUPE_INCONNU", 404);
        return await cached(request, ctx, 3600, async () => {
          const api = new URL(PRIM + "/v2/navitia/places");
          api.searchParams.set("q", group.search);
          api.searchParams.set("count", "50");
          api.searchParams.append("type[]", "stop_point");
          const data = await primFetch(api.toString(), env);
          return json({ candidates: candidatesFromNavitia(data),
            note: "Candidats Navitia non certifiés comme quais PRIM : contrôler ligne et sens." }, 200, 3600);
        });
      }
      if (url.pathname === "/api/passages") {
        const groupId = url.searchParams.get("group");
        if (!allowed.has(groupId)) return problem("GROUPE_INCONNU", 404);
        const ref = normalizeRef(url.searchParams.get("ref"));
        if (!ref) return problem("REFERENCE_ARRET_INVALIDE", 400);
        const group = GROUPS.find(g => g.id === groupId);
        return await cached(request, ctx, 120, async () => {
          const api = new URL(PRIM + "/stop-monitoring");
          api.searchParams.set("MonitoringRef", ref);
          const payload = await primFetch(api.toString(), env);
          return json({ group: group.id, ref, fetchedAt: new Date().toISOString(),
            passages: parsePassages(payload, group) }, 200, 120);
        });
      }
      return problem("ROUTE_INCONNUE", 404);
    } catch (err) {
      return problem(err.message || "ERREUR_INCONNUE", err.status || 502);
    }
  }
};
