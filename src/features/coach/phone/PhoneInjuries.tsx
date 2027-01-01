import { useSearchParams } from "react-router-dom";
import { C, alpha } from "@/lib/theme";
import { ROUGE } from "@/lib/peps";
import { InjuryStageTrack } from "@/features/shared/components/medical/InjuryStageTrack";
import { useScrollToTarget } from "@/features/shared/hooks/useScrollToTarget";
import { useInjuryFollowups, useMedicalEntries } from "@/features/shared/hooks/useMedicalEntries";
import { DECLARED_BY_LABEL, RECOVERY_STAGE_SHORT } from "@/features/shared/types/medical";
import { activeInjuries, fmtInjuryDate, injuryFacts, injurySummary } from "@/lib/injuryDetails";
import { stageOf } from "@/lib/injuryStage";
import { CARD, PhonePage, Section, Tag, rowLine } from "./phoneUi";

/** Suivis montrés par blessure : les plus récents. */
const MAX_FOLLOWUPS = 3;

/**
 * Blessures d'un athlète sur téléphone, comme dans Santé à l'ordinateur :
 * étape, détail déclaré, puis les dernières douleurs notées en fin de séance
 * avec le mot de l'athlète. Affiché dans Santé (page ouverte par la
 * notification « a signalé quelque chose d'important ») et dans Retours.
 */
export function PhoneInjuries({ athleteId, n }: { athleteId: string; n?: number }) {
  const { data: entries = [], isLoading, isError } = useMedicalEntries(athleteId);
  const { data: followups = [], isError: followupsError } = useInjuryFollowups(athleteId);
  const injuries = entries.filter((e) => e.kind === "blessure");
  const active = activeInjuries(injuries);
  // `?blessure=<id>` (clic sur la notification) : cette blessure, mise en évidence.
  const [params] = useSearchParams();
  const targetId = params.get("blessure");
  const targetRef = useScrollToTarget();
  const shown = injuries.filter((inj, i) => i < Math.max(6, active.length) || inj.id === targetId);

  return (
    <Section n={n} title="Blessures" count={active.length || undefined}>
      {isError ? (
        <div style={{ fontSize: 12.5, color: C.o }}>Blessures : lecture impossible.</div>
      ) : isLoading ? null : injuries.length === 0 ? (
        <div style={{ ...CARD, padding: "12px 14px", display: "flex", alignItems: "center", gap: 10, fontSize: 13, color: C.tx2 }}>
          <span aria-hidden style={{ width: 8, height: 8, borderRadius: "50%", background: C.g }} />Aucune blessure
        </div>
      ) : (
        <div style={{ ...CARD, padding: "2px 14px" }}>
          {shown.map((inj, i) => {
            const ongoing = inj.status === "en_cours";
            const recent = followups.filter((f) => f.entry_id === inj.id).slice(-MAX_FOLLOWUPS).reverse();
            return (
              <div key={inj.id} ref={inj.id === targetId ? targetRef : undefined} aria-current={inj.id === targetId || undefined} style={{
                margin: "0 -14px", padding: "11px 14px", boxShadow: rowLine(i), display: "flex", flexDirection: "column", gap: 8,
                background: inj.id === targetId ? alpha(C.ac, 0.1) : undefined,
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 500 }}>{inj.title || inj.zone || "Blessure"}</div>
                    <div style={{ fontSize: 12, color: C.tx2 }}>
                      {[injurySummary(inj), fmtInjuryDate(inj.date), inj.declared_by ? DECLARED_BY_LABEL[inj.declared_by] : null].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <Tag color={ongoing ? ROUGE : C.g} filled={ongoing}>{RECOVERY_STAGE_SHORT[stageOf(inj)]}</Tag>
                </div>
                {ongoing && <InjuryStageTrack entry={inj} athleteId={athleteId} canEdit compact />}
                {ongoing && injuryFacts(inj).map(({ l, v }) => (
                  <div key={l} style={{ fontSize: 12, color: C.tx2 }}><span style={{ color: C.tx3 }}>{l} : </span>{v}</div>
                ))}
                {ongoing && recent.map((f) => (
                  <div key={f.id} style={{ fontSize: 12.5, color: C.tx, lineHeight: 1.45 }}>
                    {["Douleur " + f.pain_level + "/10", f.session_name, fmtInjuryDate(f.day)].filter(Boolean).join(" · ")}
                    {f.note && <div style={{ color: C.tx2, overflowWrap: "anywhere" }}>« {f.note} »</div>}
                  </div>
                ))}
                {ongoing && followupsError && <div style={{ fontSize: 12, color: C.o }}>Douleurs de séance : lecture impossible.</div>}
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}

/**
 * Place des blessures dans Santé : en premier quand une blessure est en cours
 * (ou illisible), tout en bas sinon. Monté aux deux endroits, un seul s'affiche.
 */
export function PhoneSanteInjuries({ athleteId, slot }: { athleteId: string; slot: "top" | "bottom" }) {
  const { data = [], isLoading, isError } = useMedicalEntries(athleteId);
  if (isLoading) return null;
  const first = isError || activeInjuries(data).length > 0;
  if (first !== (slot === "top")) return null;
  return <PhonePage style={{ paddingTop: 14 }}><PhoneInjuries athleteId={athleteId} /></PhonePage>;
}
