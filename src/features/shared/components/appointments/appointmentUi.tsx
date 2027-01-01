import { CalendarClock, Phone, Video } from "lucide-react";
import type { Appointment } from "@/api/appointments";
import { alpha } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { STATUS_VIEW, appointmentHour, liveStatus, minutesOf } from "@/lib/appointments";
import { Button } from "@/ui/Button";

/** État d'un rendez-vous : « En attente », « Confirmé », « À recaler »… */
export function AppointmentStatusTag({ a }: { a: Appointment }) {
  const v = STATUS_VIEW[liveStatus(a)];
  return (
    <span
      className="inline-flex flex-none items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium"
      style={{ color: v.color, borderColor: alpha(v.color, 0.45), background: alpha(v.color, 0.12) }}
    >
      {v.label}
    </span>
  );
}

/** « 45 min · visio » / « 45 min · par téléphone ». */
export function AppointmentMode({ a, className }: { a: Appointment; className?: string }) {
  const phone = a.video_mode === "telephone";
  const Icon = phone ? Phone : Video;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[13px] text-agon-tx2", className)}>
      <Icon size={14} aria-hidden className="flex-none" /> {minutesOf(a)} min · {phone ? "par téléphone" : "en visio"}
    </span>
  );
}

export function JoinButton({ url, label = "Rejoindre", ...props }: { url: string; label?: string } & Pick<React.ComponentProps<typeof Button>, "size" | "block" | "variant" | "className">) {
  return (
    <Button asChild {...props}>
      <a href={url} target="_blank" rel="noopener noreferrer"><Video size={16} aria-hidden /> {label}</a>
    </Button>
  );
}

/** Rendez-vous posé sur un jour : heure, titre, état. `stacked` : colonne étroite de la semaine. */
export function AppointmentCard({ a, onOpen, stacked = false, dense = false, label }: {
  a: Appointment;
  onOpen?: () => void;
  stacked?: boolean;
  /** Case du mois : une seule ligne. */
  dense?: boolean;
  /** Précision après le titre, ex. le nom de l'autre coach. */
  label?: string;
}) {
  const v = STATUS_VIEW[liveStatus(a)];
  const hour = appointmentHour(a.starts_at);
  const title = label ? `${a.title} · ${label}` : a.title;
  const Tag = onOpen ? "button" : "div";
  if (dense) {
    return (
      <Tag
        {...(onOpen ? { type: "button" as const } : {})}
        onClick={onOpen ? (e: React.MouseEvent) => { e.stopPropagation(); onOpen(); } : undefined}
        title={`${hour} · ${title} · ${v.label}`}
        className={cn("flex w-full flex-none items-center gap-1 overflow-hidden whitespace-nowrap rounded-[3px] border-0 px-[5px] text-left font-[inherit] text-[10px] font-semibold leading-[15px]", onOpen && "cursor-pointer")}
        style={{ color: v.color, background: alpha(v.color, 0.14) }}
      >
        <CalendarClock size={9} aria-hidden className="flex-none" />
        <span className="overflow-hidden text-ellipsis">{hour} {title}</span>
      </Tag>
    );
  }
  return (
    <Tag
      {...(onOpen ? { type: "button" as const } : {})}
      onClick={onOpen}
      className={cn(
        "flex w-full min-w-0 rounded-[12px] border bg-agon-s1 text-left font-[inherit] text-agon-tx",
        stacked ? "flex-col items-start gap-1.5 px-2 py-2" : "min-h-11 items-center gap-2.5 px-3 py-2.5",
        onOpen && "cursor-pointer",
      )}
      style={{ borderColor: alpha(v.color, 0.45) }}
    >
      <span className="flex min-w-0 max-w-full flex-1 items-center gap-2">
        <CalendarClock size={stacked ? 13 : 16} aria-hidden className="flex-none" style={{ color: v.color }} />
        <span className="min-w-0">
          <span className="block whitespace-nowrap text-[13px] font-semibold">{hour}</span>
          <span className={cn("block text-[12px] text-agon-tx2", stacked ? "line-clamp-2" : "truncate")}>{title}</span>
        </span>
      </span>
      <AppointmentStatusTag a={a} />
    </Tag>
  );
}
