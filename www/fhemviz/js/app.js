/*
 * FHEMVIZ - App-Einstiegspunkt (v0.7.0).
 * Tablet-Modus: bedienbar, Raum-Tabs unten.
 * TV-/Kiosk-Modus (?mode=tv oder attr mode tv): keine Bedienelemente,
 * grosse Ziffern, Szenen-Rotation (attr tvScenes "Raum:Sek,Raum:Sek"),
 * Event-Uebernahme via "set <viz> scene <raum> [sek]" - die Readings
 * kommen live ueber den bestehenden inform-Kanal.
 */

import { FhemClient } from "./fhem-client.js";
import { Store } from "./store.js";
import {
  renderLayout,
  collectRooms,
  resolveRoom,
  setRoomPrefix,
  ALL_ROOMS,
  VIZ_ROOM_PREFIX,
} from "./layout.js";
import { registerCoreWidgets } from "./widgets/registry.js";
import { parseMeldung, renderLageListe } from "./lage-liste.js";
import { froschLos } from "./frosch.js";
import {
  vizColorFor,
  vizStatesInfo,
  vizAlertHit,
  vizCondHit,
  setWidgetSkinCss,
  setFlashMode,
} from "./widgets/base-widget.js";

// Muss zur Modul-Version aus "get config" passen. Weicht sie ab, haengt
// entweder der Browser-Cache (Strg+F5) oder das Modul wurde nach dem
// update nicht neu geladen (reload 98_FHEMVIZ).
const SPA_VERSION = "v0.41.2";

const el = (id) => document.getElementById(id);

let versionWarn = "";
let configWarn = "";
// Zeichenfehler bleiben stehen, bis die Seite neu geladen wird. Eine einfache
// setStatus-Meldung waere nach dem naechsten Geraete-Update wieder weg - und
// am Wandtablet ist die Statuszeile die einzige Stelle, an der man so etwas
// ueberhaupt sehen kann.
let renderWarn = "";

function setStatus(text, kind = "") {
  const s = el("viz-status");
  if (!s) return;
  const warn = [versionWarn, configWarn, renderWarn].filter(Boolean).join(" · ");
  s.textContent = warn ? `${text} · ${warn}` : text;
  s.className = "viz-status" + (warn ? " viz-error" : kind ? " viz-" + kind : "");
}

function applyTheme(theme) {
  const rootAttr = document.documentElement;
  if (theme === "light" || theme === "dark") rootAttr.dataset.theme = theme;
  else delete rootAttr.dataset.theme; // auto -> Systemvorgabe
}

/**
 * Skin (attr skin, URL ?skin= geht vor): alternative Optik OHNE das
 * bestehende Layout zu verlieren. "classic" = unveraendert, laedt nichts.
 * Je Skin bis zu zwei Dateien, beide optional:
 *   css/skin-<name>.css         - Seiten-Ebene (Raster, Tab-Leiste, Kopf)
 *   css/skin-<name>.widget.css  - Kachel-Innenleben (in jeden Shadow DOM)
 * Ausserdem: html[data-vizskin=<name>] fuer eigene Regeln, data-vizblur=0
 * schaltet Glas-/Blur-Effekte ab (attr skinBlur 0 - schwache Panels).
 */
const SKIN_NAME_RE = /^[a-z][a-z0-9_-]{0,31}$/;
/**
 * Skins, die auf einem anderen aufbauen (ab v0.40.0): dessen beide Dateien
 * werden VOR den eigenen geladen. Die Seiten-Regeln der Basis haengen an
 * html[data-vizskin="<basis>"] - der Selektor wird beim Laden auf den
 * abgeleiteten Namen umgeschrieben, damit sie auch dort greifen. So muss
 * "signal" Raster, Raum-Schiene und Glas von "bento" nicht kopieren.
 */
const SKIN_BASIS = { signal: "bento" };

