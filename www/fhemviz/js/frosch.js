/**
 * FHEMVIZ - der Wetterfrosch (v0.41.0): ein Spaß auf Befehl.
 *
 *   set <viz> frosch
 *
 * Ein kleiner Frosch hüpft über bis zu drei sichtbare Kacheln, beißt ein Loch
 * hinein, lässt die größten Zeichen herunterpurzeln und schubst die Kachel
 * schief. Am Ende winkt er, hüpft hinaus, und kurz darauf ist alles wieder
 * heil.
 *
 * Grundsatz: KEINE Kachel wird innen angefasst. Löcher, Abdeckungen, fallende
 * Zeichen und der Frosch liegen in einer eigenen Ebene (#viz-frosch) über der
 * Seite; an der Kachel selbst ändert sich nur `transform` (das Kippen), und
 * das wird beim Aufräumen zurückgesetzt. Die Kacheln rendern darunter normal
 * weiter - ein Live-Event während des Spaßes stört nicht und geht nicht
 * verloren.
 *
 * Ein Fehler hier darf das Dashboard nie stören: alles läuft in try/finally,
 * aufgeräumt wird immer.
 *
 * Bilder: img/frosch/{stand,crouch,jump,bite,chew,wave}.png (330x270,
 * Figur unten mittig, transparenter Hintergrund).
 */

const BILDER = new URL("../img/frosch/", import.meta.url);
const POSEN = ["stand", "crouch", "jump", "bite", "chew", "wave"];
const SEITEN = 330 / 270;                // Breite/Höhe der Bilder

let laeuft = false;

/** Läuft der Frosch gerade? (für Tests und um Doppelstarts zu erkennen) */
export function froschLaeuft() { return laeuft; }

const zufall = (a, b) => a + Math.random() * (b - a);

/** Erste deckende Hintergrundfarbe auf dem Weg nach oben (auch durch Shadow-DOM). */
function hintergrund(el) {
  let n = el;
  while (n) {
    if (n.nodeType === 1) {
      const c = getComputedStyle(n).backgroundColor;
      const m = /rgba?\(([^)]+)\)/.exec(c || "");
      if (m) {
        const t = m[1].split(/[,/ ]+/).filter(Boolean);
        const a = t.length > 3 ? parseFloat(t[3]) : 1;
        if (a > 0.5) return c;
      }
    }
    n = n.parentElement || (n.getRootNode && n.getRootNode().host) || null;
  }
  // Nichts Deckendes gefunden (attr background: body und html sind dann
  // durchsichtig, das Bild liegt auf einer eigenen Ebene) -> Grundfarbe des
  // Themes. Ein durchsichtiges Loch wäre keins.
  const thema = getComputedStyle(document.documentElement).getPropertyValue("--viz-bg").trim();
  return thema || "#0a0c0f";
}

/** Sichtbare Kacheln, von oben links nach unten rechts. */
function kandidaten() {
  const app = document.getElementById("fhemviz-app");
  if (!app) return [];
  const vw = window.innerWidth, vh = window.innerHeight;
  const out = [];
  for (const el of app.querySelectorAll(".viz-grid > *, .viz-hero > *, .lg-block, .lg-liste > *, .lg-uhr")) {
    const r = el.getBoundingClientRect();
    if (r.width < 90 || r.height < 44) continue;
    if (r.top < 0 || r.left < 0 || r.bottom > vh || r.right > vw) continue;
    out.push({ el, r });
  }
  out.sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left);
  return out;
}

/** Höchstens drei Ziele: erste, mittlere, letzte. */
function ziele() {
  const k = kandidaten();
  if (k.length <= 3) return k;
  return [k[0], k[Math.floor(k.length / 2)], k[k.length - 1]];
}

/** Wo in der Kachel gebissen wird: am Symbol, sonst oben links. */
function bissStelle(z) {
  const wurzel = z.el.shadowRoot || z.el;
  for (const s of wurzel.querySelectorAll("svg, img, .lg-sym, .vicon")) {
    const r = s.getBoundingClientRect();
    if (r.width >= 16 && r.height >= 16 && r.right <= z.r.right + 1 && r.bottom <= z.r.bottom + 1 &&
        r.left >= z.r.left - 1 && r.top >= z.r.top - 1) {
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, g: Math.max(r.width, r.height) };
    }
  }
  const g = Math.min(z.r.width, z.r.height) * 0.45;
  return { x: z.r.left + g * 0.8, y: z.r.top + g * 0.7, g };
}

