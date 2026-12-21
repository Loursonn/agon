import { createContext, useContext, useEffect } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

/**
 * Période affichée par la page Planning (semaine ou mois) : les fenêtres de détail
 * la montrent dans leur en-tête et permettent de passer à la précédente / suivante
 * sans les fermer.
 */
export interface DetailPeriod {
  /** « 14 déc. → 20 déc. 2026 » ou « Décembre 2026 ». */
  label: string;
  /** Mot à employer dans les textes : « semaine » ou « mois ». */
  noun: "semaine" | "mois";
  onPrev: () => void;
  onNext: () => void;
}

export const DetailPeriodContext = createContext<DetailPeriod | null>(null);

/** « cette semaine » / « ce mois » : pour les états vides des détails. */
export function useThisPeriod(): string {
  return useContext(DetailPeriodContext)?.noun === "semaine" ? "cette semaine" : "ce mois";
}

const NAV = "flex size-7 cursor-pointer items-center justify-center rounded-[8px] border border-agon-brd-l bg-transparent text-agon-tx3 hover:text-agon-tx";

/**
 * Fenêtre de détail d'une carte de synthèse du Planning : centrée comme le détail
 * d'un jour, fermée par la croix, Échap ou un clic à côté.
 */
export function DetailModal({ title, sub, onClose, children }: {
  title: string;
  /** Ligne de contexte sous le titre (« 1 / 3 séances faites »). */
  sub?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const period = useContext(DetailPeriodContext);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      <div onClick={onClose} className="fixed inset-0 z-[200] bg-black/60" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="fixed left-1/2 top-1/2 z-[201] flex max-h-[86vh] w-[860px] max-w-[94vw] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[16px] border border-agon-brd bg-agon-s1 shadow-2xl"
      >
        <div className="flex flex-none items-start gap-3 border-b border-agon-brd px-6 py-4">
          <div className="min-w-0 flex-1">
            <div className="agon-display text-[20px] font-medium leading-tight tracking-[0.04em] text-agon-tx">{title}</div>
            {sub && <div className="mt-1 text-[12.5px] text-agon-tx3">{sub}</div>}
          </div>
          {period && (
            <div className="flex flex-none items-center gap-2">
              <button type="button" onClick={period.onPrev} aria-label={`${period.noun === "mois" ? "Mois" : "Semaine"} précédent${period.noun === "mois" ? "" : "e"}`} className={NAV}><ChevronLeft size={14} /></button>
              <span className="min-w-[150px] text-center text-[12.5px] font-medium text-agon-tx2">{period.label}</span>
              <button type="button" onClick={period.onNext} aria-label={`${period.noun === "mois" ? "Mois" : "Semaine"} suivant${period.noun === "mois" ? "" : "e"}`} className={NAV}><ChevronRight size={14} /></button>
            </div>
          )}
          <button type="button" onClick={onClose} aria-label="Fermer" className="flex size-8 flex-none cursor-pointer items-center justify-center rounded-[8px] border border-agon-brd bg-agon-s2 text-agon-tx3 hover:text-agon-tx"><X size={16} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-8 pt-5">{children}</div>
      </div>
    </>
  );
}
