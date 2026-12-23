import type { CSSProperties } from "react";
import { C } from "@/lib/theme";
import { sessionStatusText, type SessionDisplayStatus } from "@/lib/sessionStatus";

/**
 * Pastille de statut de séance, identique sur tous les écrans (charte) :
 * pleine verte « Faite », contour vert « Faite en partie », pleine orange
 * « Manquée », contour orange « À confirmer », contour discret « À faire »,
 * contour barré « Annulée » / « Retirée ». Toujours avec le mot.
 */
const TONE: Record<SessionDisplayStatus, CSSProperties> = {
  done:       { background: C.g, color: C.ink, border: `1px solid ${C.g}` },
  partial:    { background: "transparent", color: C.g, border: `1px solid ${C.g}` },
  missed:     { background: C.o, color: C.ink, border: `1px solid ${C.o}` },
  to_confirm: { background: "transparent", color: C.o, border: `1px solid ${C.o}` },
  todo:       { background: "transparent", color: C.tx2, border: `1px solid ${C.brdL}` },
  cancelled:  { background: "transparent", color: C.tx3, border: `1px solid ${C.brd}`, textDecoration: "line-through" },
  removed:    { background: "transparent", color: C.tx3, border: `1px solid ${C.brd}`, textDecoration: "line-through" },
  moved:      { background: "transparent", color: C.tx3, border: `1px dashed ${C.brd}` },
  unknown:    { background: "transparent", color: C.tx3, border: `1px solid ${C.brd}` },
};

export function SessionStatusBadge({ status, reason, size = "md", style }: {
  status: SessionDisplayStatus;
  /** Raison donnée par l'athlète à l'annulation. */
  reason?: string | null;
  size?: "sm" | "md";
  style?: CSSProperties;
}) {
  return (
    <span
      data-session-status={status}
      style={{
        display: "inline-flex", alignItems: "center", flex: "none", whiteSpace: "nowrap",
        borderRadius: 999, fontWeight: 600, lineHeight: 1.3,
        fontSize: size === "sm" ? 10 : 11,
        padding: size === "sm" ? "1px 7px" : "2px 9px",
        ...TONE[status], ...style,
      }}
    >{sessionStatusText(status, reason)}</span>
  );
}
