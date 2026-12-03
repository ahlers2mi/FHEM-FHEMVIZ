/*
 * FHEMVIZ - Solvis-Heizung/Solarthermie (v0.34.15, Handy-Ansicht v0.40.5).
 * Anlagenschema-Kachel fuer ein SolvisClient-Geraet: Solar (Kollektor/
 * Leistung/Ertrag/Durchfluss) links, Schichtspeicher (oben/mitte/unten) als
 * Zylinder in der Mitte, Verbraucher (Warmwasser/Heizkreise) rechts,
 * Aussentemperatur + Brenner in der Fusszeile.
 *
 * Readings werden ueber die modul-festen Praefixe gefunden (S01..S18, SL,
 * SE, A01, A12 - unabhaengig vom deutschen Suffix). Aktivierung:
 * attr <geraet> vizWidget solvis. Empfehlung: vizSize 2x2.
 * Sensorwert 250 = "nicht verbunden" -> wird als "–" gezeigt.
 *
 * Handy-Ansicht (schmaler als 520 px, seit v0.40.5): dieselbe Kachel, per CSS
 * umgestellt - Brenner und Aussentemperatur als Plaketten im Kopf, der
 * Speicher als beschriftete Schichten ueber die volle Breite, die Waerme-
 * Werte als Kacheln zu zweit, Zeilen ohne Fuehler fallen weg, und der
 * Solarblock schrumpft auf eine Zeile, solange die Solarpumpe steht.
 * Die breite Ansicht (Tablet/TV) bleibt das dreispaltige Anlagenschema.
 *
 * Feineinstellung der Heizkurve (C09 = HK1, C15 = HK2) steht als Zeile
 * "Kurve HK n" bei der Waerme - nur fuer Heizkreise, die nicht im Standby
 * sind (C06/C12 Anlagenmodus).
 */

import { FhemvizWidget } from "./base-widget.js";