async function applySkin(urlSkin, cfg) {
  const root = document.documentElement;
  // Ein mitkopierter Zeilenkommentar landet in FHEM IM Attributwert
  // ("bento   # Wandtablet"), weil attr den Rest der Zeile nimmt. Den Teil
  // ab '#' abschneiden, statt den Skin deswegen zu verwerfen.
  const raw = String(urlSkin || cfg.skin || "")
    .replace(/#.*$/, "")
    .trim()
    .toLowerCase();
  const want = raw || "classic";
  const skin = SKIN_NAME_RE.test(want) ? want : "classic";
  // Ungueltiger Name: nicht still auf classic zurueckfallen, sondern melden -
  // sonst sucht man lange, warum der Skin "nicht wirkt".
  if (want !== skin) {
    configWarn = [configWarn, `Skin-Name ungültig: "${want}" (erlaubt: a-z, 0-9, -, _)`]
      .filter(Boolean)
      .join(" · ");
  }
  root.dataset.vizskin = skin;
  // Blur/Glas abschaltbar (schwache Tablets): attr skinBlur 0.
  // Ueber eine Custom Property, weil die in den Shadow DOM erbt - und
  // "backdrop-filter: none" kostet keine Compositing-Ebene.
  if (/^(0|off|no|false)$/i.test(String(cfg.skinBlur || "").trim())) {
    root.dataset.vizblur = "0";
    root.style.setProperty("--viz-blur-filter", "none");
  } else {
    delete root.dataset.vizblur;
    root.style.removeProperty("--viz-blur-filter");
  }
  if (skin === "classic") {
    setWidgetSkinCss("");
    return skin;
  }
  // Beide Dateien holen. Kachel-CSS MUSS als Text kommen (Shadow DOM ist
  // fuer <link> unerreichbar); das Seiten-CSS wird geprueft, damit ein
  // Tippfehler im Skin-Namen nicht still zu "sieht aus wie classic" fuehrt.
  const get = async (file) => {
    try {
      const res = await fetch(`./css/${file}`, { cache: "no-cache" });
      return res.ok ? await res.text() : null;
    } catch (e) {
      return null;
    }
  };
  let [pageCss, widgetCss] = await Promise.all([
    get(`skin-${skin}.css`),
    get(`skin-${skin}.widget.css`),
  ]);
  const basis = SKIN_BASIS[skin];
  if (basis && (pageCss !== null || widgetCss !== null)) {
    const [bPage, bWidget] = await Promise.all([
      get(`skin-${basis}.css`),
      get(`skin-${basis}.widget.css`),
    ]);
    const um = (css) =>
      css.split(`[data-vizskin="${basis}"]`).join(`[data-vizskin="${skin}"]`);
    if (bPage !== null) pageCss = `${um(bPage)}\n${pageCss || ""}`;
    if (bWidget !== null) widgetCss = `${bWidget}\n${widgetCss || ""}`;
  }
  if (pageCss === null && widgetCss === null) {
    // Skin gibt es nicht -> sauber zurueck auf classic, sichtbar melden.
    configWarn = [configWarn, `Skin "${skin}" nicht gefunden (css/skin-${skin}.css)`]
      .filter(Boolean)
      .join(" · ");
    root.dataset.vizskin = "classic";
    setWidgetSkinCss("");
    return "classic";
  }
  if (pageCss !== null && !document.querySelector(`style[data-vizskin-css="${skin}"]`)) {
    const style = document.createElement("style");
    style.dataset.vizskinCss = skin;
    style.textContent = pageCss;
    document.head.appendChild(style);
  }
  setWidgetSkinCss(widgetCss || "");
  return skin;
}

/**
 * Aufleuchten bei Wertaenderung (attr flash, URL ?flash= geht vor).
 *   1 (Default) - Wertfeld blinkt, Kacheln ohne Wertfeld pulsen im Rahmen
 *   values      - nur Wertfelder; Gruppen-/Grafik-Kacheln bleiben ruhig
 *   0           - nichts blinkt
 * Je Geraet uebersteuerbar mit attr vizFlash 0|1 (siehe base-widget _flash).
 */
function applyFlash(urlFlash, cfg) {
  // Wie beim Skin: mitkopierter Zeilenkommentar landet in FHEM im Wert.
  const raw = String(urlFlash || (cfg && cfg.flash) || "")
    .replace(/#.*$/, "")
    .trim()
    .toLowerCase();
  let mode = "all";
  if (!raw || /^(1|on|yes|true|all|alle)$/.test(raw)) mode = "all";
  else if (/^(0|off|no|false|none|aus)$/.test(raw)) mode = "off";
  else if (/^(value|values|wert|werte)$/.test(raw)) mode = "values";
  else {
    // Nicht still auf Default zurueckfallen - sonst sucht man lange.
    configWarn = [configWarn, `flash: "${raw}" unbekannt (1 | 0 | values)`]
      .filter(Boolean)
      .join(" · ");
  }
  document.documentElement.dataset.vizflash = mode;
  setFlashMode(mode);
  return mode;
}

/**
 * Rastendes Scrollen auf Tablet/Handy (attr snap, URL ?snap= geht vor).
 *   kachel (Default) - ein Wisch endet auf einer KACHELZEILE. Damit steckt
 *                      oben keine halbe Kachel mehr unter der Kopfzeile.
 *   gruppe           - ein Wisch endet auf einer GRUPPEN-Ueberschrift. Sieht
 *                      ruhiger aus, wirkt aber nur an Gruppenanfaengen: in
 *                      einer Gruppe, die hoeher als der Schirm ist, gibt es
 *                      keinen Rastpunkt.
 *   off              - wie vorher, frei scrollen.
 * Die CSS-Regeln haengen an html[data-vizsnap=...] und gelten NICHT im
 * TV-Modus - der scrollt nicht, er blaettert.
 */
function applySnap(urlSnap, cfg) {
  const raw = String(urlSnap || (cfg && cfg.snap) || "")
    .replace(/#.*$/, "")
    .trim()
    .toLowerCase();
  let mode = "kachel";
  if (!raw || /^(1|on|kachel|kacheln|tile|tiles)$/.test(raw)) mode = "kachel";
  else if (/^(gruppe|gruppen|group|groups)$/.test(raw)) mode = "gruppe";
  else if (/^(0|off|no|false|none|aus)$/.test(raw)) mode = "off";
  else {
    configWarn = [configWarn, `snap: "${raw}" unbekannt (kachel | gruppe | off)`]
      .filter(Boolean)
      .join(" · ");
  }
  document.documentElement.dataset.vizsnap = mode;
  return mode;
}

/**
 * Hintergrundbild (attr background = URL/Pfad, backgroundDim = 0..100).
 * Bild + Abdunkel-Overlay liegen als fixe Ebenen HINTER dem Inhalt (CSS
 * body.viz-has-bg::before/::after); hier nur URL + Dim-Staerke setzen.
 */
function applyBackground(cfg) {
  const root = document.documentElement;
  const url = String((cfg && cfg.background) || "").trim();
  if (!url) {
    document.body.classList.remove("viz-has-bg");
    root.style.removeProperty("--viz-bg-image");
    root.style.removeProperty("--viz-bg-dim");
    return;
  }
  // In url() nur Anfuehrungszeichen entschaerfen; Pfad/URL sonst unveraendert.
  root.style.setProperty("--viz-bg-image", `url("${url.replace(/["\\]/g, encodeURI)}")`);
  let dim = parseFloat(String((cfg && cfg.backgroundDim) || "").replace(",", "."));
  if (isNaN(dim)) dim = 45; // Prozent Abdunklung (Default)
  dim = Math.min(95, Math.max(0, dim)) / 100;
  root.style.setProperty("--viz-bg-dim", dim.toFixed(2));
  document.body.classList.add("viz-has-bg");
}

/* ---------------------------- Uhr-Seite (#uhr) ----------------------------- */

/**
 * Sonderziel fuer tvScenes: keine Raumseite, sondern eine grosse Uhr-/
 * Uebersichtsseite. Damit taucht sie in der ROTATION auf, statt Dauerbild
 * zu sein:  attr <viz> tvScenes #uhr:20,Solar:30,Wohnzimmer:20
 */
const CLOCK_PAGE = "#uhr";
const CLOCK_PAGE_RE = /^#(uhr|clock|uebersicht|übersicht)$/i;

/** Ist dieses Szenen-Ziel die Uhr-Seite? */
function isClockPage(room) {
  return CLOCK_PAGE_RE.test(String(room || "").trim());
}

const WEEKDAYS = [
  "Sonntag", "Montag", "Dienstag", "Mittwoch",
  "Donnerstag", "Freitag", "Samstag",
];
const MONTHS = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember",
];

/**
 * Kennzahlen aus attr headerInfo als Daten -> [{label, wert, einheit, farbe}].
 * Genutzt von der Uhr-Seite und (ab v0.40.0) von der Fusszeile der
 * Lage-Liste - beide zeigen, was fuer die Kopfzeile schon konfiguriert ist.
 */
function kopfKennzahlen(store, cfg) {
  return parseHeaderItems(store, cfg.headerInfo)
    .filter((it) => it.kind === "val")
    .map((it) => {
      const dev = store.get(it.dev);
      const wert = vizPlain((dev.readings || {})[it.reading] ?? "–");
      // Beschriftung: ausdrueckliches Label, sonst der Geraete-Alias. Der
      // rohe Reading-Name ("temp_C") ist nur die letzte Rueckfallebene - als
      // Versalien gesetzt sah er wie ein Fehler aus.
      const label =
        it.label || (dev.attr && dev.attr.alias) || dev.name || it.reading;
      // Farbe/Schwellwerte aus dem 5. headerInfo-Feld - auf der Uhr-Seite
      // sind die Zahlen gross, ein roter Batteriestand faellt dort auf.
      const farbe = vizColorFor(it.color, parseFloat(String(wert).replace(",", ".")), dev);
      return { label, wert, einheit: it.unit || "", farbe };
    });
}

/**
 * Rendert die Uhr-Seite: grosse Uhrzeit + Datum, darunter die Kennzahlen aus
 * attr headerInfo und je statusBar-Eintrag eine Zeile. Bewusst OHNE eigene
 * Attribute - es wird gezeigt, was fuer Kopfzeile und Statusleiste schon
 * konfiguriert ist.
 *
 * Damit nichts doppelt auf dem Schirm steht, blendet der TvController auf
 * dieser Seite die Kopfleiste aus (Klasse viz-clockonly, siehe _show) -
 * bis auf Titel und Statuszeile.
 */
function renderClockPage(root, store, cfg) {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  const rows = parseStatusEntries(store, cfg.statusBar);

  const kpiHtml = kopfKennzahlen(store, cfg)
    .map(
      (k) => `<div class="cp-k">
        <div class="cp-v"${k.farbe ? ` style="color:${k.farbe}"` : ""}>${escapeHtml(k.wert)}${
          k.einheit ? `<small>${escapeHtml(k.einheit)}</small>` : ""
        }</div>
        <div class="cp-l">${escapeHtml(k.label)}</div>
      </div>`
    )
    .join("");

  const rowHtml = rows
    .map((c) => {
      const st = vizStatusData(store, c);
      const cls = st.warn ? " warn" : "";
      const style = st.color ? ` style="color:${st.color}"` : "";
      return `<div class="cp-r">
        <span class="cp-n">${escapeHtml(st.alias)}</span>
        <span class="cp-s${cls}"${style}>${escapeHtml(st.value)}</span>
      </div>`;
    })
    .join("");

  root.innerHTML = `
    <div class="viz-clockpage">
      <div class="cp-head">
        <div class="cp-time">${p(d.getHours())}:${p(d.getMinutes())}</div>
        <div class="cp-date">${WEEKDAYS[d.getDay()]}, ${d.getDate()}. ${
          MONTHS[d.getMonth()]
        }</div>
      </div>
      ${kpiHtml ? `<div class="cp-kpis">${kpiHtml}</div>` : ""}
      ${rowHtml ? `<div class="cp-rows">${rowHtml}</div>` : ""}
    </div>`;
  clockFit(root);
}

/**
 * Uhr-Seite in die Flaeche einpassen (ab v0.40.3). Die Groessen haengen an
 * vh - also an der FENSTERhoehe. Die Kopfleiste ist aber mal eine, mal zwei
 * Zeilen hoch (Hinweis-Leiste vizAlert, z. B. "Yuka: offline"); dann fehlen
 * der Seite rund 50 px und die letzte Statuszeile lief unten aus dem Schirm.
 * Darum: wenn der Inhalt nicht passt, die ganze Seite per zoom verkleinern -
 * und wieder vergroessern, sobald Platz frei wird. Der Faktor haengt am root,
 * weil die Seite jede Sekunde neu gezeichnet wird.
 */
function clockFit(root) {
  const page = root.querySelector(".viz-clockpage");
  if (!page) return;
  let z = parseFloat(root.dataset.cpz) || 1;
  for (let i = 0; i < 4; i++) {
    page.style.zoom = z === 1 ? "" : String(z);
    const hoch = page.scrollHeight;
    const platz = page.clientHeight;
    if (!hoch || !platz) break;
    const v = platz / hoch; // < 1: zu gross; > 1: Platz frei
    if (v < 0.995) z = Math.max(0.5, z * v * 0.99);
    else if (z < 1 && v > 1.04) z = Math.min(1, z * v * 0.99);
    else break;
  }
  root.dataset.cpz = String(z);
}

/* ---------------------------- Lage-Seite (#lage) ---------------------------- */

/**
 * Sonderziel fuer tvScenes (ab v0.38.0): EINE Seite, deren Inhalt sich nach
 * dem Zustand des Hauses richtet. Konfiguriert ueber attr showIf an der Sicht:
 * je Zeile (oder mit ";" getrennt) ein Eintrag
 *
 *     geraet[=groesse[/widget]][:bedingung]
 *
 * Ohne Bedingung steht die Kachel IMMER da (fester Teil). Mit Bedingung nur,
 * wenn sie zutrifft (Syntax: vizCondHit). Die Reihenfolge ist die Prioritaet;
 * attr maxTiles deckelt die Zahl der bedingten Kacheln, damit die Seite nie
 * blaettert. Trifft nichts zu, steht dort "Alles in Ordnung".
 *
 * An den Geraeten aendert sich nichts: Groesse/Widget/Gruppe gelten nur auf
 * dieser Seite (Kopie der Attribute), alle anderen Seiten bleiben wie sie sind.
 */
const LAGE_PAGE = "#lage";
const LAGE_PAGE_RE = /^#(lage|jetzt)$/i;
const LAGE_ROOM = "Lage";
const LAGE_GRP_JETZT = "Jetzt wichtig";
const LAGE_GRP_IMMER = "Überblick";

function isLagePage(room) {
  return LAGE_PAGE_RE.test(String(room || "").trim());
}

/**
 * showIf parsen -> [{name, size, widget, cond, stufe, text, sub}] in
 * Prio-Reihenfolge. Hinter "=>" steht (ab v0.40.0) wahlweise der Meldungsteil
 * fuer die Listen-Darstellung (Skin signal): [stufe |] Satz [| Unterzeile].
 * Getrennt wird an "=>" und NICHT an "|" - das kommt in Bedingungen vor
 * ("status~Betrieb|Ende|Pause"); ">=" und "<=" bleiben davon unberuehrt.
 */
function parseShowIf(spec) {
  return String(spec || "")
    .split(/[\n;]+/)
    .map((z) => z.trim())
    .filter((z) => z && !z.startsWith("#"))
    .map((z) => {
      const i = z.indexOf("=>");
      const links = (i < 0 ? z : z.slice(0, i)).trim();
      const m = links.match(/^([\w.\-]+)(?:=([12]x[12])?(?:\/([\w-]+))?)?(?::(.*))?$/);
      if (!m) return null;
      return {
        name: m[1], size: m[2] || "", widget: m[3] || "", cond: (m[4] || "").trim(),
        ...parseMeldung(i < 0 ? "" : z.slice(i + 2)),
      };
    })
    .filter(Boolean);
}

/**
 * Welche Kacheln stehen gerade auf der Lage-Seite? Liefert die Liste und
 * eine Signatur (aendert sie sich, wird neu gezeichnet).
 */
function lageAuswahl(store, cfg, now = new Date()) {
  const eintraege = parseShowIf(cfg.showIf);
  const max = parseInt(cfg.maxTiles, 10);
  const fest = [];
  const jetzt = [];
  for (const e of eintraege) {
    const dev = store.get(e.name);
    if (!dev) continue;
    if (!e.cond) fest.push(e);
    else if (vizCondHit(e.cond, dev, now)) jetzt.push(e);
  }
  const gezeigt = !isNaN(max) && max > 0 ? jetzt.slice(0, max) : jetzt;
  return {
    fest,
    jetzt: gezeigt,
    mehr: jetzt.length - gezeigt.length,
    alle: eintraege.filter((e) => e.cond),
    sig: [...fest, ...gezeigt].map((e) => e.name).join(","),
  };
}

/**
 * Kacheln der Lage-Seite in ein Element zeichnen (ueber renderLayout, mit
 * Attribut-Kopien). Eigene Funktion, weil die Listen-Darstellung (Skin
 * signal) damit nur den FESTEN Teil in ihre Seitenspalte setzt.
 */
function lageKacheln(root, store, client, baseOpts, jetzt, fest) {
  const virtuell = new Map();
  let prio = 0;
  const kopie = (e, gruppe) => {
    const dev = store.get(e.name);
    const attr = { ...(dev.attr || {}) };
    attr.room = LAGE_ROOM;
    attr.vizGroup = gruppe;
    attr.vizHero = "";
    attr.vizHide = "";
    attr.sortby = String(++prio).padStart(3, "0");
    if (e.size) attr.vizSize = e.size;
    if (e.widget) attr.vizWidget = e.widget;
    // Terminlisten auf der Lage-Seite kurz halten: im festen Teil die
    // naechsten 4, als bedingte Kachel nur der EINE Termin, um den es geht
    // ("Morgen Gelbe Tonne") - der Rest steht im Kalender darunter.
    // Ein am Geraet gesetztes vizAgenda max=… geht vor (gilt dann ueberall).
    if (!/max\s*=/i.test(attr.vizAgenda || "")) {
      const n = gruppe === LAGE_GRP_JETZT ? 1 : 4;
      attr.vizAgenda = `${attr.vizAgenda || ""} max=${n}`.trim();
    }
    virtuell.set(e.name, { ...dev, attr });
  };
  jetzt.forEach((e) => kopie(e, LAGE_GRP_JETZT));
  fest.forEach((e) => kopie(e, LAGE_GRP_IMMER));

  const lageStore = {
    all: () => [...virtuell.values()],
    get: (n) => virtuell.get(n) || store.get(n),
    subscribe: (n, cb) => store.subscribe(n, cb),
  };
  renderLayout(root, lageStore, client, {
    ...baseOpts,
    activeRoom: LAGE_ROOM,
    showTabs: false,
    showRooms: "",
    hideRooms: "",
    hideStates: "",
    hideTypes: "",
  });
}

/** Lage-Seite als Kachelraster zeichnen (alle Skins ausser signal). */
function renderLagePage(root, store, client, baseOpts, cfg) {
  const sel = lageAuswahl(store, cfg);
  lageKacheln(root, store, client, baseOpts, sel.jetzt, sel.fest);

  if (!sel.jetzt.length) {
    const ok = document.createElement("div");
    ok.className = "viz-lage-ok";
    ok.innerHTML = `<span class="lo-mark">✓</span><span>Alles in Ordnung</span>`;
    const ziel = root.querySelector(".viz-room") || root;
    ziel.insertBefore(ok, ziel.firstChild);
  }
  return sel.sig;
}

/**
 * Skins, die die Lage-Seite als Meldungsliste zeigen (lage-liste.js) statt
 * als Kachelraster: ein Block fuer das Wichtigste, darunter Zeilen.
 */
const LAGE_LISTE_SKINS = new Set(["signal"]);
function lageAlsListe() {
  return LAGE_LISTE_SKINS.has(document.documentElement.dataset.vizskin || "");
}

/* ------------------------------ TV-Controller ------------------------------ */

/**
 * tvScenes-Attribut parsen: "Solar:30,Wohnzimmer:20" -> [{room, sec}].
 * Ohne (gueltige) Angabe: alle sichtbaren Raeume mit je 20 s.
 */
function parseScenes(spec, fallbackRooms) {
  const list = String(spec || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => {
      const i = t.lastIndexOf(":");
      const room = i > 0 ? t.slice(0, i).trim() : t;
      const sec = i > 0 ? parseInt(t.slice(i + 1), 10) : NaN;
      return { room, sec: isNaN(sec) ? 20 : Math.max(5, sec) };
    })
    .filter((s) => s.room);
  if (list.length) return list;
  return fallbackRooms.map((r) => ({ room: r, sec: 20 }));
}

/** Szenen-Anzeigename: FHEMVIZ->-Praefix ausblenden, -> als Trenner. */
function sceneLabel(room) {
  const r = room.startsWith(VIZ_ROOM_PREFIX)
    ? room.slice(VIZ_ROOM_PREFIX.length)
    : room;
  return r.replace(/->/g, " \u203a ");
}

/**
 * Auto-Paging: Seiten-Offsets einer ueberlaufenden Szene, an KACHELZEILEN
 * ausgerichtet (keine halbierten Kacheln). [0] = passt auf eine Seite.
 */
function computePageOffsets(container) {
  const cRect = container.getBoundingClientRect();
  const base = container.scrollTop;
  const H = container.clientHeight;
  if (container.scrollHeight <= H + 4) return [0];

  // ?zoom= skaliert die Seite: getBoundingClientRect liefert dann visuelle
  // (skalierte) Pixel, scrollTop/clientHeight aber lokale CSS-Pixel.
  // Der Faktor rechnet die Rects zurueck, damit beide Welten zusammenpassen.
  const scale = container.offsetWidth
    ? cRect.width / container.offsetWidth
    : 1;

  // Zeilen ermitteln: Elemente mit gleicher Oberkante = eine Zeile;
  // Zeilen-Unterkante = groesste Unterkante (deckt vizSize-Spans ab).
  const rows = new Map();
  const items = container.querySelectorAll(
    ".viz-grid > *, .viz-hero > *, .viz-group > h3, .viz-room > h2"
  );
  for (const item of items) {
    const r = item.getBoundingClientRect();
    if (!r.height) continue;
    const top = Math.round((r.top - cRect.top) / scale + base);
    const bottom = Math.ceil((r.bottom - cRect.top) / scale + base);
    rows.set(top, Math.max(rows.get(top) || 0, bottom));
  }

  const pages = [0];
  for (const [top, bottom] of [...rows.entries()].sort((a, b) => a[0] - b[0])) {
    const cur = pages[pages.length - 1];
    // Zeile passt nicht mehr auf die aktuelle Seite -> neue Seite ab hier.
    if (bottom - cur > H && top > cur) pages.push(top);
  }
  return pages;
}

/**
 * Status-Chips (attr statusBar): "geraet[,geraet:reading[:einheit]],..."
 * Immer sichtbare Zusammenfassung im Header - structure-Geraete werden zu
 * "Alias: n offen", Readings zu Wert-Chips, sonst Zustands-Chip.
 * Live ueber Store-Abos (inkl. structure-Mitglieder); Tablet: Chip tippen
 * springt zum ersten FHEMVIZ->-Raum des Geraets.
 */
/** HTML-Markup entfernen, Whitespace normalisieren. */
const vizPlain = (x) => String(x ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

/** statusBar-Spezifikation -> Eintraege (nur vorhandene Geraete). */
function parseStatusEntries(store, spec) {
  return String(spec || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => {
      const [dev, reading, unit, color] = t.split(":").map((x) => (x || "").trim());
      return { dev, reading, unit, color, device: store.get(dev) };
    })
    .filter((c) => c.device);
}

// Praefix-tolerant: "closed (battery low)" u. ae. zaehlen als closed.
function vizContactState(st) {
  st = vizPlain(st).toLowerCase();
  if (/^(open|opened|auf|offen|on)\b/.test(st)) return "open";
  if (/^(tilted|gekippt)\b/.test(st)) return "tilted";
  return "closed";
}

/** Mitglieder eines structure-Geraets (sonst leer). */
function vizMembers(store, d) {
  return (d.internals && d.internals.TYPE) === "structure"
    ? String(d.internals.DEF || "")
        .split(/\s+/)
        .slice(1)
        .map((n) => n.replace(/,$/, ""))
        .map((n) => store.get(n))
        .filter(Boolean)
    : [];
}

/**
 * Zustand eines statusBar-Eintrags. "text" ist der fertige Chip-Text,
 * alias/value dieselbe Aussage getrennt - die Uhr-Seite setzt Name links
 * und Wert rechts, die Chips brauchen eine Zeile.
 */
function vizStatusData(store, c) {
  const alias = (c.device.attr && c.device.attr.alias) || c.device.name;
  if (c.reading) {
    const v = vizPlain((c.device.readings || {})[c.reading] ?? "–");
    const num = parseFloat(String(v).replace(",", "."));
    const color = c.color ? vizColorFor(c.color, num, c.device) : "";
    const value = `${v}${c.unit ? " " + c.unit : ""}`;
    return { text: `${alias} ${value}`, alias, value, warn: false, color };
  }
  const mem = vizMembers(store, c.device);
  if (mem.length) {
    const st = mem.map((m) => vizContactState(m.state));
    const open = st.filter((x) => x === "open").length;
    const tilted = st.filter((x) => x === "tilted").length;
    const parts = [];
    if (open) parts.push(`${open} offen`);
    if (tilted) parts.push(`${tilted} gekippt`);
    if (parts.length) {
      const value = parts.join(" · ");
      return { text: `${alias}: ${value}`, alias, value, warn: true };
    }
    return { text: `${alias} zu`, alias, value: "zu", warn: false };
  }
  const st = vizPlain(c.device.state);
  // Nichtssagende Zustaende (structure "undefined" u. ae.) nicht anzeigen.
  if (/^(undefined|unknown|\?+)?$/i.test(st)) {
    return { text: `${alias} –`, alias, value: "–", warn: false };
  }
  const warn = /^(on|an|open|offen|auf|true|running|l(ä|ae)uft|1)$/i.test(st);
  // vizStates am Geraet auch hier auswerten: ein Chip "Abregelung on" liest
  // sich schlechter als "Abregelung aktiv", und die Kacheln uebersetzen den
  // Zustand laengst. Farbe aus vizStates gewinnt gegen die warn-Heuristik.
  const mapped = vizStatesInfo(c.device.attr && c.device.attr.vizStates, st);
  if (mapped) {
    return {
      text: `${alias} ${mapped.text}`,
      alias,
      value: mapped.text,
      warn: mapped.color ? false : warn,
      color: mapped.color,
    };
  }
  return { text: `${alias} ${st}`, alias, value: st, warn };
}

function setupStatusBar(store, spec, opts) {
  const bar = el("viz-statusbar");
  const entries = parseStatusEntries(store, spec);
  if (!entries.length) return;
  bar.hidden = false;
  const chipData = (c) => vizStatusData(store, c);

  function jumpRoom(c) {
    const rooms = String((c.device.attr || {}).room || "")
      .split(",")
      .map((r) => r.trim());
    return rooms.find((r) => r.startsWith(VIZ_ROOM_PREFIX)) || rooms[0] || null;
  }

  function render() {
    bar.textContent = "";
    for (const c of entries) {
      const d = chipData(c);
      const chip = document.createElement(opts.tv ? "span" : "button");
      chip.className = "viz-chip" + (d.warn ? " warn" : "");
      if (d.color) chip.style.color = d.color;
      chip.textContent = d.text;
      if (!opts.tv) {
        const room = jumpRoom(c);
        if (room) chip.addEventListener("click", () => opts.jump(room));
      }
      bar.appendChild(chip);
    }
  }

  const watch = new Set();
  entries.forEach((c) => {
    watch.add(c.device.name);
    vizMembers(store, c.device).forEach((m) => watch.add(m.name));
  });
  watch.forEach((n) => store.subscribe(n, render));
  render();
}

/**
 * Hinweis-Leiste: alle Geraete mit aktivem vizAlert in einer Zeile unter dem
 * Kopf. Ohne Stoerung bleibt sie unsichtbar - sie soll auffallen, wenn etwas
 * ist, und sonst keinen Platz kosten.
 *
 * Quelle sind ausschliesslich die vizAlert-Attribute der geladenen Geraete;
 * es gibt keine zweite Liste, die man pflegen muesste. Ein Geraet, das nur
 * ueberwacht und nicht angezeigt werden soll, kommt in einen per hideRooms
 * ausgeblendeten Raum (z. B. FHEMVIZ->Stuff) - geladen wird es trotzdem.
 */
function setupAlertBar(store, opts) {
  const bar = el("viz-alerts");
  if (!bar) return;
  const kandidaten = store.all().filter((d) => (d.attr || {}).vizAlert);
  if (!kandidaten.length) return;

  // Text eines Hinweises: Geraetename + ausloesender Wert. Beim state gilt
  // vizStates, damit "error" als "Störung" erscheint wie auf der Kachel.
  const text = (dev, hit) => {
    const name = (dev.attr || {}).alias || dev.name;
    let wert = hit.value;
    if (hit.reading === "state") {
      const m = vizStatesInfo((dev.attr || {}).vizStates, wert);
      if (m) wert = m.text;
    }
    return wert ? `${name}: ${wert}` : name;
  };

  function jumpRoom(dev) {
    const rooms = String((dev.attr || {}).room || "")
      .split(",")
      .map((r) => r.trim());
    return rooms.find((r) => r.startsWith(VIZ_ROOM_PREFIX)) || rooms[0] || null;
  }

  function render() {
    const aktiv = [];
    for (const name of kandidaten.map((d) => d.name)) {
      const dev = store.get(name);
      if (!dev) continue;
      const hit = vizAlertHit(dev);
      if (hit) aktiv.push({ dev, hit });
    }
    bar.textContent = "";
    bar.hidden = aktiv.length === 0;
    if (!aktiv.length) return;
    const zeichen = document.createElement("span");
    zeichen.className = "viz-alert-sign";
    zeichen.textContent = "!";
    zeichen.setAttribute("aria-hidden", "true");
    bar.appendChild(zeichen);
    for (const a of aktiv) {
      const chip = document.createElement(opts.tv ? "span" : "button");
      chip.className = "viz-alert-chip";
      chip.textContent = text(a.dev, a.hit);
      if (!opts.tv) {
        const room = jumpRoom(a.dev);
        if (room) chip.addEventListener("click", () => opts.jump(room));
      }
      bar.appendChild(chip);
    }
  }

  kandidaten.forEach((d) => store.subscribe(d.name, render));
  render();
}

/**
 * headerInfo-Spezifikation -> Items. Wird von der Kopfzeile UND von der
 * Uhr-Seite (Rotationsziel #uhr) genutzt:
 *   <geraet>:<reading>[:einheit][:label]  -> Wert
 *   icon=<geraet>[:<groesse>]             -> Icon aus weblink-image-DEF
 */
function parseHeaderItems(store, spec) {
  return String(spec || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => {
      const ic = t.match(/^icon\s*=\s*(.+)$/i);
      if (ic) {
        // icon=<geraet>[:<groesse>]  (Groesse z. B. 20rem, 120px)
        const [dev, size] = ic[1].split(":").map((x) => x.trim());
        return { kind: "icon", dev, size };
      }
      // geraet:reading[:einheit[:label[:farbe]]] - farbe wie bei vizReadings
      // und statusBar: fester Name (ok/warn/bad/accent/blau) oder
      // Schwellwerte ("bad@<=20|warn@<=40|ok@>=80"). Ein Farbfeld enthaelt
      // keinen Doppelpunkt, das Aufteilen bleibt also eindeutig.
      const [dev, reading, unit, label, color] = t
        .split(":")
        .map((x) => (x || "").trim());
      return { kind: "val", dev, reading, unit, label, color };
    })
    .filter((it) => store.get(it.dev));
}

/**
 * Glance-Header (attr headerInfo): kompakte Live-Info rechts neben dem
 * Datum. Kommaseparierte Items:
 *   <geraet>:<reading>[:einheit][:label]  -> Wert (gross)
 *   icon=<geraet>                          -> Icon aus weblink-image-DEF
 * Live ueber Store-Abos. Macht die sonst leere Kopfzeile lebendig.
 */
function setupHeaderInfo(store, spec) {
  const host = el("viz-headinfo");
  if (!host) return;
  const plain = vizPlain;
  const items = parseHeaderItems(store, spec);
  if (!items.length) return;
  host.hidden = false;

  function render() {
    host.textContent = "";
    for (const it of items) {
      const d = store.get(it.dev);
      if (!d) continue;
      if (it.kind === "icon") {
        const def = (d.internals || {}).DEF || "";
        const m = def.match(/^\s*image\s+(\S+)/i);
        if (!m) continue;
        const img = document.createElement("img");
        img.className = "hi-icon";
        img.src = m[1];
        // Groesse als CSS-Variable durchreichen (nicht inline height!), damit
        // die mode-abhaengige CSS-Regel (Tablet/Handy kleiner + gedeckelt)
        // greifen kann. Inline height wuerde sie sonst uebersteuern.
        if (it.size) img.style.setProperty("--viz-headicon", it.size);
        const title = String((d.attr || {}).htmlattr || "").match(/title\s*=\s*"([^"]*)"/i);
        img.alt = title ? title[1] : "";
        host.appendChild(img);
      } else {
        const raw = it.reading === "state" ? d.state : (d.readings || {})[it.reading];
        const v = plain(raw);
        if (v === "" ) continue;
        const span = document.createElement("span");
        span.className = "hi-val";
        // Farbe/Schwellwerte aus dem 5. Feld (gleiche Logik wie vizReadings).
        const col = vizColorFor(it.color, parseFloat(String(v).replace(",", ".")), d);
        if (col) span.style.color = col;
        span.innerHTML =
          (it.label ? `<span class="hi-lbl">${escapeHtml(it.label)}</span>` : "") +
          escapeHtml(v) +
          (it.unit ? `<span class="hi-unit">${escapeHtml(it.unit)}</span>` : "");
        host.appendChild(span);
      }
    }
  }

  [...new Set(items.map((i) => i.dev))].forEach((n) => store.subscribe(n, render));
  render();
}

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])
  );
}

