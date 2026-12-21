import type { KeyboardEvent, MouseEvent } from "react";
import { BellRing } from "lucide-react";
import { toast } from "sonner";
import { C } from "@/lib/theme";
import { useWellnessNudge } from "@/features/coach/hooks/useWellnessNudge";
import type { WellnessNudgeStatus } from "@/api/notifications";

const MESSAGE: Record<WellnessNudgeStatus, (name: string) => string> = {
  ok: (n) => `Notif envoyée à ${n}`,
  no_device: (n) => `${n} n’a pas activé les notifications sur son téléphone`,
  disabled: (n) => `${n} a coupé les rappels wellness dans son profil`,
  too_soon: () => "Notif déjà envoyée il y a moins d’une minute",
  not_delivered: (n) => `Notif non reçue : le téléphone de ${n} ne répond pas`,
};

/**
 * « Envoyer une notif » quand le wellness du jour n'est pas rempli.
 * `inRow` : posé dans une ligne déjà cliquable (accueil) — rendu en span pour
 * ne pas imbriquer deux boutons, et le clic ne remonte pas à la ligne.
 */
export function WellnessNudgeButton({ athleteId, firstName, inRow = false }: { athleteId: string; firstName: string; inRow?: boolean }) {
  const nudge = useWellnessNudge();
  const name = firstName || "l’athlète";
  const send = (e: MouseEvent | KeyboardEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (nudge.isPending) return;
    nudge.mutate(athleteId, {
      onSuccess: (status) => (status === "ok" ? toast.success : toast.info)(MESSAGE[status](name)),
      onError: () => toast.error("Notif non envoyée : vérifie ta connexion"),
    });
  };
  const style = {
    display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 10px", borderRadius: 999,
    border: `1px solid ${C.brdL}`, background: "transparent", color: C.tx, fontSize: 12.5,
    fontFamily: "inherit", cursor: nudge.isPending ? "wait" : "pointer", whiteSpace: "nowrap" as const,
    opacity: nudge.isPending ? 0.6 : 1,
  };
  const content = <><BellRing size={13} aria-hidden />{nudge.isPending ? "Envoi…" : "Envoyer une notif"}</>;
  if (inRow) {
    return (
      <span role="button" tabIndex={0} aria-label={`Envoyer une notif wellness à ${name}`} data-testid="wellness-nudge" style={style}
        onClick={send} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") send(e); }}>
        {content}
      </span>
    );
  }
  return (
    <button type="button" aria-label={`Envoyer une notif wellness à ${name}`} data-testid="wellness-nudge" style={style} onClick={send} disabled={nudge.isPending}>
      {content}
    </button>
  );
}
