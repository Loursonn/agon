/**
 * Planning coach : « Enchaîner… » depuis l'aperçu d'une séance (décision Hugo
 * 13/12/2026, canvas « Séances enchaînées »). Le coach choisit 2 ou 3 séances
 * du même jour, leur ordre, si la première sert d'échauffement, une récup
 * éventuelle entre deux séances, et peut reprendre l'enchaînement toutes les
 * semaines jusqu'à la fin du cycle. Un enchaînement existant se modifie ou se
 * délie ici.
 */
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { C } from "@/lib/theme";
import { addDays } from "@shared/domain/dates";
import type { CalEvent } from "@/features/shared/hooks/useUnifiedCalendar";
import { listEnergyAssignments } from "@/api/energy";
import { calEventChainKey } from "@/lib/sessionChainKeys";
import { repeatChainWeekly } from "@/lib/sessionChainRepeat";
import type { ActiveChain, ChainItem } from "@shared/domain/sessionChains";
import { useDeleteSessionChain, useSetSessionChain } from "@/features/shared/hooks/useSessionChains";
import { TYPE_COLOR } from "../calendar/calendarConstants";

const MAX = 3;

interface Row {
  key: string;
  event: CalEvent;
  restBeforeMin: string;
}

function itemOf(ev: CalEvent): ChainItem | null {
  if (ev.type === "workout") {
    const sid = (ev.raw?.session_id as string | undefined) ?? (ev as { sessionId?: string }).sessionId;
    return sid ? { kind: "workout", sessionId: sid } : null;
  }
  if (ev.type === "energy") return { kind: "energy", assignmentId: ev.id };
  return null;
}

/** Séance réalisée ou commencée : elle reste visible mais ne s'ajoute pas. */
const chainable = (ev: CalEvent) =>
  !!calEventChainKey(ev) && ev.status !== "completed" && ev.status !== "in_progress";