class TvController {
  constructor(root, store, client, baseOpts, scenes, cfg) {
    this.root = root;
    this.store = store;
    this.client = client;
    this.baseOpts = baseOpts;
    this.scenes = scenes;
    this.cfg = cfg || {}; // fuer die Uhr-Seite (headerInfo/statusBar)
    this.idx = 0;
    this.timer = null;
    this.eventTimer = null;
    this.pageTimers = [];
    this.pinned = null; // set <viz> page <raum> - Rotation pausiert
    this.active = false; // false = Touch-Uebernahme (Tablet-Ansicht)
    this._resizeBound = false;
  }

  /** Startet (oder setzt fort, z. B. nach Touch-Uebernahme). */
  start() {
    this.active = true;
    el("viz-clock").hidden = false;
    el("viz-progress").hidden = false;
    el("viz-scene").hidden = false;
    this._fit();
    // Bei Groessenaenderung neu messen und die aktuelle Ansicht neu
    // blaettern (Seitenoffsets haengen an der Flaechenhoehe).
    if (!this._resizeBound) {
      this._resizeBound = true;
      window.addEventListener("resize", () => {
        if (!this.active) return;
        this._fit();
        if (this.pinned) this._showPinned();
        else this._show(this.scenes[this.idx]);
      });
    }
    this._tickClock();
    clearInterval(this._clockTimer);
    this._clockTimer = setInterval(() => this._tickClock(), 1000);
    if (this.pinned) this._showPinned();
    else this._show(this.scenes[this.idx]);
  }

