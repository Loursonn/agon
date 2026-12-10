import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronRight, Pencil, RefreshCw } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { C, alpha } from "@/lib/theme";
import { sportLabel } from "@/lib/activityDisplay";
import { proposeDetailLaps, recomputeLaps, type DetailLap, type DetailLapWithMetrics } from "@/lib/activityDetail";
import { assignPlannedBlock } from "@shared/domain/hyroxLaps";
import {
  cutLapAt, displayLapNames, fmtDayLong, lapIndexAt, lapKind, mergeWithNext, moveBoundary, setLapBounds,
  sportFamily, summarizeBlocks,
} from "@/lib/seance";
import {
  applyCellEdit, canDeleteLap, canSetDuration, deleteLap, hasValueEdit, insertManualLap, lapsEditedByCoach, totalFromLaps, type CellEdit,
} from "@/lib/lapEdits";
import { useActivityDetail, useSaveLaps, useSaveSeanceFeedback } from "@/features/shared/hooks/useActivityDetail";
import { useEnergyAssignment } from "@/features/shared/hooks/useEnergyAssignment";
import { energyComment } from "@/lib/energy/energyComment";
import { Skeleton } from "@/components/ui/skeleton";
import { SeanceHeader } from "./SeanceHeader";
import { SeanceKeyFigures } from "./SeanceKeyFigures";
import { seanceFigures } from "./seanceFigures";
import { SeanceChartCard } from "./SeanceChartCard";
import { SeanceZoneCard } from "./SeanceZoneCard";
import { SeanceFeedbackCard } from "./SeanceFeedbackCard";
import { SeanceLapsTable } from "./SeanceLapsTable";
import { HyroxLapsTable } from "./HyroxLapsTable";
import { HyroxConfirmSheet, type ConfirmPatch } from "./HyroxConfirmSheet";
import { SeanceLapsMobile } from "./SeanceLapsMobile";
import { SeanceLapEditor } from "./SeanceLapEditor";
import { HyroxLapPanel } from "./HyroxLapPanel";
import { SeanceLapEditorMobile } from "./SeanceLapEditorMobile";
import { HyroxProposalBanner } from "./HyroxProposalBanner";
import type { LapType } from "./LapExercisePicker";
import { CARD, KICKER, MONO, buttonStyle } from "./seanceUi";
import type { PlanLinkInfo } from "@/lib/activityDetail";

export interface SeanceViewProps {
  athleteId: string;
  activityId: string;
  role: "athlete" | "coach";
  /** Prénom de l'athlète (« Retour de Léa »), côté coach. */
  athleteFirstName?: string | null;
  /** `onClose` : affichée en aperçu centré (Retours coach), le retour devient « Fermer ». */
  back: { to: string; label: string; onClose?: () => void };
  /** Saisie du test « Seuils ventilatoires (FC) ». */
  thresholdsLink: string;
  /** Coach : « Voir le prévu » / « Modifier la séance » de la séance prévue rattachée. */
  plannedActions?: (link: PlanLinkInfo | null) => ReactNode;
  /**
   * Séance énergie prévue venue de la vue d'origine (Retours : course rapprochée
   * sans lien du planning) : son retour s'affiche quand l'activité n'a pas de lien.
   */
  plannedEnergyId?: string | null;
}

/** Après ce délai sans courbe, on ne parle plus de synchro en cours. */
const SYNC_WINDOW_MS = 3 * 3600_000;

const sameLaps = (a: readonly DetailLap[], b: readonly DetailLap[]) =>
  a.length === b.length && a.every((l, i) => {
    const o = b[i];
    return l.startS === o.startS && l.endS === o.endS && l.name === o.name && l.exerciseId === o.exerciseId
      && l.reps === o.reps && l.loadKg === o.loadKg && l.distanceOverrideM === o.distanceOverrideM && l.status === o.status && (l.comment ?? null) === (o.comment ?? null)
      && (l.lapType ?? null) === (o.lapType ?? null) && (l.manualDurationS ?? null) === (o.manualDurationS ?? null)
      && JSON.stringify(l.overrides ?? null) === JSON.stringify(o.overrides ?? null);
  });

