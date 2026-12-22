/**
 * « Programmer un test VC » : trois efforts (au temps ou à la distance) et trois
 * dates proposées, tout se change avant de valider. Mode « semaine » : la même
 * chose avec le sprint 100 m en plus, et n'importe quel test d'endurance de la
 * banque peut être ajouté. Les tests sont posés « à faire » dans le calendrier.
 */
import { useEffect, useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { C } from "@/lib/theme";
import { Segmented } from "@/features/shared/components/ordi/OrdiUi";
import { isPickableTest } from "@/features/shared/types/tests";
import { useTestDefinitions } from "@/features/shared/hooks/tests/useTestDefinitions";
import { useAthleteTestSessions } from "@/features/shared/hooks/tests/useAthleteTests";
import { useScheduleTestWeek } from "@/features/shared/hooks/hyrox/useHyroxTests";
import { addDaysIso } from "@/lib/hyrox/tests/schedule";
import {
  SPRINT_100M_ID, planIssue, proposedPlan, shiftPlan, vcKindOf, vcTests,
  type VcEffortKind, type VcPlanIssue, type VcPlanMode, type VcPlanRow,
} from "@/lib/vcTestPlan";
import { localIsoDay } from "@shared/domain/dates";
import { Btn, Muted } from "@/features/coach/components/hyrox/tests/ui";
import { inputStyle, labelStyle } from "@/features/coach/components/hyrox/tests/format";

const ISSUE: Record<VcPlanIssue, string> = {
  "deja-prevu": "Déjà dans le calendrier ce jour-là : ne sera pas ajouté.",
  doublon: "En double dans cette liste : ne sera pas ajouté.",
  passe: "Date passée ou vide : ne sera pas ajouté.",
};
const WEEKDAY = ["Dim.", "Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam."];
const weekday = (iso: string) => (iso ? WEEKDAY[new Date(`${iso}T12:00:00Z`).getUTCDay()] : "—");

interface Props {
  open: boolean;
  mode: VcPlanMode;
  athleteId: string;
  coachId: string;
  /** Premier jour proposé (jour cliqué dans le calendrier) ; sinon la semaine qui vient. */
  startDate?: string | null;
  onClose: () => void;
}

export function VcTestDrawer({ open, mode, athleteId, coachId, startDate, onClose }: Props) {
  const today = localIsoDay();
  const { data: allDefs = [], isLoading } = useTestDefinitions(coachId);
  const { data: existing = [] } = useAthleteTestSessions(athleteId, open);
  const schedule = useScheduleTestWeek(athleteId);
  const defs = useMemo(() => allDefs.filter(isPickableTest), [allDefs]);
  const [kind, setKind] = useState<VcEffortKind>("temps");
  const [rows, setRows] = useState<VcPlanRow[]>([]);

  const propose = (k: VcEffortKind) => {
    setKind(k);
    setRows(proposedPlan(defs, mode, k, today, startDate));
  };
  // À l'ouverture (ou quand la banque arrive), on repart de la proposition.
  useEffect(() => {
    if (open && defs.length) {
      setKind("temps");
      setRows(proposedPlan(defs, mode, "temps", today, startDate));
    }
  }, [open, defs, mode, startDate, today]);

  const groups = useMemo(() => {
    const g = [
      { label: "Au temps", tests: vcTests(defs, "temps") },
      { label: "À la distance", tests: vcTests(defs, "distance") },
    ];
    if (mode === "semaine") {
      g.push({
        label: "Autres tests",
        tests: defs.filter((d) => !vcKindOf(d) && (d.category === "endurance" || d.id === SPRINT_100M_ID)),
      });
    }
    return g.filter((x) => x.tests.length);
  }, [defs, mode]);

  const issues = rows.map((r, i) => planIssue(r, i, rows, defs, existing, today));
  const toCreate = rows.filter((_, i) => !issues[i]);
  const first = rows.length ? rows.reduce((m, r) => (r.date < m ? r.date : m), rows[0].date) : "";
  const setRow = (i: number, patch: Partial<VcPlanRow>) => setRows((cur) => cur.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const addRow = () => {
    const last = rows.reduce((m, r) => (r.date > m ? r.date : m), today);
    const testId = groups.flatMap((g) => g.tests).find((d) => !rows.some((r) => r.testId === d.id))?.id;
    if (testId) setRows([...rows, { testId, date: addDaysIso(last, 2) }]);
  };
  const submit = () =>
    schedule.mutate(
      toCreate.map((r) => ({ name: defs.find((d) => d.id === r.testId)!.name, date: r.date })),
      { onSuccess: onClose },
    );

  return (
    <Drawer open={open} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent style={{ background: C.s1, borderTop: `1px solid ${C.brd}`, maxHeight: "92vh", display: "flex", flexDirection: "column" }}>
        <DrawerHeader style={{ padding: "16px 20px 8px", flexShrink: 0 }}>
          <DrawerTitle style={{ color: C.tx, fontSize: 16 }}>
            {mode === "vc" ? "Programmer un test de vitesse critique" : "Programmer une semaine de tests endurance"}
          </DrawerTitle>
          <DrawerDescription style={{ color: C.tx3, fontSize: 12, lineHeight: 1.5 }}>
            {mode === "vc"
              ? "Trois efforts à fond, avec un jour de repos entre chaque. Dès deux résultats, la vitesse critique et les allures se calculent seules."
              : "Le sprint 100 m donne la vitesse maximale, les trois efforts donnent la vitesse critique et le facteur d'endurance."}
          </DrawerDescription>
        </DrawerHeader>
        <div style={{ overflowY: "auto", padding: "8px 20px 28px", maxWidth: 560, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
          {isLoading ? <Muted>Chargement de la banque de tests…</Muted> : (
            <>
              <div style={{ display: "flex", gap: 14, alignItems: "flex-end", flexWrap: "wrap", marginBottom: 14 }}>
                <div>
                  <span style={labelStyle}>Efforts</span>
                  <Segmented<VcEffortKind>
                    value={kind}
                    options={[{ value: "temps", label: "Au temps" }, { value: "distance", label: "À la distance" }]}
                    onChange={propose}
                    width={120}
                    ariaLabel="Efforts au temps ou à la distance"
                  />
                </div>
                <div>
                  <label style={labelStyle} htmlFor="vc-first-day">Premier test le</label>
                  <input
                    id="vc-first-day" type="date" min={today} value={first}
                    onChange={(e) => e.target.value && setRows(shiftPlan(rows, e.target.value))}
                    style={{ ...inputStyle, width: 160 }}
                  />
                </div>
              </div>

              <div role="list" aria-label="Tests à programmer" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {rows.map((r, i) => (
                  <div key={i} role="listitem" style={{ background: C.s2, borderRadius: 8, padding: "10px 12px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <select
                        aria-label={`Test ${i + 1}`} value={r.testId}
                        onChange={(e) => setRow(i, { testId: e.target.value })}
                        style={{ ...inputStyle, flex: "1 1 170px", width: "auto", minWidth: 0 }}
                      >
                        {groups.map((g) => (
                          <optgroup key={g.label} label={g.label}>
                            {g.tests.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                          </optgroup>
                        ))}
                      </select>
                      <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 12, color: C.tx2, width: 32 }}>{weekday(r.date)}</span>
                        <input
                          type="date" aria-label={`Date du test ${i + 1}`} min={today} value={r.date}
                          onChange={(e) => setRow(i, { date: e.target.value })}
                          style={{ ...inputStyle, width: 145 }}
                        />
                        <button
                          type="button" aria-label={`Retirer le test ${i + 1}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}
                          style={{ width: 32, height: 32, border: "none", background: "transparent", color: C.tx3, cursor: "pointer", display: "grid", placeItems: "center" }}
                        >
                          <X size={15} />
                        </button>
                      </span>
                    </div>
                    {issues[i] && <div style={{ fontSize: 11.5, color: C.o, marginTop: 6 }}>{ISSUE[issues[i]!]}</div>}
                  </div>
                ))}
                {!rows.length && <Muted>Aucun test dans la liste.</Muted>}
              </div>

              <div style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center", marginTop: 14, flexWrap: "wrap" }}>
                <Btn small onClick={addRow}><span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Plus size={13} />Ajouter un test</span></Btn>
                <div style={{ display: "flex", gap: 8 }}>
                  <Btn onClick={onClose}>Annuler</Btn>
                  <Btn primary disabled={!toCreate.length || schedule.isPending} onClick={submit}>
                    {schedule.isPending ? "Programmation…" : toCreate.length ? `Programmer ${toCreate.length} test${toCreate.length > 1 ? "s" : ""}` : "Rien à programmer"}
                  </Btn>
                </div>
              </div>
            </>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
