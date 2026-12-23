// Rechenlogik ohne Oberfläche: Codes, Zusammenführen, Mengen, Einkaufsliste.
// Läuft im Browser und in Node (siehe tests/).

export const ERNAEHRUNG = {
  alles: "Ich esse alles",
  pescetarisch: "Fisch ja, Fleisch nein",
  vegetarisch: "Vegetarisch",
  vegan: "Vegan",
};
const ERLAUBT = {
  alles: ["fleisch", "fisch", "vegetarisch", "vegan"],
  pescetarisch: ["fisch", "vegetarisch", "vegan"],
  vegetarisch: ["vegetarisch", "vegan"],
  vegan: ["vegan"],
};
const ARTEN = ["vegan", "vegetarisch", "fisch", "fleisch"];
const MAX_EIGENE = 12;
const MAX_ZUTATEN = 10;

/* ---------- Text ---------- */

export const norm = (text) =>
  String(text).toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .normalize("NFD").replace(/[^a-z0-9]/g, "");

const kurz = (wert, laenge) =>
  (typeof wert === "string" ? wert : "").replace(/\s+/g, " ").trim().slice(0, laenge);

/* ---------- Datenbank ---------- */

// Prüft die beiden JSON-Dateien. Fehlerhafte Rezepte werden übersprungen,
// damit ein Tippfehler nicht die ganze Seite lahmlegt.
export function baueDatenbank(rezeptDatei, zutatenDatei) {
  const fehler = [];
  const zutaten = new Map();
  const suche = new Map();

  for (const [id, z] of Object.entries(zutatenDatei.zutaten)) {
    const probleme = [];
    if (!z.name) probleme.push("name fehlt");
    if (!zutatenDatei.bereiche.includes(z.bereich)) probleme.push(`Bereich „${z.bereich}“ ist unbekannt`);
    if (!["g", "ml", "Stück"].includes(z.einheit)) probleme.push("einheit muss g, ml oder Stück sein");
    if (!ARTEN.includes(z.art)) probleme.push("art muss vegan, vegetarisch, fisch oder fleisch sein");
    if (!(z.standard > 0)) probleme.push("standard muss eine Zahl über 0 sein");
    if (!z.vorrat && !(z.packung?.menge > 0) && !(z.runden > 0)) probleme.push("packung, runden oder vorrat fehlt");
    if (probleme.length) { fehler.push(`Zutat „${id}“: ${probleme.join(", ")}`); continue; }
    zutaten.set(id, { id, ...z });
    for (const wort of [z.name, ...(z.auch ?? [])]) if (!suche.has(norm(wort))) suche.set(norm(wort), id);
  }

  const kategorien = rezeptDatei.kategorien;
  const rezepte = new Map();
  for (const r of rezeptDatei.rezepte) {
    const probleme = [];
    if (!/^[a-z0-9-]+$/.test(r.id ?? "")) probleme.push("id darf nur a–z, 0–9 und Bindestriche enthalten");
    if (rezepte.has(r.id)) probleme.push("id ist doppelt");
    if (!r.name) probleme.push("name fehlt");
    if (!kategorien.some((k) => k.id === r.kategorie)) probleme.push(`Kategorie „${r.kategorie}“ ist unbekannt`);
    const liste = Object.entries(r.zutaten ?? {});
    if (!liste.length) probleme.push("zutaten fehlen");
    for (const [z, menge] of liste) {
      if (!zutaten.has(z)) probleme.push(`Zutat „${z}“ steht nicht in zutaten.json`);
      if (!(menge > 0)) probleme.push(`Menge für „${z}“ fehlt`);
    }
    if (probleme.length) { fehler.push(`Rezept „${r.id ?? r.name}“: ${probleme.join(", ")}`); continue; }
    rezepte.set(r.id, ergaenze({
      key: r.id, name: r.name, kategorie: r.kategorie, minuten: r.minuten, anleitung: r.anleitung ?? "",
      zutaten: liste, frei: [], suess: !!kategorien.find((k) => k.id === r.kategorie).suess,
    }, zutaten));
  }
  return { zutaten, rezepte, kategorien, bereiche: zutatenDatei.bereiche, suche, fehler };
}

// Ernährungsart und Allergene ergeben sich aus den Zutaten.
function ergaenze(rezept, zutaten) {
  const liste = rezept.zutaten.map(([id]) => zutaten.get(id));
  rezept.art = rezept.frei.length ? null : ARTEN[Math.max(...liste.map((z) => ARTEN.indexOf(z.art)))];
  rezept.enthaelt = [...new Set(liste.flatMap((z) => z.enthaelt ?? []))];
  return rezept;
}

export const passt = (rezept, ernaehrung) =>
  ernaehrung === "alles" || !ernaehrung || ERLAUBT[ernaehrung].includes(rezept.art);