const SOLVIS_CSS = `
  .sv { }
  .sv-grid {
    display: grid; grid-template-columns: 1fr auto 1fr; gap: 14px;
    align-items: stretch; margin-top: 6px;
  }
  .sv-col { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
  .sv-h {
    font-size: 0.62rem; font-weight: 700; letter-spacing: 0.12em;
    text-transform: uppercase; color: var(--viz-muted, #77808c);
  }
  .sv-row { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; min-width: 0; }
  .sv-k { font-size: 0.8rem; color: var(--viz-muted, #77808c);
          overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sv-v { font-size: 1.05rem; font-weight: 600; flex-shrink: 0; font-variant-numeric: tabular-nums; }
  .sv-v .u { font-size: 0.7em; font-weight: 400; color: var(--viz-muted, #77808c); margin-left: 1px; }
  .sv-v.cold { color: var(--viz-action, #4c8dff); }
  .sv-v.warm { color: var(--viz-warn, #ffab40); }
  .sv-v.hot  { color: var(--viz-error, #ff5d5d); }
  .sv-v.off  { color: var(--viz-muted, #77808c); font-weight: 400; }

  /* Solarblock: Panel-Symbol, gruen wenn Solarpumpe laeuft */
  .sv-solar .sv-panel { width: 100%; height: 34px; color: var(--viz-muted, #77808c); }
  .sv.solar-on .sv-solar .sv-panel { color: var(--viz-ok, #34c77b); }
  .sv.solar-on .sv-solar .sv-h { color: var(--viz-ok, #34c77b); }

  /* Schichtspeicher als Zylinder. Der Verlauf wird aus den ECHTEN
   * Temperaturen gebaut (Inline-Style in render), nicht dekorativ gesetzt -
   * ein durchgehend heisser Speicher ist damit auf einen Blick zu sehen. */
  .sv-tank { display: flex; flex-direction: column; align-items: center; justify-content: center; }
  .sv-cyl {
    display: flex; flex-direction: column; justify-content: space-between;
    width: 66px; height: 100%; min-height: 150px; padding: 7px 0;
    border: 2px solid var(--viz-border, #262c35); border-radius: 16px;
    overflow: hidden;
  }
  .sv-cyl .seg { text-align: center;
    font-size: 0.9rem; font-weight: 700; font-variant-numeric: tabular-nums;
    color: var(--viz-text, #e8eaed); text-shadow: 0 1px 3px rgba(0,0,0,0.6); }
  .sv-tank .sv-cap { margin-top: 5px; font-size: 0.62rem; letter-spacing: 0.1em;
    text-transform: uppercase; color: var(--viz-muted, #77808c); }

  .sv-foot {
    display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    margin-top: 10px; padding-top: 8px; border-top: 1px solid var(--viz-border, #262c35);
    font-size: 0.8rem; color: var(--viz-muted, #77808c);
  }
  .sv-foot b { color: var(--viz-text, #e8eaed); font-weight: 600; }
  .sv-foot .on { color: var(--viz-ok, #34c77b); font-weight: 700; }

  :host([data-tv]) .sv-v { font-size: 1.3rem; }
  :host([data-tv]) .sv-cyl .seg { font-size: 1.15rem; }
  :host([data-tv]) .sv-foot { font-size: 1rem; }

  /* Nur in der Handy-Ansicht sichtbar */
  .sv-head { display: block; }
  .sv-pills, .sv-idle, .sv-cyl .sn, .sv-k .kx { display: none; }
  .sv-pill {
    font-size: 0.72rem; padding: 3px 10px; border-radius: 999px; white-space: nowrap;
    color: var(--viz-muted, #77808c); background: var(--viz-raised, #1c212a);
  }
  .sv-pill b { font-weight: 600; color: var(--viz-text, #e8eaed); }
  .sv-pill.on { color: var(--viz-ok, #34c77b); }
  .sv-pill.on b { color: var(--viz-ok, #34c77b); }
  .sv-pill.cold b { color: var(--viz-action, #4c8dff); }

  @media (max-width: 520px) {
    .sv-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .sv-pills { display: flex; gap: 6px; flex-shrink: 0; }
    .sv-foot { display: none; }

    .sv-grid { grid-template-columns: minmax(0, 1fr); gap: 12px; margin-top: 10px; }
    .sv-tank { order: -1; align-items: stretch; }
    .sv-tank .sv-cap { display: none; }
    .sv-cyl { width: 100%; min-height: 0; height: auto; padding: 0; border-radius: 12px; }
    .sv-cyl .seg {
      display: flex; justify-content: space-between; align-items: baseline; gap: 10px;
      padding: 9px 12px; font-size: 1.1rem;
    }
    .sv-cyl .sn {
      display: inline; font-size: 0.8rem; font-weight: 400;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }

    /* Waerme: Kacheln zu zweit, Zeilen ohne Fuehler fallen weg */
    .sv-load { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .sv-load .sv-h, .sv-row.na { display: none; }
    .sv-load .sv-row {
      flex-direction: column; align-items: flex-start; gap: 2px;
      padding: 9px 12px; border-radius: 10px; background: var(--viz-raised, #1c212a);
    }
    .sv-load .sv-row.wide { grid-column: 1 / -1; }
    .sv-load .sv-k { font-size: 0.74rem; max-width: 100%; }
    .sv-load .sv-k .kx { display: inline; }
    .sv-load .sv-v { font-size: 1.45rem; }

    /* Solar: steht die Pumpe, reicht eine Zeile */
    .sv:not(.solar-on) .sv-solar { display: none; }
    .sv:not(.solar-on) .sv-idle {
      display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      padding-top: 9px; margin-top: 12px; border-top: 1px solid var(--viz-border, #262c35);
      font-size: 0.8rem; color: var(--viz-muted, #77808c);
    }
    .sv-idle b { color: var(--viz-text, #e8eaed); font-weight: 600; }
  }
`;

