import { useParams, useSearchParams } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAthleteWord } from "@/features/coach/hooks/useAthleteWord";
import { parseWordTarget } from "@/lib/athleteWord";

const PARAM = "mot";

/**
 * Le mot de l'athlète sur une séance, ouvert par la notification « Un mot sur
 * une séance » (`?mot=workout:<id>`), par-dessus le planning de la semaine.
 * Même fenêtre sur ordinateur et sur téléphone.
 */
export function AthleteWordDialog() {
  const { athleteId } = useParams<{ athleteId: string }>();
  const [params, setParams] = useSearchParams();
  const target = parseWordTarget(params.get(PARAM));
  const { data: word, isLoading, isError, refetch } = useAthleteWord(athleteId, target);
  if (!target) return null;

  const close = () => setParams((p) => { const next = new URLSearchParams(p); next.delete(PARAM); return next; }, { replace: true });
  const day = word ? new Date(word.day + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }) : null;

  return (
    <Dialog open onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="max-h-[85dvh] w-[calc(100%-32px)] overflow-y-auto rounded-[14px] border-agon-brd-l bg-agon-s1 text-agon-tx">
        <div className="flex flex-col gap-1 pr-6">
          <DialogTitle className="text-[16px] font-medium">{word?.title ?? "Mot de l'athlète"}</DialogTitle>
          <DialogDescription className="text-[12.5px] text-agon-tx3">
            {word ? [day, word.rpe != null ? `RPE ${word.rpe}` : null].filter(Boolean).join(" · ") : "Sur une séance"}
          </DialogDescription>
        </div>
        {isLoading ? (
          <p className="m-0 text-[13px] text-agon-tx3">Chargement…</p>
        ) : isError ? (
          <p className="m-0 text-[13px] text-agon-tx2">
            Le mot n'a pas pu être chargé.{" "}
            <button type="button" onClick={() => void refetch()} className="cursor-pointer border-none bg-transparent p-0 text-agon-accent">Réessayer</button>
          </p>
        ) : !word ? (
          <p className="m-0 text-[13px] text-agon-tx2">Cette séance n'existe plus.</p>
        ) : !word.comment && word.exercises.length === 0 ? (
          <p className="m-0 text-[13px] text-agon-tx2">Le mot a été retiré depuis.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {word.comment && <p className="m-0 whitespace-pre-wrap break-words text-[14px] leading-normal">« {word.comment} »</p>}
            {word.exercises.map((e) => (
              <div key={e.id} className="border-t border-agon-brd pt-3">
                <div className="text-[12px] text-agon-tx3">{e.name}</div>
                <p className="m-0 whitespace-pre-wrap break-words text-[13.5px] leading-normal">« {e.comment} »</p>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
