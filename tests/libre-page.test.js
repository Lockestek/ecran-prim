import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createPage, findByClass, visit } from "./helpers/browser.js";

function direction(id, label) {
  return { id, fallbackLabel: label, matches: [label] };
}
function group(line, ref, stop, directions, badge = null) {
  return { line, refs: [ref], stop, directions, badge };
}
const texts = (root, cls) => findByClass(root, cls).map(n => n.textContent);
const cards = page => findByClass(page.elements.board, "route-card");

test("le rendu isole les cartes sans ID, mutualise un couple ligne/quai et sépare deux lignes au même quai", async () => {
  const groups = [
    group("901", "IDFM:10001", "Alpha", [direction("e", "Sud")], { background: "#123456", color: "#fff" }),
    group("901", "IDFM:10001", "Alpha", [direction("w", "Ouest")]),
    group("902", "IDFM:10001", "Alpha", [direction("g", "Gare")]),
    group("901", "IDFM:10002", "Beta", [direction("n", "Nord")])
  ];
  let round = 1;
  const page = await createPage({ groups, respond: ({line, ref, now}) => {
    const v = (name, minutes = 5, extra = {}) => visit(name, name + " " + round, now, minutes, extra);
    if (line === "902") return [v("Gare")];
    if (ref === "IDFM:10002") return [v("Nord")];
    return [v("Sud"), v("Ouest"), v("Sud", 1, {departureStatus: "cancelled"})];
  } });
  const board = page.elements.board;
  assert.deepEqual(texts(board, "stop-group-title"), ["Alpha", "Beta"]);
  assert.ok(board.children.every(n => n.tag === "details" && n.open));
  assert.equal(findByClass(board, "stop-group-toggle").length, 2);
  assert.equal(findByClass(board, "stop-group-chevron").length, 2);
  assert.equal(cards(page).length, 4);
  assert.deepEqual(texts(board, "destination"), ["Sud", "Ouest", "Gare", "Nord"]);
  assert.deepEqual(cards(page).map(c => texts(c, "passage-destination")[0]), ["Sud 1", "Ouest 1", "Gare 1", "Nord 1"]);
  assert.deepEqual(cards(page).map(c => texts(c, "time")[0]), ["5 min", "5 min", "5 min", "5 min"]);
  assert.ok(cards(page).every(c => texts(c, "passage-destination")[1] === "Aucun autre passage"));
  assert.deepEqual(texts(board, "line"), ["901", "901", "902", "901"]);
  const badges = findByClass(board, "line");
  assert.deepEqual(badges[0].style, {backgroundColor: "#123456", color: "#fff"});
  assert.deepEqual(badges[1].style, {});
  const expected = [
    "/api/libre?line=901&ref=IDFM%3A10001",
    "/api/libre?line=901&ref=IDFM%3A10002",
    "/api/libre?line=902&ref=IDFM%3A10001"
  ].sort();
  assert.deepEqual(page.libreCalls().sort(), expected);
  assert.equal(page.calls.length, 4, "config + trois requêtes distinctes");

  round = 2;
  await page.click();
  assert.deepEqual(cards(page).map(c => texts(c, "passage-destination")[0]), ["Sud 2", "Ouest 2", "Gare 2", "Nord 2"]);
  assert.deepEqual(page.libreCalls().slice(3).sort(), expected);
  assert.equal(cards(page).length, 4, "aucune carte recréée par actualisation");
});

test("les options de présentation s'appliquent aux différentes directions d'une carte", async () => {
  const groups = [group("901", "IDFM:10001", "Alpha", [direction("e", "Sud"), direction("w", "Ouest")])];
  for (const [timeDisplay, expected] of [["minutes", "5 min"], ["hour", "11:05"], ["both", "5 min · 11:05"]]) {
    const page = await createPage({
      groups, display: {timeDisplay, passagesPerDirection: 3, showStopName: false},
      respond: ({now}) => ["Sud", "Ouest"].flatMap(name => [5, 6, 7, 8].map(m =>
        visit(name, name + " " + m, now, m)))
    });
    const board = page.elements.board;
    assert.equal(findByClass(board, "stop-group-title")[0].hidden, true);
    assert.equal(findByClass(board, "direction").length, 2);
    assert.equal(findByClass(board, "passage-row").length, 6);
    assert.equal(texts(board, "time")[0], expected);
    assert.equal(texts(board, "time")[3], expected);
    assert.deepEqual(texts(board, "passage-destination"), ["Sud 5", "Sud 6", "Sud 7", "Ouest 5", "Ouest 6", "Ouest 7"]);
  }
  const page = await createPage({groups, display: {showStopName: true}});
  assert.equal(findByClass(page.elements.board, "stop-group-title")[0].hidden, false);
});

test("plusieurs références ne dupliquent pas un passage et une erreur reste isolée", async () => {
  const a = group("901", "IDFM:10001", "Alpha", [direction("e", "Sud")]);
  a.refs.push("IDFM:10002", "IDFM:10001");
  const b = group("902", "IDFM:10001", "Beta", [direction("g", "Gare")]);
  const page = await createPage({groups: [a, b], respond: ({line, now}) => {
    if (line === "902") throw new Error("API indisponible");
    return [visit("Sud", "Sud PRIM", now)];
  }});
  assert.equal(page.libreCalls().length, 3);
  assert.deepEqual(texts(cards(page)[0], "passage-destination"), ["Sud PRIM", "Aucun autre passage"]);
  assert.equal(texts(cards(page)[1], "passage-destination")[0], "Horaires indisponibles");
});

const css = readFileSync(new URL("../public/style.css", import.meta.url), "utf8");
test("repli noir et blanc, CTA centré et bandeau mobile fixe", () => {
  assert.match(css, /\.line\s*\{[^}]*background:\s*#000;\s*color:\s*#fff;/);
  assert.match(css, /#refresh\s*\{[^}]*justify-content:\s*center;[^}]*text-align:\s*center;/s);
  const mobile = css.slice(css.indexOf("@media (max-width: 720px)"));
  assert.match(mobile, /@media \(max-width: 720px\)/);
  assert.match(mobile, /\.header::after\s*\{[^}]*position:\s*fixed;[^}]*height:\s*calc\(66px \+ env\(safe-area-inset-bottom, 0px\)\)/s);
  assert.match(mobile, /#clock\s*\{[^}]*position:\s*fixed;[^}]*left:\s*16px;[^}]*font-size:\s*1\.15rem;/s);
  assert.match(mobile, /#refresh\s*\{[^}]*position:\s*fixed;[^}]*right:\s*16px;[^}]*min-height:\s*44px;[^}]*padding:\s*9px 16px;/s);
  assert.match(mobile, /\.last-updated\s*\{[^}]*text-align:\s*right;/s);
});
