/**
 * Suivi › Bilan 4 semaines (P45, étape 4) : le bilan calculé d'une période, ce
 * que le coach garde pour lui, son mot, puis le partage à l'athlète (chiffres
 * figés) et le PDF. Dates dans l'URL (`from`, `to`) ; sans dates, le dernier bloc
 * de 28 jours terminé depuis le « Début du coaching ».
 */
import { useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Download, Lock } from "lucide-react";
import { bilanPeriod, GAP_LABEL, type Bilan } from "@shared/domain/bilan";
import { fmtDay, fmtDayRange, isIsoDay, localIsoDay } from "@shared/domain/dates";
import { CANCEL_REASON_LABEL } from "@shared/domain/sessionState";
import type { BilanShare } from "@/api/bilanShares";
import type { BilanViews } from "@/api/bilan";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { defaultPeriod, shiftPeriod, snapshotForAthlete, type Dates } from "@/lib/bilanShare";
import { useBilan, useBilanShares, useShareBilan } from "@/features/shared/hooks/useBilan";
import { useCoachingStart } from "@/features/shared/hooks/useCoachingStart";
import { BilanView } from "@/features/shared/components/bilan/BilanView";
import { useSelectedAthlete } from "../context/SelectedAthleteContext";
import { BilanPrint, printBilan } from "../components/bilan/BilanPrint";

const CARD = "rounded-xl border border-agon-brd bg-agon-s1 px-4 py-3.5";
const FIELD = "h-10 rounded-lg border border-agon-brd-l bg-agon-s2 px-2.5 font-[inherit] text-[13px] text-agon-tx [color-scheme:dark]";

/** Ce qui ne part pas chez l'athlète : raisons d'annulation et saisies manquantes. */
function CoachOnly({ bilan }: { bilan: Bilan }) {
  const { reasons } = bilan.sessions;
  return (
    <section className="rounded-xl border border-agon-alerte/40 bg-agon-s1 px-4 py-3.5">
      <h2 className="m-0 mb-1.5 text-[14px] font-medium text-agon-tx">Pour toi seulement</h2>
      {reasons.length === 0 && bilan.missing.length === 0 && <p className="m-0 text-[13px] text-agon-tx2">Aucune annulation, rien ne manque.</p>}
      {reasons.length > 0 && (
        <p className="m-0 text-[13px] leading-normal text-agon-tx2">
          Annulations : {reasons.map((r) => `${r.n} × ${r.reason ? CANCEL_REASON_LABEL[r.reason].toLowerCase() : "sans raison"}`).join(", ")}.
        </p>
      )}
      {bilan.missing.length > 0 && (
        <ul className="m-0 mt-1.5 list-none p-0 text-[13px] leading-relaxed text-agon-tx2">
          {bilan.missing.map((g) => <li key={g.key}><span className="agon-mono text-agon-tx">{g.missing}</span> sur {g.of} {GAP_LABEL[g.key]}</li>)}
        </ul>
      )}
    </section>
  );
}

function SharePanel({ athleteId, name, views, shared, message, onMessage }: {
  athleteId: string; name: string; views: BilanViews; shared: BilanShare | undefined; message: string; onMessage: (v: string) => void;
}) {
  const { user } = useAuth();
  const { share, unshare } = useShareBilan(athleteId, user?.id);
  const busy = share.isPending || unshare.isPending;
  return (
    <section className={CARD}>
      <label htmlFor="bilan-mot" className="text-[14px] font-medium text-agon-tx">Ton mot pour {name}</label>
      <textarea id="bilan-mot" rows={4} maxLength={2000} value={message} onChange={(e) => onMessage(e.target.value)}
        className="mt-2 w-full resize-y rounded-lg border border-agon-brd-l bg-agon-s2 px-3 py-2.5 font-[inherit] text-[13.5px] leading-normal text-agon-tx" />
      <p className="m-0 mb-3 mt-1.5 text-[12px] leading-normal text-agon-tx2">
        {shared
          ? `Partagé le ${fmtDay(shared.sharedAt)}, ${shared.seenAt ? `lu le ${fmtDay(shared.seenAt)}` : "pas encore lu"}. Partager à nouveau remplace les chiffres et le mot.`
          : "Les chiffres sont figés le jour du partage."}
        {!views.bilan.complete && " La période n'est pas finie."}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => share.mutate({ views, message })}><Lock aria-hidden />{shared ? "Partager à nouveau" : `Partager à ${name}`}</Button>
        {shared && <Button variant="outline" disabled={busy} onClick={() => unshare.mutate(shared.id)}>Retirer le partage</Button>}
      </div>
    </section>
  );
}

