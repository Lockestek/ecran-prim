const board = document.getElementById("board");
const notice = document.getElementById("notice");
const clock = document.getElementById("clock");
const refreshButton = document.getElementById("refresh");
const lastUpdated = document.getElementById("last-updated");
const autoLabel = document.getElementById("auto-label");
const autoState = document.getElementById("auto-state");
const state = new Map();
let groups = [];
let polling = false;
const AUTO_REFRESH_INTERVAL_MS = 3 * 60 * 1000;
const AUTO_REFRESH_ACTIVE_MS = 15 * 60 * 1000;
let autoRefreshDeadline = 0;
let autoRefreshPaused = false;
let autoRefreshIntervalId = null;
let autoRefreshTimeoutId = null;
const PAUSED_MESSAGE = "Actualisation automatique suspendue après 15 minutes. Cliquez sur le bouton jaune pour la reprendre.";
const formatter = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" });
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
// Configuration des cinq cartes transmise par /api/config.
// Le navigateur utilise /api/libre (ligne + ref), puis sélectionne le sens en local.
function refsFor(group) {
  return Array.isArray(group.refs) ? [...new Set(group.refs.filter(Boolean))] : [];
}
async function getJSON(path) {
  const response = await fetch(path, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "HTTP_" + response.status);
  return data;
}

// La route /api/libre renvoie toutes les directions de la ligne à un quai.
// La carte affiche uniquement les passages correspondant à sa destination.
function normalizeDestination(text) {
  return String(text || "").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim();
}
function passagesFromLibre(result, group) {
  if (result.line !== group.line || !Array.isArray(result.passages)) {
    throw new Error("FORMAT_LIBRE_INVALIDE");
  }
  const arrivals = [];
  for (const visit of result.passages) {
    const status = String(visit.departureStatus || "").toLowerCase();
    if (status === "cancelled" || status === "canceled") continue;
    // PRIM peut abréger destinationDisplay ("Pte de Clichy") alors que
    // destinationName contient le nom complet ("Porte de Clichy").
    // Comparer toutes les variantes pour ne pas écarter un passage valide.
    // Le titre visible vient de PRIM : privilégier le libellé d'affichage
    // officiel, y compris lorsqu'il est abrégé ("Pte de St-Cloud").
    const destination = [
      visit.destinationDisplay, visit.destinationName,
      visit.directionName, visit.destination
    ].find(value => typeof value === "string" && value.trim())?.trim() || "";
    const names = [
      visit.destinationDisplay, visit.destinationName,
      visit.directionName, visit.destination
    ].map(normalizeDestination).filter(Boolean);
    const direction = group.directions.find(d =>
      d.matches.some(word => names.some(name =>
        name.includes(normalizeDestination(word)))));
    if (!direction) continue;
    const rawTime = visit.expectedDepartureTime || visit.expectedArrivalTime ||
      visit.aimedDepartureTime;
    const atMs = Date.parse(rawTime || "");
    if (!Number.isFinite(atMs) || atMs < Date.now() - 90000) continue;
    arrivals.push({
      directionId: direction.id, destination, at: new Date(atMs).toISOString(),
      source: "PRIM"
    });
  }
  return arrivals;
}

