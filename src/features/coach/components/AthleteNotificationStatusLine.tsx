import { Bell, BellOff } from "lucide-react";
import { useAthletesNotificationStatus } from "@/features/coach/hooks/useAthletesNotificationStatus";

/** Fiche athlète : notifications activées sur combien d'appareils. Rien tant que ce n'est pas chargé. */
export function AthleteNotificationStatusLine({ athleteId }: { athleteId: string }) {
  const { data } = useAthletesNotificationStatus([athleteId]);
  const n = data?.[athleteId];
  if (n === undefined) return null;
  return (
    <div className="mt-2 flex items-center gap-1.5 text-[11px] text-agon-tx3">
      {n > 0 ? <Bell size={12} /> : <BellOff size={12} />}
      {n > 0
        ? `Notifications : activées sur ${n} appareil${n > 1 ? "s" : ""}`
        : "Notifications : pas activées"}
    </div>
  );
}
