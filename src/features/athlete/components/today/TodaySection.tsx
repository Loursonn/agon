import type { ReactNode } from "react";

/**
 * Bloc de l'accueil athlète : titre lisible (sans numéro ni capitales, audit
 * du 2026-11-29), action à droite.
 */
export function TodaySection({
  title,
  right,
  gap = 12,
  children,
}: {
  title: string;
  right?: ReactNode;
  gap?: number;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="flex flex-col" style={{ gap }}>
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h2 className="m-0 whitespace-nowrap text-[15px] font-medium text-agon-tx2">{title}</h2>
        {right && <div className="flex items-center gap-3">{right}</div>}
      </div>
      {children}
    </section>
  );
}

/** Lien secondaire d'un bloc (« Modifier ») : blanc, l'or reste à l'action principale. */
export function SectionLink({ children, onClick, label }: { children: ReactNode; onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="cursor-pointer border-none bg-transparent p-0 font-[inherit] text-[13px] text-agon-tx underline decoration-agon-brd-l underline-offset-4"
    >
      {children}
    </button>
  );
}

/** « Nouveau » : élément du coach pas encore vu. */
export function NewBadge() {
  return (
    <span className="flex flex-none items-center gap-1.5 text-[12px] text-agon-type-energie">
      <span aria-hidden className="size-[7px] rounded-full bg-agon-type-energie" />
      Nouveau
    </span>
  );
}

/** Ligne cliquable d'un bloc : libellé, valeur à droite, chevron. */
export function TodayRow({ children, value, onClick }: { children: ReactNode; value?: ReactNode; onClick?: () => void }) {
  const cls = "flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-agon-brd bg-agon-s1 px-3.5 py-2.5 text-left font-[inherit] text-[14px] text-agon-tx";
  const inner = (
    <>
      <span className="min-w-0 flex-1">{children}</span>
      {value != null && <span className="agon-mono flex-none text-[13px] text-agon-tx2">{value}</span>}
      {onClick && <span aria-hidden className="flex-none text-agon-tx3">›</span>}
    </>
  );
  return onClick
    ? <button type="button" onClick={onClick} className={cls + " cursor-pointer"}>{inner}</button>
    : <div className={cls}>{inner}</div>;
}

/** Petit bouton carré « + » d'une section. */
export function SectionAdd({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex size-6 cursor-pointer items-center justify-center rounded-[6px] border border-agon-brd-l bg-transparent p-0 text-agon-tx2"
    >
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden><path d="M12 5V19M5 12H19" /></svg>
    </button>
  );
}