export function SessionChainDialog({ athleteId, event, dayEvents, chain, cycleEnd, onClose, onSaved }: {
  athleteId: string;
  event: CalEvent;
  /** Séances du même jour (calendrier). */
  dayEvents: CalEvent[];
  /** Enchaînement actif contenant `event`, s'il y en a un. */
  chain?: ActiveChain;
  /** Fin du cycle en cours : propose « toutes les semaines » jusque-là. */
  cycleEnd?: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const byKey = useMemo(() => new Map(dayEvents.map((e) => [calEventChainKey(e) ?? "", e] as const)), [dayEvents]);
  const [rows, setRows] = useState<Row[]>(() => {
    if (chain) {
      return chain.items.flatMap((it, i) => {
        const ev = byKey.get(chain.keys[i]);
        return ev ? [{ key: chain.keys[i], event: ev, restBeforeMin: it.restBeforeMin ? String(it.restBeforeMin) : "" }] : [];
      });
    }
    const k = calEventChainKey(event);
    return k ? [{ key: k, event, restBeforeMin: "" }] : [];
  });
  const [warmup, setWarmup] = useState<boolean>(chain ? !!chain.items[0]?.warmup : true);
  const [weekly, setWeekly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = useSetSessionChain(athleteId);
  const del = useDeleteSessionChain(athleteId);
  const busy = save.isPending || del.isPending;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  const candidates = dayEvents.filter((e) => chainable(e) && !rows.some((r) => r.key === calEventChainKey(e)));
  const move = (i: number, d: -1 | 1) => setRows((rs) => {
    const j = i + d;
    if (j < 0 || j >= rs.length) return rs;
    const next = [...rs];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });

  const items = (): ChainItem[] => rows.flatMap((r, i) => {
    const it = itemOf(r.event);
    if (!it) return [];
    const rest = Number(r.restBeforeMin);
    return [{
      ...it,
      warmup: i === 0 && warmup,
      restBeforeMin: i > 0 && r.restBeforeMin.trim() !== "" && Number.isFinite(rest) ? Math.max(0, Math.min(120, Math.round(rest))) : null,
    }];
  });

  const submit = async () => {
    setError(null);
    const day = event.date;
    const list = items();
    const all: { day: string; items: ChainItem[]; chainId?: string | null }[] = [{ day, items: list, chainId: chain?.id ?? null }];
    try {
      if (weekly && cycleEnd && cycleEnd > day) {
        const future = await listEnergyAssignments({ athleteIds: [athleteId], from: addDays(day, 7), to: cycleEnd, join: "none" });
        const energySessionOf = new Map(
          rows.filter((r) => r.event.type === "energy").map((r) => [r.event.id, r.event.energySessionId ?? (r.event.raw?.energy_session_id as string)] as const),
        );
        for (const w of repeatChainWeekly({
          day, until: cycleEnd, items: list, energySessionOf,
          futureEnergy: future.map((a) => ({ id: a.id, day: a.scheduled_date, energySessionId: a.energy_session_id })),
        })) all.push(w);
      }
      await save.mutateAsync(all);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enchaînement non enregistré");
    }
  };

  const unlink = async () => {
    if (!chain) return;
    setError(null);
    try { await del.mutateAsync(chain.id); onSaved(); }
    catch (e) { setError(e instanceof Error ? e.message : "Suppression impossible"); }
  };

  const label = (ev: CalEvent) => ev.type === "workout" ? "Muscu" : ev.sessionKind === "specifique" ? "HYROX" : "Énergie";
  const color = (ev: CalEvent) => ev.type === "energy" ? TYPE_COLOR.energy : TYPE_COLOR.workout;
  const field: CSSProperties = {
    height: 36, width: 64, background: C.s2, color: C.tx, border: "1px solid " + C.brdL, borderRadius: 8,
    padding: "0 8px", fontFamily: "inherit", fontSize: 13,
  };
  const iconBtn: CSSProperties = {
    width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center",
    background: "transparent", border: "1px solid " + C.brd, borderRadius: 8, color: C.tx2, cursor: "pointer",
  };

  return createPortal(
    <>
      <div onClick={() => !busy && onClose()} style={{ position: "fixed", inset: 0, zIndex: 70, background: "rgba(0,0,0,0.6)" }} />
      <div
        role="dialog"
        aria-label="Enchaîner des séances"
        style={{
          position: "fixed", top: "50%", left: "50%", transform: "translate(-50%, -50%)", zIndex: 71,
          width: 480, maxWidth: "96vw", maxHeight: "90vh", overflowY: "auto",
          background: C.s1, border: "1px solid " + C.brdL, borderRadius: 12, padding: 22,
          display: "flex", flexDirection: "column", gap: 16, color: C.tx,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
          <div>
            <div style={{ fontFamily: "var(--font-data, 'Geist Mono', monospace)", fontSize: 11, letterSpacing: "0.14em", color: C.ac }}>
              {chain ? "ENCHAÎNEMENT" : "ENCHAÎNER DES SÉANCES"}
            </div>
            <div style={{ fontSize: 16, fontWeight: 500, marginTop: 4 }}>
              {format(parseISO(event.date), "EEEE d MMMM", { locale: fr })}
            </div>
          </div>
          <button aria-label="Fermer" onClick={onClose} disabled={busy} style={{ ...iconBtn, width: 40, height: 40, border: "none" }}><X size={18} /></button>
        </div>

        <div style={{ fontSize: 13, color: C.tx2, lineHeight: 1.5 }}>
          L'athlète voit ces séances l'une après l'autre, dans cet ordre. Chacune garde sa saisie et sa charge ; elles comptent pour une séance.
        </div>

        <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          {rows.map((r, i) => (
            <li key={r.key} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {i > 0 && (
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: C.tx2, paddingLeft: 30 }}>
                  Récup avant
                  <input
                    type="number" min={0} max={120} inputMode="numeric" placeholder="—" value={r.restBeforeMin}
                    onChange={(e) => setRows((rs) => rs.map((x) => x.key === r.key ? { ...x, restBeforeMin: e.target.value } : x))}
                    style={field}
                  />
                  min
                </label>
              )}
              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                <span style={{ width: 22, fontFamily: "var(--font-data, 'Geist Mono', monospace)", fontSize: 13, color: color(r.event), textAlign: "center" }}>{i + 1}</span>
                <div style={{
                  flex: 1, minWidth: 0, padding: "9px 11px", borderRadius: 10,
                  border: `1px solid ${color(r.event)}73`, borderLeft: `3px solid ${color(r.event)}`, background: `${color(r.event)}1F`,
                }}>
                  <div style={{ fontSize: 14, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.event.title}</div>
                  <div style={{ fontSize: 11, color: C.tx2 }}>{label(r.event)}{i === 0 && warmup && rows.length > 1 ? " · échauffement" : ""}</div>
                </div>
                <button aria-label="Monter" onClick={() => move(i, -1)} disabled={i === 0} style={{ ...iconBtn, opacity: i === 0 ? 0.35 : 1 }}><ArrowUp size={14} /></button>
                <button aria-label="Descendre" onClick={() => move(i, 1)} disabled={i === rows.length - 1} style={{ ...iconBtn, opacity: i === rows.length - 1 ? 0.35 : 1 }}><ArrowDown size={14} /></button>
                <button aria-label="Retirer" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} style={iconBtn}><X size={14} /></button>
              </div>
            </li>
          ))}
        </ol>

        {rows.length < MAX && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ fontSize: 12, color: C.tx2 }}>Ajouter une séance du même jour</div>
            {candidates.length === 0 ? (
              <div style={{ fontSize: 12, color: C.tx3 }}>Aucune autre séance à venir ce jour-là.</div>
            ) : candidates.map((ev) => (
              <button
                key={ev.id}
                onClick={() => setRows((rs) => [...rs, { key: calEventChainKey(ev)!, event: ev, restBeforeMin: "" }])}
                style={{
                  display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, minHeight: 40,
                  padding: "8px 12px", borderRadius: 10, border: "1px dashed " + C.brdL, background: "transparent",
                  color: C.tx, fontFamily: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left",
                }}
              >
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>+ {ev.title}</span>
                <span style={{ fontSize: 11, color: C.tx3, flexShrink: 0 }}>{label(ev)}</span>
              </button>
            ))}
          </div>
        )}

        <label style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 13 }}>
          <input type="checkbox" checked={warmup} onChange={(e) => setWarmup(e.target.checked)} style={{ accentColor: C.ac, width: 16, height: 16 }} />
          La première séance sert d'échauffement
        </label>
        {!chain && cycleEnd && cycleEnd > addDays(event.date, 6) && (
          <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 13, color: C.tx2, lineHeight: 1.45 }}>
            <input type="checkbox" checked={weekly} onChange={(e) => setWeekly(e.target.checked)} style={{ accentColor: C.ac, width: 16, height: 16, marginTop: 2 }} />
            Toutes les semaines où ces séances tombent ce jour-là, jusqu'à la fin du cycle ({format(parseISO(cycleEnd), "d MMM", { locale: fr })})
          </label>
        )}

        {error && <div role="alert" style={{ fontSize: 12, color: C.r }}>{error}</div>}

        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
          {chain && (
            <button onClick={unlink} disabled={busy} style={{
              marginRight: "auto", height: 40, padding: "0 14px", borderRadius: 10, border: "1px solid " + C.r + "66",
              background: "transparent", color: C.r, fontFamily: "inherit", fontSize: 13, cursor: "pointer",
            }}>Délier</button>
          )}
          <button onClick={onClose} disabled={busy} style={{
            height: 40, padding: "0 16px", borderRadius: 10, border: "1px solid " + C.brdL, background: "transparent",
            color: C.tx, fontFamily: "inherit", fontSize: 13, cursor: "pointer",
          }}>Annuler</button>
          <button onClick={submit} disabled={busy || rows.length < 2} style={{
            height: 40, padding: "0 18px", borderRadius: 10, border: "none", background: C.ac, color: C.ink,
            fontFamily: "inherit", fontSize: 13, fontWeight: 600, cursor: busy || rows.length < 2 ? "not-allowed" : "pointer",
            opacity: busy || rows.length < 2 ? 0.45 : 1,
          }}>{busy ? "Enregistrement…" : chain ? "Enregistrer" : "Enchaîner"}</button>
        </div>
      </div>
    </>,
    document.body,
  );
}
