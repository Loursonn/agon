import { ATTENTION_ADVICE, type CycleAttention } from "@shared/domain/cycle";

/**
 * « Point d'attention cycle » affiché sous le feu du matin (décision d'Hugo du
 * 2026-11-28) : il ne change pas la couleur du feu, il dit seulement qu'une
 * séance allégée est possible. Rien à afficher : rien.
 */
export function CycleAttentionNote({ items, forCoach = false }: { items: readonly CycleAttention[]; forCoach?: boolean }) {
  if (items.length === 0) return null;
  return (
    <div role="note" className="flex flex-col gap-0.5 rounded-[10px] border px-3 py-2" style={{ borderColor: "rgba(255,90,51,0.40)", background: "rgba(255,90,51,0.10)" }}>
      <div className="flex min-w-0 items-baseline gap-2">
        <span className="agon-mono whitespace-nowrap text-[11px] uppercase tracking-[0.12em]" style={{ color: "var(--agon-terracotta-clair)" }}>Point d'attention</span>
        <span className="min-w-0 text-[13px] text-agon-tx">{items.map((i) => i.text).join(" · ")}</span>
      </div>
      <div className="text-[12px] text-agon-tx2">
        {forCoach ? `Selon ce qu'elle ressent : ${ATTENTION_ADVICE}.` : `Ton coach peut alléger la séance : ${ATTENTION_ADVICE}.`}
      </div>
    </div>
  );
}
