/**
 * « Programmer un test VC » : 3 à 6 efforts saisis librement, en minutes ou en
 * mètres, mélangés si besoin, avec leurs dates. Mode « semaine » : la même chose
 * avec le sprint 100 m en plus, et n'importe quel autre test d'endurance de la
 * banque peut être ajouté. Les tests sont posés « à faire » dans le calendrier.
 */
import { useEffect, useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { C } from "@/lib/theme";
import { isPickableTest } from "@/features/shared/types/tests";
import { useTestDefinitions } from "@/features/shared/hooks/tests/useTestDefinitions";
import { useAthleteTestSessions } from "@/features/shared/hooks/tests/useAthleteTests";
import { useScheduleVcPlan } from "@/features/shared/hooks/hyrox/useHyroxTests";
import { addDaysIso } from "@/lib/hyrox/tests/schedule";
import {
  VC_EFFORTS_MAX, VC_EFFORTS_MIN, effortsTooClose, otherWeekTests, planIssue, proposedPlan, rowEffort, rowTestName, shiftPlan,
  type VcEffortKind, type VcPlanIssue, type VcPlanMode, type VcPlanRow,
} from "@/lib/vcTestPlan";
import { localIsoDay } from "@shared/domain/dates";
import { Btn, Muted } from "@/features/coach/components/hyrox/tests/ui";
import { inputStyle, labelStyle } from "@/features/coach/components/hyrox/tests/format";

const VALUE_HELP: Record<VcPlanRow["type"], string> = {
  temps: "Durée attendue : de 1 à 60 min (« 6 » ou « 7:30 »).",
  distance: "Distance attendue : de 400 à 10 000 m.",
  banque: "Choisis un test.",
};
const ISSUE: Record<Exclude<VcPlanIssue, "valeur">, string> = {
  "deja-prevu": "Déjà dans le calendrier ce jour-là : ne sera pas ajouté.",
  doublon: "En double dans cette liste : ne sera pas ajouté.",
  passe: "Date passée ou vide : ne sera pas ajouté.",
};
const WEEKDAY = ["Dim.", "Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam."];
const weekday = (iso: string) => (iso ? WEEKDAY[new Date(`${iso}T12:00:00Z`).getUTCDay()] : "—");

const issueText = (row: VcPlanRow, issue: VcPlanIssue | null) =>
  issue === "valeur" ? VALUE_HELP[row.type] : issue && ISSUE[issue];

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
  const schedule = useScheduleVcPlan(athleteId);
  const defs = useMemo(() => allDefs.filter(isPickableTest), [allDefs]);
  const others = useMemo(() => otherWeekTests(defs), [defs]);
  const [rows, setRows] = useState<VcPlanRow[]>([]);

  // À l'ouverture (ou quand la banque arrive), on repart de la proposition.
  useEffect(() => {
    if (open && defs.length) setRows(proposedPlan(defs, mode, "temps", today, startDate));
  }, [open, defs, mode, startDate, today]);

  const issues = rows.map((r, i) => planIssue(r, i, rows, defs, existing, today));
  const toCreate = rows.filter((_, i) => !issues[i]);
  const invalid = issues.includes("valeur");
  const nEfforts = rows.filter((r) => r.type !== "banque").length;
  const first = rows.length ? rows.reduce((m, r) => (r.date < m ? r.date : m), rows[0].date) : "";
  const propose = (k: VcEffortKind) => setRows(shiftPlan(proposedPlan(defs, mode, k, today, startDate), first));
  const setRow = (i: number, next: VcPlanRow) => setRows((cur) => cur.map((r, j) => (j === i ? next : r)));
  const nextDate = () => addDaysIso(rows.reduce((m, r) => (r.date > m ? r.date : m), today), 2);
  const addEffort = () => {
    const last = [...rows].reverse().find((r) => r.type !== "banque");
    setRows([...rows, { type: last?.type === "distance" ? "distance" : "temps", text: "", date: nextDate() }]);
  };
  const otherToAdd = others.find((d) => !rows.some((r) => r.type === "banque" && r.testId === d.id));
  const submit = () =>
    schedule.mutate(
      toCreate.map((r) => {
        const effort = rowEffort(r);
        return effort ? { effort, date: r.date } : { name: rowTestName(r, defs)!, date: r.date };
      }),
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
              ? "3 à 6 efforts à fond, en minutes ou en mètres, avec un jour de repos entre chaque. Dès deux résultats de durées bien différentes, la vitesse critique se calcule seule."
              : "Le sprint 100 m donne la vitesse maximale, les efforts donnent la vitesse critique et le facteur d'endurance."}
          </DrawerDescription>
        </DrawerHeader>
        <div style={{ overflowY: "auto", padding: "8px 20px 28px", maxWidth: 560, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
          {isLoading ? <Muted>Chargement de la banque de tests…</Muted> : (
            <>
              <div style={{ display: "flex", gap: 14, alignItems: "flex-end", flexWrap: "wrap", marginBottom: 14 }}>
                <div role="group" aria-label="Partir d'une proposition">
                  <span style={labelStyle}>Partir de</span>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <Btn onClick={() => propose("temps")}>3 / 6 / 12 min</Btn>
                    <Btn onClick={() => propose("distance")}>1 000 / 2 000 / 3 000 m</Btn>
                  </div>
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
                      {r.type === "banque" ? (
                        <select
                          aria-label={`Test ${i + 1}`} value={r.testId}
                          onChange={(e) => setRow(i, { ...r, testId: e.target.value })}
                          style={{ ...inputStyle, flex: "1 1 170px", width: "auto", minWidth: 0 }}
                        >
                          {others.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                        </select>
                      ) : (
                        <span style={{ display: "flex", gap: 8, flex: "1 1 170px", minWidth: 0 }}>
                          <input
                            aria-label={`Effort ${i + 1}`} aria-invalid={issues[i] === "valeur"} value={r.text}
                            inputMode={r.type === "distance" ? "numeric" : "text"} autoComplete="off"
                            placeholder={r.type === "distance" ? "1200" : "6 ou 7:30"}
                            onChange={(e) => setRow(i, { ...r, text: e.target.value })}
                            style={{ ...inputStyle, flex: 1, width: "auto", minWidth: 0 }}
                          />
                          <select
                            aria-label={`Unité de l'effort ${i + 1}`} value={r.type}
                            onChange={(e) => setRow(i, { type: e.target.value as VcEffortKind, text: "", date: r.date })}
                            style={{ ...inputStyle, width: 100, flex: "none" }}
                          >
                            <option value="temps">minutes</option>
                            <option value="distance">mètres</option>
                          </select>
                        </span>
                      )}
                      <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 12, color: C.tx2, width: 32 }}>{weekday(r.date)}</span>
                        <input
                          type="date" aria-label={`Date du test ${i + 1}`} min={today} value={r.date}
                          onChange={(e) => setRow(i, { ...r, date: e.target.value })}
                          style={{ ...inputStyle, width: 145 }}
                        />
                        <button
                          type="button" aria-label={`Retirer le test ${i + 1}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}
                          disabled={r.type !== "banque" && nEfforts <= VC_EFFORTS_MIN}
                          title={r.type !== "banque" && nEfforts <= VC_EFFORTS_MIN ? "Il faut au moins 3 efforts" : undefined}
                          style={{ width: 32, height: 32, border: "none", background: "transparent", color: C.tx3, cursor: "pointer", display: "grid", placeItems: "center", opacity: r.type !== "banque" && nEfforts <= VC_EFFORTS_MIN ? 0.35 : 1 }}
                        >
                          <X size={15} />
                        </button>
                      </span>
                    </div>
                    {issueText(r, issues[i]) && <div style={{ fontSize: 11.5, color: C.o, marginTop: 6 }}>{issueText(r, issues[i])}</div>}
                  </div>
                ))}
                {!rows.length && <Muted>Aucun test dans la liste.</Muted>}
              </div>

              {effortsTooClose(rows) && (
                <div role="status" style={{ fontSize: 12, color: C.o, lineHeight: 1.5, marginTop: 10 }}>
                  Efforts trop proches : le plus long doit durer au moins 30 % de plus que le plus court, sinon la vitesse critique ne se calcule pas.
                </div>
              )}

              <div style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center", marginTop: 14, flexWrap: "wrap" }}>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <Btn small disabled={nEfforts >= VC_EFFORTS_MAX} title={nEfforts >= VC_EFFORTS_MAX ? "6 efforts au maximum" : undefined} onClick={addEffort}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Plus size={13} />Ajouter un effort</span>
                  </Btn>
                  {mode === "semaine" && otherToAdd && (
                    <Btn small onClick={() => setRows([...rows, { type: "banque", testId: otherToAdd.id, date: nextDate() }])}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Plus size={13} />Autre test</span>
                    </Btn>
                  )}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <Btn onClick={onClose}>Annuler</Btn>
                  <Btn primary disabled={!toCreate.length || invalid || schedule.isPending} onClick={submit}>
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