export class FhemvizSolvis extends FhemvizWidget {
  /** Reading ueber Praefix finden (S04 -> "S04.Heizungspuffertemperatur_oben"). */
  _raw(prefix) {
    const r = this.device.readings || {};
    const key = Object.keys(r).find((k) => k === prefix || k.startsWith(prefix + "."));
    return key === undefined ? undefined : r[key];
  }

  _num(prefix) {
    const v = this._raw(prefix);
    if (v === undefined) return null;
    const n = parseFloat(String(v).replace(",", "."));
    return isNaN(n) ? null : n;
  }

  /** Temperatur formatieren; 250 (bzw. >=250) = nicht verbunden -> "–". */
  _temp(prefix, dec = 1) {
    const n = this._num(prefix);
    if (n === null || n >= 250) return { txt: "–", cls: "off" };
    let cls = "";
    if (n < 30) cls = "cold";
    else if (n < 55) cls = "";
    else if (n < 70) cls = "warm";
    else cls = "hot";
    return { txt: this.fmtNum(String(n), dec), cls, unit: "°C" };
  }

  /** kx = Vorsatz, der nur in der Handy-Ansicht vor der Beschriftung steht. */
  _row(k, prefix, dec = 1, kx = "", extra = "") {
    const t = this._temp(prefix, dec);
    const cls = "sv-row" + (t.txt === "–" ? " na" : "") + (extra ? " " + extra : "");
    return `<div class="${cls}"><span class="sv-k">${
      kx ? `<span class="kx">${this.escape(kx)} </span>` : ""
    }${this.escape(k)}</span>
      <span class="sv-v ${t.cls}">${t.txt}${t.unit && t.txt !== "–" ? `<span class="u">${t.unit}</span>` : ""}</span></div>`;
  }

  _valRow(k, prefix, unit, dec) {
    const n = this._num(prefix);
    const txt = n === null ? "–" : this.fmtNum(String(n), dec);
    return `<div class="sv-row"><span class="sv-k">${this.escape(k)}</span>
      <span class="sv-v">${txt}${n === null ? "" : `<span class="u">${unit}</span>`}</span></div>`;
  }

  /**
   * Feineinstellung der Heizkurve je Heizkreis: C09 (HK1) und C15 (HK2).
   * Ein Heizkreis im Standby (C06/C12) heizt nicht - seine Kurve sagt dann
   * nichts und bleibt weg. Rueckgabe: [{ k, txt }].
   */
  _kurven() {
    const out = [];
    [["C09", "C06", 1], ["C15", "C12", 2]].forEach(([fein, modus, nr]) => {
      const n = this._num(fein);
      if (n === null) return;
      if (/standby/i.test(this.plain(this._raw(modus)))) return;
      const r = Math.round(n);
      out.push({ k: `Kurve HK${nr}`, txt: (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r) });
    });
    return out;
  }

  /** Tagesertrag als Zahl (oder null) - fuer die einzeilige Solar-Anzeige. */
  _ertragHeute() {
    const r = this.device.readings || {};
    const keys = Object.keys(r);
    const zahl = (v) => {
      const n = parseFloat(String(v).replace(",", "."));
      return isNaN(n) ? null : n;
    };
    const today = keys.find((k) => /^statSE\.[^ ]*Today$/.test(k));
    if (today !== undefined && zahl(r[today]) !== null) return zahl(r[today]);
    const stat = keys.find((k) => /^statSE\.[^ ]*_kWh$/.test(k) || k === "statSE");
    const m = stat !== undefined && String(r[stat]).match(/Day:\s*([\d.,]+)/);
    return m ? zahl(m[1]) : null;
  }

