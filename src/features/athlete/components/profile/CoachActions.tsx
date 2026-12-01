import { useState } from "react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";

const COACH_BTN = cn("cursor-pointer font-[inherit] rounded-[10px] text-[13px] font-semibold");
const CONFIRM_BTN = cn(COACH_BTN, "flex-1 border-none bg-agon-erreur-vif min-h-11 text-agon-ink");
const CANCEL_BTN = cn(COACH_BTN, "flex-1 border border-agon-brd-l bg-transparent min-h-11 text-agon-tx3");
const DANGER_BTN = cn(COACH_BTN, "w-full border border-agon-erreur/[0.19] bg-transparent min-h-11 text-agon-erreur");
const JOIN_BTN = cn("cursor-pointer font-[inherit] w-full rounded-[10px] border border-agon-accent/[0.31] bg-agon-accent-doux min-h-11 text-[13px] font-semibold text-agon-accent");

/** Rejoindre, quitter ou devenir son coach. Les noms et le 2e coach sont dans CoCoachPanel, juste au-dessus. */
export function CoachActions() {
  const { user, profile, linkToCoach, unlinkFromCoach, becomeSelfCoach, removeSelfAsAthlete } = useAuth();
  const [showJoin, setShowJoin] = useState(false);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [confirmAction, setConfirmAction] = useState<"quit" | "stopSelf" | null>(null);

  if (!user || !profile) return null;

  const isCoachAthlete = profile.role === "coach_athlete";
  const isSelfCoached = profile.coach_id === user.id; // coach_id = self
  const hasExternalCoach = !!profile.coach_id && profile.coach_id !== user.id;
  const noCoach = !profile.coach_id; // coach_id = null

  async function handleJoin() {
    if (!code.trim() || loading) return;
    setLoading(true);
    setMsg(null);
    try {
      await linkToCoach(code.trim());
      setMsg({ text: "Coach rejoint", ok: true });
      setCode("");
      setTimeout(() => { setShowJoin(false); setMsg(null); }, 1500);
    } catch (e: unknown) {
      setMsg({ text: (e as Error).message || "Code invalide", ok: false });
    } finally {
      setLoading(false);
    }
  }

  async function handleQuitExternalCoach() {
    setLoading(true);
    try {
      await unlinkFromCoach();
      setMsg({ text: isCoachAthlete ? "Tu es redevenu ton propre coach" : "Coach quitté", ok: true });
      setConfirmAction(null);
      setTimeout(() => setMsg(null), 2000);
    } catch (e: unknown) {
      setMsg({ text: (e as Error).message || "Erreur", ok: false });
    } finally {
      setLoading(false);
    }
  }

  async function handleBecomeSelfCoach() {
    setLoading(true);
    try {
      await becomeSelfCoach();
      setMsg({ text: "Tu es ton propre coach", ok: true });
      setTimeout(() => setMsg(null), 2000);
    } catch (e: unknown) {
      setMsg({ text: (e as Error).message || "Erreur", ok: false });
    } finally {
      setLoading(false);
    }
  }

  async function handleStopSelfCoaching() {
    setLoading(true);
    try {
      await removeSelfAsAthlete();
      setMsg({ text: "Tu ne te coaches plus", ok: true });
      setConfirmAction(null);
      setTimeout(() => setMsg(null), 2000);
    } catch (e: unknown) {
      setMsg({ text: (e as Error).message || "Erreur", ok: false });
    } finally {
      setLoading(false);
    }
  }

  const joinInput = (
    <div className="flex flex-col gap-2">
      <div className="text-[11px] text-agon-tx3">{hasExternalCoach ? "Code du nouveau coach" : "Entre le code de ton coach"}</div>
      <div className="flex gap-2">
        <input
          value={code} onChange={e => setCode(e.target.value.toUpperCase())}
          placeholder="Ex: R4BL7M" maxLength={6} autoFocus
          className="flex-1 rounded-[10px] border border-agon-brd-l bg-agon-s2 px-3 py-2 font-[inherit] text-[13px] tracking-[0.1em] text-agon-tx [outline:none]"
        />
        <button onClick={handleJoin} disabled={loading || !code.trim()} className={cn("rounded-[10px] border-none px-3.5 py-2 font-[inherit] text-[12px] font-semibold", code.trim() ? "cursor-pointer bg-agon-accent text-agon-tx" : "cursor-default bg-agon-s2 text-agon-tx3")}>
          {loading ? "…" : "OK"}
        </button>
      </div>
      <button onClick={() => { setShowJoin(false); setCode(""); setMsg(null); }} className={cn("cursor-pointer font-[inherit] border-none bg-transparent p-1.5 text-[11px] text-agon-tx3")}>
        Annuler
      </button>
    </div>
  );

  return (
    <div>
      <div>
        {/* ── État 1 : coach_athlete se coache lui-même (coach_id = self) ── */}
        {isSelfCoached && isCoachAthlete && (
          <>
            <div className="mb-2.5 text-[12px] text-agon-tx2">Tu es ton propre coach.</div>
            {showJoin ? joinInput : confirmAction === "stopSelf" ? (
              <div className="flex flex-col gap-2">
                <div className="text-[11px] font-semibold text-agon-erreur">
                  Tu n'apparaîtras plus dans tes athlètes et n'auras plus de coach. Continuer ?
                </div>
                <div className="flex gap-2">
                  <button onClick={handleStopSelfCoaching} disabled={loading} className={CONFIRM_BTN}>
                    {loading ? "…" : "Confirmer"}
                  </button>
                  <button onClick={() => setConfirmAction(null)} className={CANCEL_BTN}>
                    Annuler
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <button onClick={() => { setShowJoin(true); setMsg(null); }} className={JOIN_BTN}>
                  Rejoindre un autre coach
                </button>
                <button onClick={() => { setConfirmAction("stopSelf"); setMsg(null); }} className={DANGER_BTN}>
                  Ne plus me coacher
                </button>
              </div>
            )}
          </>
        )}

        {/* ── État 2 : pas de coach (coach_id = null) ── */}
        {noCoach && (
          <>
            <div className="mb-2.5 text-[12px] text-agon-tx2">Aucun coach assigné.</div>
            {!showJoin ? (
              <div className="flex flex-col gap-2">
                <button onClick={() => { setShowJoin(true); setMsg(null); }} className={JOIN_BTN}>
                  Rejoindre un coach
                </button>
                {isCoachAthlete && (
                  <button onClick={handleBecomeSelfCoach} disabled={loading} className={cn("cursor-pointer font-[inherit] w-full rounded-[10px] border border-agon-succes/[0.31] bg-agon-succes/[0.08] min-h-11 text-[13px] font-semibold text-agon-succes")}>
                    {loading ? "…" : "Devenir mon propre coach"}
                  </button>
                )}
              </div>
            ) : joinInput}
          </>
        )}

        {/* ── État 3 : coaché par un autre (coach_id = autre) ── */}
        {hasExternalCoach && (
          <>
            {confirmAction === "quit" ? (
              <div className="flex flex-col gap-2">
                <div className="text-[11px] font-semibold text-agon-erreur">
                  {isCoachAthlete ? "Tu redeviendras ton propre coach. Continuer ?" : "Tu n'auras plus de coach. Continuer ?"}
                </div>
                <div className="flex gap-2">
                  <button onClick={handleQuitExternalCoach} disabled={loading} className={CONFIRM_BTN}>
                    {loading ? "…" : "Confirmer"}
                  </button>
                  <button onClick={() => setConfirmAction(null)} className={CANCEL_BTN}>
                    Annuler
                  </button>
                </div>
              </div>
            ) : (
              <button onClick={() => setConfirmAction("quit")} className={DANGER_BTN}>
                Quitter mon coach
              </button>
            )}
          </>
        )}

        {msg && <div className={cn("mt-2 text-[11px] font-semibold", msg.ok ? "text-agon-succes" : "text-agon-erreur")}>{msg.text}</div>}
      </div>
    </div>
  );
}
