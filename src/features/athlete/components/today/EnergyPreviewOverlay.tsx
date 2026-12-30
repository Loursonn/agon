import { RpePicker } from "@/features/athlete/components/session/RpePicker";
import type { BlockLogs } from "@/types/energy";
import { C } from "@/lib/theme";
import { type EnergyDraft, getWorkIntervals } from "@/features/athlete/components/today/todayEnergyUtils";
import {
  blocksToSend, declaredMinutes, declaredPayload, plannedValues, withDuration, type DeclaredValues,
} from "@/lib/energy/declaredValues";
import { prescribedFromSession } from "@/api/energy";
import { SessionPreviewModal } from "@/features/coach/components/energy/SessionPreviewModal";
import type { UnifiedCalendarEvent } from "@/features/shared/hooks/useUnifiedCalendar";
import { clearDraft, energyDraftKey, loadDraft, saveDraft } from "@/lib/localDraft";
import { queueIsDurable } from "@/lib/offline/writes";
import { useCompleteEnergyAssignment, useUpdateEnergyAssignment, useUpsertEnergyRpe } from "@/features/shared/hooks/useEnergyAssignments";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useEnergySession } from "@/features/shared/hooks/useEnergySessions";
import { useAthletePaceRefs } from "@/features/shared/hooks/useAthletePaceRefs";
import { useZoneBoundsAt, useZoneModels } from "@/features/shared/hooks/useZoneModels";
import { activeModelAt } from "@shared/domain/hrZones";
import { withZoneRefs } from "@shared/domain/zonePaces";
import { energySportOf } from "@/lib/energy/sports";
import { localIsoDay } from "@shared/domain/dates";
import { hrZoneCount } from "@/lib/energy/energyRun";
import { EnergyReadView } from "@/features/athlete/components/energy/EnergyReadView";
import { EnergyRunScreen } from "@/features/athlete/components/energy/EnergyRunScreen";
import { WatchPushButton } from "@/features/athlete/components/today/WatchPushButton";
import { EnergyDoneView } from "@/features/athlete/components/energy/EnergyDoneView";
import { EnergyLogView } from "@/features/athlete/components/energy/EnergyLogView";
import { usePlannedVsDone } from "@/features/shared/hooks/usePlannedVsDone";
import { useNavigate } from "react-router-dom";
import type { IsoDay } from "@shared/domain/dates";
import { SessionPainQuestion } from "@/features/athlete/components/session/SessionPainQuestion";
import { CancelSessionConfirm } from "@/features/athlete/components/session/CancelSessionConfirm";
import { useSaveSessionPain } from "@/features/shared/hooks/useSessionPain";
import { EMPTY_SESSION_PAIN, sessionPainPayload, type SessionPainAnswer } from "@/lib/sessionPain";
import { EnergyShareSheet, type EnergyShareDone } from "@/features/athlete/components/energy/EnergyShareSheet";
import { parseKm } from "@/features/shared/components/runDistance";
import { useEnergyAssignment } from "@/features/shared/hooks/useEnergyAssignment";
import { useSaveSeanceFeedback } from "@/features/shared/hooks/useActivityDetail";
import { SeanceFeedbackCard } from "@/features/shared/components/seance/SeanceFeedbackCard";
import { energyComment } from "@/lib/energy/energyComment";

