/**
 * « Ajuster les tours » depuis l'aperçu du Planning (décision d'Hugo, 10/12) :
 * les blocs de la séance (énergie ou HYROX) se retouchent sur place, sans
 * ouvrir l'éditeur complet. Répétitions, effort, récup entre répétitions,
 * ajout / duplication / ordre des blocs (cartes énergie) ; prescription, récup,
 * dupliquer, monter / descendre, supprimer une station (blocs HYROX).
 * La portée se choisit en enregistrant, comme « Modifier la séance ».
 */
import { energySportOf } from "@/lib/energy/sports";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, Copy, Trash2, X } from "lucide-react";
import { C } from "@/lib/theme";
import type { CalEvent } from "@/features/shared/hooks/useUnifiedCalendar";
import { useEnergySession } from "@/features/shared/hooks/useEnergySessions";
import { useApplyEnergyEdit } from "@/features/coach/hooks/useApplySessionEdit";
import { EnergyBlockCards } from "@/features/coach/components/energy/EnergyBlockCards";
import { makeRootGroup } from "@/lib/energy/treeUtils";
import {
  duplicateItem, moveItem, patchItem, payloadFromSession, quickEditMode, removeItem, setWodSteps,
} from "@/lib/energy/quickEdit";
import type { EnergyGroup, EnergySessionRow, EnergyStep } from "@/types/energy";
import type { SessionBlock } from "@/types/specific";
import { ScopeButtons } from "./ScopeButtons";

interface Props {
  event: CalEvent;
  athleteId: string;
  onClose: () => void;
  onSaved: () => void;
  /** Ouvre l'éditeur complet (nom, fiches, schéma…). */
  onFullEdit: () => void;
}

const rootOf = (steps: EnergyStep[], id = "root"): EnergyGroup => ({ ...makeRootGroup(), id, children: steps });

