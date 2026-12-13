import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import type { WeekSummary } from "@/lib/weekly-review";
import { shareCardData, type ShareFormat } from "@/lib/weekly-review/shareCard";
import { useCarriedView } from "@/features/athlete/hooks/useCarriedView";
import { canvasToBlob, drawShareCard, loadShareFonts, shareOrDownload } from "./drawShareCard";

const FORMATS: { value: ShareFormat; label: string }[] = [
  { value: "story", label: "Story 9:16" },
  { value: "post", label: "Post 4:5" },
];

/** Image choisie par l'athlète, décodée (orientation de l'appareil photo respectée). */
function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Photo illisible")); };
    img.src = url;
  });
}

/**
 * « Partager ma semaine » : image du bilan (story ou post), avec la photo de
 * l'athlète en fond s'il en choisit une. La photo reste sur le téléphone :
 * rien n'est envoyé à Agon.
 */
export function ShareWeekSheet({ summary, onClose }: { summary: WeekSummary; onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [format, setFormat] = useState<ShareFormat>("story");
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [focusY, setFocusY] = useState(50);
  const [fontsReady, setFontsReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [carriedView] = useCarriedView();
  // PNG prêt d'avance : sur iPhone, le partage doit partir tout de suite après le toucher.
  const blobRef = useRef<Blob | null>(null);

  useEffect(() => { void loadShareFonts().then(() => setFontsReady(true)); }, []);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.src); }, [photo]);

  useEffect(() => {
    if (!fontsReady || !canvasRef.current) return;
    const canvas = canvasRef.current;
    drawShareCard(canvas, { format, data: shareCardData(summary, carriedView), photo, focusY: focusY / 100 });
    blobRef.current = null;
    let live = true;
    void canvasToBlob(canvas).then((b) => { if (live) blobRef.current = b; }, () => undefined);
    return () => { live = false; };
  }, [fontsReady, format, photo, focusY, summary, carriedView]);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    try {
      setPhoto(await loadImage(file));
      setFocusY(50);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const share = async () => {
    if (!canvasRef.current || busy) return;
    setBusy(true);
    try {
      const blob = blobRef.current ?? (await canvasToBlob(canvasRef.current));
      const res = await shareOrDownload(blob, `agon-semaine-${summary.weekStart}-${format}.png`);
      if (res === "downloaded") toast.success("Image enregistrée");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer open onOpenChange={(v) => !v && onClose()}>
      <DrawerContent aria-describedby={undefined} className="border-t-agon-brd bg-agon-s1 pb-6">
        <DrawerHeader className="px-5 pb-2 pt-4">
          <DrawerTitle className="text-[16px] font-semibold leading-none text-agon-tx">Partager ma semaine</DrawerTitle>
        </DrawerHeader>
        <div className="mx-auto flex max-h-[80vh] w-full max-w-[520px] flex-col gap-3 overflow-y-auto px-5">
          <div role="radiogroup" aria-label="Format de l'image" className="flex gap-1.5">
            {FORMATS.map((f) => (
              <button key={f.value} type="button" role="radio" aria-checked={format === f.value} onClick={() => setFormat(f.value)}
                className={cn("h-9 flex-1 cursor-pointer rounded-[18px] border text-[13px]",
                  format === f.value ? "border-agon-accent bg-agon-accent-doux text-agon-tx" : "border-agon-brd bg-transparent text-agon-tx2")}>
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex justify-center">
            <canvas ref={canvasRef} aria-label="Aperçu de l'image à partager" role="img"
              className={cn("h-auto rounded-[14px] border border-agon-brd", format === "story" ? "w-[56%]" : "w-[72%]")} />
          </div>

          <input ref={fileRef} type="file" accept="image/*" className="hidden" aria-label="Choisir une photo"
            onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
          <div className="flex gap-2">
            <button type="button" onClick={() => fileRef.current?.click()}
              className="h-11 flex-1 cursor-pointer rounded-xl border border-agon-brd bg-agon-s2 text-[14px] text-agon-tx">
              {photo ? "Changer de photo" : "Ajouter ma photo"}
            </button>
            {photo && (
              <button type="button" onClick={() => setPhoto(null)}
                className="h-11 cursor-pointer rounded-xl border border-agon-brd bg-transparent px-4 text-[14px] text-agon-tx2">
                Retirer
              </button>
            )}
          </div>
          {photo && (
            <label className="flex flex-col gap-1 text-[12.5px] text-agon-tx2">
              Cadrage de la photo
              <input type="range" min={0} max={100} value={focusY} onChange={(e) => setFocusY(Number(e.target.value))}
                className="w-full accent-[var(--agon-accent)]" />
            </label>
          )}
          <p className="m-0 text-[12px] text-agon-tx3">Ta photo reste sur ton téléphone : elle n'est pas envoyée à Agon.</p>

          <button type="button" onClick={() => void share()} disabled={busy || !fontsReady}
            className={cn("h-[48px] cursor-pointer rounded-xl border-none bg-agon-accent text-[15px] font-semibold text-agon-bg", (busy || !fontsReady) && "opacity-60")}>
            {busy ? "Préparation…" : "Partager l'image"}
          </button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