/** Die größten sichtbaren Zeichen einer Kachel samt Ort, Schrift und Farbe. */
function zeichen(z, max) {
  const wurzel = z.el.shadowRoot || z.el;
  const knoten = [];
  const w = document.createTreeWalker(wurzel, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const n = w.currentNode, p = n.parentElement;
    if (!p || !n.nodeValue.trim() || /^(STYLE|SCRIPT|TEMPLATE)$/.test(p.tagName)) continue;
    const cs = getComputedStyle(p);
    if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) continue;
    knoten.push({ n, p, cs, groesse: parseFloat(cs.fontSize) || 12 });
  }
  knoten.sort((a, b) => b.groesse - a.groesse);
  const out = [];
  const bereich = document.createRange();
  for (const k of knoten) {
    const t = k.n.nodeValue;
    let bg = null;
    for (let i = 0; i < t.length && out.length < max; i++) {
      if (!t[i].trim()) continue;
      bereich.setStart(k.n, i); bereich.setEnd(k.n, i + 1);
      const r = bereich.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (r.left < z.r.left - 1 || r.right > z.r.right + 1 || r.top < z.r.top - 1 || r.bottom > z.r.bottom + 1) continue;
      if (bg === null) bg = hintergrund(k.p);
      out.push({
        ch: t[i], r, bg, farbe: k.cs.color,
        schrift: `${k.cs.fontStyle} ${k.cs.fontWeight} ${k.cs.fontSize}/${r.height}px ${k.cs.fontFamily}`,
      });
    }
    if (out.length >= max) break;
  }
  return out;
}

function zackig() {
  const p = [], n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r = zufall(36, 50);
    p.push(`${(50 + Math.cos(a) * r).toFixed(1)}% ${(50 + Math.sin(a) * r).toFixed(1)}%`);
  }
  return `polygon(${p.join(",")})`;
}

const CSS = `
#viz-frosch{position:fixed;inset:0;z-index:205;pointer-events:none;overflow:hidden;contain:layout style}
#viz-frosch .vf-geist{position:absolute;transform-origin:50% 100%;transition:transform .45s cubic-bezier(.3,1.5,.5,1)}
#viz-frosch .vf-loch,#viz-frosch .vf-fleck{position:absolute}
#viz-frosch .vf-loch{transform:scale(.2);transition:transform .16s ease-out}
#viz-frosch .vf-loch.an{transform:scale(1)}
#viz-frosch .vf-z{position:absolute;left:0;top:0;white-space:pre;will-change:transform}
#viz-frosch .vf-frosch{position:absolute;left:0;top:0;will-change:transform}
#viz-frosch .vf-frosch img{position:absolute;inset:0;width:100%;height:100%;opacity:0}
#viz-frosch .vf-frosch img.an{opacity:1}
#viz-frosch .vf-blase{position:absolute;left:0;top:0;background:#f2fbff;color:#0a1a4a;font:700 20px/1.1 system-ui,sans-serif;
  padding:7px 13px 8px;border-radius:14px;white-space:nowrap;opacity:0;transition:opacity .25s}
#viz-frosch .vf-blase.an{opacity:1}
#viz-frosch .vf-blase::after{content:"";position:absolute;left:24px;bottom:-8px;border:8px solid transparent;border-top-color:#f2fbff;border-bottom:0}
html[data-vizmode="tv"] #viz-frosch .vf-blase{font-size:34px;padding:12px 22px 14px;border-radius:22px}
`;

/**
 * Den Frosch einmal loslassen.
 * @param {object} [opts]
 * @param {number}  [opts.tempo=1]  Zeitraffer (Tests: 8)
 * @param {boolean} [opts.force]    auch bei "Bewegung reduzieren" laufen
 * @param {string}  [opts.text]     Sprechblase am Ende
 * @returns {Promise<boolean>} true = gelaufen, false = nicht gestartet
 */