const stripMetrics = (l: DetailLap | DetailLapWithMetrics): DetailLap => {
  const { metrics: _m, ...rest } = l as DetailLapWithMetrics;
  return rest;
};

/** Onglet « Séance » d'une activité de montre : même écran pour l'athlète et le coach, 4 formats. */
export function SeanceView({ athleteId, activityId, role, athleteFirstName, back, thresholdsLink, plannedActions, plannedEnergyId }: SeanceViewProps) {
  const compact = useIsMobile();
  const q = useActivityDetail(athleteId, activityId);
  const save = useSaveLaps(athleteId, activityId);
  const saveFeedback = useSaveSeanceFeedback(athleteId);
  const detail = q.data;
  // Sans lien du planning : retour lu sur la séance prévue passée par la vue d'origine.
  const fallbackEnergy = useEnergyAssignment(athleteId, detail && !detail.link ? plannedEnergyId : null).data ?? null;

  const [phoneView, setPhoneView] = useState<"main" | "tours">("main");
  // En aperçu (`back.onClose`), la page derrière garde sa position.
  const inPreview = !!back.onClose;
  useEffect(() => { if (!inPreview) window.scrollTo(0, 0); }, [phoneView, inPreview]);
  const [activeLap, setActiveLap] = useState<number | null>(null);
  const [zoomLap, setZoomLap] = useState<number | null>(null);
  const [openLap, setOpenLap] = useState<number | null>(null);
  const [draft, setDraft] = useState<DetailLap[] | null>(null);
  const [selected, setSelected] = useState(0);
  const [cutAtS, setCutAtS] = useState<number | null>(null);
  const [override, setOverride] = useState<DetailLap[] | null>(null);
  // « C'est bien cette séance » (téléphone, HYROX) : vérifier puis valider.
  const [confirmOpen, setConfirmOpen] = useState(false);
  const saveTimer = useRef<number | null>(null);

  // Une nouvelle version enregistrée remplace les corrections locales.
  useEffect(() => setOverride(null), [detail?.lapsVersion]);
  useEffect(() => () => { if (saveTimer.current) window.clearTimeout(saveTimer.current); }, []);

  // Tours affichés : enregistrés, sinon proposition d'Agon (montre ≠ séance prévue, jamais retouchés).
  const proposal = useMemo(() => {
    if (!detail || detail.lapsEdited || detail.lapsNamedFromPlan || !detail.proposalAvailable) return null;
    const p = proposeDetailLaps(detail);
    return p.length ? p : null;
  }, [detail]);
  const baseLaps: DetailLap[] = useMemo(
    () => override ?? proposal ?? (detail?.laps.map(stripMetrics) ?? []),
    [override, proposal, detail],
  );
  const shown = draft ?? baseLaps;
  const lapsM: DetailLapWithMetrics[] = useMemo(() => {
    if (!detail) return [];
    if (!draft && !override && !proposal) return detail.laps;
    return recomputeLaps(detail, shown);
  }, [detail, draft, override, proposal, shown]);
  const names = useMemo(() => displayLapNames(shown), [shown]);
  const blocks = detail?.plannedBlocks ?? null;
  const kinds = useMemo(() => shown.map((l) => lapKind(l, blocks)), [shown, blocks]);

  if (q.isLoading) return <SeanceSkeleton compact={compact} />;
  if (q.isError || !detail) {
    return (
      <Shell compact={compact}>
        <div style={{ ...CARD, padding: 20, color: C.tx2 }}>
          Impossible d’afficher cette séance. Elle a peut-être été supprimée, ou n’est plus partagée.
        </div>
      </Shell>
    );
  }

  const a = detail.activity;
  const bike = sportFamily(a.sport) === "bike";
  const hyrox = sportFamily(a.sport) === "hyrox" || !!blocks?.some((b) => b.kind === "station");
  const title = detail.link?.plannedName ?? a.title ?? sportLabel(a.sport);
  const subtitle = hyrox ? summarizeBlocks(blocks) : null;
  const zonesN = detail.bounds ? detail.bounds.bounds.length + 1 : 3;
  const hasStream = !!detail.stream && !!detail.display && detail.stream.t.length > 1;
  const hasHr = !!detail.stream?.hr?.some((v) => v != null) || (!hasStream && a.avgHr != null);
  const noGps = hasStream && !detail.stream!.lat?.some((v) => v != null);
  const noAlt = hasStream && !detail.stream!.alt?.some((v) => v != null);
  const syncing = !hasStream && (a.source === "garmin" || a.source === "coros") && Date.now() - Date.parse(a.importedAt ?? a.startedAt) < SYNC_WINDOW_MS;
  // Tours corrigés (distance, valeurs, tour tapé à la main) : le total et les chiffres clés suivent les tours (décision d'Hugo, 16/11).
  const total = !hyrox && shown.some(hasValueEdit) ? totalFromLaps(lapsM, detail.total) : detail.total;
  const figures = seanceFigures({ ...detail, total }, lapsM, kinds, { noGps: noGps && noAlt });
  const backCurrent = role === "coach" ? title : fmtDayLong(a.localDate);
  const showBanner = !draft && !!blocks?.length && shown.some((l) => l.status === "proposed");
  const review = shown.map((l, i) => (l.needsReview ? i + 1 : 0)).filter(Boolean);
  const editing = draft !== null;
  const dirty = editing && !sameLaps(draft!, baseLaps);
  const feedbackTitle = role === "athlete" ? "Ton retour" : `Retour de ${athleteFirstName || "l’athlète"}`;
  // Mention discrète, sans notification (choix d'Hugo, 16/11) : l'athlète voit que son coach a retouché les tours.
  const coachEditMark = role === "athlete" && lapsEditedByCoach(detail) ? (
    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: C.tx3 }}>
      <Pencil size={12} aria-hidden />
      Tours modifiés par ton coach
    </div>
  ) : null;

  // ── Actions ──────────────────────────────────────────────────────────────
  const persist = (laps: readonly DetailLap[], after?: () => void) =>
    save.mutate({ version: detail.lapsVersion, laps: laps.map((l) => ({ ...l })) }, { onSuccess: () => after?.() });

  const validateProposal = () => persist(baseLaps.map((l) => ({ ...l, status: "validated" as const, needsReview: false })));
  const validateConfirmed = (patches: Record<number, ConfirmPatch>) =>
    persist(
      baseLaps.map((l, i) => ({ ...l, ...patches[i], status: "validated" as const, needsReview: false })),
      () => setConfirmOpen(false),
    );

  const patchLap = (i: number, patch: Partial<DetailLap>) => {
    const next = baseLaps.map((l, k) => (k === i ? { ...l, ...patch } : l));
    setOverride(next);
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => persist(next), 700);
  };

  // Tour fait ↔ tour prévu (décision d'Hugo, 10/12) : coach et athlète, la suite se recale, enregistré tout de suite.
  const assignLap = blocks?.length ? (i: number, ref: string | null) => {
    const next = assignPlannedBlock(baseLaps, i, ref, blocks);
    setOverride(next);
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    persist(next);
  } : undefined;

  const startEdit = () => {
    setDraft(baseLaps.map((l) => ({ ...l })));
    setSelected(activeLap ?? zoomLap ?? 0);
    setCutAtS(null);
    setZoomLap(null);
  };
  const markManual = (l: DetailLap): DetailLap => ({ ...l, origin: "manual", status: "validated", needsReview: false });
  const editActions = {
    onCut: () => {
      if (!draft) return;
      const at = cutAtS ?? Math.round((draft[selected].startS + draft[selected].endS) / 2);
      const next = cutLapAt(draft, at, (h, part) => markManual(part
        ? { ...h, name: null, exerciseId: null, plannedBlockRef: null, reps: null, loadKg: null, distanceOverrideM: null, comment: null }
        : h));
      setDraft(next);
      setSelected(Math.max(0, lapIndexAt(next, at)));
    },
    onMerge: () => draft && setDraft(mergeWithNext(draft, selected).map((l, i) => (i === selected ? markManual(l) : l))),
    onRename: (name: string) => draft && setDraft(draft.map((l, i) => (i === selected ? markManual({ ...l, name: name || null }) : l))),
    onResetWatch: () => {
      if (!window.confirm("Revenir aux tours de la montre ? Tous les changements faits sur les tours seront annulés.")) return;
      save.mutate({ version: detail.lapsVersion, reset: "watch" }, { onSuccess: () => setDraft(null) });
    },
    onResetProposal: blocks?.length && detail.stream ? () => setDraft(proposeDetailLaps(detail)) : undefined,
    onCancel: () => { setDraft(null); setCutAtS(null); },
    onSave: () => draft && persist(draft.map((l) => ({ ...l, status: "validated" as const, needsReview: false })), () => setDraft(null)),
    onSetBounds: (s: number, e: number) => draft && setDraft(setLapBounds(draft, selected, s, e)),
    onCutAtChange: (s: number) => {
      if (!draft) return;
      const t = Math.max(draft[0].startS + 1, Math.min(draft[draft.length - 1].endS - 1, s));
      setCutAtS(t);
      setSelected(Math.max(0, lapIndexAt(draft, t)));
    },
    onApplyExercise: (name: string, exerciseId: string | null, _type: LapType) =>
      draft && setDraft(draft.map((l, i) => (i === selected ? markManual({ ...l, name, exerciseId }) : l))),
    onDelete: (i = selected) => {
      if (!draft || !canDeleteLap(draft, i)) return;
      const next = deleteLap(draft, i);
      setDraft(next);
      setSelected(Math.max(0, Math.min(i > 0 ? i - 1 : 0, next.length - 1)));
      setCutAtS(null);
    },
    onAddManual: (after = selected) => {
      if (!draft) return;
      setDraft(insertManualLap(draft, after, (at) => ({
        startS: at, endS: at, name: null, exerciseId: null, plannedBlockRef: null, distanceOverrideM: null, reps: null, loadKg: null,
        origin: "manual", status: "validated", needsReview: false, comment: null, lapType: null, manualDurationS: 300, overrides: null,
      })));
      setSelected(after + 1);
      setCutAtS(null);
    },
    onCell: (i: number, edit: CellEdit) => {
      if (!draft || !detail.stream) return;
      setDraft(applyCellEdit(draft, i, edit, detail.stream).map((l, k) => (k === i ? markManual(l) : l)));
    },
    canDelete: (i = selected) => !!draft && canDeleteLap(draft, i),
    canSetDuration: (i = selected) => !!draft && canSetDuration(draft, i),
  };

  const editorProps = {
    ...editActions,
    hyrox,
    laps: shown,
    names,
    selected,
    cutAtS,
    saving: save.isPending,
    watchLapCount: detail.watchLaps.length,
    dirty,
  };

  const chartCard = (opts: { editing: boolean; children?: ReactNode }) =>
    hasStream ? (
      <SeanceChartCard
        stream={detail.stream!}
        display={detail.display!}
        laps={lapsM}
        names={names}
        blocks={blocks}
        bounds={detail.bounds?.bounds ?? null}
        activeLap={opts.editing ? selected : activeLap ?? zoomLap}
        zoomLap={opts.editing ? null : zoomLap}
        onLapClick={(i) => { setActiveLap(i); setZoomLap(i); }}
        onExitZoom={() => { setZoomLap(null); setActiveLap(null); }}
        compact={compact}
        stationIcons={hyrox}
        speed={bike}
        editing={opts.editing}
        cutAtS={cutAtS}
        onPickTime={(t) => { setCutAtS(t); setSelected(Math.max(0, lapIndexAt(shown, t))); }}
        onMoveBoundary={(i, t) => draft && setDraft(moveBoundary(draft, i, t))}
      >
        {opts.children}
      </SeanceChartCard>
    ) : null;

  const statusBanner = !hasStream ? (
    <div style={{ display: "flex", gap: 10, alignItems: "center", padding: "12px 14px", borderRadius: 12, background: alpha(C.b, 0.08), border: `1px solid ${alpha(C.b, 0.3)}`, fontSize: 13 }}>
      {syncing && <RefreshCw size={15} color={C.b} />}
      <span style={{ flex: 1, color: C.tx }}>
        {syncing
          ? `Synchro ${detail.attribution.split(" ")[0]} en cours… les courbes arrivent dans quelques minutes.`
          : "Pas de courbe seconde par seconde pour cette activité : seul le résumé est disponible."}
      </span>
    </div>
  ) : noGps ? (
    <div style={{ display: "flex", gap: 10, alignItems: "center", padding: "10px 14px", borderRadius: 12, border: `1px solid ${C.brd}`, fontSize: 12.5, color: C.tx2 }}>
      <span style={{ ...MONO, fontSize: 11, letterSpacing: "0.1em", color: C.tx, whiteSpace: "nowrap" }}>{noAlt ? "Tapis · sans GPS" : "Sans GPS"}</span>
      <span>{noAlt ? "Pas d’altitude ni de dénivelé · distance donnée par la montre" : "Pas de position · distance donnée par la montre"}</span>
    </div>
  ) : null;

  const zoneCard = (
    <SeanceZoneCard
      zones={detail.zones}
      bounds={detail.bounds?.bounds ?? null}
      hasHr={hasHr}
      thresholdsLink={thresholdsLink}
      thresholdsLabel={role === "athlete" ? "Mes seuils et zones" : "Définir les seuils"}
      totalS={detail.total?.durationS ?? a.durationS ?? null}
      compact={compact}
    />
  );
  const link = detail.link;
  const feedbackKind = link && (link.plannedKind === "energy" || link.plannedKind === "workout") ? link.plannedKind : null;
  const feedback = link ? (
    <SeanceFeedbackCard
      title={feedbackTitle}
      rpe={link.feedbackRpe ?? null}
      comment={link.feedbackComment ?? null}
      onSave={role === "athlete" && feedbackKind
        ? (rpe, comment) => saveFeedback.mutateAsync({ kind: feedbackKind, plannedId: link.plannedId, rpe, comment })
        : undefined}
      saving={saveFeedback.isPending}
    />
  ) : fallbackEnergy ? (
    <SeanceFeedbackCard
      title={feedbackTitle}
      rpe={fallbackEnergy.rpe_score ?? null}
      comment={energyComment(fallbackEnergy.notes)}
      onSave={role === "athlete"
        ? (rpe, comment) => saveFeedback.mutateAsync({ kind: "energy", plannedId: fallbackEnergy.id, rpe, comment })
        : undefined}
      saving={saveFeedback.isPending}
    />
  ) : null;
  const banner = showBanner ? (
    <HyroxProposalBanner
      watchLapCount={detail.watchLaps.length}
      proposedCount={shown.length}
      review={review}
      namedOnly={detail.lapsNamedFromPlan}
      summary={describeKinds(kinds, names)}
      onAdjust={() => { startEdit(); if (compact) setPhoneView("tours"); }}
      onValidate={compact && hyrox ? () => setConfirmOpen(true) : validateProposal}
      saving={save.isPending}
      compact={compact}
    />
  ) : null;

  // ── Téléphone ────────────────────────────────────────────────────────────
  if (compact) {
    if (editing) {
      return (
        <SeanceLapEditorMobile
          {...editActions}
          speed={bike}
          hyrox={hyrox}
          laps={lapsM}
          names={names}
          selected={selected}
          onSelect={(i) => { setSelected(i); setCutAtS(null); }}
          cutAtS={cutAtS}
          saving={save.isPending}
          dirty={dirty}
          zonesN={zonesN}
          chart={chartCard({ editing: true })}
        />
      );
    }
    if (phoneView === "tours") {
      return (
        <Shell compact>
          <button type="button" onClick={() => setPhoneView("main")} style={{ ...buttonStyle(), border: "none", padding: 0, height: 24, justifyContent: "flex-start", color: C.tx3 }}>
            ‹ {title}
          </button>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
            <h1 style={{ margin: 0, fontFamily: "var(--agon-font-display)", fontStretch: "125%", textTransform: "uppercase", fontWeight: 300, fontSize: 20, letterSpacing: "0.05em" }}>
              Détail des tours
            </h1>
            {hasStream && <button type="button" style={buttonStyle()} onClick={startEdit}><Pencil size={14} />{hyrox ? "Ajuster" : "Modifier"}</button>}
          </div>
          <div style={{ ...MONO, fontSize: 11, color: C.tx3 }}>{shown.length} tours · {detail.attribution}</div>
          {hyrox && <div style={{ fontSize: 12, color: C.tx2 }}>Touche une station pour corriger les reps, la distance ou la charge, ou laisser un commentaire.</div>}
          <SeanceLapsMobile
            laps={lapsM} names={names} kinds={kinds} blocks={blocks} hyrox={hyrox} zonesN={zonesN} speed={bike}
            open={openLap}
            onOpen={(i) => { setOpenLap(i); setActiveLap(i); setZoomLap(i); }}
            onPatch={hyrox ? patchLap : undefined}
            onAssign={assignLap}
          />
          {!hyrox && <div style={{ fontSize: 11.5, color: C.tx3 }}>Touche un tour pour l’ouvrir. Le graphique de la séance zoome alors sur ce tour.</div>}
          {coachEditMark}
        </Shell>
      );
    }
    return (
      <Shell compact>
        <SeanceHeader detail={detail} title={title} subtitle={subtitle} back={{ ...back, current: backCurrent.split(" ").slice(0, 2).join(" ") }} compact />
        {plannedActions?.(detail.link)}
        {banner}
        {statusBanner}
        <SeanceKeyFigures figures={figures} compact />
        {hasStream && (
          <>
            <div style={KICKER}>Graphique de la séance</div>
            {chartCard({ editing: false })}
          </>
        )}
        {zoneCard}
        {feedback}
        {confirmOpen && (
          <HyroxConfirmSheet
            laps={lapsM}
            names={names}
            kinds={kinds}
            blocks={blocks}
            device="montre"
            saving={save.isPending}
            onClose={() => setConfirmOpen(false)}
            onValidate={validateConfirmed}
          />
        )}
        {shown.length > 0 && (
          <button
            type="button"
            onClick={() => setPhoneView("tours")}
            style={{ ...CARD, display: "flex", alignItems: "center", gap: 10, padding: "14px", color: C.tx, textAlign: "left", fontFamily: "inherit", cursor: "pointer", width: "100%" }}
          >
            <span style={{ flex: 1 }}>
              <span style={{ display: "block", fontSize: 14, fontWeight: 500 }}>Détail des tours</span>
              <span style={{ fontSize: 12, color: C.tx2 }}>
                {shown.length} tours · {hyrox ? "prévu / réalisé, charges, commentaires" : "allure, FC, cadence par tour"}
              </span>
            </span>
            <span style={{ fontSize: 12.5, color: C.ac }}>Voir</span>
            <ChevronRight size={16} color={C.ac} />
          </button>
        )}
      </Shell>
    );
  }

  // ── Ordinateur ───────────────────────────────────────────────────────────
  return (
    <Shell compact={false}>
      <SeanceHeader detail={detail} title={title} subtitle={subtitle} back={{ ...back, current: backCurrent }} compact={false} />
      {plannedActions?.(detail.link)}
      {banner}
      {statusBanner}

      {!editing && (
        <>
          <SectionTitle n="01" title="Chiffres clés" />
          <SeanceKeyFigures figures={figures} compact={false} />
        </>
      )}

      {hasStream && (
        <>
          {!editing && (
            <SectionTitle
              n="02"
              title={zoomLap !== null ? `${bike ? "Vitesse" : "Allure"} et FC · zoom sur le tour ${zoomLap + 1}` : hyrox ? "Allure et FC · picto au-dessus de chaque station" : `${bike ? "Vitesse" : "Allure"} ${noAlt ? "et FC" : ", FC et altitude"}`.replace(" ,", ",")}
              right={hyrox && shown.some((l) => l.status === "proposed")
                ? <ProposalLegend review={review.length > 0} />
                : hyrox && shown.length
                  ? `${shown.length} tours posés${shown.every((l) => l.origin === "agon_proposal") ? " automatiquement" : ""} · clique sur un tour pour zoomer`
                  : "Clique sur un tour pour zoomer"}
            />
          )}
          {editing && <SeanceLapEditor {...editorProps} part="toolbar" />}
          {editing && hyrox && shown[selected] ? (
            // Planche HyroxAjusterOrdi : graphe à gauche, panneau du tour choisi à droite.
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 340px", gap: 14, alignItems: "start" }}>
              {chartCard({ editing, children: <SeanceLapEditor {...editorProps} part="detail" /> })}
              <HyroxLapPanel
                lap={shown[selected]}
                name={names[selected]}
                index={selected}
                onApply={editActions.onApplyExercise}
                onResetProposal={editActions.onResetProposal}
                onResetWatch={editActions.onResetWatch}
              />
            </div>
          ) : chartCard({
            editing,
            children: editing ? <SeanceLapEditor {...editorProps} part="detail" /> : undefined,
          })}
        </>
      )}

      {!editing && (
        <div style={{ display: "grid", gridTemplateColumns: feedback ? "1.4fr 1fr" : "1fr", gap: 14 }}>
          {zoneCard}
          {feedback}
        </div>
      )}

      {shown.length > 0 && (
        <>
          <SectionTitle
            n="03"
            title={editing ? `Tours · le tour ${selected + 1} est sélectionné` : "Tours"}
            right={!editing && hasStream ? (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {hyrox && editActions.onResetProposal && !shown.some((l) => l.status === "proposed") && (
                  // Planche HyroxCoachOrdi : rouvre l'édition sur la proposition d'Agon, rien n'est enregistré sans « Enregistrer ».
                  <button type="button" style={buttonStyle()} onClick={() => { startEdit(); editActions.onResetProposal!(); }}>
                    Revenir à la proposition d’Agon
                  </button>
                )}
                <button type="button" style={buttonStyle()} onClick={startEdit}><Pencil size={14} />{hyrox && role === "athlete" ? "Ajuster les tours" : "Modifier les tours"}</button>
              </div>
            ) : undefined}
          />
          <div>
            <div style={{ overflowX: "auto" }}>
              <div style={{ minWidth: hyrox ? 900 : editing ? 1180 : 960 }}>
                {hyrox ? (
                  <HyroxLapsTable
                    laps={lapsM} names={names} kinds={kinds} blocks={blocks} zonesN={zonesN}
                    active={editing ? selected : activeLap}
                    onSelect={(i) => (editing ? setSelected(i) : (setActiveLap(i), setZoomLap(i)))}
                    onPatch={editing ? undefined : patchLap}
                    onAssign={editing ? undefined : assignLap}
                    canComment={role === "athlete"}
                  />
                ) : (
                  <SeanceLapsTable
                    laps={lapsM} names={names} total={total} zonesN={zonesN} speed={bike}
                    planned={blocks?.length ? { blocks, onAssign: assignLap } : undefined}
                    active={editing ? selected : activeLap}
                    onSelect={(i) => (editing ? setSelected(i) : (setActiveLap(i), setZoomLap(i)))}
                    edit={editing ? {
                      onCell: editActions.onCell,
                      onDelete: (i) => editActions.onDelete(i),
                      onAddAfter: (i) => editActions.onAddManual(i),
                      canDelete: (i) => editActions.canDelete(i),
                      canSetDuration: (i) => editActions.canSetDuration(i),
                    } : undefined}
                  />
                )}
              </div>
            </div>
          </div>
          {!editing && coachEditMark}
          {hyrox && !editing && (
            <div style={{ fontSize: 11.5, color: C.tx3 }}>
              Réalisé et charge se corrigent directement dans le tableau · bulle dorée = commentaire {role === "athlete" ? "que tu as laissé" : "de l’athlète"} sur le tour{role === "athlete" ? " (touche la bulle pour en écrire un)" : ""}.
            </div>
          )}
        </>
      )}
    </Shell>
  );
}

