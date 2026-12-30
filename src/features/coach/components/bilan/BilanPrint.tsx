/**
 * PDF du bilan : une copie hors écran, seule imprimée (`.agon-print`, index.css).
 * Le coach choisit « Enregistrer en PDF » dans la fenêtre d'impression.
 */
import { createPortal } from "react-dom";
import { fmtDay, fmtDayRange } from "@shared/domain/dates";
import { BilanView } from "@/features/shared/components/bilan/BilanView";
import type { BilanSnapshot } from "@/lib/bilanShare";

export function BilanPrint({ snapshot, name, message }: { snapshot: BilanSnapshot; name: string; message: string }) {
  const { period, asOf } = snapshot.bilan;
  return createPortal(
    <div className="agon-print" aria-hidden>
      <div className="mb-4">
        <div className="text-[20px] font-medium text-agon-tx">Bilan des entraînements · {name}</div>
        <div className="text-[13px] text-agon-tx2">{fmtDayRange(period.from, period.to, { year: true })} · chiffres du {fmtDay(asOf, { year: true })} · Agon</div>
      </div>
      {message.trim() && <p className="m-0 mb-3 whitespace-pre-wrap text-[13.5px] leading-normal text-agon-tx">{message.trim()}</p>}
      <BilanView snapshot={snapshot} />
    </div>,
    document.body,
  );
}

/** Le titre de la page devient le nom du fichier proposé. */
export function printBilan(name: string, from: string): void {
  const before = document.title;
  document.title = `Bilan ${name} ${from}`;
  try { window.print(); } finally { document.title = before; }
}
