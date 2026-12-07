/**
 * ProgramSessionEditModal
 * Depuis le Planning, modifie la séance du programme (nom, blocs, exercices)
 * sans quitter la vue : même enregistrement que Programmation (asp:prog,
 * envoi groupé après 800 ms). Le changement vaut pour toutes les semaines où
 * la séance est prévue ; un nouveau nom passe aussi sur les séances encore
 * prévues à partir d'aujourd'hui (les séances passées gardent le leur).
 */
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { toast } from "sonner";
import { localIsoDay } from "@shared/domain/dates";
import { C } from "@/lib/theme";
import { programKeys } from "@/api/program";
import { SessionBlocEditor } from "@/features/coach/components/programmation/SessionBlocEditor";
import { useProgrammation } from "@/features/coach/components/programmation/hooks/useProgrammation";
import { useUpdateProgrammation } from "@/features/coach/components/programmation/hooks/useUpdateProgrammation";
import type { ProgSession } from "@/features/coach/components/programmation/types";
import { useRenamePlannedWorkouts } from "@/features/coach/hooks/useRenameSession";
import { useSessionOccurrence } from "@/features/shared/hooks/useSessionOccurrence";
import type { IsoDay } from "@shared/domain/dates";

interface Props {
  athleteId: string;
  sessionId: string;
  /** Date de la séance cliquée : ouvre l'éditeur sur sa semaine du programme. */
  date?: IsoDay;
  onClose: () => void;
}

export function ProgramSessionEditModal({ athleteId, sessionId, date, onClose }: Props) {
  const qc = useQueryClient();
  const { data: sessions, isSuccess, isLoading } = useProgrammation(athleteId);
  const update = useUpdateProgrammation(athleteId);
  const rename = useRenamePlannedWorkouts(athleteId);
  const { data: occurrence, isLoading: loadingOcc } = useSessionOccurrence(athleteId, sessionId, date);
  const [draft, setDraft] = useState<ProgSession | null>(null);
  const pending = useRef<ProgSession | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const originalName = useRef<string | null>(null);

  const session = draft ?? sessions?.find((s) => s.id === sessionId) ?? null;
  if (session && originalName.current === null) originalName.current = session.name;

  function flush() {
    clearTimeout(timer.current);
    const updated = pending.current;
    if (!updated) return;
    pending.current = null;
    // Ne jamais réécrire asp:prog à partir d'une lecture en erreur
    const latest = qc.getQueryData<ProgSession[]>(programKeys.sessions(athleteId));
    if (!latest) {
      toast.error("Programmation non chargée : modification non enregistrée");
      return;
    }
    // Nom vidé en cours de frappe : on garde l'ancien plutôt qu'une séance sans nom
    const toSave = updated.name.trim() ? updated : { ...updated, name: originalName.current ?? updated.name };
    update.mutate(latest.map((s) => (s.id === toSave.id ? toSave : s)));
  }

  function handleChange(updated: ProgSession) {
    setDraft(updated);
    pending.current = updated;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 800);
  }

  function handleClose() {
    flush();
    const name = (draft?.name ?? "").trim();
    if (draft && name && name !== originalName.current) {
      rename.mutate({ sessionId, name, from: localIsoDay() });
    }
    onClose();
  }

  // Fermeture par démontage : on enregistre
  useEffect(() => () => flush(), []); // eslint-disable-line react-hooks/exhaustive-deps

  if (isLoading || (!!date && loadingOcc)) return null;

  return (
    <>
      <div onClick={handleClose} style={{ position: "fixed", inset: 0, zIndex: 70, background: "rgba(0,0,0,0.6)" }} />
      <div
        role="dialog"
        aria-label="Modifier la séance du programme"
        style={{
          position: "fixed", top: "50%", left: "50%", zIndex: 71, transform: "translate(-50%, -50%)",
          width: 720, maxWidth: "96vw", maxHeight: "92vh", background: C.bg, borderRadius: 6,
          border: "1px solid " + C.brd, display: "flex", flexDirection: "column", overflow: "hidden",
        }}
      >
        <div style={{ padding: "16px 20px", borderBottom: "1px solid " + C.brd, display: "flex", alignItems: "flex-start", gap: 10, flexShrink: 0 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: C.tx }}>Modifier la séance du programme</div>
            <div style={{ fontSize: 11, color: C.tx3, marginTop: 2 }}>
              Vaut pour toutes les semaines où cette séance est prévue. Enregistré au fur et à mesure.
            </div>
          </div>
          <button
            onClick={handleClose}
            aria-label="Fermer"
            style={{
              width: 32, height: 32, borderRadius: 4, border: "1px solid " + C.brdL, background: "transparent",
              color: C.tx3, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
            }}
          ><X size={15} /></button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "12px 20px" }}>
          {!isSuccess || !session ? (
            <div style={{ textAlign: "center", padding: "40px 0", color: C.tx3, fontSize: 13 }}>
              {isSuccess ? "Cette séance n'existe plus dans la programmation de l'athlète." : "Impossible de charger la programmation."}
            </div>
          ) : (
            <>
              <label style={{ display: "block", fontSize: 11, color: C.tx3, marginBottom: 4 }} htmlFor="prog-session-name">
                Nom de la séance
              </label>
              <input
                id="prog-session-name"
                value={session.name}
                onChange={(e) => handleChange({ ...session, name: e.target.value })}
                style={{
                  width: "100%", padding: "9px 12px", borderRadius: 4, border: "1px solid " + C.brdL,
                  background: C.s1, color: C.tx, fontSize: 14, fontFamily: "inherit", marginBottom: 14,
                }}
              />
              <SessionBlocEditor session={session} cycleId={undefined} athleteId={athleteId} onChange={handleChange} initialWeek={occurrence ?? 1} />
            </>
          )}
        </div>

        <div style={{ padding: "12px 20px", borderTop: "1px solid " + C.brd, display: "flex", justifyContent: "flex-end", flexShrink: 0 }}>
          <button
            onClick={handleClose}
            style={{
              padding: "10px 18px", borderRadius: 4, border: "1px solid " + C.ac + "40", background: C.acS,
              color: C.ac, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
            }}
          >
            Terminé
          </button>
        </div>
      </div>
    </>
  );
}