export default function BilanPeriodePage() {
  const { athleteId } = useParams<{ athleteId: string }>();
  const [params, setParams] = useSearchParams();
  const { selectedAthlete } = useSelectedAthlete();
  const start = useCoachingStart(athleteId);
  const shares = useBilanShares(athleteId);
  /** Mot en cours d'écriture, par période : changer de dates ne le mélange pas. */
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const from = params.get("from"), to = params.get("to");
  const dates: Dates | null = useMemo(() => {
    if (isIsoDay(from) && isIsoDay(to)) return { from, to };
    return start.loading ? null : defaultPeriod(start.date, localIsoDay());
  }, [from, to, start.loading, start.date]);
  const period = dates ? bilanPeriod(dates.from, dates.to, null) : null;
  const valid = period?.ok ? dates : null;
  const { data: views, isLoading, isError, refetch } = useBilan(athleteId, valid);
  const snapshot = useMemo(() => (views ? snapshotForAthlete(views.bilan) : null), [views]);

  if (!athleteId) return null;
  const name = selectedAthlete?.first_name || selectedAthlete?.full_name?.split(" ")[0] || "ton athlète";
  const setDates = (d: Dates) => setParams({ view: "periode", from: d.from, to: d.to }, { replace: true });
  const key = dates ? `${dates.from}|${dates.to}` : "";
  const shared = shares.data?.find((s) => s.from === dates?.from && s.to === dates?.to);
  const message = drafts[key] ?? shared?.message ?? "";

  return (
    <div className="px-4 pb-10 pt-5 md:px-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="agon-display m-0 text-[30px] font-medium leading-[1.1] tracking-[0.06em] text-agon-tx">Bilan 4 semaines</h1>
          {dates && <p className="m-0 mt-1 text-[13px] text-agon-tx2">{fmtDayRange(dates.from, dates.to, { year: true })}</p>}
        </div>
        {dates && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="icon" aria-label="4 semaines avant" onClick={() => setDates(shiftPeriod(dates, -1))}><ChevronLeft /></Button>
            <input type="date" aria-label="Du" value={dates.from} onChange={(e) => e.target.value && setDates({ ...dates, from: e.target.value })} className={FIELD} />
            <input type="date" aria-label="Au" value={dates.to} onChange={(e) => e.target.value && setDates({ ...dates, to: e.target.value })} className={FIELD} />
            <Button variant="outline" size="icon" aria-label="4 semaines après" onClick={() => setDates(shiftPeriod(dates, 1))}><ChevronRight /></Button>
            <Button variant="outline" disabled={!snapshot} onClick={() => printBilan(name, dates.from)}><Download aria-hidden />PDF</Button>
          </div>
        )}
      </div>

      {period?.ok === false ? (
        <p role="alert" className="mt-6 text-[13.5px] text-agon-alerte">
          {dates!.from > dates!.to ? "La date de début doit venir avant la date de fin." : "90 jours au plus par bilan."}
        </p>
      ) : isError ? (
        <div role="alert" className={`${CARD} mt-5 flex flex-wrap items-center justify-between gap-3 text-[13.5px] text-agon-tx`}>
          Bilan non chargé.<Button variant="outline" onClick={() => void refetch()}>Réessayer</Button>
        </div>
      ) : isLoading || !views || !snapshot ? (
        <p className="mt-6 text-[13.5px] text-agon-tx2">Calcul du bilan…</p>
      ) : (
        <div className="mt-5 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
          <BilanView snapshot={snapshot} />
          <div className="flex flex-col gap-3">
            <CoachOnly bilan={views.bilan} />
            <SharePanel athleteId={athleteId} name={name} views={views} shared={shared} message={message}
              onMessage={(v) => setDrafts((d) => ({ ...d, [key]: v }))} />
          </div>
          <BilanPrint snapshot={snapshot} name={selectedAthlete?.full_name ?? name} message={message} />
        </div>
      )}
    </div>
  );
}
