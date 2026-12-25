// "vizHero full" auf dem Handy: die Zeichnung verschwand (v0.41.1).
//
// Das Vollbild-Band war auf "ein Schirm minus Kopf minus 90 px" gedeckelt. Auf
// einem Handy mit hohem Kopf bleiben davon 320-400 px, die watertank-Kachel
// braucht für Warnzeile, Zahlen und vier Knöpfe aber schon rund 370 - und die
// Zeichnung ist das einzige Element, das nachgeben darf. Gemessen vor dem Fix:
// 412x640 -> Zeichnung 36 px hoch, 412x560 -> 0 px und 44 px Überlauf.
//
// Jetzt wächst das Band schmaler als 600 px mit seinem Inhalt. Geprüft wird
// bei kleiner Schirmhöhe: die Zeichnung behält ihr Seitenverhältnis
// (viewBox 220:108), nichts läuft aus der Karte, und breiter als 600 px gilt
// der Deckel weiter.

const fs = require("fs");
const path = require("path");

function bewaesserung(liste) {
  const fx = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "widget", "fixtures", "bewaesserung.json"), "utf8"));
  const d = new Date(), z = (n) => String(n).padStart(2, "0");
  const T = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:00`;
  const R = {};
  for (const [k, v] of Object.entries(fx.readings)) R[k] = { Value: String(v), Time: T };
  // Der Stand vom 25.12.2026: Warnzeile an, sechs Zahlen, vier Knöpfe.
  Object.assign(R, { rainCollectionAlert: { Value: "yes", Time: T }, rainSinceFill_mm: { Value: "9.63", Time: T },
                     harvest_today_l: { Value: "117.6", Time: T } });
  for (const g of liste) if ((g.Attributes.room || "").split(",").includes("FHEMVIZ->Solar")) g.Attributes.room = "FHEMVIZ->Stuff";
  liste.push({
    Name: fx.name, PossibleSets: "start stop startCircuit startIBCFill",
    Internals: { NAME: fx.name, TYPE: "Gartenbewaesserung", STATE: "initialized" },
    Readings: R, Attributes: { ...fx.attr, room: "FHEMVIZ->Solar" },
  });
}

const messe = (page) =>
  page.evaluate(() => {
    const band = document.querySelector(".viz-hero.full");
    if (!band || !band.firstElementChild || !band.firstElementChild.shadowRoot) return null;
    const k = band.firstElementChild;
    const s = k.shadowRoot.querySelector(".wt-schema"), c = k.shadowRoot.querySelector(".card");
    const r = s.getBoundingClientRect();
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => parseFloat(cs.getPropertyValue(n)) || 0;
    return {
      band: band.offsetHeight, svgB: Math.round(r.width), svgH: Math.round(r.height),
      ueberKarte: c.scrollHeight - c.clientHeight, ueberBand: band.scrollHeight - band.clientHeight,
      deckel: Math.round(v("--viz-vh") - v("--viz-header-h") - 90), breite: window.innerWidth,
    };
  });

module.exports = [
  {
    name: "Vollbild-Kachel auf dem Handy bei wenig Höhe: die Zeichnung bleibt, nichts läuft über",
    geraet: "handy",
    // Skin bento wie auf dem Handy des Nutzers - "zeilen" (Profil handy) kennt
    // kein Vollbild-Band.
    url: "?device=myViz&skin=bento",
    geraete: bewaesserung,
    async pruefe({ page, ok }) {
      await page.setViewportSize({ width: 412, height: 600 });
      await page.waitForTimeout(900);
      const m = await messe(page);
      ok(!!m, "das Vollbild-Band mit der watertank-Kachel ist da");
      if (!m) return;
      const soll = Math.round(m.svgB * 108 / 220);
      ok(m.svgH >= soll - 3, `Zeichnung ${m.svgB}×${m.svgH} px, aus der Breite wären es ${soll} (vor v0.41.1: 36 bzw. 0)`);
      ok(m.ueberKarte <= 1 && m.ueberBand <= 1, `nichts läuft über (Karte ${m.ueberKarte}, Band ${m.ueberBand} px)`);
      ok(m.band > m.deckel, `das Band darf höher sein als der Schirm-Deckel (${m.band} > ${m.deckel} px) - es wird gescrollt`);
    },
  },
  {
    name: "Vollbild-Kachel am Tablet: der Deckel 'ein Schirm' gilt weiter",
    geraet: "tablet",
    geraete: bewaesserung,
    async pruefe({ page, ok }) {
      const m = await messe(page);
      ok(!!m, "das Vollbild-Band mit der watertank-Kachel ist da");
      if (!m) return;
      ok(Math.abs(m.band - m.deckel) <= 2, `Band ${m.band} px = Deckel ${m.deckel} px bei ${m.breite} px Breite`);
      ok(m.svgH >= 100 && m.ueberKarte <= 1, `Zeichnung ${m.svgB}×${m.svgH} px, kein Überlauf`);
    },
  },
];
