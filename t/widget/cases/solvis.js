// Fälle für die Solvis-Kachel. Anlass (23.09.2026): die Zeile "Ertrag" zeigte
// den Gesamtzähler der Anlage (48947 kWh seit Inbetriebnahme) statt des
// Tagesertrags. `r.reihen` sind die Zeilen [{ k, v }] der Kachel.

const zeile = (r, k) => r.reihen.find((z) => z.k === k);

// Stand wie auf dem Handy-Bild vom 03.12.2026, 23:36: Solar ruht, Brenner aus.
const NACHT = { "A01.Pumpe_Solar": "off", "SL.Solarleistung_kW": "0", "S17.Durchfluss_Solarpanel": "0", "S08.Solarkollektortemperatur": "8.1", "S10.Aussentemperatur": "6.7", "A12.Brenner": "off", "S01.Warmwasserpuffer": "60.5", "S04.Heizungspuffertemperatur_oben": "41.9", "S09.Heizungspuffertemperatur_unten": "39.7", "S03.Speicherreferenztemperatur": "29.2", "S02.Warmwassertemperatur": "31.4", "S11.ZirkulationRuecklauftemperatur": "250", "S12.Vorlauftemperatur_HK1": "38.3", "S13.Vorlauftemperatur_HK2": "250", "statSE.Solarertrag_kWhToday": "0" };

module.exports = [
  {
    name: "userReading …Today vorhanden: Tagesertrag",
    fixture: "solvis",
    breite: 900,
    readings: {},
    pruefe(r, ok) {
      const z = zeile(r, "Ertrag heute");
      ok(z, "die Zeile heißt Ertrag heute");
      ok(z && z.v === "4kWh", `Wert 4 kWh (ist: ${z && z.v})`);
      ok(!r.reihen.some((x) => /48947/.test(x.v)), "der Gesamtzähler steht nirgends");
    },
  },
  {
    name: "nur statistics, kein userReading: Tageswert aus 'Day:'",
    fixture: "solvis",
    breite: 900,
    readings: { "statSE.Solarertrag_kWhToday": null, "statSE.Solarertrag_kWh": "Hour: 0 Day: 11 Month: 172 Year: 2235" },
    pruefe(r, ok) {
      const z = zeile(r, "Ertrag heute");
      ok(z && z.v === "11kWh", `Wert 11 kWh (ist: ${z && z.v})`);
    },
  },
  {
    name: "ohne Statistik: Gesamtzähler, ehrlich beschriftet",
    fixture: "solvis",
    breite: 900,
    readings: { "statSE.Solarertrag_kWhToday": null, "statSE.Solarertrag_kWh": null },
    pruefe(r, ok) {
      const z = zeile(r, "Ertrag gesamt");
      ok(z && /48947/.test(z.v), `Gesamtzähler als "Ertrag gesamt" (ist: ${z && z.v})`);
    },
  },
  // --- Handy-Ansicht (v0.40.5, 03.12.2026) -------------------------------
  // Anlass: nachts standen vier Solar-Nullen und zwei Striche (Zirkulation,
  // Heizkreis 2 ohne Fühler) auf der Kachel, die Speicherschichten ohne Namen.
  {
    name: "Handy, Solar ruht: eine Zeile statt Block, Striche weg, Schichten benannt",
    fixture: "solvis",
    breite: 400,
    readings: NACHT,
    pruefe(r, ok) {
      const s = r.solvis;
      ok(s.pills && !s.fuss, "Brenner/Außen stehen als Plaketten im Kopf, die Fußzeile ist weg");
      ok(s.ruht && !s.solar, "Solar ist eine Zeile, der Block ist ausgeblendet");
      ok(/Kollektor 8[.,]1 °C/.test(s.ruhtText) && /heute 0 kWh/.test(s.ruhtText), `Solar-Zeile nennt Kollektor und Tagesertrag (ist: ${s.ruhtText})`);
      ok(s.schichten.join("|") === "Warmwasser-Puffer|Heizung oben|Heizung unten|Speicher unten", `vier benannte Schichten (ist: ${s.schichten.join("|")})`);
      const da = r.reihen.filter((z) => z.s).map((z) => z.k);
      ok(da.join("|") === "Warmwasser|Vorlauf Heizkreis 1|Kurve HK2", `sichtbar sind genau die Zeilen mit Wert (ist: ${da.join("|")})`);
      const k = zeile(r, "Kurve HK2");
      ok(k && k.v === "+3", `Feineinstellung HK2 mit Vorzeichen (ist: ${k && k.v})`);
      ok(!zeile(r, "Kurve HK1"), "Heizkreis 1 im Standby: keine Kurven-Zeile");
    },
  },
  {
    name: "Handy, Solarpumpe läuft: der Solarblock steht da",
    fixture: "solvis",
    breite: 400,
    readings: { ...NACHT, "A01.Pumpe_Solar": "on", "SL.Solarleistung_kW": "2.4", "S17.Durchfluss_Solarpanel": "180", "S08.Solarkollektortemperatur": "71" },
    pruefe(r, ok) {
      ok(r.solvis.solar && !r.solvis.ruht, "Block sichtbar, Ruhe-Zeile weg");
      const z = zeile(r, "Leistung");
      ok(z && z.s, "Leistung ist sichtbar");
    },
  },
  {
    name: "breit: Anlagenschema unverändert, Kurve als Zeile bei Wärme",
    fixture: "solvis",
    breite: 900,
    readings: NACHT,
    pruefe(r, ok) {
      const s = r.solvis;
      ok(!s.pills && s.fuss && s.solar && !s.ruht, "keine Plaketten, Fußzeile und Solarblock wie bisher");
      ok(s.schichten.length === 0, "Schichtnamen nur schmal");
      const z = zeile(r, "Vorlauf Heizkreis 2");
      ok(z && z.s && z.v === "–", "Zeile ohne Fühler bleibt breit als Strich stehen");
      ok(zeile(r, "Kurve HK2") && zeile(r, "Kurve HK2").s, "Kurve HK2 steht bei Wärme");
    },
  },
  {
    name: "Handy-Breite: nichts ragt quer hinaus",
    fixture: "solvis",
    breite: 400,
    readings: {},
    pruefe(r, ok) {
      ok(zeile(r, "Ertrag heute"), "Ertrag heute steht auch schmal da");
    },
  },
];
