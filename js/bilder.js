// Alle Zeichnungen entstehen aus den Zutaten: Farbe und Form stehen in zutaten.json.
// Neue Rezepte bekommen dadurch automatisch ein passendes Pfännchen.

const NS = "http://www.w3.org/2000/svg";

export function s(tag, attribute = {}, ...kinder) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attribute)) if (v != null) el.setAttribute(k, v);
  el.append(...kinder.filter((k) => k != null));
  return el;
}

function zufall(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const f = (x) => x.toFixed(1);

function belag(form, farbe, x, y, w, r) {
  const dreh = `translate(${f(x)} ${f(y)}) rotate(${f(w)})`;
  const g = s("g", { transform: dreh });
  if (form === "scheibe") g.append(s("circle", { r: 9 + r * 2, fill: farbe }), s("circle", { r: 5.5 + r, fill: "#fff", opacity: 0.28 }));
  else if (form === "wuerfel") g.append(s("rect", { x: -6.5, y: -6.5, width: 13, height: 13, rx: 3, fill: farbe }), s("rect", { x: -4.5, y: -4.5, width: 7, height: 3, rx: 1.5, fill: "#fff", opacity: 0.3 }));
  else if (form === "streifen") g.append(s("rect", { x: -13, y: -4, width: 26, height: 8, rx: 4, fill: farbe }), s("rect", { x: -9, y: -2.4, width: 15, height: 2, rx: 1, fill: "#fff", opacity: 0.3 }));
  else if (form === "ring") g.append(s("circle", { r: 7 + r * 2, fill: "none", stroke: farbe, "stroke-width": 4 }));
  else for (const [dx, dy] of [[-5, -3], [5, -4], [0, 5]]) g.append(s("circle", { cx: dx, cy: dy, r: 3.6 + r, fill: farbe }));
  return g;
}

// Pfännchen von oben, Mittelpunkt 0/0, Griff zeigt nach unten. Größe ca. 88 × 146.
export function pfanne(rezept, db, { inhalt = true } = {}) {
  const g = s("g", { class: "pf" });
  g.append(
    s("rect", { x: -7, y: 38, width: 14, height: 30, rx: 4, fill: "#5b4a45" }),
    s("rect", { x: -10, y: 54, width: 20, height: 48, rx: 10, fill: "#1f1514" }),
    s("rect", { x: -5.5, y: 60, width: 3.5, height: 32, rx: 1.75, fill: "#fff", opacity: 0.22 }),
    s("rect", { x: -44, y: -44, width: 88, height: 88, rx: 20, fill: "#1f1514" }),
    s("rect", { x: -38.5, y: -38.5, width: 77, height: 77, rx: 15, fill: "#3d2f2c" }),
    s("path", { d: "M-34 -20 Q-34 -34 -20 -34 H16", fill: "none", stroke: "#fff", "stroke-width": 2.5, "stroke-linecap": "round", opacity: 0.25 }),
  );
  if (!rezept || !inhalt) return g;

  const rnd = zufall(rezept.key);
  const zutaten = rezept.zutaten.map(([id]) => db.zutaten.get(id));
  const flaechig = zutaten.filter((z) => z.form === "klecks");
  const stuecke = zutaten.filter((z) => z.form !== "klecks" && z.form !== "schmelz");
  flaechig.forEach((z, i) => g.append(s("path", {
    d: "M-27 -8 C-31 -27 -10 -31 4 -27 C22 -32 33 -14 27 3 C33 20 16 32 1 27 C-17 33 -33 17 -27 -8Z",
    fill: z.farbe, transform: `rotate(${f(rnd() * 360)}) scale(${1.02 - i * 0.28})`,
  })));
  const plaetze = [-23, -7.5, 7.5, 23].flatMap((x) => [-23, -7.5, 7.5, 23].map((y) => [x, y]))
    .map((p) => [p, rnd()]).sort((a, b) => a[1] - b[1]).map(([p]) => p);
  const anzahl = stuecke.length ? Math.min(16, flaechig.length ? 9 : 14) : 0;
  const obenauf = [];
  for (let i = 0; i < anzahl; i++) {
    const z = stuecke[i % stuecke.length];
    const teil = belag(z.form, z.farbe, plaetze[i][0] + rnd() * 4 - 2, plaetze[i][1] + rnd() * 4 - 2, rnd() * 180, rnd());
    // Ein paar Stücke bleiben über dem Käse sichtbar.
    if (i < 6) obenauf.push(teil); else g.append(teil);
  }
  // Schmelzschicht: wird beim Auswählen per CSS eingeblendet.
  const farbe = zutaten.find((z) => z.form === "schmelz")?.farbe ?? flaechig[0]?.farbe ?? "#F7D98B";
  g.append(s("g", { class: "schmelz" },
    s("path", { d: "M-31 -14 C-36 -30 -20 -36 -8 -31 C4 -37 20 -36 29 -28 C37 -20 31 -8 33 3 C37 17 31 31 18 30 C10 38 -4 30 -12 32 C-27 37 -36 26 -31 12 C-37 4 -33 -5 -31 -14Z", fill: farbe }),
    s("path", { d: "M-20 -21 C-12 -27 4 -27 14 -24", fill: "none", stroke: "#fff", "stroke-width": 4, "stroke-linecap": "round", opacity: 0.6 }),
    s("circle", { cx: 12, cy: 9, r: 6.5, fill: "#a85b10", opacity: 0.2 }),
    s("circle", { cx: -14, cy: 14, r: 4.5, fill: "#a85b10", opacity: 0.2 }),
    s("circle", { cx: -9, cy: -6, r: 3, fill: "#a85b10", opacity: 0.18 }),
    s("circle", { cx: 21, cy: -9, r: 2.8, fill: "#a85b10", opacity: 0.18 }),
  ), ...obenauf);
  return g;
}

// Einzelnes Pfännchen für Rezeptkarten, Griff nach links.
export const pfannenBild = (rezept, db) =>
  s("svg", { viewBox: "-104 -46 150 92", class: "pfannenbild", "aria-hidden": "true", focusable: "false" },
    s("g", { transform: "rotate(90)" }, pfanne(rezept, db)));

// Sitzverteilung eines Parlaments, nur mit Pfännchen.
export function plenum(rezepte, db) {
  const svg = s("svg", { viewBox: "0 0 920 500", class: "plenum", "aria-hidden": "true", focusable: "false" });
  let i = 0;
  for (const [radius, sitze] of [[150, 6], [262, 10], [374, 14]]) {
    for (let k = 0; k < sitze; k++) {
      const winkel = Math.PI * (1 - (k + 0.5) / sitze);
      const x = 460 + Math.cos(winkel) * radius;
      const y = 470 - Math.sin(winkel) * radius;
      const sitz = s("g", { class: "sitz", style: `--i:${Math.round((k / sitze) * 14)}` }, pfanne(rezepte[i++ % rezepte.length], db));
      svg.append(s("g", { transform: `translate(${f(x)} ${f(y)}) rotate(${f(270 - (winkel * 180) / Math.PI)}) scale(0.72)` }, sitz));
    }
  }
  return svg;
}

// Raclette-Grill mit bis zu 8 Plätzen. plaetze: [{ name, rezept }] – ohne rezept bleibt das Pfännchen leer.
export function grill(plaetze, db, text, titel) {
  const svg = s("svg", { viewBox: "0 0 640 500", class: "grill", role: "img", "aria-label": titel });
  const spalten = [101, 247, 393, 539];
  const oben = Math.ceil(plaetze.length / 2);
  const reihe = (anzahl) => (anzahl === 1 ? [320] : anzahl === 2 ? [205, 435] : anzahl === 3 ? [140, 320, 500] : spalten);
  svg.append(s("rect", { x: 24, y: 178, width: 592, height: 160, rx: 58, fill: "#1f1514", opacity: 0.28 }));
  plaetze.forEach((p, i) => {
    const istOben = i < oben;
    const x = istOben ? reihe(oben)[i] : reihe(plaetze.length - oben)[i - oben];
    svg.append(s("g", { transform: istOben ? `translate(${x} 151) rotate(180)` : `translate(${x} 349)` },
      pfanne(p.rezept, db)));
    const name = [...p.name].length > 11 ? [...p.name].slice(0, 10).join("") + "…" : p.name;
    svg.append(s("text", { x, y: istOben ? 32 : 484, "text-anchor": "middle", class: "grill__name" }, name));
  });
  svg.append(
    s("rect", { x: 14, y: 182, width: 612, height: 136, rx: 48, fill: "#1f1514" }),
    s("rect", { x: 26, y: 192, width: 588, height: 116, rx: 40, fill: "#3a2b28" }),
  );
  for (let y = 210; y <= 290; y += 16) svg.append(s("line", { x1: 58, x2: 582, y1: y, y2: y, class: "grill__glut" }));
  svg.append(s("rect", { x: 170, y: 216, width: 300, height: 68, rx: 34, fill: "#1f1514" }),
    s("text", { x: 320, y: 261, "text-anchor": "middle", class: "grill__text" }, text));
  return svg;
}
