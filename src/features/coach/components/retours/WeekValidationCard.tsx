/**
 * « Bilan de la semaine » validé (Suivi › Retours, tout en bas) : le coach
 * confirme que la semaine est relue, le retour fait et la suite programmée.
 * Côté coach seulement : l'athlète ne voit rien. Annulable.
 *
 * Sans retour écrit, « Valider » ouvre un aperçu centré qui propose d'écrire
 * le retour (enregistré puis validé), ou de « Valider sans retour ».
 */
import { useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";
import { isWeekReviewable } from "@/lib/weekValidation";
import { cn } from "@/lib/utils";
import {
  useSetWeekValidation, useUpsertWeeklyRetour, type WeeklyRetour,
} from "@/features/shared/hooks/useWeeklyCoachRetour";

const BTN = "h-[42px] cursor-pointer rounded-[10px] border border-transparent px-5 text-[14px] font-semibold disabled:cursor-default disabled:opacity-60";

export function WeekValidationCard({ athleteId, weekStart, retour, draft = "", onRetourSaved, athleteFirstName, embedded = false, onGoToPastWeek }: {
  athleteId: string;
  /** Lundi de la semaine affichée, `AAAA-MM-JJ`. */
  weekStart: string;
  retour: WeeklyRetour | null | undefined;
  /** Retour en cours d'écriture sur la page (repris dans l'aperçu). */
  draft?: string;
  /** Retour enregistré depuis l'aperçu : la page met sa zone de retour à jour. */
  onRetourSaved?: (comment: string) => void;
  athleteFirstName?: string;
  /** Dans le bloc « Retour coach » du Planning : pas de carte à part, un simple séparateur. */
  embedded?: boolean;
  /** Affiche la semaine passée (proposé dans l'avertissement « semaine pas finie »). */
  onGoToPastWeek?: () => void;
}) {
  const { user } = useAuth();
  const setValidation = useSetWeekValidation();
  const upsert = useUpsertWeeklyRetour();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  // Semaine pas finie : on prévient avant de valider, le coach peut forcer.
  const [unfinishedOpen, setUnfinishedOpen] = useState(false);
  useEffect(() => { if (open) setText(draft.trim() ? draft : ""); }, [open, draft]);

  const validatedAt = retour?.validated_at ?? null;
  const by = retour?.validated_by === user?.id ? "toi" : "l’autre coach";
  const pending = setValidation.isPending || upsert.isPending;

  const startValidation = () => {
    if (!isWeekReviewable(weekStart)) { setUnfinishedOpen(true); return; }
    if (retour?.comment?.trim()) validate(); else setOpen(true);
  };
  const forceValidation = () => {
    setUnfinishedOpen(false);
    if (retour?.comment?.trim()) validate(); else setOpen(true);
  };

  const validate = (afterRetour?: () => void) =>
    setValidation.mutate(
      { athleteId, weekStart, validated: true },
      {
        onSuccess: () => { afterRetour?.(); setOpen(false); toast.success("Bilan de la semaine validé"); },
        onError: () => toast.error("Validation non enregistrée"),
      },
    );

  const saveAndValidate = () => {
    const comment = text.trim();
    if (!user?.id || !comment) return;
    upsert.mutate(
      { athleteId, coachId: user.id, weekStart, comment },
      {
        onSuccess: () => validate(() => onRetourSaved?.(comment)),
        onError: () => toast.error("Retour non enregistré"),
      },
    );
  };

  const cancel = () =>
    setValidation.mutate(
      { athleteId, weekStart, validated: false },
      { onError: () => toast.error("Annulation non enregistrée") },
    );

  return (
    <div
      className={cn(
        "relative flex flex-wrap items-center gap-3 overflow-hidden",
        embedded ? "mt-4 border-t border-agon-brd pt-4"
          : cn("mt-6 rounded-[14px] border py-4 pl-[21px] pr-4", validatedAt ? "border-agon-succes/45 bg-agon-succes/10" : "border-agon-sable/[0.16] bg-agon-s1"),
      )}
    >
      {!embedded && <span aria-hidden className={cn("absolute inset-y-0 left-0 w-[3px]", validatedAt ? "bg-agon-succes" : "bg-agon-tx3")} />}
      {validatedAt ? (
        <span aria-hidden className="flex size-[26px] flex-none items-center justify-center rounded-[8px] bg-agon-succes">
          <Check size={15} strokeWidth={2.5} className="text-agon-ink" />
        </span>
      ) : (
        <span aria-hidden className="size-[26px] flex-none rounded-[8px] border-[1.5px] border-dashed border-agon-tx3" />
      )}
      <div className="flex min-w-[180px] flex-1 flex-col gap-0.5">
        <span className={embedded ? "text-[14px] font-semibold text-agon-tx" : "agon-display text-[14px] font-medium tracking-[0.08em] text-agon-tx"}>Bilan de la semaine</span>
        <span className="text-[12px] text-agon-tx2">
          {validatedAt
            ? `Validé le ${format(parseISO(validatedAt), "d MMM", { locale: fr })} par ${by}`
            : "À valider une fois le retour fait et la suite programmée"}
        </span>
      </div>
      {validatedAt ? (
        <button
          type="button"
          onClick={cancel}
          disabled={pending}
          className="cursor-pointer border-none bg-transparent p-0 text-[12px] text-agon-tx2 underline underline-offset-2 disabled:opacity-60"
        >
          Annuler la validation
        </button>
      ) : (
        <button
          type="button"
          disabled={pending}
          onClick={startValidation}
          className={cn(BTN, "w-full bg-agon-accent text-agon-ink sm:w-auto")}
        >
          Valider le bilan de la semaine
        </button>
      )}

      <Dialog open={unfinishedOpen} onOpenChange={setUnfinishedOpen}>
        <DialogContent className="w-[calc(100vw-32px)] max-w-lg rounded-[16px] border border-agon-brd bg-agon-s1 text-agon-tx">
          <DialogHeader>
            <DialogTitle className="agon-display text-[18px] font-medium tracking-[0.06em]">Cette semaine n’est pas finie</DialogTitle>
            <DialogDescription className="text-[13px] text-agon-tx2">
              Le bilan porte d’habitude sur la semaine passée. Tu es sur le point d’enregistrer le bilan d’une semaine qui n’est pas terminée
              (semaine du {weekStart.split("-").reverse().slice(0, 2).join("/")}).
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={forceValidation} className={cn(BTN, "border-agon-brd-l bg-transparent text-agon-tx2")}>
              Enregistrer quand même
            </button>
            {onGoToPastWeek && (
              <button
                type="button"
                onClick={() => { setUnfinishedOpen(false); onGoToPastWeek(); }}
                className={cn(BTN, "bg-agon-accent text-agon-ink")}
              >
                Aller à la semaine passée
              </button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent className="w-[calc(100vw-32px)] max-w-lg rounded-[16px] border border-agon-brd bg-agon-s1 text-agon-tx">
          <DialogHeader>
            <DialogTitle className="agon-display text-[18px] font-medium tracking-[0.06em]">Pas encore de retour cette semaine</DialogTitle>
            <DialogDescription className="text-[13px] text-agon-tx2">
              Écris un retour sur la semaine{athleteFirstName ? ` pour ${athleteFirstName}` : ""} avant de valider, ou valide sans retour.
            </DialogDescription>
          </DialogHeader>
          <textarea
            aria-label="Retour de la semaine"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={5}
            autoFocus
            placeholder="Ton retour sur la semaine… L'athlète le verra sur son accueil."
            className="box-border min-h-[110px] w-full resize-y rounded-[10px] border border-agon-brd-l bg-agon-bg px-4 py-3.5 text-[14px] leading-normal text-agon-tx outline-none"
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={pending}
              onClick={() => validate()}
              className={cn(BTN, "border-agon-brd-l bg-transparent text-agon-tx2")}
            >
              Valider sans retour
            </button>
            <button
              type="button"
              disabled={pending || !text.trim()}
              onClick={saveAndValidate}
              className={cn(BTN, text.trim() ? "bg-agon-accent text-agon-ink" : "bg-agon-s2 text-agon-tx3")}
            >
              {upsert.isPending ? "Enregistrement…" : "Enregistrer et valider"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
