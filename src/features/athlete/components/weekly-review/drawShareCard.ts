import { SHARE_PALETTE, SHARE_SIZE, type ShareCardData, type ShareFormat } from "@/lib/weekly-review/shareCard";

/**
 * Dessine l'image « Ma semaine » : la photo de l'athlète en plein cadre, le
 * récap dans une carte en verre flouté en bas (total en gros, puis donut de
 * répartition et légende par sport, à la façon des récaps Strava / Whoop).
 * Sans photo : fond obsidienne à motif.
 *
 * Lisibilité sur n'importe quelle photo : la carte floute et assombrit ce
 * qu'elle couvre (le texte n'est jamais posé directement sur la photo), et le
 * logo du haut a une ombre portée. La photo ne quitte pas le téléphone.
 */

const BG = SHARE_PALETTE.bg;
const OR = SHARE_PALETTE.or;
const TEXT = SHARE_PALETTE.text;
const DISPLAY = "Archivo, system-ui, sans-serif";
const UI = "Geist, system-ui, sans-serif";
const MONO = "'Geist Mono', ui-monospace, monospace";

export interface ShareDrawInput {
  format: ShareFormat;
  data: ShareCardData;
  photo: CanvasImageSource & { width: number; height: number } | null;
  /** Position verticale de la photo recadrée, 0 (haut) → 1 (bas). */
  focusY?: number;
}

/** Charge les polices de la charte avant de dessiner (sinon le canvas prend la police système). */
export async function loadShareFonts(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.all([
    document.fonts.load(`900 120px Archivo`),
    document.fonts.load(`600 40px Geist`),
    document.fonts.load(`500 40px 'Geist Mono'`),
  ]).catch(() => undefined);
}

type Ctx = CanvasRenderingContext2D;

function setFont(ctx: Ctx, font: string, expanded = false) {
  ctx.font = font;
  // Archivo élargi (125 %), comme `.agon-display`. Ignoré là où le canvas ne le gère pas.
  const c = ctx as Ctx & { fontStretch?: string };
  if ("fontStretch" in c) c.fontStretch = expanded ? "expanded" : "normal";
}

function spaced(ctx: Ctx, text: string, x: number, y: number, spacing: number) {
  let cx = x;
  for (const ch of text) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Rectangle source qui couvre W×H sans déformer (object-fit: cover). */
function coverRect(iw: number, ih: number, W: number, H: number, focusY: number) {
  const scale = Math.max(W / iw, H / ih);
  const sw = W / scale, sh = H / scale;
  return { sx: (iw - sw) / 2, sy: (ih - sh) * Math.min(1, Math.max(0, focusY)), sw, sh };
}

/**
 * Flou sans `ctx.filter` (absent de Safari) : la zone est réduite puis
 * agrandie par paliers, ce qui lisse la photo derrière la carte.
 */
function blurred(source: HTMLCanvasElement, x: number, y: number, w: number, h: number): HTMLCanvasElement {
  const step = (src: CanvasImageSource, sw: number, sh: number, tw: number, th: number) => {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(tw));
    c.height = Math.max(1, Math.round(th));
    const g = c.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.drawImage(src, 0, 0, sw, sh, 0, 0, c.width, c.height);
    return c;
  };
  // Réduction (÷ 32) puis agrandissement par paliers : un flou doux, sans pavés.
  const crop = document.createElement("canvas");
  crop.width = w;
  crop.height = h;
  crop.getContext("2d")!.drawImage(source, x, y, w, h, 0, 0, w, h);
  let c = step(crop, w, h, w / 4, h / 4);
  c = step(c, c.width, c.height, w / 16, h / 16);
  c = step(c, c.width, c.height, w / 32, h / 32);
  c = step(c, c.width, c.height, w / 8, h / 8);
  c = step(c, c.width, c.height, w / 2, h / 2);
  return step(c, c.width, c.height, w, h);
}