export function EnergyPreviewOverlay({
  event,
  athleteId,
  onClose,
}: {
  event: UnifiedCalendarEvent;
  athleteId: string;
  onClose: () => void;
}) {
  const sessionId    = event.energySessionId ?? (event.raw?.energy_session_id as string | undefined);
  const assignmentId = event.id;
  const isCompleted  = event.status === "completed";

  const [phase, setPhase]               = useState<"preview" | "run" | "log" | "rpe">("preview");
  // Lecture avant la séance (planche EnergieTel) ; l'ancien aperçu reste
  // accessible par « Voir le détail complet » (schéma, images, fiches).
  const [showDetail, setShowDetail]     = useState(false);
  const [localBlocks, setLocalBlocks]   = useState<BlockLogs>({});
  const [globalNote, setGlobalNote]     = useState("");
  const [values, setValues]             = useState<DeclaredValues>(() => plannedValues({}));
  const [criterionMet, setCriterionMet] = useState<boolean | null>(null);
  const [rpeSelected, setRpeSelected]   = useState<number | null>(null);
  // Question douleur de fin de séance (15/11) : Non par défaut, jamais bloquante.
  const [pain, setPain]                 = useState<SessionPainAnswer>(EMPTY_SESSION_PAIN);
  const savePain                        = useSaveSessionPain();
  // Minutes mesurées par le minuteur (null : durée proposée = le prévu).
  const [timerMin, setTimerMin]         = useState<number | null>(null);
  // Partage en story : « celebrate » = juste après le RPE de fin de séance.
  const [share, setShare]               = useState<null | "plain" | "celebrate">(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const { data: librarySession, isLoading, isError } = useEnergySession(sessionId);
  const { data: paceRefs } = useAthletePaceRefs(athleteId);
  const navigate = useNavigate();
  // Séance faite avec une montre : activité rattachée à cette séance prévue.
  const day = (event.date ?? undefined) as IsoDay | undefined;
  // Échelle des zones FC sous un bloc : modèle du coach valable le jour de la séance.
  const { data: zoneModels } = useZoneModels(athleteId);
  const hrZones = hrZoneCount(zoneModels ? activeModelAt(zoneModels, day ?? localIsoDay()) : null);
  const { data: zoneBounds } = useZoneBoundsAt(athleteId, day ?? localIsoDay());
  const { data: pvd } = usePlannedVsDone(athleteId, day, day);
  const watchActivity = pvd?.flatMap((d) => d.planned).find((p) => p.kind === "energy" && p.id === assignmentId)?.activity ?? null;
  const complete        = useCompleteEnergyAssignment();
  const updateAssignment = useUpdateEnergyAssignment();
  const upsertRpe       = useUpsertEnergyRpe();
  // Retour déjà donné (RPE + commentaire), relu après « Modifier mon retour ».
  const { data: fresh } = useEnergyAssignment(athleteId, assignmentId);
  // Séance faite : ce qui était prévu ce jour-là, pas la séance modifiée depuis.
  const session = isCompleted && fresh?.energy_sessions ? fresh.energy_sessions : librarySession;
  const saveFeedback    = useSaveSeanceFeedback(athleteId);

  // « Zone 2 » d'une séance : FC de l'athlète, et son allure si c'est de la course.
  const refs = useMemo(
    () => withZoneRefs(paceRefs, zoneBounds?.bounds, energySportOf(session?.modality) === "course"),
    [paceRefs, zoneBounds, session?.modality],
  );

  const workBlocks = getWorkIntervals(session?.intervals ?? []);
  const isComplex  = workBlocks.length > 1;

  // Le brouillon n'est écrit qu'après l'init (sinon il serait écrasé par les défauts).
  const draftReadyRef = useRef(false);
  useEffect(() => {
    if (!session) return;
    if (workBlocks.length > 0) {
      const existing = (event.raw?.block_logs ?? {}) as BlockLogs;
      const init: BlockLogs = {};
      // Jamais cochés d'office : l'athlète coche, ou « Tout fait » d'un geste.
      for (const b of workBlocks) init[b.id] = existing[b.id] ?? { done: false, note: "" };
      setLocalBlocks(init);
    }
    setValues(plannedValues(session));
    // Saisie en cours retrouvée (app fermée/tuée avant « Valider ») : on la
    // restaure par-dessus les valeurs par défaut.
    const draft = !isCompleted && athleteId
      ? loadDraft<EnergyDraft>(energyDraftKey(athleteId, assignmentId), { maxAgeMs: 48 * 3600 * 1000 })
      : null;
    if (draft) {
      const d = draft.value;
      if (d.localBlocks) setLocalBlocks((prev) => ({ ...prev, ...d.localBlocks }));
      if (d.globalNote != null) setGlobalNote(d.globalNote);
      if (d.values) setValues(d.values);
      if (d.criterionMet != null) setCriterionMet(d.criterionMet);
      if (d.phase === "log") setPhase("log");
    }
    draftReadyRef.current = true;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.id]);

  // Brouillon local de la saisie en cours (par athlète + séance du jour), écrit
  // à chaque modification pendant la saisie, purgé une fois la validation confirmée.
  const energyDraft: EnergyDraft = { phase: phase === "run" ? "preview" : phase, localBlocks, globalNote, values, criterionMet };
  const energyDraftJson = JSON.stringify(energyDraft);
  useEffect(() => {
    if (!draftReadyRef.current || isCompleted || !athleteId || phase !== "log" || complete.isSuccess) return;
    saveDraft(energyDraftKey(athleteId, assignmentId), JSON.parse(energyDraftJson));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [energyDraftJson]);
  useEffect(() => {
    // Gardée en file sans IndexedDB (perdue au rechargement) : brouillon gardé.
    const queued = (complete.data as { status?: string } | undefined)?.status === "queued";
    if (complete.isSuccess && athleteId && (!queued || queueIsDurable())) clearDraft(energyDraftKey(athleteId, assignmentId));
  }, [complete.isSuccess, complete.data, athleteId, assignmentId]);

  function handleValidate() {
    complete.mutate({
      id: assignmentId, athleteId,
      block_logs: isComplex ? blocksToSend(localBlocks) : {},
      notes: globalNote || undefined,
      ...declaredPayload(values),
      criterion_met: criterionMet,
      ...(session ? { prescribed: prescribedFromSession(session) } : {}),
    });
  }

  /**
   * Séance lancée par erreur : rien n'est encore écrit en base (la saisie ne
   * part qu'à « Valider ») ; on efface le brouillon local et la séance reste
   * à faire.
   */
  function handleCancelSession() {
    if (athleteId) clearDraft(energyDraftKey(athleteId, assignmentId));
    setConfirmCancel(false);
    toast.success("Séance annulée · elle reste à faire");
    onClose();
  }

  function handleUnvalidate() {
    updateAssignment.mutate(
      { id: assignmentId, athleteId, status: "planned", block_logs: {}, rpe_score: null },
      { onSuccess: onClose },
    );
  }

  if (!sessionId || isError || (!isLoading && !session)) {
    return (
      <>
        <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,0.65)" }} />
        <div style={{
          position: "fixed", top: "50%", left: "50%", zIndex: 61,
          transform: "translate(-50%, -50%)",
          width: 420, maxWidth: "96vw",
          background: C.s1, borderRadius: 6, border: "1px solid " + C.brd,
          padding: "40px", textAlign: "center", color: C.tx3, fontSize: 13,
          display: "flex", flexDirection: "column", alignItems: "center", gap: 12,
        }}>
          <span>Séance introuvable</span>
          <button onClick={onClose} style={{ padding: "7px 14px", borderRadius: 4, border: "1px solid " + C.brdL, background: "transparent", color: C.tx2, fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>Fermer</button>
        </div>
      </>
    );
  }

  if (isLoading) {
    return (
      <>
        <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,0.65)" }} />
        <div style={{
          position: "fixed", top: "50%", left: "50%", zIndex: 61,
          transform: "translate(-50%, -50%)",
          width: 420, maxWidth: "96vw",
          background: C.s1, borderRadius: 6, border: "1px solid " + C.brd,
          padding: "40px", textAlign: "center", color: C.tx3, fontSize: 13,
        }}>Chargement…</div>
      </>
    );
  }
  if (!session) return null;

  // ── Partage en story ───────────────────────────────────────────────────────
  if (share) {
    const raw = (event.raw ?? {}) as Record<string, unknown>;
    const numOrNull = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
    const justDone = share === "celebrate";
    const durationMin = justDone ? declaredMinutes(values) ?? null : numOrNull(raw.actual_duration_min);
    const done: EnergyShareDone | null = justDone || isCompleted ? {
      rpe: justDone ? rpeSelected : numOrNull(raw.rpe_score),
      durationMin: durationMin != null && Number.isFinite(durationMin) ? durationMin : null,
      distanceKm: justDone ? (values.runDist.activity === "course" ? parseKm(values.runDist.km) : null) : numOrNull(raw.distance_km),
      blockLogs: justDone ? (isComplex ? blocksToSend(localBlocks) : null) : ((raw.block_logs ?? null) as BlockLogs | null),
      comment: justDone ? globalNote || null : energyComment(typeof raw.notes === "string" ? raw.notes : null),
    } : null;
    return (
      <EnergyShareSheet
        session={session}
        refs={refs}
        day={event.date ?? null}
        athleteId={athleteId}
        completed={isCompleted || justDone}
        done={done}
        activity={watchActivity}
        celebrate={justDone}
        onClose={() => { setShare(null); if (justDone) onClose(); }}
      />
    );
  }

  // ── Phase RPE ──────────────────────────────────────────────────────────────
  if (phase === "rpe" || complete.isSuccess) {
    const painPayload = sessionPainPayload(pain);
    const canSave = rpeSelected != null || painPayload != null;
    const save = () => {
      if (painPayload) savePain.mutate({ target: { kind: "energy", id: assignmentId }, athleteId, ...painPayload });
      if (rpeSelected != null)
        upsertRpe.mutate({ id: assignmentId, athleteId, rpe_score: rpeSelected }, { onSettled: () => setShare("celebrate") });
      else
        setShare("celebrate");
    };
    return (
      <>
        <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 145, background: "rgba(0,0,0,0.65)" }} />
        <div style={{
          position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 146,
          background: C.s1, borderRadius: "6px 6px 0 0", borderTop: "1px solid " + C.brd,
          padding: "24px 20px 40px", maxHeight: "92dvh", overflowY: "auto",
        }}>
          <div style={{ width: 36, height: 4, borderRadius: 2, background: C.brdL, margin: "0 auto 20px" }} />
          <div style={{ fontSize: 16, fontWeight: 800, color: C.tx, marginBottom: 4 }}>Comment s'est passée la séance ?</div>
          <div style={{ fontSize: 12, color: C.tx3, marginBottom: 24 }}>Évalue ton effort global (échelle Foster 1-10)</div>
          <div style={{ marginBottom: 20 }}>
            <RpePicker value={rpeSelected} onChange={setRpeSelected} />
          </div>
          <div style={{ marginBottom: 24 }}>
            <SessionPainQuestion value={pain} onChange={setPain} />
          </div>
          <button
            onClick={save}
            disabled={upsertRpe.isPending}
            style={{
              width: "100%", padding: "15px 0", borderRadius: 6, border: "none",
              background: canSave ? C.ac : C.s2,
              color: canSave ? C.tx : C.tx3,
              fontSize: 14, fontWeight: 700, cursor: canSave ? "pointer" : "default",
              fontFamily: "inherit",
            }}
          >{upsertRpe.isPending ? "Enregistrement…" : "Enregistrer"}</button>
          <button onClick={() => setShare("celebrate")} style={{
            width: "100%", marginTop: 12, padding: "10px 0", border: "none",
            background: "transparent", color: C.tx3, fontSize: 13, cursor: "pointer", fontFamily: "inherit",
          }}>Passer</button>
        </div>
      </>
    );
  }

  // ── Phase LOG (planche EnergieTel : feuille du bas) ────────────────────────
  if (phase === "log") {
    const plannedMin = session.total_duration_s != null ? Math.round(session.total_duration_s / 60) : null;
    return (
      <>
      <EnergyLogView
        session={session}
        refs={refs}
        blocks={localBlocks}
        onBlocks={setLocalBlocks}
        values={values}
        onValues={setValues}
        durationHint={timerMin != null ? `Mesurée par le minuteur${plannedMin ? ` · prévu ${plannedMin} min` : ""}` : plannedMin ? `Prévu ${plannedMin} min` : "Durée en minutes"}
        criterionMet={criterionMet}
        onCriterionMet={setCriterionMet}
        note={globalNote}
        onNote={setGlobalNote}
        pending={complete.isPending}
        onBack={() => setPhase("preview")}
        onClose={onClose}
        onValidate={handleValidate}
        onCancelSession={isCompleted ? undefined : () => setConfirmCancel(true)}
      />
      {confirmCancel && (
        <CancelSessionConfirm
          name={session.name}
          detail="Ce que tu as noté est effacé."
          onConfirm={handleCancelSession}
          onClose={() => setConfirmCancel(false)}
        />
      )}
      </>
    );
  }

  // ── Phase RUN (plein écran) ───────────────────────────────────────────────
  if (phase === "run") {
    return (
      <EnergyRunScreen
        steps={session.intervals ?? []}
        refs={refs}
        title={session.name}
        onExit={(elapsedS, finished) => {
          if (elapsedS >= 60) {
            // Durée mesurée : confirmée, ce n'est plus le prévu.
            setValues((v) => withDuration(v, String(Math.round(elapsedS / 60))));
            setTimerMin(Math.round(elapsedS / 60));
          }
          // Séance allée au bout : tous les blocs d'effort sont cochés d'office.
          if (finished) setLocalBlocks((prev) => Object.fromEntries(Object.entries(prev).map(([k, v]) => [k, { ...v, done: true }])));
          setPhase("log");
        }}
      />
    );
  }

  // ── Phase PREVIEW ─────────────────────────────────────────────────────────
  const energyKind = session.session_kind !== "specifique" && session.format !== "classique";
  if (energyKind && watchActivity && !showDetail) {
    const raw = (event.raw ?? {}) as Record<string, unknown>;
    const feedbackRpe = fresh ? fresh.rpe_score ?? null : (typeof raw.rpe_score === "number" ? raw.rpe_score : null);
    const feedbackComment = energyComment(fresh ? fresh.notes : (typeof raw.notes === "string" ? raw.notes : null));
    return (
      <EnergyDoneView
        session={session}
        refs={refs}
        activity={watchActivity}
        isCompleted={isCompleted}
        onClose={onClose}
        onNote={!isCompleted ? () => setPhase("log") : undefined}
        feedback={isCompleted ? (
          <SeanceFeedbackCard
            title="Ton retour"
            rpe={feedbackRpe}
            comment={feedbackComment}
            onSave={(rpe, comment) => saveFeedback.mutateAsync({ kind: "energy", plannedId: assignmentId, rpe, comment })}
            saving={saveFeedback.isPending}
          />
        ) : undefined}
        onLaps={() => navigate(`/athlete/program/activity/${watchActivity.id}`)}
        onDetail={() => setShowDetail(true)}
        onShare={() => setShare("plain")}
      />
    );
  }
  const readable = !isCompleted && energyKind;
  if (readable && !showDetail) {
    return (
      <EnergyReadView
        session={session}
        refs={refs}
        hrZones={hrZones}
        badge={<WatchPushButton athleteId={athleteId} kind="energy" sourceId={assignmentId} sessionStatus={event.status} date={event.date} />}
        onClose={onClose}
        onStart={() => setPhase("run")}
        onNote={() => setPhase("log")}
        onDetail={() => setShowDetail(true)}
        onShare={() => setShare("plain")}
      />
    );
  }
  return (
    <SessionPreviewModal
      session={session}
      athleteId={athleteId}
      onClose={readable || (energyKind && watchActivity) ? () => setShowDetail(false) : onClose}
      onValidate={!isCompleted ? () => setPhase("log") : undefined}
      onUnvalidate={isCompleted ? handleUnvalidate : undefined}
      onShare={() => setShare("plain")}
    />
  );
}
