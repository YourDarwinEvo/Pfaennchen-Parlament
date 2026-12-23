import * as kern from "./core.js";
import { pfannenBild, plenum, grill, s } from "./bilder.js";
import { brechung } from "./glas.js";

const $ = (sel, wurzel = document) => wurzel.querySelector(sel);
const $$ = (sel, wurzel = document) => [...wurzel.querySelectorAll(sel)];

// Baut Elemente ohne innerHTML, damit Texte von Gästen nie als HTML gelesen werden.
function h(tag, attribute = {}, ...kinder) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attribute)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kinder.flat().filter((k) => k != null && k !== false));
  return el;
}

const zahlwort = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
const aufzaehlung = (liste) => new Intl.ListFormat("de", { type: "conjunction" }).format(liste);
const datumText = (iso) => {
  if (!iso) return "";
  const [j, m, t] = iso.split("-").map(Number);
  return new Date(j, m - 1, t).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
};

/* ---------- Zustand (nur in diesem Browser) ---------- */

const SCHLUESSEL = "pfaennchen-parlament-1";
const leer = () => ({
  abend: null, // selbst geplanter Abend
  einladung: null, // Abend, zu dem ich eingeladen bin
  ich: { id: kern.neueId(), name: "", ernaehrung: "alles", hinweis: "", wahl: {}, eigene: [] },
  antworten: [],
  finale: { personen: 0, budget: 7, gestrichen: [], erledigt: {}, extras: [] },
});
function lade() {
  const neu = leer();
  try {
    const alt = JSON.parse(localStorage.getItem(SCHLUESSEL));
    if (alt) return { ...neu, ...alt, ich: { ...neu.ich, ...alt.ich }, finale: { ...neu.finale, ...alt.finale } };
  } catch { /* kein Speicher oder beschädigt: frisch anfangen */ }
  return neu;
}
let zustand = lade();
let speicherWarnung = false;
function sichere() {
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify(zustand)); } catch {
    if (!speicherWarnung) melde("Dein Browser speichert nichts. Lass die Seite bis zum Senden offen.");
    speicherWarnung = true;
  }
}

/* ---------- Meldung, Teilen, Datei ---------- */

let meldungUhr;
function melde(text) {
  const el = $("#meldung");
  el.textContent = text;
  el.hidden = false;
  clearTimeout(meldungUhr);
  meldungUhr = setTimeout(() => { el.hidden = true; }, 5000);
}

const adresse = (code) => `${location.origin}${location.pathname}#${code}`;

async function kopiere(text, erfolg) {
  try {
    await navigator.clipboard.writeText(text);
    melde(erfolg);
  } catch {
    const dialog = $("#link-dialog");
    $("textarea", dialog).value = text;
    dialog.showModal();
    $("textarea", dialog).select();
  }
}

