import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as c from "../js/core.js";

const lies = (d) => JSON.parse(readFileSync(new URL(`../data/${d}.json`, import.meta.url), "utf8"));
const rezeptDatei = lies("rezepte");
const zutatenDatei = lies("zutaten");
const db = c.baueDatenbank(rezeptDatei, zutatenDatei);

const antwort = (name, wahl, extra = {}) => ({
  id: "id" + name, zeit: 1000, abend: "x", name, ernaehrung: "alles", hinweis: "",
  wahl: Object.fromEntries(wahl.map((w) => (w.endsWith("*") ? [w.slice(0, -1), 2] : [w, 1]))), eigene: [], ...extra,
});
const pfannen = (e, key) => e.rezepte.find((r) => r.rezept.key === key)?.pfannen;

test("Rezeptdatenbank ist fehlerfrei", () => {
  assert.deepEqual(db.fehler, []);
  assert.equal(db.rezepte.size, rezeptDatei.rezepte.length);
});

test("jede Zutat wird verwendet und jedes Rezept hat eine Anleitung", () => {
  const benutzt = new Set(rezeptDatei.rezepte.flatMap((r) => Object.keys(r.zutaten)));
  assert.deepEqual(Object.keys(zutatenDatei.zutaten).filter((z) => !benutzt.has(z)), []);
  assert.deepEqual(rezeptDatei.rezepte.filter((r) => !r.anleitung).map((r) => r.id), []);
});

test("fehlerhafte Rezepte werden gemeldet und übersprungen", () => {
  const kaputt = structuredClone(rezeptDatei);
  kaputt.rezepte.push({ id: "test", name: "Test", kategorie: "klassisch", zutaten: { einhorn: 5 } });
  const neu = c.baueDatenbank(kaputt, zutatenDatei);
  assert.equal(neu.fehler.length, 1);
  assert.match(neu.fehler[0], /einhorn/);
  assert.equal(neu.rezepte.size, db.rezepte.size);
});

test("Ernährungsart ergibt sich aus den Zutaten", () => {
  assert.equal(db.rezepte.get("hummus-debatte").art, "vegan");
  assert.equal(db.rezepte.get("alte-schule").art, "vegetarisch");
  assert.equal(db.rezepte.get("nordlicht").art, "fisch");
  assert.equal(db.rezepte.get("pizza-protokoll").art, "fleisch");
  assert.ok(!c.passt(db.rezepte.get("nordlicht"), "vegetarisch"));
  assert.ok(c.passt(db.rezepte.get("nordlicht"), "pescetarisch"));
});

test("Code übersteht Hin- und Rückweg, auch mitten im Chat", () => {
  const a = antwort("Zoë 🧀", ["alte-schule*", "nordlicht"], {
    hinweis: "Nüsse", eigene: [{ name: "Trüffel-Traum", zutaten: ["Kartoffeln", "Trüffelöl"], suess: false, favorit: true }],
  });
  const b = antwort("Ben", ["ole-ole"]);
  const chat = `[23.12., 10:00] Zoë: Hier!\nhttps://x.de/#${c.codiereAntwort(a)}\n[23.12., 10:05] Ben: https://x.de/#${c.codiereAntwort(b)} :)`;
  assert.deepEqual(c.leseCodes(chat), { antworten: [a, b], einladungen: [], defekt: 0 });
});

test("Einladung übersteht Hin- und Rückweg", () => {
  const e = { id: "abc", titel: "Silvester", datum: "2026-12-31", von: "Jan" };
  assert.deepEqual(c.leseCodes(c.codiereEinladung(e)).einladungen, [e]);
});

test("abgeschnittene und unsinnige Codes werden gezählt, nicht übernommen", () => {
  const code = c.codiereAntwort(antwort("Ben", ["ole-ole"]));
  assert.equal(c.leseCodes(code.slice(0, -9)).defekt, 1);
  assert.equal(c.leseCodes("PPA1-" + btoa("{}")).defekt, 1);
  assert.deepEqual(c.leseCodes("Hallo zusammen"), { antworten: [], einladungen: [], defekt: 0 });
});

test("neuere Antwort ersetzt ältere derselben Person", () => {
  const alt = antwort("Ben", ["ole-ole"]);
  const neu = { ...antwort("Ben", ["nordlicht"]), zeit: 2000 };
  const r = c.fuegeZusammen([alt], [neu, alt]);
  assert.deepEqual(r.antworten, [neu]);
  assert.deepEqual(r.bericht, { neu: [], ersetzt: ["Ben"], unveraendert: ["Ben"] });
});

test("alle zählen gleich viel, egal wie viel sie ankreuzen", () => {
  const e = c.werteAus([
    antwort("A", ["alte-schule"]),
    antwort("B", ["nordlicht", "ole-ole", "hackordnung", "steak-holder", "pilz-plenum", "lachs-lobby", "ei-nigung"]),
  ], db, { budget: 7 });
  assert.equal(pfannen(e, "alte-schule"), 7);
  assert.equal(e.pfannen, 14);
});

test("Favoriten zählen doppelt", () => {
  const e = c.werteAus([antwort("A", ["alte-schule*", "nordlicht"])], db, { budget: 6 });
  assert.equal(pfannen(e, "alte-schule"), 4);
  assert.equal(pfannen(e, "nordlicht"), 2);
});