  /**
   * Solarertrag des Tages. SE ist der Gesamtzaehler der Anlage (fuenfstellig,
   * seit Inbetriebnahme) und sagt auf der Kachel nichts. Den Tageswert legt
   * ein statistics-Geraet ab ("statSE.Solarertrag_kWh" = "Hour: 1 Day: 4
   * Month: …"); ein userReading "…Today" hat Vorrang, falls vorhanden.
   * Ohne beides bleibt es beim Gesamtzaehler, dann auch so beschriftet.
   */
  _ertragRow() {
    const r = this.device.readings || {};
    const keys = Object.keys(r);
    const zahl = (v) => {
      const n = parseFloat(String(v).replace(",", "."));
      return isNaN(n) ? null : n;
    };
    let heute = null;
    const today = keys.find((k) => /^statSE\.[^ ]*Today$/.test(k));
    if (today !== undefined) heute = zahl(r[today]);
    if (heute === null) {
      const stat = keys.find((k) => /^statSE\.[^ ]*_kWh$/.test(k) || k === "statSE");
      const m = stat !== undefined && String(r[stat]).match(/Day:\s*([\d.,]+)/);
      if (m) heute = zahl(m[1]);
    }
    if (heute === null) return this._valRow("Ertrag gesamt", "SE", "kWh", 0);
    return `<div class="sv-row"><span class="sv-k">Ertrag heute</span>
      <span class="sv-v">${this.fmtNum(String(heute), 0)}<span class="u">kWh</span></span></div>`;
  }

  /**
   * Farbe einer Speicherschicht aus ihrer eigenen Temperatur - stufenlos:
   * 25 °C = blau, 55 °C = orange, 95 °C = rot, dazwischen gemischt. Drei
   * feste Farbstufen wuerden einen komplett durchgeheizten Speicher (94/88/
   * 85/72 °C) als eine einzige rote Flaeche zeigen; so bleibt die Schichtung
   * sichtbar.
   */
  _segColor(n) {
    if (n === null || isNaN(n)) return "var(--viz-raised, #1c212a)";
    const p = (x) => Math.max(0, Math.min(100, Math.round(x)));
    const c =
      n <= 55
        ? `color-mix(in srgb, var(--viz-warn, #ffab40) ${p(
            ((n - 25) / 30) * 100
          )}%, var(--viz-action, #4c8dff))`
        : `color-mix(in srgb, var(--viz-error, #ff5d5d) ${p(
            ((n - 55) / 40) * 100
          )}%, var(--viz-warn, #ffab40))`;
    return `color-mix(in srgb, ${c} 52%, transparent)`;
  }