async function teile(text, erfolg) {
  if (navigator.share) {
    try { await navigator.share({ text }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  await kopiere(text, erfolg);
}

function speichereDatei(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = h("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/* ---------- Start ---------- */

function startSeite() {
  const reihe = ["alte-schule", "mittelmeer-mehrheit", "beeren-beschluss", "curry-kurier", "gruener-antrag", "pizza-protokoll",
    "garnelen-gremium", "salami-senat", "kuerbis-kompromiss", "hackordnung", "feigen-filibuster"]
    .map((id) => db.rezepte.get(id)).filter(Boolean);
  $("#plenum").replaceChildren(plenum(reihe.length ? reihe : [...db.rezepte.values()], db));
  const form = $("#abend-form");
  if (zustand.abend) {
    form.titel.value = zustand.abend.titel;
    form.datum.value = zustand.abend.datum;
    form.von.value = zustand.abend.von;
    if (zustand.finale.personen) form.personen.value = zustand.finale.personen;
  }
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    zustand.abend = {
      id: zustand.abend?.id ?? kern.neueId(),
      titel: form.titel.value.trim() || "Raclette-Abend", datum: form.datum.value, von: form.von.value.trim(),
    };
    zustand.einladung = null;
    if (form.personen.value) zustand.finale.personen = Number(form.personen.value);
    if (!zustand.ich.name) $("#senden-form").elements.name.value = zustand.ich.name = zustand.abend.von;
    sichere();
    zeigeEinladung();
    zeigeFinale();
    const a = zustand.abend;
    teile(
      `Raclette-Abend: ${a.titel}${a.datum ? ` am ${datumText(a.datum)}` : ""}. Such dir hier deine Pfännchen aus und schick mir deine Auswahl:\n${adresse(kern.codiereEinladung(a))}`,
      "Einladung kopiert. Jetzt in eure Gruppe einfügen.");
  });
}

/* ---------- Auswahl ---------- */

let filter = "alle";
const eigeneRezepte = () => zustand.ich.eigene.map((e) => kern.eigenesRezept(e, db));

const artZeichen = (r) => (r.art === "vegan" ? "vegan" : r.art === "vegetarisch" ? "vegetarisch" : null);
const zutatenNamen = (r) =>
  [...r.zutaten.map(([id]) => db.zutaten.get(id).name.split(/,| \(/)[0]), ...r.frei].join(", ");

function herz(aktiv, name, klick) {
  return h("button", { type: "button", class: "herz", "aria-pressed": String(aktiv), "aria-label": `${name} als Favorit`, onclick: klick },
    s("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" },
      s("path", { d: "M12 20.5C5 15.5 2.5 12 2.5 8.4 2.5 5.6 4.6 3.6 7.2 3.6c2 0 3.7 1.1 4.8 3 1.1-1.9 2.8-3 4.8-3 2.6 0 4.7 2 4.7 4.8 0 3.6-2.5 7.1-9.5 12.1Z" })));
}

function rezeptKarte(r) {
  const li = h("li", { class: "karte" });
  const wahl = zustand.ich.wahl;
  const herzKnopf = herz(wahl[r.key] === 2, r.name, () => { wahl[r.key] = wahl[r.key] === 2 ? 1 : 2; stand(); });
  const knopf = h("button", { type: "button", class: "karte__wahl", onclick: () => {
    if (wahl[r.key]) delete wahl[r.key]; else wahl[r.key] = 1;
    stand();
  } },
    pfannenBild(r, db),
    h("span", { class: "karte__text" },
      h("span", { class: "karte__name" }, r.name),
      h("span", { class: "karte__zutaten" }, zutatenNamen(r)),
      h("span", { class: "karte__info" }, [r.minuten && `${r.minuten} Min.`, artZeichen(r)].filter(Boolean).join(" · "))));
  function stand() {
    knopf.setAttribute("aria-pressed", String(!!wahl[r.key]));
    li.classList.toggle("ist-gewaehlt", !!wahl[r.key]);
    herzKnopf.hidden = !wahl[r.key];
    herzKnopf.setAttribute("aria-pressed", String(wahl[r.key] === 2));
    sichere();
    zeigeTablett();
  }
  stand();
  li.append(knopf, herzKnopf);
  return li;
}

function zeigeRezepte() {
  const { ernaehrung } = zustand.ich;
  const alle = [...db.rezepte.values()].filter((r) => kern.passt(r, ernaehrung));
  const kategorien = db.kategorien.filter((k) => alle.some((r) => r.kategorie === k.id));
  if (filter !== "alle" && !kategorien.some((k) => k.id === filter)) filter = "alle";

  $("#kategorien").replaceChildren(...[{ id: "alle", name: "Alle" }, ...kategorien].map((k) =>
    h("button", { type: "button", class: "chip", "aria-pressed": String(k.id === filter), "data-fokus": "kat-" + k.id,
      onclick: () => mitFokus(() => { filter = k.id; zeigeRezepte(); }) }, k.name)));
  $("#rezepte").replaceChildren(...kategorien.filter((k) => filter === "alle" || k.id === filter).map((k) =>
    h("section", { class: "gruppe", "aria-label": k.name },
      h("h2", {}, k.name),
      h("ul", { class: "karten" }, alle.filter((r) => r.kategorie === k.id).map(rezeptKarte)))));
}

function zeigeEigene() {
  $("#eigene-liste").replaceChildren(...zustand.ich.eigene.map((e, i) => {
    const r = kern.eigenesRezept(e, db);
    const neu = () => mitFokus(() => { sichere(); zeigeEigene(); zeigeTablett(); });
    const knopf = herz(e.favorit, e.name, () => { e.favorit = !e.favorit; neu(); });
    knopf.dataset.fokus = "eigen-" + i;
    return h("li", { class: "karte ist-gewaehlt" },
      h("div", { class: "karte__wahl" }, pfannenBild(r, db),
        h("span", { class: "karte__text" }, h("span", { class: "karte__name" }, e.name),
          h("span", { class: "karte__zutaten" }, zutatenNamen(r)),
          h("button", { type: "button", class: "textknopf", "aria-label": `${e.name} entfernen`,
            onclick: () => { zustand.ich.eigene.splice(i, 1); neu(); } }, "Entfernen"))),
      knopf);
  }));
}

const gueltigeWahl = () => Object.fromEntries(Object.entries(zustand.ich.wahl).filter(([id]) => db.rezepte.has(id)));

function zeigeTablett() {
  const werte = [...Object.values(gueltigeWahl()), ...zustand.ich.eigene.map((e) => (e.favorit ? 2 : 1))];
  const favoriten = werte.filter((w) => w > 1).length;
  $("#tablett").hidden = !werte.length;
  $("#tablett-text").textContent = zahlwort(werte.length, "Pfännchen", "Pfännchen") +
    (favoriten ? `, ${zahlwort(favoriten, "Favorit", "Favoriten")}` : "");
}

function zeigeEinladung() {
  const e = zustand.einladung ?? zustand.abend;
  const el = $("#einladung");
  el.hidden = !e;
  if (!e) return;
  el.replaceChildren(h("p", {}, h("b", {}, e.titel), e.datum ? `, ${datumText(e.datum)}` : "",
    zustand.einladung?.von ? `. ${e.von} freut sich auf deine Auswahl.` : ""));
}

function meineAntwort() {
  const { ich } = zustand;
  return { ...ich, wahl: gueltigeWahl(), zeit: Date.now(), abend: (zustand.einladung ?? zustand.abend)?.id ?? "" };
}

function wahlSeite() {
  $("#ernaehrung").replaceChildren(...Object.entries(kern.ERNAEHRUNG).map(([id, name]) =>
    h("label", {}, h("input", { type: "radio", name: "ernaehrung", value: id, checked: zustand.ich.ernaehrung === id, onchange: () => {
      zustand.ich.ernaehrung = id;
      const raus = Object.keys(gueltigeWahl()).filter((key) => !kern.passt(db.rezepte.get(key), id));
      raus.forEach((key) => delete zustand.ich.wahl[key]);
      if (raus.length) melde(`${zahlwort(raus.length, "Pfännchen passt", "Pfännchen passen")} nicht dazu und ${raus.length === 1 ? "wurde" : "wurden"} abgewählt.`);
      sichere();
      zeigeRezepte();
      zeigeTablett();
    } }), h("span", {}, name))));

  const eigene = $("#eigene-form");
  eigene.addEventListener("submit", (e) => {
    e.preventDefault();
    const zutaten = eigene.zutaten.value.split(/[,;\n]/).map((z) => z.trim().slice(0, 40)).filter(Boolean).slice(0, 10);
    if (!zutaten.length || !eigene.elements.name.value.trim()) return melde("Trag einen Namen und mindestens eine Zutat ein.");
    if (zustand.ich.eigene.length >= 12) return melde("Mehr als 12 eigene Pfännchen passen nicht in den Link.");
    zustand.ich.eigene.push({ name: eigene.elements.name.value.trim(), zutaten, suess: eigene.suess.checked, favorit: false });
    eigene.reset();
    sichere();
    zeigeEigene();
    zeigeTablett();
    melde("Dein Pfännchen ist dabei.");
  });

  const senden = $("#senden-form");
  senden.elements.name.value = zustand.ich.name;
  senden.hinweis.value = zustand.ich.hinweis;
  senden.addEventListener("input", () => {
    zustand.ich.name = senden.elements.name.value.trim();
    zustand.ich.hinweis = senden.hinweis.value.trim();
    sichere();
  });
  senden.addEventListener("submit", (e) => {
    e.preventDefault();
    const a = meineAntwort();
    const anzahl = Object.keys(a.wahl).length + a.eigene.length;
    if (!anzahl) return melde("Wähle zuerst mindestens ein Pfännchen aus.");
    if (!a.name) return melde("Trag deinen Namen ein.");
    const link = adresse(kern.codiereAntwort(a));
    const titel = (zustand.einladung ?? zustand.abend)?.titel;
    const text = `Meine Raclette-Auswahl${titel ? ` für „${titel}“` : ""} (${a.name}, ${anzahl} Pfännchen):\n${link}`;
    const weg = e.submitter?.value ?? "teilen";
    if (weg === "teilen") teile(text, "Kopiert. Jetzt in den Chat einfügen.");
    else if (weg === "kopieren") kopiere(text, "Link kopiert.");
    else if (weg === "datei") speichereDatei(`raclette-${kern.norm(a.name) || "auswahl"}.txt`, text);
    else { uebernimm({ antworten: [a], einladungen: [], defekt: 0 }); location.hash = "finale"; }
  });

  $("#zum-senden").addEventListener("click", () => {
    $("#senden").scrollIntoView();
    if (!senden.elements.name.value) senden.elements.name.focus({ preventScroll: true });
  });
  // Das Tablett verschwindet, sobald der Sendebereich im Bild ist.
  new IntersectionObserver(([x]) => $("#tablett").classList.toggle("ist-weg", x.isIntersecting), { rootMargin: "0px 0px -20% 0px" })
    .observe($("#senden"));
  zeigeEinladung();
  zeigeRezepte();
  zeigeEigene();
  zeigeTablett();
}

/* ---------- Finale ---------- */

let ergebnis;
const offeneDetails = new Set();

function mitFokus(tun) {
  const merker = document.activeElement?.dataset?.fokus;
  tun();
  if (merker) document.querySelector(`[data-fokus="${CSS.escape(merker)}"]`)?.focus({ preventScroll: true });
}

function uebernimm({ antworten, defekt }) {
  const { antworten: alle, bericht } = kern.fuegeZusammen(zustand.antworten, antworten);
  zustand.antworten = alle;
  sichere();
  zeigeFinale();
  const teile = [];
  if (bericht.neu.length) teile.push(`${aufzaehlung(bericht.neu)} ${bericht.neu.length === 1 ? "ist" : "sind"} dabei.`);
  if (bericht.ersetzt.length) teile.push(`Aktualisiert: ${aufzaehlung(bericht.ersetzt)}.`);
  if (!teile.length && bericht.unveraendert.length) teile.push("Diese Antworten waren schon da.");
  if (defekt) teile.push(`${zahlwort(defekt, "Link ist", "Links sind")} unvollständig. Bitte noch einmal ganz kopieren.`);
  melde(teile.join(" ") || "Darin steckt keine Auswahl. Kopiere die ganze Nachricht mit dem Link.");
  return !defekt && antworten.length > 0;
}

function zeigeGaeste() {
  const namen = zustand.antworten.map((a) => kern.norm(a.name));
  $("#gaeste").replaceChildren(...zustand.antworten.map((a, i) => {
    const anmerkungen = [
      a.ernaehrung !== "alles" && kern.ERNAEHRUNG[a.ernaehrung],
      a.hinweis && `Unverträglich: ${a.hinweis}`,
      namen.indexOf(namen[i]) !== namen.lastIndexOf(namen[i]) && "Name kommt doppelt vor",
      zustand.abend && a.abend && a.abend !== zustand.abend.id && "Gehört zu einem anderen Abend",
    ].filter(Boolean);
    return h("li", { class: "gast" },
      h("span", {}, h("b", {}, a.name), ` ${Object.keys(a.wahl).length + a.eigene.length} Pfännchen`,
        anmerkungen.length > 0 && h("small", {}, anmerkungen.join(" · "))),
      h("button", { type: "button", class: "textknopf", "aria-label": `${a.name} entfernen`, onclick: () => {
        zustand.antworten = zustand.antworten.filter((x) => x.id !== a.id);
        sichere();
        zeigeFinale();
        melde(`${a.name} ist nicht mehr in der Runde. Prüfe die Personenzahl.`);
      } }, "Entfernen"));
  }));
}

const lieblingsRezept = (a) => {
  const kandidaten = [...Object.entries(a.wahl), ...a.eigene.map((e) => [kern.eigenesRezept(e, db).key, e.favorit ? 2 : 1])]
    .map(([key, w]) => [ergebnis.aktiv.find((r) => r.rezept.key === key)?.rezept, w]).filter(([r]) => r);
  return kandidaten.sort((x, y) => y[1] - x[1])[0]?.[0];
};

function rangZeile(e) {
  const r = e.rezept;
  const details = h("details", { open: offeneDetails.has(r.key), ontoggle: (ev) => offeneDetails[ev.target.open ? "add" : "delete"](r.key) },
    h("summary", { "data-fokus": "det-" + r.key }, "Rezept"),
    h("ul", { class: "mengen" },
      r.zutaten.map(([id, m]) => h("li", {}, kern.zutatText(db.zutaten.get(id), m))), r.frei.map((t) => h("li", {}, t))),
    r.anleitung && h("p", {}, r.anleitung),
    r.eigen && h("p", {}, "Eigenes Pfännchen. Bei bekannten Zutaten rechnen wir mit üblichen Mengen, den Rest schätzt ihr selbst."),
    r.enthaelt.length > 0 && h("p", { class: "klein" }, `Enthält ${aufzaehlung(r.enthaelt)}. Ohne Gewähr, bitte Packung prüfen.`));
  return h("li", { class: "rang__zeile" + (e.gestrichen ? " ist-gestrichen" : " ist-gewaehlt") },
    pfannenBild(r, db),
    h("div", { class: "rang__text" },
      h("h3", {}, r.name),
      h("p", {}, `${aufzaehlung(e.stimmen)}${e.favoriten ? ` · ${zahlwort(e.favoriten, "Favorit", "Favoriten")}` : ""}`),
      !e.gestrichen && h("p", { class: "rang__zahl" }, `${e.pfannen} Pfännchen einplanen`),
      details),
    h("button", { type: "button", class: "textknopf", "data-fokus": "str-" + r.key,
      "aria-label": `${r.name} ${e.gestrichen ? "zurückholen" : "streichen"}`,
      onclick: () => mitFokus(() => {
        const g = zustand.finale.gestrichen;
        zustand.finale.gestrichen = e.gestrichen ? g.filter((k) => k !== r.key) : [...g, r.key];
        sichere();
        zeigeFinale();
      }) }, e.gestrichen ? "Zurückholen" : "Streichen"));
}

const einzelne = () => ergebnis.aktiv.filter((e) => e.stimmen.length === 1 && !e.favoriten);

function zeigeFinale() {
  const f = zustand.finale;
  ergebnis = kern.werteAus(zustand.antworten, db, f);
  $("#finale-titel").textContent = zustand.abend ? `Finale: ${zustand.abend.titel}` : "Finale";
  zeigeGaeste();
  const da = zustand.antworten.length > 0;
  $("#ergebnis").hidden = !da;
  $("#finale-leer").hidden = da;
  if (!da) return;

  $('[data-zaehler="personen"] output').textContent = ergebnis.personen;
  $('[data-zaehler="budget"] output').textContent = f.budget;
  $("#runde-text").textContent = `${zahlwort(ergebnis.pfannen, "Pfännchen", "Pfännchen")} für ${zahlwort(ergebnis.personen, "Person", "Personen")}, dazu etwa ${ergebnis.kaeseProPerson} g Käse pro Kopf.` +
    (ergebnis.ohneAntwort ? ` ${zahlwort(ergebnis.ohneAntwort, "Person ohne Rückmeldung zählt", "Personen ohne Rückmeldung zählen")} mit dem Durchschnitt.` : "");

  const hinweise = zustand.antworten.filter((a) => a.hinweis).map((a) => `${a.name} verträgt nicht: ${a.hinweis}`);
  for (const name of ergebnis.ohneAngebot) hinweise.push(`Für ${name} ist kein passendes Pfännchen übrig. Hol ein Rezept zurück.`);
  if (ergebnis.unbekannt.length) hinweise.push(`${zahlwort(ergebnis.unbekannt.length, "gewähltes Rezept fehlt", "gewählte Rezepte fehlen")} in dieser Fassung der Seite. Lade sie neu.`);
  $("#hinweise").replaceChildren(...hinweise.map((t) => h("p", { class: "hinweis" }, t)));

  const plaetze = [...zustand.antworten.map((a) => ({ name: a.name, rezept: lieblingsRezept(a) })),
    ...Array.from({ length: ergebnis.ohneAntwort }, () => ({ name: "offen", rezept: null }))];
  const gruppen = [];
  const jeGrill = Math.ceil(plaetze.length / Math.ceil(plaetze.length / 8));
  for (let i = 0; i < plaetze.length; i += jeGrill) gruppen.push(plaetze.slice(i, i + jeGrill));
  $("#grills").replaceChildren(...gruppen.map((g, i) =>
    grill(g, db, gruppen.length > 1 ? `Grill ${i + 1}` : `${ergebnis.pfannen} Pfännchen`, `Raclette-Grill mit Plätzen für ${aufzaehlung(g.map((p) => p.name))}`)));

  $("#rezepte-text").textContent = `${zahlwort(ergebnis.aktiv.length, "Rezept", "Rezepte")}, sortiert nach Stimmen. Je weniger Rezepte, desto kürzer der Einkauf.`;
  const e1 = einzelne().length;
  const knopf = $("#einzelne-streichen");
  knopf.hidden = !e1 || e1 === ergebnis.aktiv.length || zustand.antworten.length < 3;
  knopf.textContent = `${zahlwort(e1, "Rezept", "Rezepte")} mit nur einer Stimme streichen`;
  $("#rang").replaceChildren(...ergebnis.rezepte.map(rangZeile));
  $("#vorbereitung").replaceChildren(...ergebnis.vorbereitung.flatMap((v) => [h("dt", {}, v.name), h("dd", {}, v.text)]));
  zeigeEinkauf();
}

function listenZeile({ id, name, kauf = "", bedarf = "", rezepte }, stempel, entfernen) {
  return h("li", {},
    h("label", { class: "haken" },
      h("input", { type: "checkbox", checked: zustand.finale.erledigt[id] === stempel, "data-fokus": "ek-" + id, onchange: (e) => {
        if (e.target.checked) zustand.finale.erledigt[id] = stempel; else delete zustand.finale.erledigt[id];
        sichere();
      } }),
      h("span", { title: rezepte ? `Für ${rezepte.join(", ")}` : null }, h("b", {}, name), kauf && h("span", { class: "kauf" }, kauf), bedarf && h("small", {}, bedarf))),
    entfernen);
}

function zeigeEinkauf() {
  const { extras } = zustand.finale;
  const posten = ergebnis.einkauf.reduce((n, b) => n + b.posten.length, 0);
  $("#einkauf-text").textContent = `${zahlwort(posten, "Zutat", "Zutaten")} für ${zahlwort(ergebnis.personen, "Person", "Personen")}. Ändern sich Mengen, verschwindet der Haken wieder.`;
  $("#einkauf").replaceChildren(
    ...ergebnis.einkauf.map((b) => h("section", {}, h("h3", {}, b.name), h("ul", {}, b.posten.map((p) => listenZeile(p, p.kauf))))),
    ...(extras.length ? [h("section", {}, h("h3", {}, "Ergänzt"), h("ul", {}, extras.map((name, i) =>
      listenZeile({ id: "extra:" + name, name }, "ja", h("button", { type: "button", class: "textknopf", "aria-label": `${name} entfernen`, onclick: () => {
        extras.splice(i, 1);
        sichere();
        zeigeEinkauf();
      } }, "Entfernen")))))] : []));
}

const speiseTitel = () => zustand.abend?.titel ?? "Raclette-Abend";
const speiseGruppen = () => [...db.kategorien, { id: "eigene", name: "Eigene Kreationen" }]
  .map((k) => ({ name: k.name, rezepte: ergebnis.aktiv.map((e) => e.rezept).filter((r) => r.kategorie === k.id) }))
  .filter((g) => g.rezepte.length);

function listeAlsText() {
  const teile = ergebnis.einkauf.map((b) => `${b.name}\n` + b.posten.map((p) => `- ${p.name}: ${p.kauf}`).join("\n"));
  if (zustand.finale.extras.length) teile.push("Ergänzt\n" + zustand.finale.extras.map((x) => `- ${x}`).join("\n"));
  return `Einkaufsliste ${speiseTitel()} (${zahlwort(ergebnis.personen, "Person", "Personen")})\n\n${teile.join("\n\n")}`;
}

function drucke(klasse, ...inhalt) {
  $("#druck").replaceChildren(h("div", { class: klasse }, ...inhalt));
  window.print();
}

const aktionen = {
  "liste-teilen": () => teile(listeAlsText(), "Einkaufsliste kopiert."),
  "liste-drucken": () => drucke("druck-liste",
    h("h1", {}, "Einkaufsliste"), h("p", {}, `${speiseTitel()}, ${zahlwort(ergebnis.personen, "Person", "Personen")}`),
    h("div", { class: "druck-spalten" },
      [...ergebnis.einkauf, ...(zustand.finale.extras.length ? [{ name: "Ergänzt", posten: zustand.finale.extras.map((name) => ({ name, kauf: "" })) }] : [])]
        .map((b) => h("section", {}, h("h2", {}, b.name), h("ul", {}, b.posten.map((p) => h("li", {}, h("b", {}, p.name), " ", p.kauf))))))),
  "karte-drucken": () => drucke("druck-karte" + (ergebnis.aktiv.length > 16 ? " ist-lang" : ""),
    h("img", { src: "img/logo.svg", alt: "" }), h("h1", {}, speiseTitel()),
    zustand.abend?.datum && h("p", { class: "druck-datum" }, datumText(zustand.abend.datum)),
    h("div", { class: "druck-spalten" }, speiseGruppen().map((g) => h("section", {}, h("h2", {}, g.name),
      g.rezepte.map((r) => h("div", { class: "gericht" }, h("h3", {}, r.name, artZeichen(r) && h("small", {}, artZeichen(r))), h("p", {}, zutatenNamen(r)))))))),
  "karte-teilen": () => teile(`Speisekarte ${speiseTitel()}\n\n` +
    speiseGruppen().map((g) => `${g.name}\n` + g.rezepte.map((r) => `- ${r.name}: ${zutatenNamen(r)}`).join("\n")).join("\n\n"), "Speisekarte kopiert."),
  sichern: () => speichereDatei("raclette-alle-antworten.txt", zustand.antworten.map((a) => `${a.name}: ${kern.codiereAntwort(a)}`).join("\n")),
  leeren: () => {
    if (!confirm("Alle Antworten, die Einkaufsliste und den geplanten Abend in diesem Browser löschen? Deine eigene Auswahl bleibt.")) return;
    zustand.antworten = [];
    zustand.finale = leer().finale;
    zustand.abend = null;
    $("#abend-form").reset();
    sichere();
    zeigeEinladung();
    zeigeFinale();
    window.scrollTo(0, 0);
  },
};

function finaleSeite() {
  const text = $("#sammeln-text");
  $("#sammeln-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (uebernimm(kern.leseCodes(text.value))) text.value = "";
  });
  $("#sammeln-datei").addEventListener("change", async (e) => {
    const inhalte = await Promise.all([...e.target.files].map((d) => d.text()));
    e.target.value = "";
    if (inhalte.length) uebernimm(kern.leseCodes(inhalte.join("\n")));
  });
  $$("[data-zaehler]").forEach((el) => el.addEventListener("click", (e) => {
    const schritt = Number(e.target.dataset.schritt);
    if (!schritt) return;
    const f = zustand.finale;
    if (el.dataset.zaehler === "personen") {
      const min = zustand.antworten.length;
      if (ergebnis.personen + schritt < min) return melde("Weniger geht nicht: So viele haben schon geantwortet. Entferne zuerst eine Antwort.");
      f.personen = Math.min(60, ergebnis.personen + schritt);
    } else f.budget = Math.min(12, Math.max(3, f.budget + schritt));
    sichere();
    zeigeFinale();
  }));
  $("#einzelne-streichen").addEventListener("click", () => {
    zustand.finale.gestrichen.push(...einzelne().map((e) => e.rezept.key));
    sichere();
    zeigeFinale();
  });
  $("#extra-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const { extras } = zustand.finale;
    for (const t of e.target.text.value.split(",").map((x) => x.trim()).filter(Boolean)) if (!extras.includes(t)) extras.push(t);
    e.target.reset();
    sichere();
    zeigeEinkauf();
  });
  $$("[data-aktion]").forEach((b) => b.addEventListener("click", () => aktionen[b.dataset.aktion]()));
  zeigeFinale();
}

/* ---------- Seitenwechsel über die Adresse ---------- */

function gehe() {
  const hash = decodeURIComponent(location.hash.slice(1));
  if (/^PP[AE]1-/.test(hash)) {
    const codes = kern.leseCodes(hash);
    if (codes.einladungen.length) {
      const [e] = codes.einladungen;
      // Die eigene Einladung nicht als fremde behandeln.
      zustand.einladung = e.id === zustand.abend?.id ? null : e;
      sichere();
      zeigeEinladung();
      history.replaceState(null, "", "#wahl");
    } else {
      const eigene = codes.antworten[0]?.id === zustand.ich.id;
      history.replaceState(null, "", "#finale");
      uebernimm(codes);
      if (eigene) melde("Das ist deine eigene Auswahl. Sie liegt jetzt in deinem Finale.");
    }
  }
  const ziel = location.hash.slice(1);
  const seite = $(`[data-seite="${CSS.escape(ziel)}"]`) ? ziel : "start";
  $$("[data-seite]").forEach((el) => { el.hidden = el.dataset.seite !== seite; });
  $$(".nav a").forEach((a) => {
    if (a.hash === "#" + seite) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  const namen = { start: "", wahl: "Auswählen – ", finale: "Finale – ", hilfe: "Hilfe – " };
  document.title = namen[seite] + "Pfännchen-Parlament";
  window.scrollTo({ top: 0, behavior: "instant" });
}

/* ---------- Los geht's ---------- */

let db;
async function los() {
  const hole = async (datei) => {
    const antwort = await fetch(`data/${datei}.json`, { cache: "no-cache" });
    if (!antwort.ok) throw new Error(`${datei}.json: ${antwort.status}`);
    return antwort.json();
  };
  try {
    const [rezepte, zutaten] = await Promise.all([hole("rezepte"), hole("zutaten")]);
    db = kern.baueDatenbank(rezepte, zutaten);
  } catch (e) {
    console.error(e);
    const el = $("#ladefehler");
    el.textContent = "Die Rezepte konnten nicht geladen werden. Prüfe deine Verbindung und lade die Seite neu.";
    el.hidden = false;
    return;
  }
  db.fehler.forEach((f) => console.warn("Rezeptdatenbank:", f));
  startSeite();
  wahlSeite();
  finaleSeite();
  gehe();
  window.addEventListener("hashchange", gehe);
  $("[data-sprung]").addEventListener("click", (e) => { e.preventDefault(); $("#inhalt").focus(); });
  brechung($$(".nav, .tablett, .meldung"));
}
los();
