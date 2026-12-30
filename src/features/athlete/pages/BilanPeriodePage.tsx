/** Bilans partagés par le coach (P45, étape 4) : le mot, puis les chiffres figés au jour du partage. */
import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { fmtDay, fmtDayRange } from "@shared/domain/dates";
import { AthletePageHeader } from "@/features/athlete/components/AthletePageHeader";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import { useBilanShares, useMarkBilanSeen } from "@/features/shared/hooks/useBilan";
import { BilanView } from "@/features/shared/components/bilan/BilanView";

export default function BilanPeriodePage() {
  const { athleteId } = useAthleteContext();
  const [params, setParams] = useSearchParams();
  const { data: shares = [], isLoading, isError } = useBilanShares(athleteId);
  const { mutate: markSeen } = useMarkBilanSeen(athleteId);
  const current = shares.find((s) => s.id === params.get("id")) ?? shares[0];
  const unseenId = current && !current.seenAt ? current.id : null;
  useEffect(() => { if (unseenId) markSeen(unseenId); }, [unseenId, markSeen]);

  return (
    <>
      <AthletePageHeader title="Ton bilan" />
      <div className="mx-auto flex max-w-[760px] flex-col gap-3 px-5 pb-8">
        {shares.length > 1 && (
          <nav aria-label="Tes bilans" className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
            {shares.map((s) => (
              <button key={s.id} type="button" aria-pressed={s.id === current?.id} onClick={() => setParams({ id: s.id }, { replace: true })}
                className={`min-h-11 flex-none cursor-pointer whitespace-nowrap rounded-full border px-3.5 font-[inherit] text-[13px] ${s.id === current?.id ? "border-agon-tx3 bg-agon-s2 text-agon-tx" : "border-agon-brd bg-transparent text-agon-tx2"}`}>
                {fmtDayRange(s.from, s.to)}
              </button>
            ))}
          </nav>
        )}
        {isError ? (
          <p role="alert" className="text-[13.5px] text-agon-tx2">Bilan non chargé. Vérifie ta connexion et reviens ici.</p>
        ) : isLoading ? (
          <p className="text-[13.5px] text-agon-tx2">Chargement…</p>
        ) : !current ? (
          <p className="text-[13.5px] text-agon-tx2">Ton coach ne t'a pas encore partagé de bilan.</p>
        ) : (
          <>
            <p className="m-0 text-[13px] text-agon-tx2">{fmtDayRange(current.from, current.to, { year: true })}</p>
            {current.message && (
              <section className="rounded-xl border border-agon-brd bg-agon-s1 px-4 py-3.5">
                <h2 className="m-0 mb-1 text-[12px] font-normal text-agon-tx2">Le mot de ton coach</h2>
                <p className="m-0 whitespace-pre-wrap text-[14px] leading-normal text-agon-tx">{current.message}</p>
              </section>
            )}
            <BilanView snapshot={current} />
            <p className="m-0 text-center text-[12px] text-agon-tx2">Chiffres figés le {fmtDay(current.sharedAt, { year: true })}</p>
          </>
        )}
      </div>
    </>
  );
}