  /** Haelt die Rotation an und raeumt die TV-Header-Elemente weg. */
  stop() {
    this.active = false;
    clearTimeout(this.timer);
    clearTimeout(this.eventTimer);
    this.pageTimers.forEach(clearTimeout);
    this.pageTimers = [];
    clearInterval(this._clockTimer);
    // Uhr-Seite (#uhr) nicht weiterlaufen lassen - und ihre ausgeblendete
    // Kopfleiste zurueckholen, sonst fehlen headerInfo/statusBar in der
    // Tablet-Ansicht, bis die Rotation wieder eine Seite zeigt.
    this._leaveClockPage();
    document.documentElement.classList.remove("viz-alert");
    el("viz-clock").hidden = true;
    el("viz-progress").hidden = true;
    el("viz-scene").hidden = true;
  }

  /** Feste TV-Flaeche vermessen (siehe measureViewport). */
  _fit() {
    measureViewport();
  }

  /**
   * Uhr-Seite verlassen. Ihr Sekundentakt (_cpTimer) rendert die Uhr immer
   * wieder in dieselbe Flaeche - wer sie nicht abstellt, dem ueberschreibt
   * sie die frisch gezeigte Szene nach spaetestens einer Sekunde. Dazu die
   * Kopfleiste zurueckholen, die nur auf der Uhr-Seite ausgeblendet ist.
   */
  _leaveClockPage() {
    clearInterval(this._cpTimer);
    this._cpTimer = null;
    if (this.root) delete this.root.dataset.cpz;
    if (document.body.classList.contains("viz-clockonly") ||
        document.body.classList.contains("viz-lageonly")) {
      document.body.classList.remove("viz-clockonly", "viz-lageonly", "viz-lageliste");
      this._fit();
    }
  }