// Vue par arrêt : Courbevoie – Europe et Europe partagent un même lieu.
// Les requêtes /api/libre restent indépendantes pour chaque ligne et quai.
function sectionName(group) {
  if (/\beurope\b/i.test(group.stop)) return "Europe";
  return group.stop;
}
function renderBoard(configGroups) {
  const sections = new Map();
  for (const group of configGroups) {
    const name = sectionName(group);
    if (!sections.has(name)) sections.set(name, []);
    sections.get(name).push(group);
  }
  // Ordre de lecture : les arrêts avec plusieurs directions d'abord.
  const order = ["Europe", "Plaisance", "Soljenitsyne"];
  const names = [...sections.keys()].sort((a, b) => {
    const ia = order.indexOf(a), ib = order.indexOf(b);
    return (ia < 0 ? order.length : ia) - (ib < 0 ? order.length : ib);
  });
  for (const name of names) {
    const entries = sections.get(name);
    const wrapper = el("details", "stop-group");
    wrapper.open = true; // Déployé au premier chargement ; repliable au toucher.
    const header = el("summary", "stop-group-header");
    const heading = el("h2", "stop-group-title");
    heading.append(el("span", "stop-symbol", "●"), document.createTextNode(name));
    const count = entries.reduce((total, g) => total + g.directions.length, 0);
    const countText = el("span", "stop-group-count", count + (count > 1 ? " directions" : " direction"));
    const chevron = el("span", "chevron", "⌄");
    chevron.setAttribute("aria-hidden", "true");
    header.append(heading, countText, chevron);
    wrapper.append(header);
    const content = el("div", "stop-group-content");
    for (const group of entries) renderGroup(group, content);
    wrapper.append(content);
    board.append(wrapper);
  }
}
function renderGroup(group, parent) {
  const card = el("article", "route-card");
  const top = el("div", "route-top");
  const lineBadge = el("span", "line", group.line);
  lineBadge.dataset.line = group.line;
  top.append(lineBadge);
  const desc = el("div", "route-heading");
  // Les titres des directions seront complétés à partir des passages PRIM.
  const directions = new Map();
  for (const direction of group.directions) {
    const section = el("section", "direction");
    const heading = el("h3", "destination", "Destination indisponible");
    const origin = el("span", "origin", group.stop);
    const text = el("div", "destination-text");
    text.append(heading, origin);
    if (directions.size === 0) {
      desc.append(text);
    } else {
      section.append(text);
    }
    const row = el("div", "passage-row");
    row.append(el("span", "passage-label", "Prochains passages"));
    const times = el("div", "times");
    times.append(el("span", "empty", "Chargement…"));
    row.append(times);
    section.append(row);
    card.append(section);
    directions.set(direction.id, { heading, times });
  }
  top.append(desc);
  card.prepend(top);
  const status = el("p", "status", "Chargement…");
  card.append(status);
  parent.append(card);
  state.set(group.id, { group, status, directions, fetchedAt: null, passages: [], error: null });
}

function renderPassages(groupId) {
  const item = state.get(groupId);
  const { passages, group, directions, error } = item;
  for (const direction of group.directions) {
    const { heading, times: target } = directions.get(direction.id);
    target.replaceChildren();
    const selected = passages.filter(p => p.directionId === direction.id)
      .sort((a, b) => a.at.localeCompare(b.at)).slice(0, 3);
    heading.textContent = selected[0]?.destination || "Destination indisponible";
    if (!selected.length) {
      target.append(el("span", "empty", error || (refsFor(group).length ? "Aucun prochain passage disponible" : "Identifiant PRIM non validé")));
      continue;
    }
    for (const passage of selected) {
      const at = new Date(passage.at);
      const mins = Math.max(0, Math.ceil((at.getTime() - Date.now()) / 60000));
      const cell = el("div", "time", mins === 0 ? "À quai" : mins + " min");
      cell.append(el("small", "", formatter.format(at)));
      target.append(cell);
    }
  }
  item.status.textContent = error
    ? "Erreur : " + error
    : !refsFor(group).length ? "En attente d’un identifiant PRIM validé"
    : "Mis à jour : " + (item.fetchedAt ? formatter.format(new Date(item.fetchedAt)) : "—") +
      (group.refStatus === "candidate" ? " · Quai à confirmer" : "") +
      (autoRefreshPaused ? " · Actualisation automatique suspendue" : " · Actualisation toutes les 3 min (onglet actif)");
}
async function refreshGroup(id, requestCache) {
  const item = state.get(id);
  if (!item) return;
  const refs = refsFor(item.group);
  item.error = null;
  if (!refs.length) {
    item.passages = [];
    item.fetchedAt = null;
    renderPassages(id);
    return;
  }
  const results = await Promise.allSettled(refs.map(ref => {
    // Deux cartes Plaisance : un seul appel par (ligne, quai) et rafraîchissement.
    const key = item.group.line + "|" + ref;
    if (!requestCache.has(key)) {
      requestCache.set(key, getJSON("/api/libre?line=" +
        encodeURIComponent(item.group.line) + "&ref=" + encodeURIComponent(ref)));
    }
    return requestCache.get(key);
  }));
  const good = results.filter(r => r.status === "fulfilled").map(r => r.value);
  const errors = results.filter(r => r.status === "rejected").map(r => r.reason.message);
  // Plusieurs références peuvent couvrir le même passage : dédoublonner.
  const merged = new Map();
  for (const result of good) {
    for (const p of passagesFromLibre(result, item.group)) {
      merged.set(p.directionId + "|" + p.at + "|" + p.destination, p);
    }
  }
  item.passages = [...merged.values()];
  item.fetchedAt = good[0]?.fetchedAt || null;
  item.error = good.length ? (errors.length ? "Certaines références ont échoué : " + errors.join(", ") : null) : errors.join(", ");
  renderPassages(id);
}
async function refreshAll() {
  if (polling || document.hidden) return;
  polling = true;
  refreshButton.disabled = true;
  try {
    const requests = new Map();
    await Promise.all(groups.map(g => refreshGroup(g.id, requests)));
    const fetchedTimes = [...state.values()].map(item => item.fetchedAt).filter(Boolean);
    lastUpdated.textContent = fetchedTimes.length
      ? "Données PRIM : " + formatter.format(new Date(fetchedTimes.sort().at(-1)))
      : "Données PRIM indisponibles";
    if (autoRefreshPaused) notice.textContent = PAUSED_MESSAGE;
  } finally { refreshButton.disabled = false; polling = false; }
}
async function init() {
  clock.textContent = formatter.format(new Date());
  try {
    const config = await getJSON("/api/config");
    groups = config.groups;
    board.replaceChildren();
    renderBoard(groups);
    notice.textContent = config.keyConfigured
      ? ""
      : "Clé PRIM absente : déployer le secret PRIM_API_KEY dans Cloudflare pour activer les horaires.";
    await refreshAll();
  } catch (error) {
    notice.textContent = "API non disponible : " + error.message + ". Déployer le Worker avec les assets.";
  }
}
// Les rafraîchissements automatiques cessent après 15 minutes d'ouverture
// (temps réel écoulé, y compris quand l'onglet est masqué).
// Seul un clic explicite sur le bouton permet d'ouvrir une nouvelle fenêtre.
function suspendAutomaticRefresh() {
  if (autoRefreshPaused) return;
  autoRefreshPaused = true;
  clearInterval(autoRefreshIntervalId);
  clearTimeout(autoRefreshTimeoutId);
  autoRefreshIntervalId = null;
  autoRefreshTimeoutId = null;
  refreshButton.classList.add("refresh-paused");
  autoState.classList.add("is-paused");
  autoLabel.textContent = "En pause";
  refreshButton.textContent = "Reprendre l’actualisation";
  refreshButton.title = "Relancer les horaires et leur actualisation automatique pendant 15 minutes";
  notice.textContent = PAUSED_MESSAGE;
  for (const id of state.keys()) renderPassages(id);
}