export function findeZutat(text, db) {
  const wort = norm(text);
  if (!wort) return null;
  if (db.suche.has(wort)) return db.suche.get(wort);
  const stamm = (w) => (w.length > 4 ? w.replace(/(en|er|n|e|s)$/, "") : w);
  for (const [k, id] of db.suche) if (stamm(k) === stamm(wort)) return id;
  return null;
}

// Eigenes Pfännchen eines Gasts in ein vollwertiges Rezept übersetzen.
export function eigenesRezept(eigen, db) {
  const zutaten = new Map();
  const frei = [];
  for (const text of eigen.zutaten) {
    const id = findeZutat(text, db);
    if (id) zutaten.set(id, db.zutaten.get(id).standard);
    else if (!frei.some((f) => norm(f) === norm(text))) frei.push(text);
  }
  const inhalt = [...zutaten.keys(), ...frei.map(norm)].sort().join("+");
  return ergaenze({
    key: `eigen:${norm(eigen.name)}:${inhalt}`, name: eigen.name, kategorie: eigen.suess ? "suess" : "eigene",
    eigen: true, minuten: null, anleitung: "", zutaten: [...zutaten], frei, suess: !!eigen.suess,
  }, db.zutaten);
}

/* ---------- Codes für Link und Datei ---------- */

const zuBase64 = (text) => {
  let bytes = "";
  for (const b of new TextEncoder().encode(text)) bytes += String.fromCharCode(b);
  return btoa(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const vonBase64 = (code) => {
  const roh = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(roh, (c) => c.charCodeAt(0)));
};

export const neueId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(36).padStart(2, "0")).join("");

// Antwort: { id, zeit, abend, name, ernaehrung, hinweis, wahl: {rezeptId: 1|2}, eigene: [...] }
export function codiereAntwort(a) {
  return "PPA1-" + zuBase64(JSON.stringify([
    a.id, a.zeit, a.abend ?? "", a.name, a.ernaehrung, a.hinweis ?? "",
    Object.entries(a.wahl).map(([id, w]) => (w > 1 ? id + "*" : id)).join(" "),
    a.eigene.map((e) => [e.name, e.zutaten, e.suess ? 1 : 0, e.favorit ? 1 : 0]),
  ]));
}

export function codiereEinladung(e) {
  return "PPE1-" + zuBase64(JSON.stringify([e.id, e.titel, e.datum ?? "", e.von ?? ""]));
}

function pruefeAntwort(d) {
  if (!Array.isArray(d) || typeof d[0] !== "string" || !d[0] || !Number.isFinite(d[1])) return null;
  const wahl = {};
  for (const teil of String(d[6] ?? "").split(" ").slice(0, 300)) {
    const treffer = /^([a-z0-9-]{1,60})(\*?)$/.exec(teil);
    if (treffer) wahl[treffer[1]] = treffer[2] ? 2 : 1;
  }
  const eigene = (Array.isArray(d[7]) ? d[7] : []).slice(0, MAX_EIGENE).flatMap((e) => {
    if (!Array.isArray(e) || !Array.isArray(e[1])) return [];
    const name = kurz(e[0], 40);
    const zutaten = e[1].slice(0, MAX_ZUTATEN).map((z) => kurz(z, 40)).filter(Boolean);
    return name && zutaten.length ? [{ name, zutaten, suess: !!e[2], favorit: !!e[3] }] : [];
  });
  return {
    id: kurz(d[0], 24), zeit: d[1], abend: kurz(d[2], 24), name: kurz(d[3], 30) || "Ohne Namen",
    ernaehrung: Object.hasOwn(ERNAEHRUNG, d[4]) ? d[4] : "alles", hinweis: kurz(d[5], 120), wahl, eigene,
  };
}

// Sucht in beliebigem Text (Chatverlauf, Datei, Link) nach Codes.
export function leseCodes(text) {
  const antworten = [];
  const einladungen = [];
  let defekt = 0;
  for (const [, art, code] of String(text).matchAll(/PP([AE])1-([A-Za-z0-9_-]+)/g)) {
    try {
      const daten = JSON.parse(vonBase64(code));
      if (art === "A") {
        const a = pruefeAntwort(daten);
        if (a) antworten.push(a); else defekt++;
      } else if (Array.isArray(daten) && kurz(daten[0], 24)) {
        einladungen.push({
          id: kurz(daten[0], 24), titel: kurz(daten[1], 60) || "Raclette-Abend",
          datum: /^\d{4}-\d{2}-\d{2}$/.test(daten[2]) ? daten[2] : "", von: kurz(daten[3], 30),
        });
      } else defekt++;
    } catch { defekt++; }
  }
  return { antworten, einladungen, defekt };
}

