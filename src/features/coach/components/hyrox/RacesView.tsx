import { Fragment, useMemo, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { C } from "@/lib/theme";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import { useHyroxResults } from "@/features/shared/hooks/hyrox/useHyroxResults";
import { formatMmSs } from "@/lib/time";
import { runTotal, stationsTotal, roxzoneTotal } from "@/lib/hyrox/calc";
import { DIVISION_LABEL, FORMAT_LABEL } from "@/features/shared/types/hyrox";
import type { HyroxResult } from "@/features/shared/types/hyrox";
import RaceFormDrawer from "./RaceFormDrawer";
import PasteResultSheet from "./PasteResultSheet";
import type { RaceImport } from "@/lib/hyrox/resultImport";
import RaceAnalysis from "@/features/shared/components/hyrox/RaceAnalysis";
import { useDeleteHyroxResult } from "@/features/shared/hooks/hyrox/useHyroxResults";
import EvolutionView from "./EvolutionView";
import RaceCompare from "./RaceCompare";
import { Plus, HelpCircle, ChevronRight, TrendingUp, ClipboardPaste } from "lucide-react";
import { MONO } from "@/features/shared/components/seance/seanceUi";
import { RaceCard } from "./RaceCard";
import { groupBySeason } from "@/lib/hyrox/season";
import { fmtDay } from "@shared/domain/dates";

export default function RacesView() {
  const { athleteId } = useAthleteContext();
  const { data: races = [], isLoading } = useHyroxResults(athleteId);
  const [showForm, setShowForm] = useState(false);
  const [editRace, setEditRace] = useState<HyroxResult | null>(null);
  const [showPaste, setShowPaste] = useState(false);
  const [imported, setImported] = useState<RaceImport | null>(null);
  const closeForm = () => { setShowForm(false); setEditRace(null); setImported(null); };
  // La course ouverte et la page Évolution vivent dans l'URL (?race=<id>, ?evolution=1) : lien direct et retour du navigateur.
  const [params, setParams] = useSearchParams();
  const coach = useLocation().pathname.startsWith("/coach");
  const raceId = params.get("race");
  const showEvolution = coach && params.get("evolution") === "1";
  const deleteMut = useDeleteHyroxResult(athleteId);
  const setParam = (key: string, value: string | null) => setParams((p) => {
    const next = new URLSearchParams(p);
    next.delete("race");
    next.delete("evolution");
    if (value) next.set(key, value);
    return next;
  });
  const openRace = (r: HyroxResult) => setParam("race", r.id);
  const closeRace = () => setParam("race", null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const toggleCompare = (id: string) =>
    setCompareIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : prev.length < 2 ? [...prev, id] : [prev[1], id]);

  // KPI data
  const officialFinished = races.filter(r => r.is_official && r.status === "finished");
  const record = officialFinished.length > 0 ? officialFinished.reduce((a, b) => a.total_s < b.total_s ? a : b) : null;
  const latest = races[0] ?? null;
  const ecartRecord = record && latest && record.id !== latest.id
    ? latest.total_s - record.total_s : null;
  // Audit C8 : quand la dernière course est le record, une seule carte.
  const latestIsRecord = !!record && !!latest && record.id === latest.id;

  // Courses rangées par saison (15 août → 14 août), la plus récente d'abord.
  const seasons = useMemo(() => groupBySeason(races), [races]);
  const seasonTitle = (g: (typeof seasons)[number]) => `${g.season.label} · ${g.items.length} course${g.items.length > 1 ? "s" : ""}`;

  const selectedRace = raceId ? races.find((r) => r.id === raceId) ?? null : null;
  if (raceId && isLoading) {
    return <div style={{ padding: 20, textAlign: "center", color: C.tx3, fontSize: 12 }}>Chargement…</div>;
  }
  if (selectedRace) {
    return (
      <>
        <RaceAnalysis key={selectedRace.id} race={selectedRace} onBack={closeRace}
          onEdit={coach ? (r) => { setEditRace(r); setShowForm(true); } : undefined}
          onDelete={coach ? (r) => deleteMut.mutate(r.id, { onSuccess: closeRace }) : undefined} />
        {showForm && <RaceFormDrawer race={editRace} onClose={() => { setShowForm(false); setEditRace(null); }} />}
      </>
    );
  }
  if (showEvolution) return <EvolutionView onBack={() => setParam("evolution", null)} />;

  if (comparing && compareIds.length === 2) {
    const r1 = races.find(r => r.id === compareIds[0]);
    const r2 = races.find(r => r.id === compareIds[1]);
    if (r1 && r2) return <RaceCompare raceA={r1} raceB={r2} onBack={() => { setComparing(false); setCompareIds([]); }} />;
  }

  return (
    <>
      {/* KPI row */}
      <div style={{ display: "grid", gridTemplateColumns: latestIsRecord ? "2fr 1fr" : "1fr 1fr 1fr", gap: 10, marginTop: 16, marginBottom: 16 }}>
        <KPICard label={latestIsRecord ? "Dernier chrono · record" : "Record"} value={record ? formatMmSs(record.total_s, { hours: true }) : "—"} sub={record ? `${FORMAT_LABEL[record.format as keyof typeof FORMAT_LABEL] ?? record.format} · ${record.event_name}` : ""} />
        <KPICard label="Courses" value={String(races.length)} sub={`${officialFinished.length} officielle${officialFinished.length > 1 ? "s" : ""}`} />
        {!latestIsRecord && <KPICard label="Dernier chrono" value={latest ? formatMmSs(latest.total_s, { hours: true }) : "—"} sub={ecartRecord != null ? `+${formatMmSs(ecartRecord)} sur le record` : ""} />}
      </div>

      {/* Actions */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16, alignItems: "center" }}>
        <button
          onClick={() => setShowPaste(true)}
          style={{
            display: "flex", alignItems: "center", gap: 6,
            height: 48, padding: "0 18px", borderRadius: 12, border: "none",
            background: C.ac, color: C.ink, fontSize: 14, fontWeight: 700, whiteSpace: "nowrap",
            cursor: "pointer", fontFamily: "inherit",
          }}
        >
          <ClipboardPaste size={14} /> Coller mon résultat
        </button>
        <button
          onClick={() => { setEditRace(null); setImported(null); setShowForm(true); }}
          style={{
            display: "flex", alignItems: "center", gap: 6,
            height: 48, padding: "0 18px", borderRadius: 12, border: "1px solid " + C.brdL,
            background: "transparent", color: C.tx, fontSize: 14, fontWeight: 600, whiteSpace: "nowrap",
            cursor: "pointer", fontFamily: "inherit",
          }}
        >
          <Plus size={14} /> Ajouter une course
        </button>
        <button
          onClick={() => setShowHelp(h => !h)}
          title="Comment ajouter une course ?"
          style={{
            display: "flex", alignItems: "center", justifyContent: "center",
            flex: "none", width: 48, height: 48, borderRadius: 12, border: "1px solid " + C.brdL,
            background: showHelp ? C.ac + "20" : "transparent", color: showHelp ? C.ac : C.tx3,
            cursor: "pointer", padding: 0,
          }}
        >
          <HelpCircle size={15} />
        </button>
        <span style={{ flex: 1 }} />
        {coach && races.length >= 2 && (
          <button type="button" onClick={() => setParam("evolution", "1")}
            style={{
              display: "flex", alignItems: "center", gap: 6, height: 48, padding: "0 16px", borderRadius: 12,
              border: "1px solid " + C.brdL, background: "transparent", color: C.tx, fontSize: 14, fontWeight: 500,
              whiteSpace: "nowrap", cursor: "pointer", fontFamily: "inherit",
            }}>
            <TrendingUp size={14} /> Évolution
          </button>
        )}
        {compareIds.length === 2 && (
          <button
            onClick={() => setComparing(true)}
            style={{
              padding: 0, border: "none", background: "transparent", whiteSpace: "nowrap",
              color: C.ac, fontSize: 13, fontWeight: 500, cursor: "pointer", fontFamily: "inherit",
            }}
          >
            Comparer ({compareIds.length}) ›
          </button>
        )}
      </div>

      {/* Help panel */}
      {showHelp && (
        <div style={{
          background: C.s1, borderRadius: 6, border: "1px solid " + C.brd,
          padding: "14px 16px", marginBottom: 16,
        }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: C.tx, marginBottom: 8 }}>Comment ajouter une course ?</div>
          <ol style={{ margin: "0 0 12px", paddingLeft: 20, fontSize: 12, color: C.tx2, lineHeight: 1.8 }}>
            <li>Ouvre ton résultat sur <strong>results.hyrox.com</strong> (cherche ton nom, puis ta course)</li>
            <li>Copie toute la page (sur téléphone : appui long, puis étire la sélection jusqu'en bas)</li>
            <li>Touche <strong>« Coller mon résultat »</strong> : la course, la date, la division, le chrono et les 17 temps se remplissent</li>
            <li>Vérifie la fiche, complète ce qui est signalé, puis enregistre</li>
          </ol>
          <div style={{ fontSize: 12, color: C.tx3, marginBottom: 12 }}>Pas de résultat officiel (simulation) ? « Ajouter une course » pour tout saisir à la main.</div>
          <div style={{ borderRadius: 6, overflow: "hidden", border: "1px solid " + C.brd }}>
            <video
              controls
              playsInline
              preload="metadata"
              style={{ width: "100%", display: "block" }}
              src={`${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/public-assets/hyrox-import-tuto.mp4`}
            />
          </div>
        </div>
      )}

      {/* Race list */}
      {isLoading ? (
        <div style={{ padding: 20, textAlign: "center", color: C.tx3, fontSize: 12 }}>Chargement…</div>
      ) : races.length === 0 ? (
        <div style={{ padding: 40, textAlign: "center" }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: C.tx, marginBottom: 6 }}>Aucune course HYROX</div>
          <div style={{ fontSize: 12, color: C.tx3 }}>Ajoutez votre première course pour commencer le suivi.</div>
        </div>
      ) : (
        <>
        <div className="flex flex-col gap-2.5 sm:hidden">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: 20, whiteSpace: "nowrap" }}>
            <h2 style={{ margin: 0, ...MONO, fontWeight: 400, fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", color: C.tx2 }}>
              Courses
            </h2>
            <span style={{ ...MONO, fontSize: 11, color: C.tx3 }}>
              {compareIds.length} cochée{compareIds.length > 1 ? "s" : ""}
            </span>
          </div>
          <div style={{ height: 1, background: C.brd }} />
          {seasons.map((g) => (
            <section key={g.season.key} aria-label={g.season.label} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span style={{ ...MONO, fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", color: C.tx3, marginTop: 4 }}>{seasonTitle(g)}</span>
              <div style={{ background: C.s1, border: `1px solid ${C.brd}`, borderRadius: 14, overflow: "hidden" }}>
                {g.items.map((r, i) => (
                  <RaceCard
                    key={r.id}
                    race={r}
                    isRecord={record?.id === r.id}
                    checked={compareIds.includes(r.id)}
                    onToggle={() => toggleCompare(r.id)}
                    onOpen={() => openRace(r)}
                    last={i === g.items.length - 1}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
        <div className="hidden sm:block" style={{ background: C.s1, borderRadius: 6, border: "1px solid " + C.brd, overflow: "hidden" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ borderBottom: "1px solid " + C.brd, color: C.tx3, fontSize: 10, fontWeight: 600 }}>
                <th style={{ padding: "8px 10px", textAlign: "left" }}>
                  <input type="checkbox" disabled style={{ visibility: "hidden", width: 14 }} />
                </th>
                <th style={{ padding: "8px 6px", textAlign: "left" }}>Date</th>
                <th style={{ padding: "8px 6px", textAlign: "left" }}>Course</th>
                <th style={{ padding: "8px 6px", textAlign: "left" }}>Division</th>
                <th style={{ padding: "8px 6px", textAlign: "right" }}>Chrono</th>
                <th style={{ padding: "8px 6px", textAlign: "right" }}>Runs</th>
                <th style={{ padding: "8px 6px", textAlign: "right" }}>Stations</th>
                <th style={{ padding: "8px 6px", textAlign: "right" }}>Roxzone</th>
                <th style={{ padding: "8px 6px", textAlign: "right" }}>Rang</th>
                <th style={{ padding: "8px 10px" }} />
              </tr>
            </thead>
            <tbody>
              {seasons.map((g) => (
              <Fragment key={g.season.key}>
              <tr style={{ borderBottom: "1px solid " + C.brd, background: C.s2 }}>
                <td colSpan={10} style={{ padding: "7px 10px", ...MONO, fontSize: 10.5, letterSpacing: "0.12em", textTransform: "uppercase", color: C.tx2 }}>{seasonTitle(g)}</td>
              </tr>
              {g.items.map(r => {
                const isSelected = compareIds.includes(r.id);
                return (
                  <tr
                    key={r.id}
                    style={{
                      borderBottom: "1px solid " + C.brd,
                      cursor: "pointer",
                      background: isSelected ? C.ac + "12" : "transparent",
                    }}
                    onClick={() => openRace(r)}
                    title="Ouvrir l'analyse de course"
                  >
                    <td style={{ padding: "8px 10px" }} onClick={e => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleCompare(r.id)}
                        style={{ width: 14, height: 14, cursor: "pointer" }}
                      />
                    </td>
                    <td style={{ padding: "8px 6px", color: C.tx2, whiteSpace: "nowrap" }}>{fmtDay(r.date, { year: true })}</td>
                    <td style={{ padding: "8px 6px", color: C.tx, fontWeight: 600 }}>
                      {r.event_name}
                      {!r.is_official && <Badge text="Simulation" color={C.o} />}
                    </td>
                    <td style={{ padding: "8px 6px", color: C.tx3 }}>{DIVISION_LABEL[r.division as keyof typeof DIVISION_LABEL] ?? r.division}</td>
                    <td style={{ padding: "8px 6px", textAlign: "right", color: C.tx, fontWeight: 700, fontFamily: "monospace" }}>
                      {formatMmSs(r.total_s, { hours: true })}
                    </td>
                    <td style={{ padding: "8px 6px", textAlign: "right", color: C.b, fontFamily: "monospace" }}>{formatMmSs(runTotal(r))}</td>
                    <td style={{ padding: "8px 6px", textAlign: "right", color: C.ac, fontFamily: "monospace" }}>{formatMmSs(stationsTotal(r))}</td>
                    <td style={{ padding: "8px 6px", textAlign: "right", color: C.tx3, fontFamily: "monospace" }}>{formatMmSs(roxzoneTotal(r))}</td>
                    <td style={{ padding: "8px 6px", textAlign: "right", color: C.tx2 }}>
                      {r.rank_overall ? `${r.rank_overall}/${r.participants_overall ?? "?"}` : "—"}
                    </td>
                    <td style={{ padding: "8px 10px", textAlign: "right", color: C.ac, whiteSpace: "nowrap", fontSize: 12 }}>
                      Analyse <ChevronRight size={12} style={{ display: "inline-block", verticalAlign: "-2px" }} />
                    </td>
                  </tr>
                );
              })}
              </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}

      {showPaste && (
        <PasteResultSheet
          onClose={() => setShowPaste(false)}
          onReady={(imp, existing) => {
            setShowPaste(false);
            setImported(imp);
            setEditRace(existing);
            setShowForm(true);
          }}
        />
      )}

      {showForm && (
        <RaceFormDrawer
          key={imported ? "import" : editRace?.id ?? "new"}
          race={editRace}
          imported={imported}
          onClose={closeForm}
        />
      )}
    </>
  );
}

function KPICard({ label, value, sub, accent }: { label: string; value: string; sub: string; accent?: boolean }) {
  return (
    <div style={{
      background: accent ? C.ac + "1F" : C.s1, borderRadius: 14, border: "1px solid " + (accent ? C.ac + "73" : C.brd),
      padding: "12px 12px", minWidth: 0,
    }}>
      <div style={{ ...MONO, fontSize: 9.5, letterSpacing: "0.1em", textTransform: "uppercase", color: C.tx3, marginBottom: 6 }}>{label}</div>
      <div style={{ ...MONO, fontSize: 18, color: accent ? C.ac : C.tx, whiteSpace: "nowrap" }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: C.tx3, marginTop: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sub}</div>}
    </div>
  );
}

function Badge({ text, color }: { text: string; color: string }) {
  return (
    <span style={{
      marginLeft: 6, padding: "1px 6px", borderRadius: 4,
      background: color + "20", color, fontSize: 9, fontWeight: 600,
    }}>
      {text}
    </span>
  );
}
