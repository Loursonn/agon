import { SHARE_PALETTE, SHARE_SIZE, type ShareCardData, type ShareFormat } from "@/lib/weekly-review/shareCard";

/**
 * Dessine l'image « Ma semaine » (maquette D « Carte vitrée », validée par
 * Hugo le 13/12/2026) : la photo de l'athlète en plein cadre, le récap dans une
 * carte en verre flouté en bas. Sans photo : fond obsidienne à motif.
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
 * agrandie, ce qui lisse la photo derrière la carte.
 */
function blurred(source: HTMLCanvasElement, x: number, y: number, w: number, h: number): HTMLCanvasElement {
  const small = document.createElement("canvas");
  small.width = Math.max(1, Math.round(w / 24));
  small.height = Math.max(1, Math.round(h / 24));
  const s = small.getContext("2d")!;
  s.imageSmoothingQuality = "high";
  s.drawImage(source, x, y, w, h, 0, 0, small.width, small.height);
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const o = out.getContext("2d")!;
  o.imageSmoothingQuality = "high";
  o.drawImage(small, 0, 0, w, h);
  return out;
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

  // ── Pastille : une seule taille de texte, réduite ensemble jusqu'à ce que tout tienne ──
  const M = 48, P = 40;
  const x = M, cw = W - 2 * M, inner = cw - 2 * P;
  const layout = layoutPill(ctx, data, inner);
  const { S, LH, chipH, chipRows } = layout;
  const ch = P + LH + LH + (chipRows.length ? 14 + chipRows.length * chipH + (chipRows.length - 1) * 12 : 0) + P;
  const y = H - M - ch;

  // ── Pastille : verre ──
  ctx.save();
  roundRect(ctx, x, y, cw, ch, 44);
  ctx.clip();
  if (photo) {
    ctx.drawImage(blurred(canvas, x, y, cw, ch), x, y);
    ctx.fillStyle = "rgba(14,12,10,0.62)";
  } else {
    ctx.fillStyle = "rgba(30,26,22,0.94)";
  }
  ctx.fillRect(x, y, cw, ch);
  ctx.restore();
  roundRect(ctx, x + 1.5, y + 1.5, cw - 3, ch - 3, 43);
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 3;
  ctx.stroke();

  // ── Pastille : contenu ──
  const base = (row: number) => y + P + row * LH + S * 0.95;
  ctx.fillStyle = OR;
  setFont(ctx, `500 ${S}px ${MONO}`);
  ctx.fillText(data.label, x + P, base(0));

  setFont(ctx, `900 ${S}px ${DISPLAY}`, true);
  ctx.fillStyle = TEXT;
  ctx.fillText(data.big, x + P, base(1));
  if (data.rest) {
    const bw = ctx.measureText(data.big).width;
    setFont(ctx, `500 ${S}px ${UI}`);
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillText(`·  ${data.rest}`, x + P + bw + S * 0.5, base(1));
  }

  let cy = y + P + 2 * LH + 14;
  for (const row of chipRows) {
    let cx = x + P;
    for (const c of row) {
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      roundRect(ctx, cx, cy, c.w, chipH, chipH / 2);
      ctx.fill();
      const ty = cy + chipH / 2 + S * 0.36;
      ctx.fillStyle = c.chip.color;
      roundRect(ctx, cx + CHIP_PAD, cy + chipH / 2 - S * 0.22, S * 0.44, S * 0.44, S * 0.12);
      ctx.fill();
      let tx = cx + CHIP_PAD + S * 0.44 + S * 0.35;
      setFont(ctx, `600 ${S}px ${UI}`);
      ctx.fillStyle = TEXT;
      ctx.fillText(c.chip.label, tx, ty);
      tx += ctx.measureText(c.chip.label).width + S * 0.35;
      setFont(ctx, `500 ${S}px ${UI}`);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillText(c.chip.value, tx, ty);
      cx += c.w + 12;
    }
    cy += chipH + 12;
  }
}

const CHIP_PAD = 20;

interface PillLayout {
  S: number;
  LH: number;
  chipH: number;
  chipRows: { chip: ShareCardData["chips"][number]; w: number }[][];
}

/**
 * Mise en page de la pastille : TOUS les textes à la même taille `S` (Hugo,
 * 13/12). On part de 38 px et on réduit l'ensemble tant qu'une ligne dépasse :
 * aucun texte ne se coupe ni ne chevauche, les cases passent à la ligne.
 */
export function layoutPill(ctx: Ctx, data: ShareCardData, inner: number): PillLayout {
  for (let S = 38; ; S -= 2) {
    const width = (font: string, text: string, expanded = false) => { setFont(ctx, font, expanded); return ctx.measureText(text).width; };
    const labelW = width(`500 ${S}px ${MONO}`, data.label);
    const headW = width(`900 ${S}px ${DISPLAY}`, data.big, true) + (data.rest ? S * 0.5 + width(`500 ${S}px ${UI}`, `·  ${data.rest}`) : 0);
    const chips = data.chips.map((chip) => ({
      chip,
      w: CHIP_PAD * 2 + S * 0.44 + S * 0.35 + width(`600 ${S}px ${UI}`, chip.label) + S * 0.35 + width(`500 ${S}px ${UI}`, chip.value),
    }));
    const fits = labelW <= inner && headW <= inner && chips.every((c) => c.w <= inner);
    if (fits || S <= 22) {
      const rows: PillLayout["chipRows"] = [];
      let used = Infinity;
      for (const c of chips) {
        if (used + 12 + c.w > inner) { rows.push([]); used = -12; }
        rows[rows.length - 1].push(c);
        used += 12 + c.w;
      }
      return { S, LH: Math.round(S * 1.4), chipH: Math.round(S * 1.7), chipRows: rows };
    }
  }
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
