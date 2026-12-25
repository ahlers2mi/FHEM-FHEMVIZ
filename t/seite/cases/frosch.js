// Der Wetterfrosch (set <viz> frosch, v0.41.0; Zunge und doppelte Größe v0.41.2).
//
// Was schiefgehen kann: die Bilder fehlen (dann hüpft ein leerer Kasten), nach
// dem Lauf bleibt etwas zurück (Ebene, gekippte Kachel), ein zweiter Befehl
// startet einen zweiten Frosch - oder der Spaß wirft Fehler auf die Konsole.
// Geprüft wird im Zeitraffer (tempo 8), auf einer Kachel-Seite und auf der
// Lage-Seite, deren Meldungen im Light-DOM stehen.

const MODUL = "/fhem/fhemviz/js/frosch.js";

async function lauf({ page, ok }, was) {
  // Start ohne await: der Lauf wird unterwegs gemessen.
  await page.evaluate(async (m) => {
    const f = await import(m);
    window.__frosch = f;
    window.__lauf = f.froschLos({ tempo: 8, force: true });
    window.__zweiter = await f.froschLos({ tempo: 8, force: true });
  }, MODUL);
  await page.waitForTimeout(1500);
  const mitten = await page.evaluate(() => {
    const e = document.getElementById("viz-frosch");
    if (!e) return null;
    const app = document.getElementById("fhemviz-app");
    const gekippt = [...app.querySelectorAll(".viz-grid > *, .viz-hero > *, .lg-block, .lg-liste > *, .lg-uhr")]
      .filter((k) => /rotate/.test(k.style.transform)).length;
    return {
      laeuft: window.__frosch.froschLaeuft(),
      bilder: [...e.querySelectorAll(".vf-frosch img")].map((i) => i.naturalWidth),
      loecher: e.querySelectorAll(".vf-loch").length,
      flecken: e.querySelectorAll(".vf-fleck").length,
      zunge: e.querySelectorAll(".vf-zunge").length,
      // Sichtbare Höhe = Layout-Höhe mal Maßstab der Ebene (mit ?width= ist die
      // Seite skaliert, die Ebene skaliert mit). Nicht getBoundingClientRect
      // des Froschs: beim Landen wird er gestaucht, das Maß schwankte um 6 %.
      froschH: Math.round(e.querySelector(".vf-frosch").offsetHeight *
                          (e.offsetWidth ? e.getBoundingClientRect().width / e.offsetWidth : 1)), vh: window.innerHeight,
      fleckDaneben: (() => {
        // Jeder Abdeckfleck muss IN seiner Kachel liegen - mit falschem Maßstab
        // lagen sie als Balken daneben (erster Stand von v0.41.2).
        let n = 0;
        for (const g of e.querySelectorAll(".vf-geist")) {
          const G = g.getBoundingClientRect();
          for (const f of g.querySelectorAll(".vf-fleck")) {
            const r = f.getBoundingClientRect();
            if (r.width > G.width * 0.5 || r.height > G.height * 0.9) n++;
          }
        }
        return n;
      })(),
      zeichen: e.querySelectorAll(".vf-z").length,
      geister: e.querySelectorAll(".vf-geist").length,
      gekippt,
      klicks: getComputedStyle(e).pointerEvents,
    };
  });
  ok(!!mitten, `${was}: die Frosch-Ebene liegt über der Seite`);
  if (!mitten) return;
  ok(mitten.laeuft === true, `${was}: froschLaeuft() meldet den Lauf`);
  ok(mitten.bilder.length === 6 && mitten.bilder.every((b) => b > 0), `${was}: alle sechs Posen geladen (${mitten.bilder.join(",")})`);
  ok(mitten.loecher === 0 && mitten.zunge === 1, `${was}: keine Löcher mehr, dafür eine Zunge (v0.41.2)`);
  ok(mitten.flecken >= 4, `${was}: Zeichen wurden weggeschnappt bzw. abgedeckt (${mitten.flecken} Flecken)`);
  ok(mitten.zeichen >= 1, `${was}: der Rest purzelt (${mitten.zeichen})`);
  ok(mitten.fleckDaneben === 0, `${was}: kein Abdeckfleck ist ein Balken (${mitten.fleckDaneben})`);
  const soll = Math.round(Math.max(128, Math.min(300, mitten.vh * 0.24)));
  ok(Math.abs(mitten.froschH - soll) <= 2, `${was}: Frosch ${mitten.froschH} px hoch = 24 % von ${mitten.vh} px (bis v0.41.1: 12 %)`);
  ok(mitten.gekippt >= 1 && mitten.gekippt <= 3, `${was}: ${mitten.gekippt} Kachel(n) gekippt, höchstens drei`);
  ok(mitten.klicks === "none", `${was}: die Ebene fängt keine Klicks ab`);
  const zweiter = await page.evaluate(() => window.__zweiter);
  ok(zweiter === false, `${was}: ein zweiter Start während des Laufs wird abgelehnt`);

  const ende = await page.evaluate(async () => {
    const r = await window.__lauf;
    await new Promise((f) => setTimeout(f, 700));
    const app = document.getElementById("fhemviz-app");
    const rest = [...app.querySelectorAll("*")].filter((k) => k.style && (/rotate/.test(k.style.transform) || k.style.transition || k.style.transformOrigin)).length;
    return { r, ebene: !!document.getElementById("viz-frosch"), rest, laeuft: window.__frosch.froschLaeuft() };
  });
  ok(ende.r === true, `${was}: der Lauf endet mit true`);
  ok(!ende.ebene && ende.rest === 0 && ende.laeuft === false,
     `${was}: danach ist alles weg (Ebene ${ende.ebene}, Reste an Kacheln ${ende.rest})`);
}

module.exports = [
  {
    name: "Frosch auf einer Kachel-Seite: beißt, kippt, räumt auf",
    geraet: "tablet",
    async pruefe(t) {
      await t.h.timerStoppen();
      await lauf(t, "Kacheln");
    },
  },
  {
    name: "Frosch im TV-Modus",
    geraet: "tv",
    async pruefe(t) {
      await t.h.timerStoppen();
      await lauf(t, "TV");
    },
  },
];

// Die Lage-Seite (Skin signal) hat keine Kacheln im Shadow-DOM: Meldungsblock,
// Liste und Uhr stehen im Light-DOM. Fixture und Konfiguration kommen aus dem
// ersten Lage-Fall, damit beide dieselbe Seite prüfen.
const lage = require("./lage-liste.js")[0];
module.exports.push({
  name: "Frosch auf der Lage-Seite (Light-DOM)",
  geraet: lage.geraet, fixture: lage.fixture, config: lage.config, url: lage.url, geraete: lage.geraete,
  async pruefe(t) {
    await t.h.timerStoppen();
    await lauf(t, "Lage");
  },
});
