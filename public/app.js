const board = document.getElementById("board");
const notice = document.getElementById("notice");
const clock = document.getElementById("clock");
const refreshButton = document.getElementById("refresh");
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
// Références définies dans shared/services.js (transmises par /api/config).
// Le localStorage n'a plus d'effet sur les identifiants de quais.
function refsFor(group) {
  return Array.isArray(group.refs) ? [...new Set(group.refs.filter(Boolean))] : [];
}
async function getJSON(path) {
  const response = await fetch(path, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "HTTP_" + response.status);
  return data;
}
function renderGroup(group) {
  const card = el("article", "stop-card");
  const top = el("div", "stop-top");
  const lineBadge = el("div", "line", group.line);
  lineBadge.dataset.line = group.line;
  top.append(lineBadge);
  const desc = el("div");
  desc.append(el("h2", "stop-name", group.stop), el("span", "meta", "Arrêt " + group.stop));
  top.append(desc);
  card.append(top);
  const directions = new Map();
  for (const direction of group.directions) {
    const section = el("section", "direction");
    section.append(el("h3", "", "Vers " + direction.label));
    const times = el("div", "times");
    times.append(el("span", "empty", "Chargement des passages…"));
    section.append(times); card.append(section);
    directions.set(direction.id, times);
  }
  const status = el("p", "status", "Chargement…");
  card.append(status);
  board.append(card);
  state.set(group.id, { group, status, directions, fetchedAt: null, passages: [], error: null });
}
function renderPassages(groupId) {
  const item = state.get(groupId);
  const { passages, group, directions, error } = item;
  for (const direction of group.directions) {
    const target = directions.get(direction.id);
    target.replaceChildren();
    const selected = passages.filter(p => p.directionId === direction.id)
      .sort((a, b) => a.at.localeCompare(b.at)).slice(0, 3);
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
      (autoRefreshPaused ? " · Actualisation automatique suspendue" : " · Actualisation toutes les 3 min (onglet actif)");
}
async function refreshGroup(id) {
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
  const results = await Promise.allSettled(refs.map(ref =>
    getJSON("/api/passages?group=" + encodeURIComponent(id) + "&ref=" + encodeURIComponent(ref))));
  const good = results.filter(r => r.status === "fulfilled").map(r => r.value);
  const errors = results.filter(r => r.status === "rejected").map(r => r.reason.message);
  // Plusieurs références peuvent couvrir le même passage : dédoublonner.
  const merged = new Map();
  for (const result of good) {
    for (const p of result.passages) merged.set(p.directionId + "|" + p.at + "|" + p.destination, p);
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
    await Promise.all(groups.map(g => refreshGroup(g.id)));
    notice.textContent = autoRefreshPaused
      ? PAUSED_MESSAGE
      : "Horaires PRIM pour les arrêts identifiés. Aucun résultat fictif.";
  } finally { refreshButton.disabled = false; polling = false; }
}
async function init() {
  clock.textContent = formatter.format(new Date());
  try {
    const config = await getJSON("/api/config");
    groups = config.groups;
    board.replaceChildren();
    groups.forEach(renderGroup);
    notice.textContent = config.keyConfigured
      ? "Clé PRIM active. Les arrêts identifiés sont actualisés automatiquement."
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
  if (autoRefreshPaused) startAutomaticRefresh();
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