/** « 4 × course, sled push, wall balls » : nature des tours proposés. */
function describeKinds(kinds: readonly string[], names: string[]): string | null {
  const runs = kinds.filter((k) => k === "run").length;
  const stationNames = [...new Set(names.filter((_, i) => kinds[i] === "station").map((n) => n.replace(/\s+\d+$/, "").toLowerCase()))];
  if (!runs && !stationNames.length) return null;
  return [runs ? `${runs} × course` : null, ...stationNames].filter(Boolean).join(", ");
}

/** Légende du graphe HYROX quand des tours sont proposés (planche HyroxAthleteOrdi). */
function ProposalLegend({ review }: { review: boolean }) {
  const item = { display: "inline-flex", alignItems: "center", gap: 6 } as const;
  return (
    <span style={{ display: "inline-flex", flexWrap: "wrap", gap: 14, fontSize: 11.5, color: C.tx3 }}>
      <span style={item}><svg width="14" height="12" aria-hidden><line x1="7" x2="7" y1="0" y2="12" stroke={alpha(C.tx, 0.5)} /></svg>Tour validé : trait plein</span>
      <span style={item}><svg width="14" height="12" aria-hidden><line x1="7" x2="7" y1="0" y2="12" stroke={C.o} strokeDasharray="3 3" /></svg>Tour proposé : pointillés, nom en <i>italique</i></span>
      {review && <span style={item}><svg width="14" height="12" aria-hidden><rect x="1" y="1" width="12" height="10" fill="none" stroke={C.ac} strokeDasharray="4 3" /></svg>Limite à vérifier</span>}
    </span>
  );
}

