import type { CSSProperties } from "react";
import { C } from "@/lib/theme";
import { SESSION_STATUS_LABEL, type SessionDisplayStatus } from "@/lib/sessionStatus";

/**
 * Pastille de statut de séance, identique sur tous les écrans (charte) :
 * pleine verte « Faite », pleine orange « Manquée », contour discret
 * « À faire », contour barré « Annulée ». Toujours avec le mot.
 */
const TONE: Record<SessionDisplayStatus, CSSProperties> = {
  done:      { background: C.g, color: C.ink, border: `1px solid ${C.g}` },
  missed:    { background: C.o, color: C.ink, border: `1px solid ${C.o}` },
  todo:      { background: "transparent", color: C.tx2, border: `1px solid ${C.brdL}` },
  cancelled: { background: "transparent", color: C.tx3, border: `1px solid ${C.brd}`, textDecoration: "line-through" },
  unknown:   { background: "transparent", color: C.tx3, border: `1px solid ${C.brd}` },
};

export function SessionStatusBadge({ status, size = "md", style }: {
  status: SessionDisplayStatus;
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
    >{SESSION_STATUS_LABEL[status]}</span>
  );
}