  _tickClock() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    const wd = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][d.getDay()];
    // Datum + Uhrzeit gemeinsam RECHTS (wie im Tablet-Modus) - der Titel
    // links bleibt unangetastet (er ist der FHEMWEB-Link, siehe index.html),
    // damit die Datumsposition ueberall gleich ist.
    el("viz-clock").textContent =
      `${wd} ${p(d.getDate())}.${p(d.getMonth() + 1)}. · ` +
      `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }

  _render(room) {
    renderLayout(this.root, this.store, this.client, {
      ...this.baseOpts,
      activeRoom: room,
      showTabs: false,
    });
  }

  _progress(sec) {
    const prog = el("viz-progress");
    prog.classList.remove("run");
    void prog.offsetWidth; // Animation neu starten
    prog.style.setProperty("--viz-scene-sec", sec + "s");
    prog.classList.add("run");
  }

  /**
   * Auto-Paging: laeuft eine Szene ueber, wird die Szenenzeit in Seiten
   * geteilt und an Kachelzeilen ausgerichtet weitergeblaettert -
   * auf dem Fernseher wird nie gescrollt, es geht automatisch.
   */
  _page(sec, labelBase) {
    this.pageTimers.forEach(clearTimeout);
    this.pageTimers = [];
    this.root.scrollTop = 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Die Seiten-Offsets werden NICHT vorab festgehalten. Direkt nach dem
    // Zeichnen sind Bilder (Fahrzeugbild, Kamerabild, Wochenplan-Fotos) noch
    // nicht geladen, die Kachel ist entsprechend niedriger - und alles
    // darunter rueckt spaeter nach unten. Ein in diesem Moment gemessener
    // Offset landet dann mitten in einer Kachel: im Raum Solar lagen alle
    // Seiten ab der zweiten um 127 px (die Bildhoehe) zu hoch, Seite 2
    // begann in der Mitte der Auto-Kachel. Darum: beim Blaettern frisch
    // messen und die Seitenzahl kurz nach dem Zeichnen noch einmal pruefen.
    const blaettern = (i, gesamt) => {
      const frisch = computePageOffsets(this.root);
      const top = frisch[Math.min(i, frisch.length - 1)];
      if (reduce) this.root.scrollTop = top;
      else this._smoothScroll(top, 1600); // sanft ueber 1,6 s blaettern
      el("viz-scene").textContent = `${labelBase} · ${i + 1}/${gesamt}`;
    };

    const planen = (rest, ab) => {
      this.pageTimers.forEach(clearTimeout);
      this.pageTimers = [];
      const pages = computePageOffsets(this.root);
      if (pages.length <= 1) {
        el("viz-scene").textContent = labelBase;
        return pages.length;
      }
      el("viz-scene").textContent = `${labelBase} · 1/${pages.length}`;

      // Dauer je Seite. Normalerweise gleichmaessig - eine Vollbild-Kachel
      // (vizHero full) belegt aber Seite 1 allein, und die soll man laenger
      // sehen als die Kachelseiten danach. attr tvHeroSec legt fest, wie
      // viele Sekunden der Szenenzeit auf sie fallen; der Rest teilt sich den
      // Rest. Ohne das Attribut bleibt es bei der Gleichverteilung.
      const heroSec = this._heroSec(rest, pages.length);
      const dauer = heroSec
        ? [heroSec, ...Array(pages.length - 1).fill((rest - heroSec) / (pages.length - 1))]
        : Array(pages.length).fill(rest / pages.length);

      // "ab" ist die schon verstrichene Zeit (beim Nachplanen): die Timer
      // laufen relativ zu jetzt, die Seitenzeiten relativ zum Szenenstart.
      let t = -ab;
      for (let i = 1; i < pages.length; i++) {
        t += dauer[i - 1] * 1000;
        if (t <= 0) continue;
        this.pageTimers.push(setTimeout(() => blaettern(i, pages.length), t));
      }
      return pages.length;
    };

    const erst = planen(sec, 0);
    // Nach einer Sekunde sind die Bilder da (aus dem Cache sofort, ueber das
    // Netz fast immer). Hat sich die Seitenzahl geaendert, neu planen - mit
    // der Restzeit, damit die Szene insgesamt nicht laenger dauert.
    const NACHMESSEN = 1000;
    if (sec * 1000 > NACHMESSEN * 2) {
      this.pageTimers.push(
        setTimeout(() => {
          if (computePageOffsets(this.root).length !== erst) planen(sec, NACHMESSEN / 1000);
        }, NACHMESSEN)
      );
    }
  }

  /**
   * Sekunden fuer die Hero-Seite, oder 0 fuer "gleichmaessig verteilen".
   * Nur wenn der Raum wirklich eine Vollbild-Kachel zeigt und noch mindestens
   * eine Sekunde fuer die uebrigen Seiten bleibt.
   */
  _heroSec(sec, seiten) {
    const n = parseInt((this.cfg || {}).tvHeroSec, 10);
    if (isNaN(n) || n <= 0 || seiten < 2) return 0;
    if (!this.root.querySelector(".viz-hero.full")) return 0;
    return Math.min(n, sec - (seiten - 1));
  }

  /**
   * Eigenes, ruhiges Runterblaettern (statt des schnellen nativen
   * behavior:smooth). easeInOutCubic ueber <ms> Millisekunden.
   */
  _smoothScroll(target, ms) {
    cancelAnimationFrame(this._scrollRaf);
    const start = this.root.scrollTop;
    const dist = target - start;
    if (Math.abs(dist) < 1) return;
    const t0 = performance.now();
    const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / ms);
      this.root.scrollTop = start + dist * ease(p);
      if (p < 1) this._scrollRaf = requestAnimationFrame(tick);
    };
    this._scrollRaf = requestAnimationFrame(tick);
  }

  _show(scene) {
    // Uhr-Seite ist kein Raum: eigener Renderer, im Sekundentakt aktualisiert
    // (kein Auto-Paging - die Seite passt immer auf einen Schirm).
    clearInterval(this._cpTimer);
    // Kopfleiste nur auf der Uhr-Seite ausblenden: dort zeigt die Seite
    // headerInfo und statusBar selbst, in der Kopfleiste stand beides ein
    // zweites Mal (ein Geraet in BEIDEN Attributen sogar vierfach). Titel und
    // Statuszeile bleiben stehen. Danach neu vermessen - die TV-Flaeche haengt
    // an der Kopfhoehe.
    document.body.classList.toggle("viz-clockonly", isClockPage(scene.room));
    // Lage-Seite: die Status-Chips (Fenster zu, Tueren zu ...) wuerden genau
    // das wiederholen, was die Seite selbst nach Zustand zeigt - ausblenden.
    // Die Hinweis-Leiste (vizAlert) bleibt: Stoerungen sind Prio 1.
    document.body.classList.toggle("viz-lageonly", isLagePage(scene.room));
    document.body.classList.remove("viz-lageliste");
    this._fit();

    // Weiterschalten ZUERST scharf machen - aus demselben Grund wie in
    // forceScene: wirft eine der Zeichenroutinen, bliebe die Rotation sonst
    // fuer immer auf der kaputten Seite stehen.
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this._next(), Math.max(1, Number(scene.sec) || 1) * 1000);

    if (isClockPage(scene.room)) {
      try {
        const draw = () => renderClockPage(this.root, this.store, this.cfg || {});
        draw();
        this._cpTimer = setInterval(draw, 1000);
        el("viz-scene").textContent = "Übersicht";
        this._progress(scene.sec);
      } catch (e) {
        this._renderFehler("Uhr-Seite", e);
      }
      return;
    }
    if (isLagePage(scene.room) && lageAlsListe()) {
      try {
        // Die Seite bringt Uhr und Kennzahlen selbst mit - in der Kopfleiste
        // stuenden sie ein zweites Mal (wie auf der Uhr-Seite).
        document.body.classList.add("viz-lageliste");
        this._fit();
        const cfg = this.cfg || {};
        const seite = renderLageListe(this.root, this.store, {
          auswahl: () => lageAuswahl(this.store, cfg),
          kennzahlen: () => kopfKennzahlen(this.store, cfg),
          fest: (el, fest) => lageKacheln(el, this.store, this.client, this.baseOpts, [], fest),
        });
        // Alle 5 s nachziehen: Auswahl, Texte mit Platzhaltern, Uhr. Neu
        // gezeichnet wird nur, was sich geaendert hat.
        this._cpTimer = setInterval(() => seite.update(), 5000);
        el("viz-scene").textContent = "Lage";
        this.root.scrollTop = 0;
        this._progress(scene.sec);
      } catch (e) {
        this._renderFehler("Lage-Seite", e);
      }
      return;
    }
    if (isLagePage(scene.room)) {
      try {
        let sig = renderLagePage(this.root, this.store, this.client, this.baseOpts, this.cfg || {});
        // Zustand alle 5 s pruefen: aendert sich die AUSWAHL (Fenster auf,
        // Waschmaschine fertig, 16 Uhr ...), neu zeichnen. Die Werte IN den
        // Kacheln kommen ohnehin live ueber den Longpoll.
        this._cpTimer = setInterval(() => {
          if (lageAuswahl(this.store, this.cfg || {}).sig !== sig) {
            sig = renderLagePage(this.root, this.store, this.client, this.baseOpts, this.cfg || {});
          }
        }, 5000);
        el("viz-scene").textContent = "Lage";
        this.root.scrollTop = 0;
        this._progress(scene.sec);
      } catch (e) {
        this._renderFehler("Lage-Seite", e);
      }
      return;
    }
    const label = scene.room === ALL_ROOMS ? "Alle" : sceneLabel(scene.room);
    try {
      this._render(scene.room);
      this._page(scene.sec, label);
      this._progress(scene.sec);
    } catch (e) {
      this._renderFehler(label, e);
    }
  }

  _next() {
    this.idx = (this.idx + 1) % this.scenes.length;
    this._show(this.scenes[this.idx]);
  }

  /** Geraete-Event: Szene uebernimmt fuer <sec> Sekunden den Schirm. */
  forceScene(room, sec) {
    // Waehrend der Touch-Uebernahme bedient gerade jemand das Geraet -
    // Event nicht dazwischenrendern.
    if (!this.active) return;
    // Unbekannte Szene: Event ignorieren statt "Alle" zu zeigen.
    const resolved = resolveRoom(collectRooms(this.store, this.baseOpts), room);
    if (!resolved) {
      // eslint-disable-next-line no-console
      console.warn(`FHEMVIZ: Szene "${room}" nicht in der Sicht - Event ignoriert`);
      return;
    }
    clearTimeout(this.timer);
    clearTimeout(this.eventTimer);

    // Die Freigabe ZUERST scharf machen, erst danach zeichnen. Alles, was
    // beim Zeichnen passiert, kann werfen - ein Widget, das ueber ein fehlendes
    // Reading stolpert, reicht. Stand die Freigabe wie frueher am Ende, blieb
    // dann der rote Rahmen stehen UND die Rotation still (this.timer ist oben
    // geloescht): dunkler Schirm mit rotem Rahmen, bis jemand die Seite neu
    // laedt. Genau so ist es am Wandtablet aufgetreten.
    this.eventTimer = setTimeout(() => {
      document.documentElement.classList.remove("viz-alert");
      // Nach dem Event zurueck: zur gepinnten Seite oder in die Rotation.
      if (this.pinned) this._showPinned();
      else this._show(this.scenes[this.idx]);
    }, Math.max(1, Number(sec) || 1) * 1000);

    this._leaveClockPage();
    document.documentElement.classList.add("viz-alert");
    try {
      this._render(resolved);
      this._page(sec, sceneLabel(resolved) + " · Event");
      this._progress(sec);
    } catch (e) {
      this._renderFehler("Szene " + sceneLabel(resolved), e);
    }
  }

  /**
   * Ein Widget hat beim Zeichnen geworfen. Die Rotation laeuft weiter (ihr
   * Timer haengt nicht an dieser Stelle) - gemeldet wird es trotzdem, sonst
   * steht da nur ein leerer Schirm und niemand weiss, warum. Die Statuszeile
   * ist auf dem Wandtablet die einzige Stelle, an der man so etwas sieht:
   * eine Browser-Konsole gibt es dort nicht.
   */
  _renderFehler(wo, e) {
    // eslint-disable-next-line no-console
    console.error(`FHEMVIZ: ${wo} konnte nicht gezeichnet werden`, e);
    renderWarn = `Zeichenfehler (${wo}): ${e && e.message ? e.message : e}`;
    setStatus(renderWarn, "error");
  }

  /**
   * set <viz> page <raum>: Seite DAUERHAFT anzeigen (kein Timeout).
   * Die Rotation pausiert; laeuft die Seite ueber, blaettert das
   * Auto-Paging zyklisch weiter (auf dem TV wird nie gescrollt).
   */
  pin(room) {
    const resolved = resolveRoom(collectRooms(this.store, this.baseOpts), room);
    if (!resolved) {
      // eslint-disable-next-line no-console
      console.warn(`FHEMVIZ: Seite "${room}" nicht in der Sicht - ignoriert`);
      return;
    }
    this.pinned = resolved;
    // Touch-Uebernahme aktiv: nur merken, gezeigt wird bei der Rueckkehr.
    if (!this.active) return;
    clearTimeout(this.timer);
    clearTimeout(this.eventTimer);
    document.documentElement.classList.remove("viz-alert");
    this._showPinned();
  }

  /** set <viz> page auto: Pin aufheben, Rotation laeuft weiter. */
  unpin() {
    if (!this.pinned) return;
    this.pinned = null;
    if (!this.active) return;
    clearTimeout(this.timer);
    this._show(this.scenes[this.idx]);
  }

  _showPinned() {
    // Blaettertakt aus tvScenes uebernehmen, sonst 20 s pro Durchlauf.
    const sc = this.scenes.find((s) => s.room === this.pinned);
    const sec = sc ? sc.sec : 20;
    this._leaveClockPage();
    this._render(this.pinned);
    // Kein Fortschrittsbalken: die Seite laeuft nicht ab.
    el("viz-progress").classList.remove("run");
    this._cyclePinned(sec);
  }

  /** Blaetter-Schleife der gepinnten Seite - OHNE Re-Render (kein Flackern). */
  _cyclePinned(sec) {
    this._page(sec, sceneLabel(this.pinned) + " · \u{1F4CC}");
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (this.pinned) this._cyclePinned(sec);
    }, sec * 1000);
  }
}

/* --------------------------------- Zoom -------------------------------------
 * Skalierung der Oberflaeche: attr zoom am FHEMVIZ-Geraet ist der Default,
 * ?zoom= in der URL geht vor (fuer abweichende Einzelgeraete). Werte 0.5-3,
 * auch als Prozent (130).
 *
 * Bewusst NUR transform:scale - fuer alle Browser gleich. CSS zoom wird
 * von WebViews teils ignoriert oder ohne Breiten-/Hoehen-Anpassung
 * gerendert (Kacheln rechts/unten abgeschnitten), und die Engines melden
 * das unterschiedlich zurueck. transform ist reines Rendering: der body
 * wird auf Viewport/zoom verkleinert und hochskaliert - deterministisch
 * in jeder Engine. Er scrollt selbst (CSS: html[data-vizzoom]), damit
 * fixe Elemente (Tab-Leiste) am sichtbaren Rand haengen.
 */
/**
 * ?width=1280: feste Layout-Breite als EINFACHERE Alternative zu ?zoom=.
 * Setzt das Viewport-Meta auf die gewuenschte CSS-Breite - Android/Fully
 * rendert die Seite dann in dieser Breite und skaliert sie selbst
 * bildschirmfuellend (natives Browser-Verhalten, kein transform-Hack:
 * position:fixed, sticky und Scrollen funktionieren normal).
 * Desktop-Browser ignorieren das Viewport-Meta - der Parameter ist dort
 * wirkungslos (dafuer gibt es ?zoom= bzw. Strg+Mausrad).
 */
/**
 * Datum + Uhrzeit im Tablet-Header (rechts, wo im TV-Modus die grosse Uhr
 * sitzt): "Di 22.07. · 14:32". Laeuft dauerhaft; solange der TV-Modus aktiv
 * ist (Szenen-Rotation), laesst der Ticker die Anzeige in Ruhe - dort
 * verwaltet der TvController Uhr (HH:MM:SS) und Datum (im Titel) selbst.
 */
function startTabletClock() {
  const tick = () => {
    if (document.documentElement.dataset.vizmode === "tv") return;
    const c = el("viz-clock");
    if (!c) return;
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    const wd = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][d.getDay()];
    c.textContent =
      `${wd} ${p(d.getDate())}.${p(d.getMonth() + 1)}.` +
      ` · ${p(d.getHours())}:${p(d.getMinutes())}`;
    c.hidden = false;
  };
  tick();
  setInterval(tick, 1000);
}

// Body per CSS-transform skalieren - EINE Koordinatenwelt fuer zoom UND
// width. Das data-Attribut merkt den Faktor fuer measureViewport (Fit-Hoehe)
// und aktiviert die Scroll-Regeln in fhemviz.css. Wichtig: der Vollbild-
// Alert-Rahmen (body::after, position:fixed) haengt am transformierten body,
// deckt also GENAU dessen Box (= sichtbarer Bereich) - er kann nicht mehr
// rechts/unten hinausragen wie beim frueheren meta-viewport-Hack.
function setBodyScale(zoom) {
  document.documentElement.dataset.vizzoom = String(zoom);
  const b = document.body.style;
  b.transform = `scale(${zoom})`;
  b.transformOrigin = "0 0";
  b.width = `calc(100% / ${zoom})`;
  b.height = `calc(100% / ${zoom})`;
}

// Tablet: das Geraet/der WebView skaliert selbst per Meta-Viewport (feste
// Layoutbreite w, initial-scale passt sie bildschirmfuellend an). KEIN
// transform -> die per position:fixed unten verankerte Raum-Tab-Leiste
// bleibt unberuehrt. (Der frueher genutzte transform-Pfad zwang die Leiste
// in eine sticky-Ersatzloesung, die auf echten WebViews (Fully) und in
// Edge/F12 beim Scrollen verschwand.)
function setMetaWidth(w) {
  const meta = document.querySelector('meta[name="viewport"]');
  if (!meta) return;
  const scale = Math.min(5, Math.max(0.2, (window.screen.width || w) / w));
  meta.setAttribute("content", `width=${w}, initial-scale=${scale.toFixed(4)}`);
}

// Meta-Viewport auf den Auslieferungszustand aus index.html zuruecksetzen.
//
// Warum das noetig ist: der TV-Modus rechnet seinen Skalierungsfaktor aus
// window.innerWidth, und die haengt am Meta-Viewport. Der kann aber aus einem
// FRUEHEREN Seitenzustand stammen - die Tablet-Ansicht (tvTouch) setzt
// width=<Layoutbreite>, und ein WebView (Fully) nimmt das ueber ein Neuladen
// mit. Steht dort zufaellig dieselbe Zahl wie in ?width=, ergibt sich Faktor 1
// und es wird GAR NICHT skaliert: der Zoom ist scheinbar "weg".
// viewport-fit=cover muss mit - sonst verliert die Seite die Notch-Freigabe.
function resetMetaViewport() {
  const meta = document.querySelector('meta[name="viewport"]');
  if (meta) {
    meta.setAttribute("content", "width=device-width, initial-scale=1, viewport-fit=cover");
  }
}

function clearBodyScale() {
  delete document.documentElement.dataset.vizzoom;
  const b = document.body.style;
  b.transform = b.transformOrigin = b.width = b.height = "";
}

function applyViewportWidth(urlValue, cfgValue, tv) {
  // attr width am Geraet ist der Default, ?width= in der URL geht vor
  // (wie bei zoom - Fully verschluckt URL-Parameter gern, darum das Attribut).
  const parse = (s) => {
    const w = parseInt(String(s ?? ""), 10);
    return isNaN(w) || w < 320 || w > 3840 ? null : w;
  };
  const w = parse(urlValue) ?? parse(cfgValue);
  if (!w) return "";
  if (tv) {
    // TV: transform-Pfad. Der Faktor kommt aus der TATSAECHLICH sichtbaren
    // Breite (nicht screen.width) -> Fit-Hoehe und der Vollbild-Alarmrahmen
    // sitzen buendig. Im TV gibt es keine Tab-Leiste, die der Transform
    // stoeren koennte.
    //
    // Vorher den Meta-Viewport zuruecksetzen: sonst misst innerWidth eine
    // Layoutbreite aus einem frueheren Seitenzustand (siehe resetMetaViewport).
    resetMetaViewport();
    const fit = () => {
      // Nur solange wirklich TV laeuft - nach einem tvTouch-Wechsel skaliert
      // die Tablet-Ansicht ueber den Meta-Viewport, ein transform am body
      // wuerde ihr die Tab-Leiste verschieben.
      if (document.documentElement.dataset.vizmode !== "tv") return;
      const vw = window.innerWidth || w;
      const z = Math.min(3, Math.max(0.2, vw / w));
      if (Math.abs(z - 1) > 0.001) setBodyScale(z);
      else clearBodyScale();
    };
    fit();
    // Das Zuruecksetzen des Meta-Viewports wirkt erst mit dem naechsten
    // Layout - dann noch einmal messen. Und bei jeder Groessenaenderung,
    // damit Drehen/Fenstergroesse den Faktor mitnehmen.
    requestAnimationFrame(fit);
    window.addEventListener("resize", fit);
  } else {
    setMetaWidth(w);
  }
  return ` · Breite ${w}`;
}

function applyZoom(urlValue, cfgValue, tv) {
  const parse = (s) => {
    let z = parseFloat(String(s ?? "").replace(",", "."));
    if (isNaN(z) || z <= 0) return null;
    if (z > 5) z = z / 100; // 130 -> 1.3
    return Math.min(3, Math.max(0.5, z));
  };
  const zoom = parse(urlValue) ?? parse(cfgValue);
  if (!zoom || zoom === 1) return "";
  if (!tv) {
    // Tablet: KEIN body-transform. Zoom wird als aequivalente feste
    // Layoutbreite ueber denselben Meta-Viewport-Pfad wie width umgesetzt
    // (w = screen.width / zoom -> initial-scale = zoom). Damit bleibt die
    // Raum-Tab-Leiste ein schlichtes position:fixed am Viewport.
    const w = Math.round((window.screen.width || 1280) / zoom);
    setMetaWidth(w);
    return ` · Zoom ${zoom}`;
  }
  // TV: transform-Pfad (keine Tab-Leiste, feste Szenenflaeche). Auch hier
  // erst den Meta-Viewport zuruecksetzen - der Faktor steht zwar fest, die
  // Layoutbreite darunter soll aber die des Geraets sein und nicht die aus
  // einem frueheren Seitenzustand.
  resetMetaViewport();
  setBodyScale(zoom);
  // Diagnose fuer die Statuszeile: kommt der Wert an UND rendert die
  // Engine die Skalierung? Nach dem Anwenden nachmessen: mit wirksamem
  // transform ist der body visuell wieder viewportbreit; hat die Engine
  // transform verworfen, bleibt er auf 100%/zoom stehen.
  const applied =
    getComputedStyle(document.body).transform !== "none" &&
    Math.abs(document.body.getBoundingClientRect().width - window.innerWidth) < 4;
  return ` · Zoom ${zoom} ${applied ? "✓" : "✗"}`;
}

/**
 * On-Screen-Diagnose (?debug=1): zeigt oben links live Modus, Viewport-Masse,
 * screen.width, Meta-Viewport und die Lage der Raum-Tab-Leiste. Fuer Geraete
 * ohne DevTools (Fully/T510) - einfach abfotografieren. Oben links, damit es
 * auch sichtbar ist, wenn unten etwas aus dem Bild laeuft.
 */
function setupDebug() {
  const box = document.createElement("pre");
  box.id = "viz-debug";
  box.style.cssText =
    "position:fixed;top:0;left:0;z-index:99999;margin:0;padding:6px 9px;" +
    "font:12px/1.4 monospace;background:rgba(0,0,0,.82);color:#4ee27b;" +
    "max-width:100vw;white-space:pre-wrap;pointer-events:none;border:1px solid #4ee27b;";
  document.body.appendChild(box);
  const upd = () => {
    const t = document.querySelector(".viz-tabs");
    const r = t ? t.getBoundingClientRect() : null;
    const vv = window.visualViewport;
    const meta = document.querySelector('meta[name="viewport"]');
    box.textContent = [
      "FHEMVIZ " + SPA_VERSION + "  mode=" + (document.documentElement.dataset.vizmode || "?"),
      "inner " + window.innerWidth + "x" + window.innerHeight +
        "  screen " + screen.width + "x" + screen.height,
      vv
        ? "visualVP " + Math.round(vv.width) + "x" + Math.round(vv.height) +
          " scale=" + vv.scale.toFixed(2) + " offY=" + Math.round(vv.offsetTop)
        : "visualVP -",
      "vizzoom=" + (document.documentElement.dataset.vizzoom || "-") +
        "  meta: " + (meta ? meta.getAttribute("content") : "-"),
      "TAB-LEISTE: " +
        (t
          ? getComputedStyle(t).position +
            " top=" + Math.round(r.top) + " bot=" + Math.round(r.bottom) +
            (r.top < window.innerHeight && r.bottom > 0 ? " -> SICHTBAR" : " -> AUSSERHALB")
          : "FEHLT IM DOM"),
    ].join("\n");
  };
  upd();
  setInterval(upd, 400);
  window.addEventListener("scroll", upd, true);
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", upd);
    window.visualViewport.addEventListener("scroll", upd);
  }
}

/**
 * Viewport-Masse als CSS-Variablen bereitstellen:
 *   --viz-vh       = sichtbare Hoehe in LOKALEN CSS-Pixeln. innerHeight ist
 *                    zoom-unabhaengig, der Inhalt skaliert aber per ?zoom=
 *                    (transform) - daher durch zoom teilen.
 *   --viz-header-h = aktuelle Kopfzeilenhoehe.
 * Beide braucht der TV-Modus (feste Szenenflaeche, _fit) UND der Tablet-
 * Modus unter Zoom: dort setzt die CSS die Fuellhoehe der Inhaltsflaeche auf
 * genau diesen Wert, damit die Tab-Leiste stabil unten sitzt und nicht bei
 * jedem Live-Update ueber die Flex-Neuberechnung "huepft".
 */
function measureViewport() {
  const zoom = parseFloat(document.documentElement.dataset.vizzoom) || 1;
  document.documentElement.style.setProperty(
    "--viz-vh",
    Math.floor(window.innerHeight / zoom) + "px"
  );
  const h = el("viz-header");
  if (h) {
    document.documentElement.style.setProperty(
      "--viz-header-h",
      h.offsetHeight + "px"
    );
  }
}

/* ------------------------------ Show-Overlay -------------------------------
 * set <viz> show <url> [sek]: blendet eine Webseite oder ein Bild (Kamera-
 * Snapshot) als Vollbild-Overlay UEBER dem Dashboard ein - die SPA laeuft
 * darunter weiter (kein Reload, Live-Verbindung bleibt). Nach Ablauf oder
 * per Tipp verschwindet das Overlay. "set <viz> show off" schliesst sofort.
 * Hinweis: Fremdseiten koennen das Einbetten per X-Frame-Options verbieten;
 * Bilder und FHEM-eigene Seiten funktionieren immer.
 */

let overlayTimer = null;

function hideOverlay() {
  clearTimeout(overlayTimer);
  const o = el("viz-overlay");
  if (o) o.remove();
}

/* ----------------------------------- Ton -----------------------------------
 * attr <viz> sound: kurzer Ton, wenn ein Overlay (set show) oder ein Banner
 * (set msg) hereinkommt - am Wandtablet faellt ein eingeblendetes Kamerabild
 * sonst nur auf, wenn man gerade hinsieht.
 *
 * Der Browser laesst Ton erst nach einer NUTZERGESTE zu (Autoplay-Sperre).
 * Darum wird der AudioContext beim ersten Tippen/Tastendruck geweckt; im
 * Kiosk-Browser mit erlaubter Medienwiedergabe (Fully) klappt es schon davor.
 */
let audioCtx = null;
let soundSpec = "";
let soundWarned = false;

function soundWarn(e) {
  if (soundWarned) return;
  soundWarned = true;
  // eslint-disable-next-line no-console
  console.warn(
    "FHEMVIZ: Ton nicht abgespielt (Autoplay-Sperre?) -", e && e.message
  );
}

function wakeAudio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  } catch (e) {
    soundWarn(e);
    return null;
  }
}

/**
 * Datei ueber die LAUFENDE Sitzung holen und als data:-URI zurueckgeben.
 * Genau das ist der Trick: der Browser hat die Anmeldung, ein fremder Dienst
 * nicht. Fehlschlag -> "" (der Aufrufer laesst dann alles wie es ist).
 */
async function alsDataUri(url) {
  try {
    const res = await fetch(url, { credentials: "same-origin" });
    if (!res.ok) return "";
    const blob = await res.blob();
    return await new Promise((ok) => {
      const fr = new FileReader();
      fr.onload = () => ok(String(fr.result || ""));
      fr.onerror = () => ok("");
      fr.readAsDataURL(blob);
    });
  } catch {
    return "";
  }
}

/**
 * Manifest zur Laufzeit erzeugen und als data:-URI einhaengen. Zwei Gruende:
 *
 * 1. start_url bekommt die AKTUELLE Adresse samt ?room=/?zoom=/?skin= - eine
 *    installierte App startet damit in der Ansicht, aus der sie angelegt
 *    wurde, statt im Standard-Dashboard (betraf Android wie iOS).
 * 2. Die Symbole stecken als data:-URI mit drin. Steht FHEM hinter einer
 *    Anmeldung, kommt der Dienst, der auf Android das App-Symbol baut, sonst
 *    nicht an die Icon-Dateien und die App bleibt ohne Symbol.
 *
 * Schlaegt irgendetwas fehl, bleibt das statische manifest.webmanifest stehen.
 * Abschaltbar mit attr <viz> pwa 0.
 */
async function setupManifest(cfg) {
  const link = document.querySelector('link[rel="manifest"]');
  if (!link) return;
  if (/^(0|off|none|nein|false)$/i.test(String(cfg.pwa ?? "1").trim())) return;
  const icons = [];
  for (const [datei, groesse] of [
    ["./icons/icon-192.png", "192x192"],
    ["./icons/icon-512.png", "512x512"],
  ]) {
    const uri = await alsDataUri(datei);
    if (!uri) continue;
    // "any maskable" in EINEM Eintrag - die 512er zweimal einzubetten wuerde
    // das Manifest ohne Gewinn um gut 120 kB aufblaehen.
    icons.push({
      src: uri,
      sizes: groesse,
      type: "image/png",
      purpose: groesse === "512x512" ? "any maskable" : "any",
    });
  }
  if (!icons.length) return; // ohne Symbol lieber das statische Manifest lassen
  // Name je Ansicht, damit mehrere Verknuepfungen unterscheidbar sind:
  // "FHEMVIZ Media", "FHEMVIZ Solar" ...
  const raum = new URLSearchParams(location.search).get("room") || "";
  const kurz = raum.replace(/^.*->/, "").trim();
  const titel = kurz ? `FHEMVIZ ${kurz}` : "FHEMVIZ";
  const manifest = {
    name: titel,
    short_name: titel,
    description: "FHEM-Dashboard",
    display: "standalone",
    orientation: "any",
    background_color: "#0a0c0f",
    theme_color: "#0a0c0f",
    // ABSOLUT, nicht relativ: das Manifest haengt als data:-URI am Dokument,
    // und relative Adressen werden gegen die Adresse des Manifests aufgeloest.
    // Eine data:-URI hat keine - Safari verwirft start_url dann, und die
    // Verknuepfung landet ohne ?device=/?room=/?skin= auf dem Standard-
    // Dashboard. Chrome verzeiht es, iOS nicht.
    start_url: location.origin + location.pathname + location.search,
    scope: location.origin + location.pathname.replace(/[^/]*$/, ""),
    icons,
  };
  link.setAttribute(
    "href",
    "data:application/manifest+json;charset=utf-8," +
      encodeURIComponent(JSON.stringify(manifest)),
  );
}

function setupSound(spec) {
  soundSpec = String(spec || "").trim();
  if (/^(off|none|0|nein)$/i.test(soundSpec)) soundSpec = "";
  // Nur der eingebaute Ton braucht den AudioContext; eine Tondatei laeuft
  // ueber <audio> und wird von der Nutzergeste ohnehin freigeschaltet.
  if (!/^(beep|ton|1|on|ja)$/i.test(soundSpec)) return;
  for (const ev of ["pointerdown", "keydown", "touchstart"]) {
    window.addEventListener(ev, wakeAudio, { passive: true });
  }
  wakeAudio();
}

/** Eingebauter Zweiklang - kein Tondatei-Anhaengsel noetig. */
function beep() {
  const ctx = wakeAudio();
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime;
    // Zwei kurze Sinustoene mit weichem Ein-/Ausblenden: ein harter Piep
    // klingt auf Tablet-Lautsprechern nach Fehlermeldung.
    for (const [f, dt] of [
      [880, 0],
      [660, 0.18],
    ]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + dt);
      g.gain.exponentialRampToValueAtTime(0.35, t0 + dt + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.35);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t0 + dt);
      osc.stop(t0 + dt + 0.4);
    }
  } catch (e) {
    soundWarn(e);
  }
}

function playSound() {
  if (!soundSpec) return;
  if (/^(beep|ton|1|on|ja)$/i.test(soundSpec)) return beep();
  try {
    const a = new Audio(soundSpec);
    const p = a.play();
    if (p && p.catch) p.catch(soundWarn);
  } catch (e) {
    soundWarn(e);
  }
}

/**
 * Ein Kamerabild liegt fast immer unter einer FESTEN Adresse (.../pic.jpg):
 * der Inhalt wechselt, die Adresse nicht. Ohne einen wechselnden Parameter
 * holt der Browser sein zwischengespeichertes Bild - der zweite Alarm zeigt
 * dann den ersten Schnappschuss, und es sieht aus, als taete sich nichts.
 *
 * Nur fuer BILDER. Bei einer Webseite im iframe koennte ein zusaetzlicher
 * Parameter einen Token oder eine Route stoeren (z. B. die Wochenplan-App,
 * die ihren Token als ?token= erwartet).
 */
function frischeUrl(url) {
  return url + (url.includes("?") ? "&" : "?") + "_viz=" + Date.now();
}

function showOverlay(url, sec) {
  if (!/^https?:\/\/|^\//i.test(url)) {
    // eslint-disable-next-line no-console
    console.warn(`FHEMVIZ: show "${url}" ist keine URL - ignoriert`);
    return;
  }
  const isImg = /\.(jpe?g|png|gif|webp|svg|bmp)([?#].*)?$/i.test(url);

  // Steht schon ein Bild-Overlay, nur die Quelle tauschen und die Zeit neu
  // aufziehen. Ein kompletter Neuaufbau blitzt kurz leer auf - und genau das
  // passiert beim Klingeln mehrmals hintereinander.
  const alt = el("viz-overlay");
  const kind = alt && alt.firstElementChild;
  if (isImg && kind && kind.tagName === "IMG") {
    clearTimeout(overlayTimer);
    kind.src = frischeUrl(url);
    overlayTimer = setTimeout(hideOverlay, Math.max(3, sec) * 1000);
    return;
  }

  hideOverlay();
  const o = document.createElement("div");
  o.id = "viz-overlay";
  const child = document.createElement(isImg ? "img" : "iframe");
  child.src = isImg ? frischeUrl(url) : url;
  o.appendChild(child);
  const hint = document.createElement("div");
  hint.className = "viz-overlay-hint";
  hint.textContent = "Tippen zum Schließen";
  o.appendChild(hint);
  // stopPropagation: der Schliess-Tipp darf nicht gleichzeitig die
  // tvTouch-Uebernahme ausloesen.
  o.addEventListener("click", (e) => {
    e.stopPropagation();
    hideOverlay();
  });
  document.body.appendChild(o);
  overlayTimer = setTimeout(hideOverlay, Math.max(3, sec) * 1000);
}

/* -------------------------------- Nachricht --------------------------------
 * set <viz> msg <text> [sek]: blendet eine kurze Textnachricht als Banner
 * oben mittig ueber dem Dashboard ein (z. B. aus einer send_to_all-Methode).
 * Das Dashboard laeuft darunter unveraendert weiter. Nach Ablauf oder per
 * Tipp verschwindet das Banner. "set <viz> msg off" schliesst sofort.
 */

let toastTimer = null;

function hideToast() {
  clearTimeout(toastTimer);
  const t = el("viz-toast");
  if (t) t.remove();
}

// Nachricht ist "level|ueberschrift|text" (level und ueberschrift optional).
// level = X/wichtig -> important (rot), S/leise -> info (gedaempft),
// sonst normal (amber). Das erste send_to_all-Argument passt so 1:1.
function parseToast(raw) {
  const s = String(raw || "").trim();
  const parts = s.split("|");
  let level = "";
  let heading = "";
  let text = "";
  if (parts.length >= 3) {
    level = parts[0].trim();
    heading = parts[1].trim();
    text = parts.slice(2).join("|").trim();
  } else if (parts.length === 2) {
    heading = parts[0].trim();
    text = parts.slice(1).join("|").trim();
  } else {
    text = s;
  }
  const lvl = /^(x|wichtig|important|high|alarm)$/i.test(level)
    ? "important"
    : /^(s|leise|info|low|unwichtig|silent)$/i.test(level)
      ? "info"
      : "normal";
  return { level: lvl, heading, text };
}

function showToast(raw, sec) {
  hideToast();
  const { level, heading, text } = parseToast(raw);
  if (!text && !heading) return;
  const t = document.createElement("div");
  t.id = "viz-toast";
  t.className = "viz-toast-" + level;
  if (heading) {
    const h = document.createElement("div");
    h.className = "viz-toast-head";
    h.textContent = heading;
    t.appendChild(h);
  }
  if (text) {
    const msg = document.createElement("div");
    msg.className = "viz-toast-msg";
    msg.textContent = text;
    t.appendChild(msg);
  }
  // stopPropagation: der Schliess-Tipp darf nicht gleichzeitig die
  // tvTouch-Uebernahme ausloesen.
  t.addEventListener("click", (e) => {
    e.stopPropagation();
    hideToast();
  });
  document.body.appendChild(t);
  // Slide-in im naechsten Frame (Transition greift erst nach dem Einhaengen).
  requestAnimationFrame(() => t.classList.add("viz-toast-in"));
  toastTimer = setTimeout(hideToast, Math.max(3, sec) * 1000);
}

/* --------------------------------- Start ----------------------------------- */

async function main() {
  const root = el("fhemviz-app");
  if (!root) return;

  try {
    setStatus("verbinde mit FHEMWEB…");
    const client = new FhemClient();
    // Absprung zurueck nach FHEMWEB: der Titel zeigt auf die Basis, aus der
    // die Seite geladen wurde (.../fhem/fhemviz/index.html -> .../fhem).
    const home = el("viz-home");
    if (home) home.href = client.base;
    await client.fetchCsrfToken();

    // FHEMVIZ-Gerät bestimmen (?device=… oder erstes TYPE=FHEMVIZ).
    const params = new URLSearchParams(window.location.search);

    // ?zoom= aus der URL merken; angewendet wird nach dem Config-Laden
    // (attr zoom am Geraet ist der Default, die URL geht vor).
    const urlZoom = String(params.get("zoom") || "");

    const vizDevice = params.get("device") || (await client.findVizDevice());
    if (!vizDevice) {
      setStatus(
        "Kein FHEMVIZ-Gerät gefunden. Lege eines an: define myViz FHEMVIZ",
        "error"
      );
      return;
    }

    // Konfiguration vom Modul holen; URL uebersteuert den Modus.
    const cfg = await client.getConfig(vizDevice);
    // Raum-Praefix dieser Sicht VOR dem ersten Rendern setzen: Tabs,
    // Ueberschriften und die Szenen-Auflösung schneiden ihn ab. Eine zweite
    // Sicht (Gaeste-Seite) nutzt so eigene Raeume ohne "Opa ›" in den Tabs.
    if (cfg.roomPrefix !== undefined) setRoomPrefix(cfg.roomPrefix);
    setupSound(cfg.sound);
    applyTheme(cfg.theme);
    applyBackground(cfg);
    // Skin VOR dem ersten Rendern setzen (URL ?skin= geht vor attr skin).
    await applySkin(params.get("skin"), cfg);
    applyFlash(params.get("flash"), cfg);
    applySnap(params.get("snap"), cfg);

    // Modus VOR der Breiten-/Zoom-Skalierung bestimmen: width verhaelt sich
    // je Modus unterschiedlich (TV = transform, Tablet = Meta-Viewport).
    const urlMode = (params.get("mode") || "").toLowerCase();
    const mode = urlMode === "tv" || urlMode === "tablet" ? urlMode : cfg.mode || "tablet";
    document.documentElement.dataset.vizmode = mode;
    const tv = mode === "tv";

    // width (feste Layout-Breite) geht vor zoom (transform-Skalierung) -
    // beides zusammen ergibt keinen Sinn.
    const widthLabel = applyViewportWidth(params.get("width"), cfg.width, tv);
    const zoomLabel = widthLabel || applyZoom(urlZoom, cfg.zoom, tv);

    // Skalierung beim Laufzeit-Moduswechsel (tvTouch: TV<->Tablet) neu setzen.
    // TV skaliert per transform (data-vizzoom), Tablet per Meta-Viewport -
    // sonst erbt die Tablet-Ansicht den TV-Transform und die Tab-Leiste haengt
    // an einem transformierten, gescrollten body (Leiste rutscht weg).
    const scaleW = (() => {
      const w = parseInt(String(params.get("width") ?? cfg.width ?? ""), 10);
      return isNaN(w) || w < 320 || w > 3840 ? null : w;
    })();
    const scaleZ = (() => {
      let z = parseFloat(String(urlZoom || cfg.zoom || "").replace(",", "."));
      if (isNaN(z) || z <= 0) return null;
      if (z > 5) z = z / 100;
      return Math.min(3, Math.max(0.5, z));
    })();
    const clearScale = () => {
      clearBodyScale();
      resetMetaViewport();
    };
    const rescale = (isTv) => {
      clearScale();
      if (scaleW) {
        if (isTv) {
          const z = Math.min(3, Math.max(0.2, (window.innerWidth || scaleW) / scaleW));
          if (Math.abs(z - 1) > 0.001) setBodyScale(z);
        } else setMetaWidth(scaleW);
      } else if (scaleZ) {
        if (isTv) setBodyScale(scaleZ);
        else setMetaWidth(Math.round((window.screen.width || 1280) / scaleZ));
      }
      measureViewport();
    };

    // Versions-Waechter: Modul- und SPA-Version muessen zusammenpassen.
    if (cfg.version && cfg.version !== SPA_VERSION) {
      versionWarn =
        `Versionskonflikt: Modul ${cfg.version} / Oberfläche ${SPA_VERSION}` +
        ` – Strg+F5 (Browser-Cache) bzw. reload 98_FHEMVIZ`;
    }

    if (!cfg.devspec) {
      setStatus(
        `Gerät ${vizDevice}: kein devspec gesetzt (attr ${vizDevice} devspec …)`,
        "error"
      );
      return;
    }

    // Snapshot laden.
    const store = new Store();
    store.loadSnapshot(await client.snapshot(cfg.devspec));
    const count = store.all().length;

    registerCoreWidgets();
    // Eigene Widgets laden (optional; Datei gehoert dem Nutzer und wird
    // von FHEM update nie ueberschrieben - fehlt sie, still weiter).
    try {
      await import("./widgets/custom/index.js");
    } catch {
      /* keine Custom-Widgets vorhanden */
    }
    // Editiermodus: ?edit=1 in der URL. Absichtlich KEIN Attribut am
    // FHEMVIZ-Geraet - so ist er immer nur fuer den einen Browser an, der ihn
    // aufruft, und das Wandtablet bleibt unberuehrt. Im TV-/readonly-Betrieb
    // ist er gesperrt (siehe renderLayout).
    const editParam = /^(1|true|on|ja)$/i.test(String(params.get("edit") || ""));
    const baseOpts = {
      // Name des FHEMVIZ-Geraets: der gemerkte Raum haengt an DIESER Sicht,
      // sonst ueberschreiben sich Haupt-Dashboard und Gaeste-Seite gegenseitig.
      viz: vizDevice,
      showRooms: cfg.showRooms,
      hideRooms: cfg.hideRooms,
      hideTypes: cfg.hideTypes,
      hideStates: cfg.hideStates,
      readonly: tv || cfg.readonly === true,
      tv,
      edit: editParam,
      skin: cfg.skin || "",
      // "Fertig" verlaesst den Modus ohne Neuladen: URL aufraeumen und neu
      // zeichnen (der Longpoll bleibt dabei stehen).
      onExitEdit: () => {
        baseOpts.edit = false;
        try {
          const u = new URL(window.location.href);
          u.searchParams.delete("edit");
          window.history.replaceState({}, "", u);
        } catch {
          /* URL nicht aenderbar - der Modus ist trotzdem aus */
        }
        renderLayout(root, store, client, baseOpts);
      },
    };

    // Status-Chips (VOR dem TV-Start, damit die Flaechenmessung stimmt).
    setupStatusBar(store, cfg.statusBar, {
      tv,
      jump: (room) =>
        renderLayout(root, store, client, { ...baseOpts, activeRoom: room }),
    });
    setupHeaderInfo(store, cfg.headerInfo);
    // Hinweis-Leiste (vizAlert) - unter den Status-Chips, aber nur wenn etwas
    // gestoert ist.
    setupAlertBar(store, {
      tv,
      jump: (room) =>
        renderLayout(root, store, client, { ...baseOpts, activeRoom: room }),
    });
    // Manifest nachtraeglich und nebenlaeufig - es haelt den ersten Aufbau
    // nicht auf und wird erst beim "Zum Startbildschirm" gebraucht.
    setupManifest(cfg);

    // ?room=Solar (alias ?scene=): Startseite. TV beginnt die Rotation mit
    // diesem Raum, Tablet oeffnet den Tab (statt des zuletzt gemerkten).
    // Kurzname reicht - FHEMVIZ-> wird automatisch probiert.
    const startRoom = params.get("room") || params.get("scene") || "";
    // Gepinnte Seite (Reading "page" via set <viz> page <raum>): gilt fuer
    // neu verbundene Browser als Startseite; die URL geht vor.
    const pagePin = /^(auto|off|none)?$/i.test(String(cfg.page || "").trim())
      ? ""
      : String(cfg.page).trim();

    // Rendern: TV startet die Szenen-Rotation, Tablet die Tab-Ansicht.
    let tvc = null;
    if (tv) {
      const roomsAvail = collectRooms(store, baseOpts);
      const wanted = parseScenes(cfg.tvScenes, roomsAvail);
      // Szenen beim Start aufloesen: unbekannte Raeume werden uebersprungen
      // und gemeldet - NICHT stillschweigend "Alle" gezeigt.
      const scenes = [];
      const missing = [];
      for (const sc of wanted) {
        // #uhr/#lage sind Sonderziele, keine Raeume -> nicht aufloesen.
        const r = isClockPage(sc.room)
          ? CLOCK_PAGE
          : isLagePage(sc.room)
          ? LAGE_PAGE
          : sc.room === ALL_ROOMS
            ? sc.room
            : resolveRoom(roomsAvail, sc.room);
        if (r) scenes.push({ room: r, sec: sc.sec });
        else missing.push(sc.room);
      }
      if (missing.length) {
        configWarn = `Szene(n) nicht in der Sicht: ${missing.join(", ")} (devspec/room pruefen)`;
      }
      if (scenes.length === 0) {
        scenes.push(...roomsAvail.map((r) => ({ room: r, sec: 20 })));
      }
      tvc = new TvController(root, store, client, baseOpts, scenes, cfg);
      if (startRoom) {
        const r = resolveRoom(roomsAvail, startRoom);
        if (!r) {
          configWarn = [configWarn, `Startraum "${startRoom}" nicht in der Sicht`]
            .filter(Boolean)
            .join(" · ");
        } else {
          const i = scenes.findIndex((s) => s.room === r);
          // Teil der Rotation -> dort einsteigen, sonst einmalig vorn einreihen.
          if (i >= 0) tvc.idx = i;
          else scenes.unshift({ room: r, sec: 20 });
        }
      }
      tvc.start();
      // Gepinnte Seite wiederherstellen (URL-?room= geht vor).
      if (!startRoom && pagePin) tvc.pin(pagePin);

      // Touch-Uebernahme (attr tvTouch, Default 30 s, 0 = aus): ein Tipp
      // auf den Schirm wechselt in die bedienbare Tablet-Ansicht, nach
      // tvTouch Sekunden ohne Aktion laeuft die Rotation weiter - damit
      // taugt der TV-Modus als "Bildschirmschoner" fuer Tablets.
      const touchSec = (() => {
        const n = parseInt(cfg.tvTouch, 10);
        return isNaN(n) ? 30 : Math.max(0, n);
      })();
      if (touchSec > 0) {
        const tabletOpts = { ...baseOpts, readonly: cfg.readonly === true, tv: false };
        let idleTimer = null;
        const armIdle = () => {
          clearTimeout(idleTimer);
          idleTimer = setTimeout(() => {
            if (tvc.active) return;
            document.documentElement.dataset.vizmode = "tv";
            rescale(true); // TV-Transform wieder anwenden
            tvc.start();
          }, touchSec * 1000);
        };
        // "click" statt pointerdown: feuert nach abgeschlossenem Tipp,
        // damit derselbe Tipp nicht versehentlich einen Schalter der
        // frisch gerenderten Tablet-Ansicht trifft.
        window.addEventListener("click", () => {
          if (!tvc.active) return;
          tvc.stop();
          document.documentElement.dataset.vizmode = "tablet";
          // TV-Transform ablegen und auf Tablet-Skalierung (Meta) umstellen -
          // sonst haengt die Raum-Leiste an einem transformierten, gescrollten
          // body und rutscht beim Scrollen weg.
          rescale(false);
          renderLayout(root, store, client, tabletOpts);
          // Uhr/Szene sind jetzt ausgeblendet -> Header ist niedriger,
          // Fuellhoehe (--viz-header-h) neu messen.
          measureViewport();
          armIdle();
        });
        // Jede Interaktion in der Tablet-Ansicht verlaengert die Frist.
        for (const ev of ["pointerdown", "wheel", "keydown", "touchmove"]) {
          window.addEventListener(
            ev,
            () => {
              if (!tvc.active) armIdle();
            },
            { passive: true }
          );
        }
      }
    } else {
      let activeRoom = null;
      const want = startRoom || pagePin;
      if (want) {
        activeRoom = resolveRoom(collectRooms(store, baseOpts), want);
        if (!activeRoom && startRoom) {
          configWarn = `Startraum "${startRoom}" nicht in der Sicht`;
        }
      }
      renderLayout(
        root,
        store,
        client,
        activeRoom ? { ...baseOpts, activeRoom } : baseOpts
      );
    }
    setStatus(`${count} Gerät(e)${zoomLabel} · ${SPA_VERSION}`);

    // Viewport-Masse fuer die CSS-Fuellhoehe setzen (auch im reinen Tablet-
    // Modus, wo kein TvController laeuft) und bei Groessenaenderung nachziehen.
    measureViewport();
    window.addEventListener("resize", measureViewport);
    // Die Kopfzeile aendert ihre Hoehe OHNE resize: headerInfo- und
    // statusBar-Chips kommen erst mit den Geraetedaten, die Statuszeile wird
    // laenger ("17 Geraet(e) · Zoom 0.9 · v…") und schiebt auf dem Handy die
    // Uhr in eine eigene Zeile, vizAlert blendet eine Zeile ein und aus.
    // Gemessen auf dem Handy (412 px, zeilen, zoom 0.9): --viz-header-h 115,
    // Kopfzeile echt 142 - die Kacheln rasteten beim Scrollen 19 px UNTER der
    // Kopfkante ein (scroll-padding-top haengt an dieser Variablen). Darum
    // die Kopfzeile selbst beobachten, nicht das Fenster.
    if (window.ResizeObserver) {
      const kopf = el("viz-header");
      if (kopf) new ResizeObserver(() => measureViewport()).observe(kopf);
    }

    // On-Screen-Diagnose fuer Geraete ohne DevTools: ?debug=1
    if (params.get("debug")) setupDebug();

    // Datum + Uhrzeit im Tablet-Header (im TV-Modus zeigt der TvController
    // seine eigene grosse Uhr - der Ticker pausiert dort automatisch).
    startTabletClock();

    // Resync: frischen Snapshot ueber den Store legen und geaenderte Kacheln
    // nachziehen. Faengt verpasste Aenderungen nach einem inform-Aussetzer
    // ab (Rolladen "zu", Forecast von gestern nach langer Laufzeit). Laeuft
    // bei jedem (Re-)Connect und zusaetzlich periodisch als Sicherheitsnetz.
    const zeigeLive = () =>
      setStatus(`${count} Gerät(e) · live${zoomLabel} · ${SPA_VERSION}`, "live");
    let resyncBusy = false;
    let resyncFehler = 0;
    const resync = async () => {
      if (resyncBusy) return;
      resyncBusy = true;
      try {
        store.resync(await client.snapshot(cfg.devspec));
        if (resyncFehler) {
          resyncFehler = 0;
          zeigeLive();
        }
      } catch (e) {
        // Ein stiller Fehlschlag hier ist tueckisch: der Longpoll laeuft
        // weiter, die Kopfzeile sagt "live" - aber die Werte sind eingefroren.
        // Ab dem zweiten Mal deshalb sichtbar machen.
        if (++resyncFehler >= 2) {
          setStatus(`${count} Gerät(e) · Daten veraltet${zoomLabel} · ${SPA_VERSION}`, "error");
        }
        // eslint-disable-next-line no-console
        console.warn("FHEMVIZ resync fehlgeschlagen:", e && e.message);
      } finally {
        resyncBusy = false;
      }
    };
    setInterval(resync, 180000); // alle 3 min

    // Aufwachen: Bildschirm wieder an bzw. WLAN zurueck -> nicht auf den
    // Watchdog warten, sondern Longpoll und Daten sofort erneuern.
    const aufwachen = () => {
      if (document.visibilityState === "hidden") return;
      client.kickInform();
      resync();
    };
    document.addEventListener("visibilitychange", aufwachen);
    window.addEventListener("online", aufwachen);

    // Live-Kanal: Geraete der Sicht + das FHEMVIZ-Geraet selbst
    // (dessen scene-Readings steuern die TV-Szenen).
    let sceneDuration = 30;
    let showDuration = 30;
    let msgDuration = 20;
    let hadLive = false;
    const names = store.all().map((d) => d.name);
    const filter = [...names, vizDevice].join("|") || ".*";
    client.connectInform({
      filter,
      onEvent: (id, value) => {
        if (id === vizDevice + "-sceneDuration") {
          const n = parseInt(value, 10);
          if (!isNaN(n) && n > 0) sceneDuration = n;
          return;
        }
        if (id === vizDevice + "-scene") {
          if (tvc) tvc.forceScene(value, sceneDuration);
          return;
        }
        // set <viz> show <url> [sek]: Vollbild-Overlay (Kamera/Webseite).
        if (id === vizDevice + "-showDuration") {
          const n = parseInt(value, 10);
          if (!isNaN(n) && n > 0) showDuration = n;
          return;
        }
        if (id === vizDevice + "-show") {
          const v = String(value).trim();
          if (!v || /^(off|none|auto)$/i.test(v)) hideOverlay();
          else {
            showOverlay(v, showDuration);
            playSound();
          }
          return;
        }
        // set <viz> msg <text> [sek]: kurze Textnachricht oben als Banner
        // (z. B. aus einer send_to_all-Methode).
        if (id === vizDevice + "-msgDuration") {
          const n = parseInt(value, 10);
          if (!isNaN(n) && n > 0) msgDuration = n;
          return;
        }
        if (id === vizDevice + "-msg") {
          const v = String(value).trim();
          if (!v || /^(off|none|clear)$/i.test(v)) hideToast();
          else {
            showToast(v, msgDuration);
            playSound();
          }
          return;
        }
        // set <viz> page <raum>|auto: dauerhafte Umschaltung. TV pinnt die
        // Seite (bzw. kehrt bei "auto" zur Rotation zurueck), das Tablet
        // wechselt den Tab.
        if (id === vizDevice + "-page") {
          const v = String(value).trim();
          const off = !v || /^(auto|off|none)$/i.test(v);
          if (tvc) {
            if (off) tvc.unpin();
            else tvc.pin(v);
          } else if (!off) {
            const r = resolveRoom(collectRooms(store, baseOpts), v);
            if (r) renderLayout(root, store, client, { ...baseOpts, activeRoom: r });
          }
          return;
        }
        // set <viz> reload: nach einem FHEM-"update" laufen die Browser noch
        // mit den alten JS-/CSS-Dateien (Statuszeile: Versionskonflikt). Das
        // spart den Gang zu jedem Geraet.
        // Gestaffelt, damit nicht alle Clients gleichzeitig anklopfen - das
        // Wandtablet, das Handy und jeder offene Browser haengen am selben
        // FHEMWEB.
        // location.replace statt location.reload: ein Neuladen stellt den
        // vorherigen Seitenzustand wieder her (Scrollstand, auf Mobilgeraeten
        // auch die Skalierung), eine Navigation faengt sauber an. Nach einem
        // Versionswechsel ist genau das gewollt.
        // set <viz> frosch: der Wetterfrosch hüpft einmal über die sichtbaren
        // Kacheln (v0.41.0). Reiner Spaß - er fasst keine Kachel innen an und
        // räumt hinter sich auf; läuft er schon, passiert nichts.
        if (id === vizDevice + "-frosch") {
          froschLos();
          return;
        }
        if (id === vizDevice + "-reload") {
          setTimeout(() => location.replace(location.href),
                     200 + Math.floor(Math.random() * 2500));
          return;
        }
        if (id === vizDevice || id.startsWith(vizDevice + "-")) return;
        store.applyEvent(id, value);
      },
      onStatus: (s) => {
        if (s === "live") {
          zeigeLive();
          // Nach einer Unterbrechung (nicht beim ersten Connect) sofort den
          // Snapshot nachziehen - verpasste Events waeren sonst verloren.
          if (hadLive) resync();
          hadLive = true;
        } else if (s === "reconnect") {
          setStatus("Verbindung verloren – reconnect…");
        }
      },
    });
  } catch (e) {
    setStatus("Fehler: " + (e && e.message ? e.message : e), "error");
    // eslint-disable-next-line no-console
    console.error("FHEMVIZ Startfehler:", e);
  }
}

main();