function SectionTitle({ n, title, right }: { n: string; title: string; right?: ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 6 }}>
      <span style={KICKER}><span style={{ color: C.ac }}>{n} —</span> {title}</span>
      {typeof right === "string" ? <span style={{ fontSize: 12, color: C.tx3 }}>{right}</span> : right}
    </div>
  );
}

function Shell({ compact, children }: { compact: boolean; children: ReactNode }) {
  return (
    <div style={{ maxWidth: compact ? undefined : 1240, margin: "0 auto", padding: compact ? "14px 16px 110px" : "20px 28px 80px", display: "flex", flexDirection: "column", gap: compact ? 14 : 16, color: C.tx }}>
      {children}
    </div>
  );
}

function SeanceSkeleton({ compact }: { compact: boolean }) {
  const s = { background: C.s1, borderRadius: 14 };
  return (
    <Shell compact={compact}>
      <Skeleton style={{ ...s, height: 20, width: 200 }} />
      <Skeleton style={{ ...s, height: compact ? 110 : 120 }} />
      <div style={{ display: "grid", gridTemplateColumns: compact ? "1fr 1fr" : "repeat(7, 1fr)", gap: 10 }}>
        {Array.from({ length: compact ? 4 : 7 }, (_, i) => <Skeleton key={i} style={{ ...s, height: 70 }} />)}
      </div>
      <Skeleton style={{ ...s, height: compact ? 260 : 360 }} />
      <Skeleton style={{ ...s, height: 140 }} />
    </Shell>
  );
}