// Neue Antworten einsortieren. Pro Person (id) gilt die neueste Fassung.
export function fuegeZusammen(bestand, neue) {
  const nachId = new Map(bestand.map((a) => [a.id, a]));
  const bericht = { neu: [], ersetzt: [], unveraendert: [] };
  for (const a of neue) {
    const alt = nachId.get(a.id);
    if (alt && alt.zeit >= a.zeit) { bericht.unveraendert.push(a.name); continue; }
    bericht[alt ? "ersetzt" : "neu"].push(a.name);
    nachId.set(a.id, a);
  }
  return { antworten: [...nachId.values()], bericht };
}

/* ---------- Mengen ---------- */

const summe = (map) => [...map.values()].reduce((s, x) => s + x, 0);

function addiereAnteile(ziel, gewichte, budget) {
  const gesamt = summe(gewichte);
  if (!gesamt || !budget) return false;
  for (const [key, g] of gewichte) ziel.set(key, (ziel.get(key) ?? 0) + (g / gesamt) * budget);
  return true;
}

// Rundet Anteile auf ganze Pfännchen: Summe bleibt erhalten, jedes Rezept bekommt mindestens eins.
export function runde(anteile, ziel) {
  const werte = [...anteile].map(([key, x]) => ({ key, x, n: Math.max(1, Math.floor(x + 1e-9)) }));
  let rest = ziel - werte.reduce((s, w) => s + w.n, 0);
  while (rest > 0 && werte.length) {
    werte.reduce((a, b) => (b.x - b.n > a.x - a.n + 1e-9 ? b : a)).n++;
    rest--;
  }
  while (rest < 0) {
    const kandidaten = werte.filter((w) => w.n > 1);
    if (!kandidaten.length) break;
    kandidaten.reduce((a, b) => (b.n - b.x > a.n - a.x + 1e-9 ? b : a)).n--;
    rest++;
  }
  return new Map(werte.map((w) => [w.key, w.n]));
}

export function werteAus(antworten, db, { personen = 0, budget = 7, gestrichen = [] } = {}) {
  const weg = new Set(gestrichen);
  const rezepte = new Map();
  const unbekannt = new Set();

  const gaeste = antworten.map((a) => {
    const wahl = new Map();
    const stimme = (rezept, gewicht) => {
      const eintrag = rezepte.get(rezept.key) ??
        { rezept, stimmen: [], favoriten: 0, gestrichen: weg.has(rezept.key), pfannen: 0 };
      rezepte.set(rezept.key, eintrag);
      if (!wahl.has(rezept.key)) {
        eintrag.stimmen.push(a.name);
        if (gewicht > 1) eintrag.favoriten++;
      }
      wahl.set(rezept.key, Math.max(gewicht, wahl.get(rezept.key) ?? 0));
    };
    for (const [id, gewicht] of Object.entries(a.wahl)) {
      const rezept = db.rezepte.get(id);
      if (rezept) stimme(rezept, gewicht); else unbekannt.add(id);
    }
    for (const e of a.eigene) stimme(eigenesRezept(e, db), e.favorit ? 2 : 1);
    return { antwort: a, wahl };
  });

  const n = Math.max(personen, antworten.length);
  const anteile = new Map();
  const herzhaft = new Map();
  const offen = [];
  const teil = (wahl, suess) =>
    new Map([...wahl].filter(([key]) => !weg.has(key) && rezepte.get(key).rezept.suess === suess));

  // 1. Jede Person verteilt ihr Budget auf ihre eigene Auswahl, davon höchstens 1 süß.
  for (const { antwort, wahl } of gaeste) {
    const salzig = teil(wahl, false);
    const suess = teil(wahl, true);
    const fuerSuess = suess.size ? Math.min(1, budget) : 0;
    addiereAnteile(anteile, suess, fuerSuess);
    if (salzig.size) {
      addiereAnteile(anteile, salzig, budget - fuerSuess);
      addiereAnteile(herzhaft, salzig, budget - fuerSuess);
    } else offen.push({ antwort, suess, budget: budget - fuerSuess });
  }
  // 2. Wer nichts Herzhaftes (mehr) hat, isst beim Durchschnitt mit, soweit es zur Ernährung passt.
  const ohneAngebot = [];
  for (const { antwort, suess, budget: rest } of offen) {
    const passend = new Map([...herzhaft].filter(([key]) => passt(rezepte.get(key).rezept, antwort.ernaehrung)));
    if (!addiereAnteile(anteile, passend, rest) && !addiereAnteile(anteile, suess, rest) && rest) ohneAngebot.push(antwort.name);
  }
  // 3. Gäste ohne Rückmeldung zählen mit dem Durchschnitt der Gruppe.
  const ohneAntwort = n - antworten.length;
  if (ohneAntwort) addiereAnteile(anteile, new Map(anteile), ohneAntwort * budget);

  for (const [key, zahl] of runde(anteile, Math.round(summe(anteile)))) rezepte.get(key).pfannen = zahl;

  const punkte = (r) => r.stimmen.length + r.favoriten;
  const liste = [...rezepte.values()].sort((a, b) =>
    a.gestrichen - b.gestrichen || punkte(b) - punkte(a) || b.pfannen - a.pfannen ||
    a.rezept.name.localeCompare(b.rezept.name, "de"));

  const aktiv = liste.filter((r) => !r.gestrichen);
  const einkauf = kaufeEin(aktiv, db);
  return {
    rezepte: liste, aktiv, personen: n, ohneAntwort, ohneAngebot, unbekannt: [...unbekannt],
    pfannen: aktiv.reduce((s, r) => s + r.pfannen, 0),
    kaeseProPerson: n ? Math.round(einkauf.kaese / n) : 0,
    einkauf: einkauf.bereiche, vorbereitung: einkauf.vorbereitung,
  };
}