export function drawShareCard(canvas: HTMLCanvasElement, input: ShareDrawInput): void {
  const { w: W, h: H } = SHARE_SIZE[input.format];
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { data, photo } = input;
  ctx.textBaseline = "alphabetic";

  // ── Fond ──
  if (photo) {
    const r = coverRect(photo.width, photo.height, W, H, input.focusY ?? 0.5);
    ctx.drawImage(photo, r.sx, r.sy, r.sw, r.sh, 0, 0, W, H);
  } else {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W / 2, 0, 0, W / 2, 0, H * 0.75);
    g.addColorStop(0, SHARE_PALETTE.glow);
    g.addColorStop(1, "rgba(14,12,10,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(231,211,168,0.05)";
    ctx.lineWidth = 6;
    for (let d = -H; d < W + H; d += 42) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + H, H);
      ctx.stroke();
    }
  }

  // ── Logo ──
  ctx.save();
  if (photo) { ctx.shadowColor = "rgba(0,0,0,0.65)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 3; }
  ctx.fillStyle = TEXT;
  setFont(ctx, `900 46px ${DISPLAY}`, true);
  spaced(ctx, "AGON", 66, 116, 15);
  ctx.restore();

  // ── Carte du bas ──
  const M = 48, P = 52;
  const x = M, cw = W - 2 * M, inner = cw - 2 * P;
  const L = layoutCard(ctx, data, inner);
  const y = H - M - L.height;

  // Verre : la photo floutée et assombrie derrière tout le texte.
  ctx.save();
  roundRect(ctx, x, y, cw, L.height, 48);
  ctx.clip();
  if (photo) {
    ctx.drawImage(blurred(canvas, x, y, cw, L.height), x, y);
    ctx.fillStyle = "rgba(14,12,10,0.66)";
  } else {
    ctx.fillStyle = "rgba(30,26,22,0.94)";
  }
  ctx.fillRect(x, y, cw, L.height);
  ctx.restore();
  roundRect(ctx, x + 1.5, y + 1.5, cw - 3, L.height - 3, 47);
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 3;
  ctx.stroke();

  const left = x + P, right = x + P + inner;
  let cy = y + P;

  // En-tête : « MA SEMAINE » à gauche, les dates à droite.
  setFont(ctx, `500 ${HEAD}px ${MONO}`);
  ctx.fillStyle = OR;
  spaced(ctx, data.label, left, cy + HEAD * 0.8, 4);
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.textAlign = "right";
  ctx.fillText(data.dates, right, cy + HEAD * 0.8);
  ctx.textAlign = "left";
  cy += HEAD + 30;

  // Le total en très gros (toujours la même taille), les autres chiffres à
  // droite sur la même ligne, ou dessous quand la place manque.
  const bigBase = cy + L.bigH;
  setFont(ctx, `900 ${BIG}px ${DISPLAY}`, true);
  ctx.fillStyle = TEXT;
  ctx.fillText(data.big, left, bigBase);
  const heroBase = cy + L.heroH;
  const drawStat = (i: number, ax: number, align: CanvasTextAlign) => {
    const st = data.stats[i];
    ctx.textAlign = align;
    setFont(ctx, `700 ${STAT_V}px ${UI}`);
    ctx.fillStyle = TEXT;
    ctx.fillText(st.value, ax, heroBase);
    setFont(ctx, `600 ${STAT_L}px ${UI}`);
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText(st.label, ax, heroBase - STAT_V * 0.78 - 14);
    ctx.textAlign = "left";
  };
  if (L.statsBelow) {
    let sx = left;
    data.stats.forEach((_, i) => { drawStat(i, sx, "left"); sx += L.statW[i] + STAT_GAP; });
  } else {
    let sx = right;
    for (let i = data.stats.length - 1; i >= 0; i--) { drawStat(i, sx, "right"); sx -= L.statW[i] + STAT_GAP; }
  }
  cy = heroBase;

  if (!data.chips.length) return;

  // Séparateur, puis la répartition : donut à gauche (dès 2 sports), détail à droite.
  cy += 40;
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.fillRect(left, cy, inner, 2);
  cy += 2 + 36;

  const { D, fs, rowH, kmW, timeW } = L;
  const blockH = L.legendH;
  if (D) {
    const r = D / 2;
    drawDonut(ctx, left + r, cy + blockH / 2, r, data.chips);
    setFont(ctx, `900 ${Math.round(D * 0.22)}px ${DISPLAY}`, true);
    ctx.fillStyle = TEXT;
    ctx.textAlign = "center";
    ctx.fillText(String(data.sportCount), left + r, cy + blockH / 2 + D * 0.05);
    setFont(ctx, `600 ${STAT_L}px ${UI}`);
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText(data.sportCount > 1 ? "SPORTS" : "SPORT", left + r, cy + blockH / 2 + D * 0.05 + STAT_L + 12);
    ctx.textAlign = "left";
  }
  const lx = left + (D ? D + LEGEND_GAP : 0);
  let ry = cy + (blockH - data.chips.length * rowH) / 2;
  data.chips.forEach((c, i) => {
    const base = ry + rowH / 2 + fs * 0.36;
    if (i > 0) {
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fillRect(lx, ry, right - lx, 2);
    }
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.arc(lx + DOT, ry + rowH / 2, DOT, 0, Math.PI * 2);
    ctx.fill();
    setFont(ctx, `600 ${fs}px ${UI}`);
    ctx.fillStyle = TEXT;
    ctx.fillText(c.label, lx + DOT * 2 + 18, base);
    ctx.textAlign = "right";
    setFont(ctx, `500 ${fs}px ${MONO}`);
    ctx.fillText(c.time, right, base);
    if (c.km && kmW) {
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.fillText(c.km, right - timeW - COL_GAP, base);
    }
    ctx.textAlign = "left";
    ry += rowH;
  });
}

