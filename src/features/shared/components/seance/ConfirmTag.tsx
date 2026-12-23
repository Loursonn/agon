import { C, alpha } from "@/lib/theme";
import { UNCONFIRMED_LABEL } from "@shared/domain/sessionEntry";

/** « prévu, non confirmé » (ou « confirmé » pendant la saisie). */
export function ConfirmTag({ confirmed = false }: { confirmed?: boolean }) {
  const color = confirmed ? C.g : C.o;
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", minHeight: 22, padding: "0 9px", borderRadius: 999, whiteSpace: "nowrap",
      fontSize: 12, fontWeight: 600, color, background: alpha(color, 0.14),
    }}>{confirmed ? "confirmé" : UNCONFIRMED_LABEL}</span>
  );
}