/* ---------- Einkaufsliste ---------- */

const zahl = (x) => x.toLocaleString("de-DE", { maximumFractionDigits: 2 });

export function menge(wert, einheit) {
  if (einheit === "g" && wert >= 1000) return `${zahl(wert / 1000)} kg`;
  if (einheit === "ml" && wert >= 1000) return `${zahl(wert / 1000)} l`;
  return `${zahl(wert)} ${einheit}`;
}

export function zutatText(zutat, wert) {
  if (zutat.vorrat) return `etwas ${zutat.name}`;
  if (zutat.einheit === "Stück") return `${zahl(wert)} ${wert === 1 ? zutat.einzahl ?? zutat.name : zutat.name}`;
  return `${menge(wert, zutat.einheit)} ${zutat.name}`;
}

export function kaufmenge(zutat, bedarf) {
  if (zutat.vorrat) return { kauf: "nach Geschmack", bedarf: "" };
  if (zutat.packung) {
    const p = zutat.packung;
    // Bis 5 % Fehlmenge lohnt keine weitere Packung.
    const anzahl = Math.max(1, Math.ceil(bedarf / p.menge - 0.05));
    const groesse = p.name === "Stück" || p.name === "Bund" || p.name === "Knolle" || p.name === "Kopf"
      ? "" : ` à ${menge(p.menge, zutat.einheit)}`;
    return {
      kauf: `${anzahl} ${anzahl === 1 ? p.name : p.plural}${groesse}`,
      bedarf: `Bedarf ca. ${menge(Math.ceil(bedarf / 5) * 5 || bedarf, zutat.einheit)}`,
    };
  }
  return { kauf: menge(Math.ceil(bedarf / zutat.runden) * zutat.runden, zutat.einheit), bedarf: "" };
}

function kaufeEin(aktiv, db) {
  const bedarf = new Map();
  const frei = new Map();
  for (const { rezept, pfannen } of aktiv) {
    for (const [id, proPfanne] of rezept.zutaten) {
      const b = bedarf.get(id) ?? { menge: 0, rezepte: [] };
      b.menge += proPfanne * pfannen;
      b.rezepte.push(rezept.name);
      bedarf.set(id, b);
    }
    for (const text of rezept.frei) {
      const f = frei.get(norm(text)) ?? { name: text, pfannen: 0, rezepte: [] };
      f.pfannen += pfannen;
      f.rezepte.push(rezept.name);
      frei.set(norm(text), f);
    }
  }
  const bereiche = db.bereiche.map((name) => ({ name, posten: [] }));
  const vorbereitung = [];
  let kaese = 0;
  for (const zutat of db.zutaten.values()) {
    const b = bedarf.get(zutat.id);
    if (!b) continue;
    if (zutat.kaese) kaese += b.menge;
    // Packungen à 10 Stück: Eier nicht auf 5 runden.
    const text = kaufmenge(zutat, b.menge);
    if (zutat.einheit === "Stück") text.bedarf = `Bedarf ${zahl(b.menge)} Stück`;
    bereiche.find((x) => x.name === zutat.bereich).posten.push({ id: zutat.id, name: zutat.name, ...text, rezepte: b.rezepte });
    if (zutat.vorbereitung) vorbereitung.push({ name: zutat.name, text: zutat.vorbereitung });
  }
  if (frei.size) {
    bereiche.push({
      name: "Aus eigenen Pfännchen",
      posten: [...frei].map(([id, f]) => ({
        id: "frei:" + id, name: f.name, kauf: `für ${f.pfannen} Pfännchen`, bedarf: "", rezepte: f.rezepte,
      })),
    });
  }
  return { bereiche: bereiche.filter((b) => b.posten.length), vorbereitung, kaese };
}
