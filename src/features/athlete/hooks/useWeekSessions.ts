import { useCallback, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { STALE_MS } from "@/lib/queryCache";
import { addDays, type IsoDay } from "@shared/domain/dates";
import {
  invalidateSessionAnswer, isDayTaken, listWeekSessions, sessionAnswerKeys, withAnswer,
  type SessionAnswerInput, type WeekSession,
} from "@/api/sessionAnswers";
import { notifyQueued, submitWrite } from "@/lib/offline/writes";
import { invalidateWeeklyReviews } from "@/api/weeklyReviews";

export type AnswerInput = Pick<SessionAnswerInput, "answer" | "reason" | "date">;

/**
 * « Ta semaine » : séances passées à demander et réponses de l'athlète.
 *
 * Une séance répondue reste affichée telle qu'elle était à l'ouverture (jour
 * prévu compris) : « Changer » repart de ce jour, même si la réponse l'a sortie
 * de la semaine. Sans réseau, la réponse part dans la file d'attente.
 */
export function useWeekSessions(athleteId: string | null | undefined, week: IsoDay | null | undefined, enabled: boolean) {
  const qc = useQueryClient();
  const from = week ?? "";
  const to = week ? addDays(week, 6) : "";
  const key = sessionAnswerKeys.week(athleteId ?? "", from, to);
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => listWeekSessions(athleteId!, from, to),
    enabled: enabled && Boolean(athleteId && week),
    staleTime: STALE_MS,
  });

  // Réponses données sur cet écran : elles priment sur la liste relue.
  const [given, setGiven] = useState<Record<string, WeekSession>>({});
  const sessions = useMemo(() => {
    const byId = new Map((data ?? []).map((s) => [s.id, s]));
    for (const s of Object.values(given)) byId.set(s.id, s);
    return [...byId.values()].sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  }, [data, given]);

  const pending = useRef(new Set<string>());
  const [pendingId, setPendingId] = useState<string | null>(null);
  const { mutate } = useMutation({
    mutationFn: ({ s, input }: { s: WeekSession; input: AnswerInput }) =>
      submitWrite("session.answer", { athleteId: athleteId!, id: s.id, kind: s.kind, from: s.date, ...input }),
    onMutate: ({ s, input }) => {
      setPendingId(s.id);
      setGiven((g) => ({ ...g, [s.id]: withAnswer(s, input) }));
    },
    onSuccess: (res, { s, input }) => {
      if (res.status === "queued") {
        // Écran rouvert sans réseau : la liste gardée montre déjà la réponse.
        qc.setQueryData<WeekSession[]>(key, (cur) => cur?.map((x) => (x.id === s.id ? withAnswer(x, input) : x)));
        notifyQueued();
        return;
      }
      void invalidateSessionAnswer(qc, athleteId!, s.kind, s.id);
      void invalidateWeeklyReviews(qc, athleteId!);
    },
    onError: (e, { s }) => {
      setGiven((g) => ({ ...g, [s.id]: s }));
      toast.error(isDayTaken(e) ? "Cette séance est déjà prévue ce jour-là. Choisis un autre jour." : "Réponse non enregistrée. Réessaie.");
    },
    onSettled: (_r, _e, { s }) => { pending.current.delete(s.id); setPendingId(null); },
  });

  const answer = useCallback((s: WeekSession, input: AnswerInput) => {
    // Une réponse à la fois par séance : l'ordre d'arrivée fait foi.
    if (!athleteId || pending.current.has(s.id)) return;
    pending.current.add(s.id);
    mutate({ s, input });
  }, [athleteId, mutate]);

  return { sessions, unanswered: sessions.filter((s) => s.answer === null).length, answer, pendingId };
}