test("höchstens ein süßes Pfännchen pro Person", () => {
  const wahl = ["alte-schule", "beeren-beschluss", "ananas-amnestie"];
  const e = c.werteAus([antwort("A", wahl), antwort("B", wahl)], db, { budget: 7 });
  assert.equal(pfannen(e, "alte-schule"), 12);
  assert.equal(pfannen(e, "beeren-beschluss"), 1);
});

test("Gäste ohne Rückmeldung zählen mit dem Durchschnitt", () => {
  const e = c.werteAus([antwort("A", ["alte-schule"]), antwort("B", ["nordlicht"])], db, { budget: 7, personen: 8 });
  assert.equal(e.pfannen, 56);
  assert.equal(e.ohneAntwort, 6);
  assert.equal(pfannen(e, "alte-schule"), 28);
});

test("Streichen verteilt das Budget auf den Rest", () => {
  const e = c.werteAus([antwort("A", ["alte-schule", "nordlicht"])], db, { budget: 7, gestrichen: ["nordlicht"] });
  assert.equal(pfannen(e, "alte-schule"), 7);
  assert.equal(pfannen(e, "nordlicht"), 0);
  assert.ok(!JSON.stringify(e.einkauf).includes("Räucherlachs"));
});

test("Vegetarier bekommen beim Streichen kein Fleisch zugeteilt", () => {
  const veg = antwort("V", ["pilz-plenum"], { ernaehrung: "vegetarisch" });
  const a = antwort("A", ["steak-holder"]);
  const ohne = c.werteAus([a, veg], db, { budget: 7, gestrichen: ["pilz-plenum"] });
  assert.deepEqual(ohne.ohneAngebot, ["V"]);
  assert.equal(pfannen(ohne, "steak-holder"), 7);
  const mit = c.werteAus([a, veg, antwort("B", ["alte-schule"])], db, { budget: 7, gestrichen: ["pilz-plenum"] });
  assert.equal(pfannen(mit, "alte-schule"), 14);
});

test("Runden erhält die Summe und gibt jedem Rezept mindestens eins", () => {
  const r = c.runde(new Map([["a", 0.2], ["b", 0.3], ["c", 6.5]]), 7);
  assert.deepEqual([...r.values()], [1, 1, 5]);
  assert.deepEqual([...c.runde(new Map([["a", 3.5], ["b", 3.5]]), 7).values()].sort(), [3, 4]);
});

test("gleiche Zutaten werden zusammengefasst und auf Packungen gerundet", () => {
  const e = c.werteAus([antwort("A", ["alte-schule", "nordlicht"])], db, { budget: 20 });
  const kaese = e.einkauf.flatMap((b) => b.posten).filter((p) => p.id === "raclettekaese");
  assert.equal(kaese.length, 1);
  assert.equal(kaese[0].kauf, "2 Packungen à 400 g"); // 10 × 35 g + 10 × 20 g = 550 g
  assert.equal(kaese[0].bedarf, "Bedarf ca. 550 g");
  assert.deepEqual(kaese[0].rezepte.sort(), ["Alte Schule", "Nordlicht"]);
});

test("Packung wird erst ab mehr als 5 % Fehlmenge nachgekauft", () => {
  const mais = db.zutaten.get("mais");
  assert.equal(c.kaufmenge(mais, 295).kauf, "1 Dose à 285 g");
  assert.equal(c.kaufmenge(mais, 320).kauf, "2 Dosen à 285 g");
  assert.equal(c.kaufmenge(db.zutaten.get("kartoffeln"), 1300).kauf, "1,5 kg");
});

test("eigene Pfännchen: bekannte Zutaten werden erkannt, fremde extra gelistet", () => {
  const eigen = (name) => ({ name, zutaten: ["Pellkartoffel", "Tomate", "Trüffelöl"], suess: false, favorit: false });
  const e = c.werteAus([
    antwort("A", [], { eigene: [eigen("Trüffel-Traum")] }), antwort("B", [], { eigene: [eigen("trüffel traum")] }),
  ], db, { budget: 7 });
  assert.equal(e.rezepte.length, 1);
  assert.equal(e.rezepte[0].stimmen.length, 2);
  const ids = e.einkauf.flatMap((b) => b.posten.map((p) => p.id));
  assert.deepEqual(ids.sort(), ["frei:trueffeloel", "kartoffeln", "kirschtomaten"]);
});

test("unbekannte Rezepte aus neueren Datenbanken stören nicht", () => {
  const e = c.werteAus([antwort("A", ["alte-schule", "gibt-es-nicht"])], db, { budget: 7 });
  assert.deepEqual(e.unbekannt, ["gibt-es-nicht"]);
  assert.equal(e.pfannen, 7);
});

test("Käsemenge liegt bei typischer Auswahl im üblichen Rahmen", () => {
  const e = c.werteAus([antwort("A", [...db.rezepte.keys()].filter((k) => db.rezepte.get(k).kategorie === "klassisch"))], db, { budget: 7 });
  assert.ok(e.kaeseProPerson >= 180 && e.kaeseProPerson <= 250, String(e.kaeseProPerson));
});

test("ohne Antworten entsteht ein leeres Ergebnis", () => {
  const e = c.werteAus([], db, { personen: 6, budget: 7 });
  assert.equal(e.pfannen, 0);
  assert.deepEqual(e.einkauf, []);
});