function checkAutoRefreshDeadline() {
  if (autoRefreshPaused) return false;
  if (Date.now() >= autoRefreshDeadline) {
    suspendAutomaticRefresh();
    return false;
  }
  return true;
}

function scheduleAutomaticSuspension() {
  clearTimeout(autoRefreshTimeoutId);
  autoRefreshTimeoutId = setTimeout(() => {
    // Le contrôle sur Date.now() évite un rafraîchissement tardif lorsque
    // le navigateur a ralenti les minuteries ou que l'ordinateur a dormi.
    if (checkAutoRefreshDeadline()) scheduleAutomaticSuspension();
  }, Math.max(1, autoRefreshDeadline - Date.now()));
}

function startAutomaticRefresh() {
  autoRefreshPaused = false;
  autoRefreshDeadline = Date.now() + AUTO_REFRESH_ACTIVE_MS;
  refreshButton.classList.remove("refresh-paused");
  autoState.classList.remove("is-paused");
  autoLabel.textContent = "Auto · 180 s";
  refreshButton.textContent = "Actualiser";
  refreshButton.removeAttribute("title");
  clearInterval(autoRefreshIntervalId);
  autoRefreshIntervalId = setInterval(() => {
    if (checkAutoRefreshDeadline() && !document.hidden) refreshAll();
  }, AUTO_REFRESH_INTERVAL_MS);
  scheduleAutomaticSuspension();
  for (const id of state.keys()) renderPassages(id);
}

refreshButton.addEventListener("click", () => {
  if (autoRefreshPaused) {
    startAutomaticRefresh();
    notice.textContent = "";
  }
  refreshAll();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && checkAutoRefreshDeadline()) refreshAll();
});
setInterval(() => {
  clock.textContent = formatter.format(new Date());
  for (const id of state.keys()) renderPassages(id);
}, 15000);
startAutomaticRefresh();
init();
