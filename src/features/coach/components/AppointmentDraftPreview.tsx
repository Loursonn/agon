import type { AppointmentOp } from "@shared/coachApiAppointments.ts";
import { ConflictNotice } from "@/features/coach/components/appointments/ConflictNotice";
import { useConflicts } from "@/features/shared/hooks/useAppointments";
import { toInstant } from "@/lib/appointments";
import { describeOp, namesFrom } from "@/lib/coachApiDraftText";

const NAMES = namesFrom(undefined);

function Line({ op }: { op: AppointmentOp }) {
  const startsAt = toInstant(op.date, op.time);
  const past = startsAt !== null && Date.parse(startsAt) <= Date.now();
  const { data: conflicts = [] } = useConflicts(past ? null : startsAt, op.minutes, null);
  return (
    <li className="flex flex-col gap-2 text-[13px] leading-normal text-agon-tx">
      <span>{describeOp(op, NAMES)}.</span>
      {op.video === "lien" && op.video_url && <span className="break-all text-[12px] text-agon-tx2">{op.video_url}</span>}
      {op.note && <span className="text-[12px] text-agon-tx2">Ton mot : « {op.note} »</span>}
      {past && <span role="alert" className="text-agon-erreur">Cette heure est déjà passée.</span>}
      <ConflictNotice conflicts={conflicts} />
    </li>
  );
}

/** Rendez-vous proposés par l'assistant : l'agenda du coach est vérifié ici, l'assistant ne le voit pas. */
export function AppointmentDraftPreview({ ops }: { ops: AppointmentOp[] }) {
  return (
    <div className="mb-3 flex flex-col gap-2">
      <ul className="m-0 flex list-none flex-col gap-3 p-0">{ops.map((op, i) => <Line key={i} op={op} />)}</ul>
      <p className="m-0 text-[12px] leading-normal text-agon-tx3">« Appliquer » l'envoie à ton athlète, qui accepte ou choisit une autre heure.</p>
    </div>
  );
}
