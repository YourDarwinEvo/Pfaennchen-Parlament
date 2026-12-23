// Lichtbrechung an den Glaskanten. backdrop-filter mit SVG-Filter beherrscht nur Chromium;
// alle anderen Browser behalten die Milchglas-Variante aus dem CSS.

const chromium = /Chrome\//.test(navigator.userAgent) && CSS.supports("backdrop-filter", "url(#a)");
const NS = "http://www.w3.org/2000/svg";
let halter;
let zaehler = 0;

function karte(b, h, radius, rand) {
  const canvas = document.createElement("canvas");
  canvas.width = b;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const bild = ctx.createImageData(b, h);
  const d = bild.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < b; x++) {
      // Abstand zur Kante eines abgerundeten Rechtecks und Richtung nach außen
      const px = x + 0.5 - b / 2;
      const py = y + 0.5 - h / 2;
      const qx = Math.abs(px) - (b / 2 - radius);
      const qy = Math.abs(py) - (h / 2 - radius);
      const innen = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
      const tiefe = radius - innen - Math.min(Math.max(qx, qy), 0);
      let nx = 0, ny = 0;
      if (qx > 0 && qy > 0) { nx = qx / innen; ny = qy / innen; } else if (qx > qy) nx = 1; else ny = 1;
      const t = Math.min(Math.max(tiefe / rand, 0), 1);
      const kraft = (1 - Math.sqrt(1 - (1 - t) ** 2)) * 127;
      const i = (y * b + x) * 4;
      d[i] = 128 - Math.sign(px) * nx * kraft;
      d[i + 1] = 128 - Math.sign(py) * ny * kraft;
      d[i + 2] = 128;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(bild, 0, 0);
  return canvas.toDataURL();
}

function filter(id, b, h, radius) {
  document.getElementById(id)?.remove();
  const el = (tag, attr) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attr)) e.setAttribute(k, v);
    return e;
  };
  const f = el("filter", { id, x: 0, y: 0, width: b, height: h, filterUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" });
  f.append(
    el("feImage", { href: karte(b, h, radius, Math.min(26, h / 2)), x: 0, y: 0, width: b, height: h, result: "linse", preserveAspectRatio: "none" }),
    el("feDisplacementMap", { in: "SourceGraphic", in2: "linse", scale: 64, xChannelSelector: "R", yChannelSelector: "G" }),
  );
  halter.append(f);
}

export function brechung(elemente) {
  if (!chromium) return;
  halter ??= document.body.appendChild(Object.assign(document.createElementNS(NS, "svg"), {}));
  halter.setAttribute("aria-hidden", "true");
  halter.style.cssText = "position:absolute;width:0;height:0";
  for (const el of elemente) {
    const id = "linse-" + ++zaehler;
    let zuletzt = "";
    new ResizeObserver(() => {
      const b = Math.round(el.offsetWidth);
      const h = Math.round(el.offsetHeight);
      if (!b || !h || zuletzt === b + "x" + h) return;
      zuletzt = b + "x" + h;
      const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, b / 2, h / 2);
      filter(id, b, h, radius);
      el.style.backdropFilter = `url(#${id}) blur(5px) saturate(1.5)`;
    }).observe(el);
  }
}
