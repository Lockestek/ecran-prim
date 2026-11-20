import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

// Test d'intégration de la politique de rafraîchissement sur app.js,
// avec une horloge et des minuteries simulées, sans appels réseau.
function createPage() {
  let timestamp = 1_800_000_000_000;
  let nextId = 1;
  const scheduled = new Map();
  const listeners = {};
  const classes = new Set();
  const button = {
    textContent: "Actualiser", disabled: false, title: "",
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
    "auto-label": { textContent: "" },
    "auto-state": { classList: { add() {}, remove() {} } },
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
  runInNewContext(source, {
    document, Date: MockDate, Intl, Map, Set, JSON, Promise,
    setInterval, clearInterval, setTimeout, clearTimeout,
    // L'API de configuration retourne une liste vide : aucune construction DOM nécessaire.
    fetch: async () => ({ ok: true, json: async () => ({ groups: [], keyConfigured: true }) })
  });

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
  return {button, document, notice, advance, click: () => listeners["button:click"](),
    visibilityChange: () => listeners["document:visibilitychange"]()};
}

test("après 15 minutes, suspension, bouton jaune et aucune reprise par visibilité", async () => {
  const page = createPage();
  await page.advance(14 * 60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), false);
  await page.advance(60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), true);
  assert.equal(page.button.textContent, "Reprendre l’actualisation");
  assert.match(page.notice.textContent, /suspendue/);
  page.document.hidden = true;
  page.visibilityChange();
  page.document.hidden = false;
  page.visibilityChange();
  assert.equal(page.button.classList.contains("refresh-paused"), true);
  await page.advance(60 * 60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), true);
});

test("un clic relance une fenêtre de 15 minutes, pas une simple visibilité", async () => {
  const page = createPage();
  await page.advance(15 * 60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), true);
  page.click();
  assert.equal(page.button.classList.contains("refresh-paused"), false);
  assert.equal(page.button.textContent, "Actualiser");
  await page.advance(14 * 60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), false);
  await page.advance(60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), true);
});

test("un clic pendant la fenêtre active ne prolonge pas les 15 minutes initiales", async () => {
  const page = createPage();
  await page.advance(10 * 60_000);
  page.click();
  await page.advance(5 * 60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), true);
});