  render() {
    const solarOn = (this._num("A01") || 0) > 0 || (this._num("SL") || 0) > 0.1;
    const brenner = /^(on|an|1)$/i.test(this.plain(this._raw("A12")));
    // Schichtung von OBEN nach UNTEN, wie im Solvis-Anlagenschema:
    //   S01 Warmwasserpuffer (ganz oben)
    //   S04 Heizungspuffer oben
    //   S09 Heizungspuffer unten
    //   S03 Speicherreferenz (unten)
    // Frueher standen hier nur S04/S03/S09 - S03 und S09 waren vertauscht
    // (die Mitte war kaelter als der Boden) und S01, der heisseste und
    // wichtigste Wert, fehlte ganz.
    const schichten = [
      ["S01", "Warmwasserpuffer", "Warmwasser-Puffer"],
      ["S04", "Heizungspuffer oben", "Heizung oben"],
      ["S09", "Heizungspuffer unten", "Heizung unten"],
      ["S03", "Speicherreferenz", "Speicher unten"],
    ]
      .map(([p, name, kurz]) => ({ p, name, kurz, t: this._temp(p), n: this._num(p) }))
      .filter((s) => s.t.txt !== "–"); // nicht angeschlossene Fuehler weglassen
    const aussen = this._temp("S10");
    const kollektor = this._temp("S08");
    const heute = this._ertragHeute();

    // Waerme-Zeilen. In der Handy-Ansicht werden sie Kacheln zu zweit; ist
    // die Zahl der SICHTBAREN ungerade, nimmt die letzte die volle Breite.
    const waerme = [
      { k: "Warmwasser", p: "S02" },
      { k: "Zirkulation", p: "S11" },
      { k: "Heizkreis 1", p: "S12", kx: "Vorlauf" },
      { k: "Heizkreis 2", p: "S13", kx: "Vorlauf" },
    ].map((w) => ({ ...w, da: this._temp(w.p).txt !== "–" }));
    const kurven = this._kurven();
    const sichtbar = waerme.filter((w) => w.da).length + kurven.length;
    const ungerade = sichtbar % 2 === 1;
    const letzteTemp = kurven.length ? -1 : waerme.map((w) => w.da).lastIndexOf(true);
    const waermeHtml =
      waerme
        .map((w, i) => this._row(w.k, w.p, 1, w.kx || "", ungerade && i === letzteTemp ? "wide" : ""))
        .join("") +
      kurven
        .map(
          (c, i) =>
            `<div class="sv-row${ungerade && i === kurven.length - 1 ? " wide" : ""}"><span class="sv-k">${this.escape(
              c.k
            )}</span><span class="sv-v">${c.txt}</span></div>`
        )
        .join("");

    const panel = `<svg class="sv-panel" viewBox="0 0 60 20" fill="none" stroke="currentColor"
      stroke-width="1.4" aria-hidden="true">
      <rect x="1" y="1" width="58" height="18" rx="1.5"/>
      <line x1="15" y1="1" x2="15" y2="19"/><line x1="30" y1="1" x2="30" y2="19"/>
      <line x1="45" y1="1" x2="45" y2="19"/><line x1="1" y1="10" x2="59" y2="10"/></svg>`;

    return `
      <style>${SOLVIS_CSS}</style>
      <div class="card sv${solarOn ? " solar-on" : ""}">
        <div class="sv-head">
          <span class="label">${this.escape(this.displayName())}</span>
          <span class="sv-pills">
            <span class="sv-pill${brenner ? " on" : ""}">Brenner <b>${brenner ? "an" : "aus"}</b></span>
            ${
              aussen.txt !== "–"
                ? `<span class="sv-pill${aussen.cls === "cold" ? " cold" : ""}">Außen <b>${aussen.txt} °C</b></span>`
                : ""
            }
          </span>
        </div>
        <div class="sv-grid">
          <div class="sv-col sv-solar">
            <div class="sv-h">Solar</div>
            ${panel}
            ${this._row("Kollektor", "S08")}
            ${this._valRow("Leistung", "SL", "kW", 1)}
            ${this._ertragRow()}
            ${this._valRow("Durchfluss", "S17", "l/h", 0)}
          </div>
          <div class="sv-tank">
            <div class="sv-cyl" style="background:linear-gradient(180deg,${
              schichten.length
                ? schichten
                    .map(
                      (s, i) =>
                        `${this._segColor(s.n)} ${
                          schichten.length === 1
                            ? 100
                            : Math.round((i / (schichten.length - 1)) * 100)
                        }%`
                    )
                    .join(",")
                : "var(--viz-raised, #1c212a) 0%,var(--viz-raised, #1c212a) 100%"
            });">
              ${
                schichten.length
                  ? schichten
                      .map(
                        (s) =>
                          `<span class="seg" title="${this.escape(
                            s.name + " (" + s.p + ")"
                          )}"><span class="sn">${this.escape(s.kurz)}</span><span class="st">${s.t.txt}°</span></span>`
                      )
                      .join("")
                  : `<span class="seg">–</span>`
              }
            </div>
            <span class="sv-cap">Speicher</span>
          </div>
          <div class="sv-col sv-load">
            <div class="sv-h">Wärme</div>
            ${waermeHtml}
          </div>
        </div>
        <div class="sv-idle">
          <span>Solar ruht</span>
          <span>Kollektor <b>${kollektor.txt}${kollektor.txt !== "–" ? " °C" : ""}</b>${
            heute !== null ? ` · heute <b>${this.fmtNum(String(heute), 0)} kWh</b>` : ""
          }</span>
        </div>
        <div class="sv-foot">
          <span>Außen <b>${aussen.txt}${aussen.txt !== "–" ? " °C" : ""}</b></span>
          <span>Brenner <b class="${brenner ? "on" : ""}">${brenner ? "an" : "aus"}</b></span>
        </div>
      </div>`;
  }
}
