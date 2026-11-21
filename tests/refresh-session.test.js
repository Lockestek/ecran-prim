import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { passagesFromLibre, nextPassages } from "../public/libre-passages.js";

// Test d'intégration de la politique de rafraîchissement sur app.js,
// avec une horloge et des minuteries simulées, sans appels réseau.
async function createPage(config = {}) {
  let timestamp = 1_800_000_000_000;
  let nextId = 1;
  const scheduled = new Map();
  const listeners = {};
  const classes = new Set();
  const button = {
    textContent: "Actualiser", disabled: false, title: "",
    setAttribute(name, value) { this[name] = value; },
    classList: {
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); },
      contains(name) { return classes.has(name); }
    },
    addEventListener(name, cb) { listeners["button:" + name] = cb; },
    removeAttribute(name) { delete this[name]; }
  };
  const clock = { textContent: "" };
  const notice = { textContent: "" };
  const board = { replaceChildren() {} };
  const elements = {
    refresh: button, clock, notice, board,
    "refresh-label": { textContent: "Actualiser" },
    "last-updated": { textContent: "" }
  };
  const document = {
    hidden: false,
    getElementById(id) { return elements[id]; },
    addEventListener(name, cb) { listeners["document:" + name] = cb; }
  };

  function schedule(callback, duration, interval) {
    const id = nextId++;
    scheduled.set(id, { callback, when: timestamp + duration, interval });
    return id;
  }
  const setTimeout = (callback, delay) => schedule(callback, delay, 0);
  const setInterval = (callback, delay) => schedule(callback, delay, delay);
  const clearTimeout = id => scheduled.delete(id);
  const clearInterval = clearTimeout;

  class MockDate extends Date {
    constructor(...args) { super(...(args.length ? args : [timestamp])); }
    static now() { return timestamp; }
  }
  const source = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
  // Les imports ES modules sont simulés par injection dans la VM du navigateur.
  runInNewContext(source.slice(source.indexOf("\n") + 1), {
    document, Date: MockDate, Intl, Map, Set, JSON, Promise,
    passagesFromLibre, nextPassages,
    setInterval, clearInterval, setTimeout, clearTimeout,
    fetch: async () => ({ ok: true, json: async () => ({
      groups: [], keyConfigured: true, ...config
    }) })
  });
  // /api/config est asynchrone : laisser l'initialisation se terminer.
  for (let i = 0; i < 8; i++) await Promise.resolve();

  async function advance(ms) {
    const end = timestamp + ms;
    while (true) {
      const next = [...scheduled.entries()]
        .filter(([, task]) => task.when <= end)
        .sort((a, b) => a[1].when - b[1].when)[0];
      if (!next) break;
      const [id, task] = next;
      timestamp = task.when;
      if (task.interval) task.when += task.interval;
      else scheduled.delete(id);
      task.callback();
      await Promise.resolve();
    }
    timestamp = end;
    await Promise.resolve();
  }
  return {button, document, notice, refreshLabel: elements["refresh-label"], advance,
    intervals: () => [...scheduled.values()].filter(task => task.interval).map(task => task.interval),
    click: () => listeners["button:click"](),
    visibilityChange: () => listeners["document:visibilitychange"]()};
}

test("après 15 minutes, suspension, bouton jaune et aucune reprise par visibilité", async () => {
  const page = await createPage();
  await page.advance(14 * 60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), false);
  await page.advance(60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), true);
  assert.equal(page.refreshLabel.textContent, "Reprendre les horaires");
  assert.equal(page.button.classList.contains("refresh-paused"), true);
  assert.equal(page.notice.textContent, "");
  page.document.hidden = true;
  page.visibilityChange();
  page.document.hidden = false;
  page.visibilityChange();
  assert.equal(page.button.classList.contains("refresh-paused"), true);
  await page.advance(60 * 60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), true);
});

test("un clic relance une fenêtre de 15 minutes, pas une simple visibilité", async () => {
  const page = await createPage();
  await page.advance(15 * 60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), true);
  page.click();
  assert.equal(page.button.classList.contains("refresh-paused"), false);
  assert.equal(page.refreshLabel.textContent, "Actualiser");
  await page.advance(14 * 60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), false);
  await page.advance(60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), true);
});

test("un clic pendant la fenêtre active ne prolonge pas les 15 minutes initiales", async () => {
  const page = await createPage();
  await page.advance(10 * 60_000);
  page.click();
  await page.advance(5 * 60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), true);
});

test("durées Worker : rafraîchissement toutes les 60 s, suspension après 2 min", async () => {
  const page = await createPage({ refreshSeconds: 60, autoRefreshActiveMinutes: 2 });
  assert.ok(page.intervals().includes(60_000));
  await page.advance(119_000);
  assert.equal(page.button.classList.contains("refresh-paused"), false);
  await page.advance(1_000);
  assert.equal(page.button.classList.contains("refresh-paused"), true);
  assert.equal(page.refreshLabel.textContent, "Reprendre les horaires");
  assert.equal(page.notice.textContent, "");
  page.click();
  await page.advance(120_000);
  assert.equal(page.button.classList.contains("refresh-paused"), true);
});

test("sans variables, conserver 180 secondes et 15 minutes", async () => {
  const page = await createPage();
  assert.ok(page.intervals().includes(180_000));
  await page.advance(15 * 60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), true);
});

test("durée d'une minute utilise le libellé singulier", async () => {
  const page = await createPage({ autoRefreshActiveMinutes: 1 });
  await page.advance(60_000);
  assert.equal(page.refreshLabel.textContent, "Reprendre les horaires");
});

test("la reprise des horaires utilise toujours le même bouton, même sur mobile", async () => {
  const page = await createPage();
  await page.advance(15 * 60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), true);
  assert.equal(page.refreshLabel.textContent, "Reprendre les horaires");
  page.click();
  assert.equal(page.button.classList.contains("refresh-paused"), false);
  assert.equal(page.refreshLabel.textContent, "Actualiser");
});

test("le bandeau mobile est permanent et ne dépend plus du défilement", () => {
  const css = readFileSync(new URL("../public/style.css", import.meta.url), "utf8");
  const app = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
  const mobileBar = css.slice(css.indexOf("/* Mobile : proportions et style du bandeau de main."));
  assert.match(mobileBar, /@media \(max-width: 720px\)/);
  assert.match(mobileBar, /\.header::after\s*\{[^}]*position: fixed/s);
  assert.match(mobileBar, /#clock\s*\{[^}]*position: fixed/s);
  assert.match(mobileBar, /#refresh\s*\{[^}]*position: fixed/s);
  assert.match(mobileBar, /\.last-updated\s*\{[^}]*text-align: right/s);
  assert.doesNotMatch(app, /IntersectionObserver|mobile-docked/);
});

test("le CTA est centré et le bandeau mobile conserve les proportions de main", () => {
  const css = readFileSync(new URL("../public/style.css", import.meta.url), "utf8");
  assert.match(css, /#refresh\s*\{[^}]*justify-content: center;[^}]*text-align: center;/s);
  const mobile = css.slice(css.indexOf("/* Mobile : proportions"));
  assert.match(mobile, /height: calc\(66px \+ env\(safe-area-inset-bottom, 0px\)\)/);
  assert.match(mobile, /#clock\s*\{[^}]*left: 16px;[^}]*font-size: 1\.15rem;/s);
  assert.match(mobile, /#refresh\s*\{[^}]*right: 16px;[^}]*min-height: 44px;[^}]*padding: 9px 16px;/s);
  assert.match(mobile, /\.last-updated\s*\{[^}]*text-align: right;/s);
});
