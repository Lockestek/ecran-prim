import { passagesFromLibre, nextPassages } from "./libre-passages.js";

const board = document.getElementById("board");
const notice = document.getElementById("notice");
const clock = document.getElementById("clock");
const refreshButton = document.getElementById("refresh");
const refreshLabel = document.getElementById("refresh-label");
const lastUpdated = document.getElementById("last-updated");
const pageHeader = document.getElementById("page-header");
const state = new Map();
let groups = [];
let polling = false;
// La configuration est reçue du Worker via /api/config ; ces valeurs servent de repli.
let autoRefreshIntervalSeconds = 180;
let autoRefreshActiveMinutes = 15;
let autoRefreshDeadline = 0;
let autoRefreshPaused = false;
let autoRefreshIntervalId = null;
let autoRefreshTimeoutId = null;
function setRefreshLabel(label) {
  refreshLabel.textContent = label;
  refreshButton.setAttribute("aria-label", label);
}
function updateFreshness() {
  const times = [...state.values()].map(item => item.fetchedAt).filter(Boolean);
  if (!times.length) {
    lastUpdated.textContent = autoRefreshPaused ? "Horaires à actualiser" : "Horaires indisponibles";
    return;
  }
  const latest = new Date(times.sort().at(-1));
  lastUpdated.textContent = "Mis à jour à " + formatter.format(latest);
}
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
    // Accordéon natif : chaque arrêt peut être replié sans affecter les requêtes.
    const wrapper = el("details", "stop-group");
    wrapper.open = true;
    const toggle = el("summary", "stop-group-toggle");
    toggle.setAttribute("aria-label", "Afficher ou masquer les horaires de " + name);
    const heading = el("h2", "stop-group-title", name);
    const chevron = el("span", "stop-group-chevron");
    chevron.setAttribute("aria-hidden", "true");
    toggle.append(heading, chevron);
    wrapper.append(toggle);
    const content = el("div", "stop-group-content");
    for (const group of entries) renderGroup(group, content);
    wrapper.append(content);
    board.append(wrapper);
  }
}
function renderGroup(group, parent) {
  const card = el("article", "route-card");
  const directions = new Map();

  for (const direction of group.directions) {
    const section = el("section", "direction");
    const top = el("div", "route-top");
    const lineBadge = el("span", "line", group.line);
    lineBadge.dataset.line = group.line;
    const heading = el("h3", "destination", direction.fallbackLabel || "Direction indisponible");
    top.append(lineBadge, heading);
    section.append(top);

    const rows = el("div", "passage-list");
    for (let index = 0; index < 2; index++) {
      const row = el("div", "passage-row");
      row.append(el("span", "passage-destination", "—"), el("span", "time", "—"));
      rows.append(row);
    }
    section.append(rows);
    directions.set(direction.id, { heading, rows });
    card.append(section);
  }

  parent.append(card);
  state.set(group.id, { group, directions, fetchedAt: null, passages: [], error: null });
}

function renderPassages(groupId) {
  const item = state.get(groupId);
  const { passages, group, directions, error } = item;
  for (const direction of group.directions) {
    const { heading, rows } = directions.get(direction.id);
    const selected = nextPassages(passages, direction.id);
    heading.textContent = selected[0]?.directionName || direction.fallbackLabel || "Direction indisponible";
    const rowNodes = [...rows.children];
    for (let index = 0; index < rowNodes.length; index++) {
      const row = rowNodes[index];
      const name = row.querySelector(".passage-destination");
      const time = row.querySelector(".time");
      const passage = selected[index];
      if (!passage) {
        name.textContent = index === 0 ? (error ? "Horaires indisponibles" : "Aucun prochain passage disponible") : "Aucun autre passage";
        time.textContent = "—";
        time.classList.add("time-unavailable");
        time.removeAttribute("title");
        row.classList.remove("passage-stale");
        continue;
      }
      const at = new Date(passage.at);
      const mins = Math.max(0, Math.ceil((at.getTime() - Date.now()) / 60000));
      name.textContent = passage.destinationName || "Destination indisponible";
      const expired = at.getTime() < Date.now() - 90000;
      time.textContent = expired ? "Horaire dépassé" : (mins === 0 ? "À quai" : mins + " min");
      time.title = "Passage estimé à " + formatter.format(at);
      time.classList.toggle("time-unavailable", expired || autoRefreshPaused);
      row.classList.toggle("passage-stale", expired || autoRefreshPaused);
    }
  }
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
      merged.set(p.directionId + "|" + p.at + "|" + p.directionName + "|" + p.destinationName, p);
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
  setRefreshLabel("Actualisation…");
  try {
    const requests = new Map();
    await Promise.all(groups.map(g => refreshGroup(g.id, requests)));
    const fetchedTimes = [...state.values()].map(item => item.fetchedAt).filter(Boolean);
    updateFreshness();
    if (fetchedTimes.length) notice.textContent = "";
  } finally {
    refreshButton.disabled = false;
    polling = false;
    setRefreshLabel(autoRefreshPaused ? "Reprendre les horaires" : "Actualiser");
  }
}
async function init() {
  clock.textContent = formatter.format(new Date());
  try {
    const config = await getJSON("/api/config");
    if (Number.isInteger(config.refreshSeconds) &&
        config.refreshSeconds >= 60 && config.refreshSeconds <= 3600) {
      autoRefreshIntervalSeconds = config.refreshSeconds;
    }
    if (Number.isInteger(config.autoRefreshActiveMinutes) &&
        config.autoRefreshActiveMinutes >= 1 && config.autoRefreshActiveMinutes <= 1440) {
      autoRefreshActiveMinutes = config.autoRefreshActiveMinutes;
    }
    groups = config.groups;
    board.replaceChildren();
    renderBoard(groups);
    notice.textContent = config.keyConfigured ? "" : "Horaires indisponibles";
    // La session démarre après lecture des durées runtime, pas avant /api/config.
    startAutomaticRefresh();
    await refreshAll();
  } catch (error) {
    notice.textContent = "Impossible de charger les horaires";
    if (!autoRefreshDeadline) startAutomaticRefresh();
  }
}
// Les rafraîchissements automatiques cessent après la durée configurée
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
  setRefreshLabel("Reprendre les horaires");
  notice.textContent = "";
  updateFreshness();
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
  autoRefreshDeadline = Date.now() + autoRefreshActiveMinutes * 60 * 1000;
  refreshButton.classList.remove("refresh-paused");
  setRefreshLabel("Actualiser");
  updateFreshness();
  clearInterval(autoRefreshIntervalId);
  autoRefreshIntervalId = setInterval(() => {
    if (checkAutoRefreshDeadline() && !document.hidden) refreshAll();
  }, autoRefreshIntervalSeconds * 1000);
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
// Le bandeau mobile réutilise l'horloge et le même bouton : pas de doublon
// et aucun impact sur les requêtes ou sur l'état de la session.
function setupMobileDock() {
  if (!pageHeader || typeof IntersectionObserver !== "function") return;
  const observer = new IntersectionObserver(([entry]) => {
    const aboveViewport = !entry.isIntersecting && entry.boundingClientRect.top < 0;
    pageHeader.classList.toggle("mobile-docked", aboveViewport);
  }, { threshold: 0 });
  observer.observe(pageHeader);
}
setupMobileDock();

setInterval(() => {
  clock.textContent = formatter.format(new Date());
  for (const id of state.keys()) renderPassages(id);
}, 15000);
init();