const HEAD = 26;
/** Taille du total : fixe d'une semaine à l'autre (Hugo, 13/12). */
const BIG = 132;
const STAT_L = 20;
const STAT_V = 46;
const STAT_GAP = 44;
const DOT = 9;
const COL_GAP = 36;
const LEGEND_GAP = 56;

/**
 * Anneau de répartition du temps par sport (Hugo, 13/12) : seulement quand la
 * semaine mélange plusieurs sports ; le détail est dans la légende à côté.
 */
function drawDonut(ctx: Ctx, cx: number, cy: number, r: number, chips: ShareCardData["chips"]) {
  const total = chips.reduce((a, c) => a + c.minutes, 0);
  if (total <= 0) return;
  const w = r * 0.3;
  const gap = chips.length > 1 ? 0.06 : 0;
  ctx.save();
  ctx.lineWidth = w;
  ctx.lineCap = "butt";
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.beginPath();
  ctx.arc(cx, cy, r - w / 2, 0, Math.PI * 2);
  ctx.stroke();
  let a = -Math.PI / 2;
  for (const c of chips) {
    const span = (c.minutes / total) * Math.PI * 2;
    ctx.strokeStyle = c.color;
    ctx.beginPath();
    ctx.arc(cx, cy, r - w / 2, a + gap / 2, a + Math.max(span - gap / 2, gap / 2 + 0.001));
    ctx.stroke();
    a += span;
  }
  ctx.restore();
}

interface CardLayout {
  height: number;
  bigH: number;
  heroH: number;
  statsBelow: boolean;
  statW: number[];
  /** Diamètre du donut, 0 s'il n'y en a pas (un seul sport ou aucun). */
  D: number;
  fs: number;
  rowH: number;
  kmW: number;
  timeW: number;
  legendH: number;
}

/**
 * Mise en page de la carte : le total garde toujours la même taille (les
 * chiffres de droite passent dessous s'il est trop long) ; la légende réduit sa taille de texte jusqu'à ce que
 * chaque ligne tienne. Rien ne se coupe ni ne se chevauche.
 */
export function layoutCard(ctx: Ctx, data: ShareCardData, inner: number): CardLayout {
  const width = (font: string, text: string, expanded = false) => { setFont(ctx, font, expanded); return ctx.measureText(text).width; };
  const statW = data.stats.map((s) => Math.max(width(`600 ${STAT_L}px ${UI}`, s.label), width(`700 ${STAT_V}px ${UI}`, s.value)));
  const statsTotal = statW.reduce((a, w) => a + w, 0) + Math.max(0, statW.length - 1) * STAT_GAP;
  const bigW = width(`900 ${BIG}px ${DISPLAY}`, data.big, true);
  const bigH = Math.round(BIG * 0.74);
  const statsH = STAT_V * 0.78 + 14 + STAT_L;
  const statsBelow = statW.length > 0 && bigW > inner - statsTotal - 48;
  const heroH = Math.round(statsBelow ? bigH + 36 + statsH : Math.max(bigH, statsH));

  const n = data.chips.length;
  const D = n >= 2 ? 260 : 0;
  const legendW = inner - (D ? D + LEGEND_GAP : 0);
  let fs = 34, kmW = 0, timeW = 0;
  for (; fs >= 24; fs -= 2) {
    const labelW = Math.max(0, ...data.chips.map((c) => width(`600 ${fs}px ${UI}`, c.label)));
    kmW = Math.max(0, ...data.chips.map((c) => (c.km ? width(`500 ${fs}px ${MONO}`, c.km) : 0)));
    timeW = Math.max(0, ...data.chips.map((c) => width(`500 ${fs}px ${MONO}`, c.time)));
    if (DOT * 2 + 18 + labelW + COL_GAP + (kmW ? kmW + COL_GAP : 0) + timeW <= legendW) break;
  }
  fs = Math.max(fs, 24);
  const rowH = Math.round(fs * 1.75);
  const legendH = n ? Math.max(D, n * rowH) : 0;

  const P = 52;
  const height = P + HEAD + 30 + heroH + (n ? 40 + 2 + 36 + legendH : 0) + P;
  return { height, bigH, heroH, statsBelow, statW, D, fs, rowH, kmW, timeW, legendH };
}

/** PNG de l'image, prêt à partager. */
export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Image non créée"))), "image/png"),
  );
}

/**
 * Partage natif avec le fichier (téléphone : Instagram, WhatsApp…), sinon
 * téléchargement. `cancelled` : l'athlète a fermé la feuille de partage.
 */
export async function shareOrDownload(blob: Blob, filename: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], filename, { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: "Ma semaine" });
      return "shared";
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return "cancelled";
      // Partage refusé par le navigateur : on retombe sur le téléchargement.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded";
}
