import { BOARD_CONFIG, GROUPS } from "../../shared/services.js";
import { normalizeRef, parsePassages } from "../../shared/siri.js";
import { findOfficialStopCandidates } from "../../shared/idfm.js";
import { inspectStopMonitoring } from "../../shared/test-ref.js";

const PRIM = "https://prim.iledefrance-mobilites.fr/marketplace";
const allowed = new Set(GROUPS.map(g => g.id));

// Valeurs des variables Cloudflare (chaînes) : validation stricte et repli sûr.
function configuredInteger(value, fallback, minimum, maximum) {
  const raw = typeof value === "string" ? value.trim() : String(value ?? "");
  if (!/^[0-9]+$/.test(raw)) return fallback;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed >= minimum && parsed <= maximum
    ? parsed : fallback;
}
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

async function cached(request, ctx, ttl, producer) {
  // TTL 0 : aucune lecture ni écriture du cache, même si des entrées subsistent.
  if (ttl === 0) return producer();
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
        return json({
          groups: GROUPS,
          display: BOARD_CONFIG.display,
          refreshSeconds: configuredInteger(env.AUTO_REFRESH_INTERVAL_SECONDS, 180, 60, 3600),
          autoRefreshActiveMinutes: configuredInteger(env.AUTO_REFRESH_ACTIVE_MINUTES, 15, 1, 1440),
          libreCacheSeconds: configuredInteger(env.LIBRE_CACHE_TTL_SECONDS, 120, 0, 3600),
          keyConfigured: !!env.PRIM_API_KEY
        });
      }
      // Diagnostic volontairement limité à une référence publique documentée par IDFM.
      // La clé secrète ne sort jamais du Worker. Résultat mutualisé 5 minutes.
      if (url.pathname === "/api/diagnostics") {
        const canonical = new Request(new URL("/api/diagnostics", url.origin).toString());
        return await cached(canonical, ctx, 300, async () => {
          if (!env.PRIM_API_KEY) {
            return problem("PRIM_API_KEY_ABSENTE", 503);
          }
          const probe = new URL(PRIM + "/stop-monitoring");
          // Référence de démonstration officielle, indépendante de nos 4 arrêts.
          probe.searchParams.set("MonitoringRef", "STIF:StopPoint:Q:463158:");
          const started = Date.now();
          const response = await fetch(probe.toString(), {
            headers: { apikey: env.PRIM_API_KEY, accept: "application/json" },
            signal: AbortSignal.timeout(12000)
          });
          let siriValid = false;
          if (response.ok) {
            try {
              const body = await response.json();
              siriValid = Array.isArray(body?.Siri?.ServiceDelivery?.StopMonitoringDelivery);
            } catch { siriValid = false; }
          } else {
            await response.body?.cancel();
          }
          return json({
            keyConfigured: true,
            primHttpStatus: response.status,
            primSiriResponseValid: siriValid,
            latencyMs: Date.now() - started,
            checkedAt: new Date().toISOString(),
            reference: "STIF:StopPoint:Q:463158:",
            meaning: siriValid ? "Connexion PRIM et format SIRI OK"
              : response.status === 401 || response.status === 403
                ? "PRIM refuse la clé ou l'accès à l'API"
                : "Connexion PRIM non encore validée, voir HTTP et journaux"
          }, 200, 300);
        });
      }
      if (url.pathname === "/api/discover") {
        const group = GROUPS.find(g => g.id === url.searchParams.get("group"));
        if (!group) return problem("GROUPE_INCONNU", 404);
        return await cached(request, ctx, 21600, async () => {
          const result = await findOfficialStopCandidates(group);
          return json({
            group: group.id, checkedAt: new Date().toISOString(),
            source: "IDFM Open Data arrets-lignes + arrets",
            ...result,
            note: "Identifiants ArR issus du référentiel IDFM pour la ligne indiquée ; SENS NON CERTIFIE : vérifier les destinations via /api/passages avant d'enregistrer."
          }, 200, 21600);
        });
      }
      // Diagnostic d'un quai quelconque, sans identifiant de groupe.
      // Clé PRIM conservée côté Worker ; TTL du cache configurable pour /api/libre.
      if (url.pathname === "/api/libre") {
        if (request.method !== "GET") return problem("METHODE_NON_AUTORISEE", 405);
        const line = (url.searchParams.get("line") || "").trim().toUpperCase();
        const ref = normalizeRef(url.searchParams.get("ref"));
        if (!/^[A-Z0-9]{1,8}$/.test(line)) return problem("LIGNE_INVALIDE", 400);
        if (!ref) return problem("REFERENCE_ARRET_INVALIDE", 400);
        const canonical = new URL("/api/libre", url.origin);
        canonical.searchParams.set("line", line);
        canonical.searchParams.set("ref", ref);
        const ttl = configuredInteger(env.LIBRE_CACHE_TTL_SECONDS, 120, 0, 3600);
        // Le TTL entre dans la clé interne du Cache API : pas d'ancienne entrée
        // réutilisée lors d'un changement de valeur (sans effet sur l'appel PRIM).
        canonical.searchParams.set("_cache_ttl", String(ttl));
        return await cached(new Request(canonical.toString()), ctx, ttl, async () => {
          const api = new URL(PRIM + "/stop-monitoring");
          api.searchParams.set("MonitoringRef", ref);
          const payload = await primFetch(api.toString(), env);
          return json({
            ref, fetchedAt: new Date().toISOString(),
            ...inspectStopMonitoring(payload, line)
          }, 200, ttl);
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