export function EnergyQuickEditModal({ event, athleteId, onClose, onSaved, onFullEdit }: Props) {
  const sessionId = event.energySessionId ?? (event.raw?.energy_session_id as string | undefined);
  const { data: session, isLoading } = useEnergySession(sessionId);
  const apply = useApplyEnergyEdit(athleteId);
  const [intervals, setIntervals] = useState<EnergyStep[] | null>(null);
  const [blocks, setBlocks] = useState<SessionBlock[] | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !apply.isPending) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, apply.isPending]);

  const mode = session ? quickEditMode(session) : null;
  const dirty = intervals !== null || blocks !== null;

  return createPortal(
    <>
      <div onClick={() => !apply.isPending && onClose()} style={{ position: "fixed", inset: 0, zIndex: 50, background: "rgba(0,0,0,0.6)" }} />
      <div
        role="dialog"
        aria-label="Ajuster les tours"
        style={{
          position: "fixed", top: "50%", left: "50%", zIndex: 50, transform: "translate(-50%, -50%)",
          width: 820, maxWidth: "96vw", maxHeight: "92vh", background: C.bg, borderRadius: 6,
          border: "1px solid " + C.brd, display: "flex", flexDirection: "column", overflow: "hidden",
        }}
      >
        <div style={{ padding: "14px 20px", borderBottom: "1px solid " + C.brd, display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: C.tx }}>Ajuster les tours</div>
            <div style={{ fontSize: 12, color: C.tx3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{event.title || session?.name}</div>
          </div>
          <button
            type="button"
            onClick={onFullEdit}
            disabled={apply.isPending}
            style={{ padding: "8px 12px", borderRadius: 4, border: "1px solid " + C.brdL, background: "transparent", color: C.tx2, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}
          >
            Éditeur complet
          </button>
          <button
            onClick={onClose}
            disabled={apply.isPending}
            aria-label="Fermer"
            style={{ width: 32, height: 32, borderRadius: 4, border: "1px solid " + C.brdL, background: "transparent", color: C.tx3, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}
          ><X size={15} /></button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "16px 20px" }}>
          {!session ? (
            <div style={{ textAlign: "center", padding: "40px 0", color: C.tx3, fontSize: 13 }}>{isLoading ? "Chargement…" : "Séance introuvable."}</div>
          ) : mode === "classique" ? (
            <ClassiqueQuickEdit session={session} blocks={blocks ?? session.classique_structure!.blocks} onChange={setBlocks} athleteId={athleteId} />
          ) : (
            <EnergyBlockCards
              root={rootOf(intervals ?? session.intervals ?? [])}
              run={energySportOf(session.modality) === "course"}
              onChange={(r) => setIntervals(r.children)}
              athleteId={athleteId}
              sessionKind={session.session_kind}
            />
          )}
        </div>

        <ScopeButtons
          disabled={!session || !dirty || apply.isPending}
          pending={apply.isPending}
          onCancel={onClose}
          onApply={(scope) => {
            if (!session) return;
            const payload = payloadFromSession(session, mode === "classique" ? { blocks: blocks ?? undefined } : { intervals: intervals ?? undefined });
            apply.mutate({ scope, date: event.date, assignmentId: event.id, session, payload }, { onSuccess: onSaved });
          }}
        />
      </div>
    </>,
    document.body,
  );
}

/** Blocs HYROX / spécifiques : une ligne par station, prescription et récup tapées sur place. */
function ClassiqueQuickEdit({ session, blocks, onChange, athleteId }: {
  session: EnergySessionRow;
  blocks: SessionBlock[];
  onChange: (b: SessionBlock[]) => void;
  athleteId: string;
}) {
  const input = (w: number | string) => ({
    width: w, height: 32, padding: "0 10px", borderRadius: 6, border: `1px solid ${C.brdL}`, background: C.s2,
    color: C.tx, fontSize: 13, fontFamily: "inherit",
  });
  const icon = (disabled = false) => ({
    width: 30, height: 30, borderRadius: 6, border: `1px solid ${C.brd}`, background: "transparent",
    color: disabled ? C.tx3 : C.tx2, cursor: disabled ? "default" : "pointer", display: "inline-flex",
    alignItems: "center", justifyContent: "center", opacity: disabled ? 0.4 : 1,
  });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {blocks.map((b) => (
        <section key={b.id} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: C.tx3 }}>{b.title || "Bloc"}</div>
          {b.kind === "wod" ? (
            <EnergyBlockCards
              root={rootOf(b.steps, b.id)}
              onChange={(r) => onChange(setWodSteps(blocks, b.id, r.children))}
              athleteId={athleteId}
              sessionKind={session.session_kind}
            />
          ) : b.items.length === 0 ? (
            <div style={{ fontSize: 12.5, color: C.tx3 }}>Aucune station.</div>
          ) : (
            b.items.map((it, k) => (
              <div key={it.id} style={{ display: "grid", gridTemplateColumns: "minmax(140px,1fr) 150px 110px auto", gap: 8, alignItems: "center", padding: "8px 10px", borderRadius: 8, background: C.s1, border: `1px solid ${C.brd}` }}>
                <span style={{ fontSize: 13, color: C.tx, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{it.name}</span>
                <input
                  key={`p-${it.prescription ?? ""}`}
                  defaultValue={it.prescription ?? ""}
                  placeholder="4 x 250 m"
                  aria-label={`${it.name} : prescription`}
                  onBlur={(e) => { const v = e.target.value.trim(); if (v !== (it.prescription ?? "")) onChange(patchItem(blocks, b.id, it.id, { prescription: v || undefined })); }}
                  onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                  style={input("100%")}
                />
                <input
                  key={`r-${it.rest ?? ""}`}
                  defaultValue={it.rest ?? ""}
                  placeholder="récup 1'"
                  aria-label={`${it.name} : récup`}
                  onBlur={(e) => { const v = e.target.value.trim(); if (v !== (it.rest ?? "")) onChange(patchItem(blocks, b.id, it.id, { rest: v || undefined })); }}
                  onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                  style={input("100%")}
                />
                <span style={{ display: "inline-flex", gap: 4 }}>
                  <button type="button" aria-label={`Monter ${it.name}`} disabled={k === 0} onClick={() => onChange(moveItem(blocks, b.id, it.id, -1))} style={icon(k === 0)}><ArrowUp size={14} /></button>
                  <button type="button" aria-label={`Descendre ${it.name}`} disabled={k === b.items.length - 1} onClick={() => onChange(moveItem(blocks, b.id, it.id, 1))} style={icon(k === b.items.length - 1)}><ArrowDown size={14} /></button>
                  <button type="button" aria-label={`Dupliquer ${it.name}`} onClick={() => onChange(duplicateItem(blocks, b.id, it.id))} style={icon()}><Copy size={14} /></button>
                  <button type="button" aria-label={`Supprimer ${it.name}`} onClick={() => onChange(removeItem(blocks, b.id, it.id))} style={icon()}><Trash2 size={14} /></button>
                </span>
              </div>
            ))
          )}
        </section>
      ))}
    </div>
  );
}
