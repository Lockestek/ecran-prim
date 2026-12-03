import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { passagesFromLibre, nextPassages } from "../../public/libre-passages.js";

export function findByClass(root, name) {
  const found = [];
  function walk(node) {
    if (node.className.split(/\s+/).includes(name)) found.push(node);
    for (const child of node.children) walk(child);
  }
  walk(root);
  return found;
}

function node(tag = "div") {
  const classes = new Set();
  const listeners = {};
  return {
    tag, children: [], textContent: "", className: "", style: {}, disabled: false,
    classList: {
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); },
      contains(name) { return classes.has(name); },
      toggle(name, force) {
        if (force) classes.add(name);
        else classes.delete(name);
      }
    },
    addEventListener(name, cb) { listeners[name] = cb; },
    emit(name) { listeners[name]?.(); },
    setAttribute() {}, removeAttribute() {},
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    querySelector(selector) { return findByClass(this, selector.slice(1))[0] || null; }
  };
}

const source = readFileSync(new URL("../../public/app.js", import.meta.url), "utf8");
const flush = () => new Promise(resolve => setImmediate(resolve));

export async function createPage({ groups = [], display, config = {}, respond } = {}) {
  let timestamp = Date.parse("2026-01-15T10:00:00Z");
  let nextId = 1;
  const scheduled = new Map(), listeners = {}, calls = [];
  const elements = Object.fromEntries(
    ["board", "refresh", "clock", "notice", "last-updated", "refresh-label"].map(id => [id, node()])
  );
  const document = {
    hidden: false, createElement: node,
    getElementById: id => elements[id],
    addEventListener(name, cb) { listeners[name] = cb; }
  };
  function schedule(callback, duration, interval) {
    const id = nextId++;
    scheduled.set(id, { callback, when: timestamp + duration, interval });
    return id;
  }
  class MockDate extends Date {
    constructor(...args) { super(...(args.length ? args : [timestamp])); }
    static now() { return timestamp; }
  }
  async function fetch(path) {
    calls.push(path);
    if (path === "/api/config") return {
      ok: true, json: async () => ({ groups, display, keyConfigured: true, ...config })
    };
    const url = new URL(path, "https://test.invalid");
    if (url.pathname !== "/api/libre") throw new Error("Route inattendue : " + path);
    const line = url.searchParams.get("line"), ref = url.searchParams.get("ref");
    const passages = await respond?.({ line, ref, now: timestamp }) ?? [];
    return { ok: true, json: async () => ({ line, fetchedAt: new Date(timestamp).toISOString(), passages }) };
  }
  runInNewContext(source.slice(source.indexOf("\n") + 1), {
    document, fetch, Date: MockDate, Intl, Map, Set, Promise, URL,
    passagesFromLibre: (result, group) => passagesFromLibre(result, group, timestamp),
    nextPassages,
    setInterval: (cb, ms) => schedule(cb, ms, ms),
    setTimeout: (cb, ms) => schedule(cb, ms, 0),
    clearInterval: id => scheduled.delete(id),
    clearTimeout: id => scheduled.delete(id)
  });
  await flush();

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
      await flush();
    }
    timestamp = end;
    await flush();
  }
  return {
    elements, document, calls, advance,
    libreCalls: () => calls.filter(path => path.startsWith("/api/libre?")),
    intervals: () => [...scheduled.values()].filter(task => task.interval).map(task => task.interval),
    async click() { elements.refresh.emit("click"); await flush(); },
    async visibility(hidden) { document.hidden = hidden; listeners.visibilitychange(); await flush(); }
  };
}

export function visit(directionName, destinationName, now, minutes = 5, extra = {}) {
  return { directionName, destinationName, expectedDepartureTime: new Date(now + minutes * 60000).toISOString(), ...extra };
}
