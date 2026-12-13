/**
 * Aujourd'hui : séances enchaînées par le coach (variante B validée par Hugo le
 * 13/12/2026). Une seule carte, les séances dans leur ordre, un seul bouton qui
 * lance la prochaine séance à faire. Une fois la 1re faite, la carte devient la
 * transition : « 1 sur 2 fait », récup indiquée, « Enchaîner sur … ».
 * Chaque séance garde sa saisie, sa validation et son envoi montre.
 */
import type { ReactNode } from "react";
import { TypePill } from "./TypePill";

export interface ChainStep {
  key: string;
  title: string;
  typeLabel: string;
  color: string;
  done: boolean;
  /** Première séance : échauffement de la suivante. */
  warmup?: boolean;
  /** Minutes de récup avant cette séance. */
  restBeforeMin?: number | null;
  /** Ligne d'aperçu (exercices, durée). */
  detail?: string;
  badge?: ReactNode;
  onStart?: () => void;
  onDetail?: () => void;
}

export function TodayChainCard({ steps }: { steps: ChainStep[] }) {
  const doneCount = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);
  const nextIndex = next ? steps.indexOf(next) : -1;
  const startLabel = !next
    ? null
    : doneCount === 0
    ? `Commencer par ${next.title}`
    : `Enchaîner sur ${next.title}`;

  return (
    <div className="flex flex-col gap-3.5 rounded-[16px] border border-agon-brd-l bg-agon-s1 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="agon-mono text-[11px] uppercase tracking-[0.14em] text-agon-tx2">
          Enchaînement · {steps.length} séances
        </span>
        {doneCount > 0 && (
          <span className="agon-mono text-[11px] text-agon-tx2">{doneCount} sur {steps.length} fait{doneCount > 1 ? "es" : ""}</span>
        )}
      </div>
      {doneCount > 0 && (
        <div className="flex gap-1.5" aria-hidden>
          {steps.map((s) => (
            <span key={s.key} className="h-1 flex-1 rounded-[2px]" style={{ background: s.done ? "var(--agon-type-fait)" : "var(--agon-brd-l)" }} />
          ))}
        </div>
      )}
      <ol className="m-0 flex list-none flex-col gap-3 p-0">
        {steps.map((s, i) => (
          <li key={s.key} className="flex flex-col gap-2">
            {i > 0 && s.restBeforeMin ? (
              <span className="agon-mono pl-4 text-[11px] uppercase tracking-[0.1em] text-agon-tx3">
                {i === nextIndex && steps[i - 1].done ? `Prends ${s.restBeforeMin} min de récup` : `Récup ${s.restBeforeMin} min`}
              </span>
            ) : null}
            <button
              type="button"
              onClick={s.onDetail}
              disabled={!s.onDetail}
              className="flex min-h-11 w-full cursor-pointer items-stretch gap-3 border-0 bg-transparent p-0 text-left font-[inherit] text-agon-tx disabled:cursor-default"
            >
              <span aria-hidden className="w-1 flex-none rounded-[2px]" style={{ background: s.color, opacity: s.done ? 0.45 : 1 }} />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="agon-mono text-[12px]" style={{ color: s.color }}>{i + 1}</span>
                  <TypePill color={s.color}>{s.warmup && i === 0 ? "Échauffement" : s.typeLabel}</TypePill>
                  {s.done && <span className="agon-mono text-[11px] text-agon-type-fait">Fait</span>}
                  {s.badge}
                </span>
                <span className={s.done ? "text-[16px] font-medium text-agon-tx2 line-through decoration-agon-tx3" : "text-[17px] font-medium"}>
                  {s.title}
                </span>
                {s.detail && <span className="text-[13px] text-agon-tx2">{s.detail}</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {next && startLabel && (
        <button
          type="button"
          onClick={next.onStart ?? next.onDetail}
          disabled={!next.onStart && !next.onDetail}
          className="flex h-[52px] w-full cursor-pointer items-center justify-center rounded-[12px] border-0 bg-agon-accent px-4 font-[inherit] text-[15px] font-semibold text-agon-ink disabled:opacity-40"
        >
          <span className="truncate">{startLabel}</span>
        </button>
      )}
    </div>
  );
}
