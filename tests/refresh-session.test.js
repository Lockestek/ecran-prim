import test from "node:test";
import assert from "node:assert/strict";
import { createPage, findByClass, visit } from "./helpers/browser.js";

const groups = [{stop: "Alpha", line: "901", refs: ["IDFM:10001"], directions: [
  {id: "east", fallbackLabel: "Est", matches: ["est"]}
]}];
const pageWithCard = config => createPage({
  groups, config, respond: ({now}) => [visit("Est", "Est", now, 10)]
});
const count = page => page.libreCalls().length;
const paused = page => page.elements.refresh.classList.contains("refresh-paused");
const label = page => page.elements["refresh-label"].textContent;

test("défaut : cinq cycles avant suspension, aucun appel ensuite, retour visible sans reprise", async () => {
  const page = await pageWithCard();
  assert.ok(page.intervals().includes(180000));
  assert.equal(count(page), 1);
  await page.advance(14 * 60000);
  assert.equal(count(page), 5);
  assert.equal(paused(page), false);
  await page.advance(60000);
  assert.equal(count(page), 5);
  assert.equal(paused(page), true);
  assert.equal(label(page), "Reprendre les horaires");
  assert.equal(page.elements.notice.textContent, "");
  await page.visibility(true);
  await page.visibility(false);
  await page.advance(60 * 60000);
  assert.equal(count(page), 5);
  assert.equal(paused(page), true);
});

test("un clic après suspension relance immédiatement puis ouvre une nouvelle session", async () => {
  const page = await pageWithCard();
  await page.advance(15 * 60000);
  assert.equal(paused(page), true);
  await page.click();
  assert.equal(count(page), 6);
  assert.equal(paused(page), false);
  assert.equal(label(page), "Actualiser");
  await page.advance(15 * 60000);
  assert.equal(count(page), 10);
  assert.equal(paused(page), true);
});

test("un clic en session active ne prolonge pas son délai", async () => {
  const page = await pageWithCard();
  await page.advance(10 * 60000);
  const before = count(page);
  await page.click();
  assert.equal(count(page), before + 1);
  await page.advance(5 * 60000);
  assert.equal(paused(page), true);
  assert.equal(count(page), 6);
});

test("durées runtime et durée minimale configurables", async () => {
  const page = await pageWithCard({refreshSeconds: 60, autoRefreshActiveMinutes: 2});
  assert.ok(page.intervals().includes(60000));
  await page.advance(119000);
  assert.equal(count(page), 2);
  assert.equal(paused(page), false);
  await page.advance(1000);
  assert.equal(count(page), 2);
  assert.equal(paused(page), true);
  const short = await pageWithCard({autoRefreshActiveMinutes: 1});
  await short.advance(60000);
  assert.equal(count(short), 1);
  assert.equal(paused(short), true);
});

test("onglet masqué : aucun appel automatique, retour actif et expiration respectée", async () => {
  const page = await pageWithCard();
  await page.visibility(true);
  await page.advance(6 * 60000);
  assert.equal(count(page), 1);
  await page.visibility(false);
  assert.equal(count(page), 2);
  await page.visibility(true);
  await page.advance(9 * 60000);
  assert.equal(count(page), 2);
  assert.equal(paused(page), true);
  await page.visibility(false);
  assert.equal(count(page), 2);
});

test("le compte à rebours est recalculé sans requête réseau", async () => {
  const page = await pageWithCard();
  const time = () => findByClass(page.elements.board, "time")[0].textContent;
  assert.equal(time(), "10 min");
  await page.advance(60000);
  assert.equal(time(), "9 min");
  assert.equal(count(page), 1);
});