export async function froschLos(opts = {}) {
  if (laeuft) return false;
  if (!opts.force && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const liste = ziele();
  if (!liste.length) return false;
  laeuft = true;

  const tempo = opts.tempo > 0 ? opts.tempo : 1;
  const warte = (ms) => new Promise((r) => setTimeout(r, ms / tempo));
  const gekippt = [];                      // {el, transform, transition, origin}
  let ebene = null, physikAn = true;

  try {
    ebene = document.createElement("div");
    ebene.id = "viz-frosch";
    ebene.setAttribute("aria-hidden", "true");
    const stil = document.createElement("style");
    stil.textContent = CSS;
    ebene.appendChild(stil);
    document.body.appendChild(ebene);

    const vw = window.innerWidth, vh = window.innerHeight;
    const fh = Math.round(Math.max(64, Math.min(150, vh * 0.12)));
    const fw = Math.round(fh * SEITEN);

    // --- Frosch ----------------------------------------------------------
    const frosch = document.createElement("div");
    frosch.className = "vf-frosch";
    frosch.style.width = fw + "px"; frosch.style.height = fh + "px";
    const bilder = {};
    for (const p of POSEN) {
      const img = document.createElement("img");
      img.alt = ""; img.decoding = "async"; img.src = new URL(p + ".png", BILDER).href;
      bilder[p] = img; frosch.appendChild(img);
    }
    ebene.appendChild(frosch);
    // Erst loshüpfen, wenn die Bilder da sind - sonst hüpft ein leerer Kasten.
    await Promise.all(POSEN.map((p) => (bilder[p].decode ? bilder[p].decode() : Promise.resolve()).catch(() => {})));
    if (!bilder.stand.naturalWidth) throw new Error("Froschbilder fehlen (img/frosch/)");

    const F = { x: -fw, y: liste[0].r.top + liste[0].r.height * 0.7, dir: 1, pose: "" };
    const pose = (p) => { if (F.pose !== p) { if (F.pose) bilder[F.pose].classList.remove("an"); bilder[p].classList.add("an"); F.pose = p; } };
    const setze = (x, y, druck = 0) => {
      frosch.style.transform =
        `translate(${(x - fw / 2).toFixed(1)}px,${(y - fh).toFixed(1)}px) scale(${(F.dir < 0 ? -1 : 1) * (1 + druck)},${1 - druck})`;
    };
    pose("stand"); setze(F.x, F.y);

    const huepf = (tx, ty) => {
      const sx = F.x, sy = F.y, weg = Math.hypot(tx - sx, ty - sy);
      const dauer = Math.max(380, (weg / (fh * 3.4)) * 1000) / tempo;
      const spruenge = Math.max(1, Math.round(weg / (fh * 0.9)));
      if (Math.abs(tx - sx) > 4) F.dir = tx >= sx ? 1 : -1;
      return new Promise((fertig) => {
        const t0 = performance.now();
        const schritt = (jetzt) => {
          const t = Math.min(1, (jetzt - t0) / dauer);
          const welle = Math.abs(Math.sin(Math.PI * t * spruenge));
          F.x = sx + (tx - sx) * t; F.y = sy + (ty - sy) * t;
          pose(welle < 0.3 ? "crouch" : "jump");
          setze(F.x, F.y - welle * fh * 0.36, (1 - welle) * 0.06);
          if (t < 1) requestAnimationFrame(schritt);
          else { pose("stand"); setze(F.x, F.y); fertig(); }
        };
        requestAnimationFrame(schritt);
      });
    };

    // --- fallende Zeichen ------------------------------------------------
    const koerper = [];
    let zuletzt = performance.now();
    const physik = (jetzt) => {
      if (!physikAn) return;
      const dt = Math.min(0.033, ((jetzt - zuletzt) / 1000) * tempo); zuletzt = jetzt;
      for (const b of koerper) {
        if (b.ruht) continue;
        if (b.warte > 0) { b.warte -= dt; continue; }
        b.vy += 1500 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.dreh += b.vd * dt;
        if (b.x < 3) { b.x = 3; b.vx = -b.vx * 0.5; }
        if (b.x > vw - b.w - 3) { b.x = vw - b.w - 3; b.vx = -b.vx * 0.5; }
        if (b.y >= b.boden) {
          b.y = b.boden;
          if (Math.abs(b.vy) > 140) { b.vy = -b.vy * 0.36; b.vx *= 0.6; b.vd *= 0.5; } else b.ruht = true;
        }
        b.el.style.transform = `translate(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px) rotate(${b.dreh.toFixed(0)}deg)`;
      }
      requestAnimationFrame(physik);
    };
    requestAnimationFrame(physik);

    const kipp = [-5, 4, -6];

    // --- Ablauf je Kachel ------------------------------------------------
    for (let i = 0; i < liste.length; i++) {
      const z = liste[i];
      if (!z.el.isConnected) continue;
      z.r = z.el.getBoundingClientRect();
      const geist = document.createElement("div");
      geist.className = "vf-geist";
      geist.style.cssText = `left:${z.r.left}px;top:${z.r.top}px;width:${z.r.width}px;height:${z.r.height}px`;
      ebene.insertBefore(geist, frosch);
      const dahinter = hintergrund(z.el.parentElement || document.body);

      // 1) hinhüpfen und abbeißen
      const b = bissStelle(z);
      const g = Math.max(34, Math.min(b.g * 1.25, z.r.height * 0.8, z.r.width * 0.5));
      await huepf(Math.min(vw - fw / 2, b.x + g * 0.5 + fw * 0.28), Math.min(vh - 4, b.y + g * 0.45 + fh * 0.3));
      F.dir = -1; setze(F.x, F.y);
      const bisse = [[0.3, 0.1, 0.5], [0.1, -0.2, 0.56], [-0.14, 0.16, 0.6], [0, 0, 1]];
      for (const [dx, dy, s] of bisse) {
        const loch = document.createElement("div");
        loch.className = "vf-loch";
        const gr = g * s;
        loch.style.cssText = `left:${b.x - z.r.left + dx * g - gr / 2}px;top:${b.y - z.r.top + dy * g - gr / 2}px;` +
          `width:${gr}px;height:${gr}px;background:${dahinter};clip-path:${zackig()}`;
        geist.appendChild(loch);
        pose("bite"); await warte(110);
        loch.classList.add("an"); await warte(120);
        pose("chew"); await warte(190);
      }
      pose("stand");

      // 2) auf die Schrift springen, die größten Zeichen purzeln
      const zs = zeichen(z, 26);
      if (zs.length) {
        const m = zs[Math.floor(zs.length / 2)].r;
        await huepf(Math.max(fw / 2, Math.min(vw - fw / 2, m.left + m.width / 2)), Math.min(vh - 4, m.top + fh * 0.35));
        zs.forEach((c, k) => {
          const fleck = document.createElement("div");
          fleck.className = "vf-fleck";
          fleck.style.cssText = `left:${c.r.left - z.r.left - 1}px;top:${c.r.top - z.r.top - 1}px;` +
            `width:${c.r.width + 2}px;height:${c.r.height + 2}px;background:${c.bg}`;
          geist.insertBefore(fleck, geist.firstChild);
          const el = document.createElement("span");
          el.className = "vf-z"; el.textContent = c.ch;
          el.style.font = c.schrift; el.style.color = c.farbe;
          el.style.transform = `translate(${c.r.left}px,${c.r.top}px)`;
          ebene.insertBefore(el, frosch);
          koerper.push({ el, x: c.r.left, y: c.r.top, w: c.r.width, vx: zufall(-90, 90), vy: zufall(-160, -40),
            dreh: 0, vd: zufall(-420, 420), boden: vh - c.r.height - zufall(2, 16), warte: k * 0.04, ruht: false });
        });
        await warte(520);
      }

      // 3) Kachel schubsen - Geist und Kachel kippen gemeinsam
      gekippt.push({ el: z.el, transform: z.el.style.transform, transition: z.el.style.transition, origin: z.el.style.transformOrigin });
      z.el.style.transition = "transform .45s cubic-bezier(.3,1.5,.5,1)";
      z.el.style.transformOrigin = "50% 100%";
      z.el.style.transform = `rotate(${kipp[i % 3]}deg)`;
      geist.style.transform = `rotate(${kipp[i % 3]}deg)`;
      await warte(380);
    }

    // --- Abgang ----------------------------------------------------------
    await huepf(vw / 2, Math.min(vh - 6, vh * 0.62));
    F.dir = 1; pose("wave"); setze(F.x, F.y);
    const blase = document.createElement("div");
    blase.className = "vf-blase";
    blase.textContent = opts.text || "Quak! Lecker.";
    ebene.appendChild(blase);
    blase.style.transform = `translate(${Math.max(6, Math.min(vw - blase.offsetWidth - 6, F.x - 26))}px,${F.y - fh - blase.offsetHeight - 10}px)`;
    blase.classList.add("an");
    await warte(2000);
    blase.classList.remove("an");
    await huepf(vw + fw, F.y + fh * 0.3);
    await warte(1600);
    return true;
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn("FHEMVIZ Frosch:", e);
    return false;
  } finally {
    physikAn = false;
    if (ebene) ebene.remove();
    for (const k of gekippt) {
      k.el.style.transform = k.transform;
      // Übergang und Drehpunkt erst nach dem Zurückkippen wegnehmen.
      setTimeout(() => { k.el.style.transition = k.transition; k.el.style.transformOrigin = k.origin; }, 500);
    }
    laeuft = false;
  }
}
