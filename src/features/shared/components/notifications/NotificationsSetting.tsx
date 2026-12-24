import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { reloadToLatestVersion, usePushNotifications } from "@/features/shared/hooks/usePushNotifications";
import { DEFAULT_NOTIFICATION_SETTINGS } from "@/api/notifications";
import { detectPlatform } from "@/lib/push";
import { openGate } from "@/lib/notificationsGate";
import { AUDIENCE, deviceWord, enableErrorMessage, type NotificationAudience } from "./notificationCopy";

function Switch({ on, label, busy, onClick }: { on: boolean; label: string; busy?: boolean; onClick: () => void }) {
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-label={label} onClick={onClick} disabled={busy}
      className={cn(
        "relative h-[22px] w-[38px] shrink-0 rounded-[11px] border-none p-0 [transition:background_.15s]",
        on ? "bg-agon-succes" : "bg-agon-brd", busy ? "cursor-wait" : "cursor-pointer",
      )}
    >
      <span className={cn("absolute top-[3px] h-4 w-4 rounded-full bg-agon-tx [transition:left_.15s]", on ? "left-[19px]" : "left-[3px]")} />
    </button>
  );
}

const btn = "h-9 cursor-pointer rounded-[18px] border border-agon-brd bg-transparent px-4 font-[inherit] text-[12px] text-agon-tx2 disabled:cursor-wait";

/** Réglages (Profil de l'athlète, Paramètres du coach) : cet appareil, et quelles notifications recevoir. */
export function NotificationsSetting({ audience }: { audience: NotificationAudience }) {
  const { availability, device, env, settings, devices, activate, activating, disable, test, toggleType } = usePushNotifications();
  const on = device === "on";
  const here = deviceWord(detectPlatform(env.userAgent, env.maxTouchPoints));
  const values = settings.data ?? DEFAULT_NOTIFICATION_SETTINGS;
  const otherDevices = Math.max(0, (devices.data?.length ?? 0) - (on ? 1 : 0));

  const onToggleDevice = () => {
    if (on) disable.mutate(undefined, { onError: () => toast.error("Désactivation impossible, réessaie.") });
    else activate({
      onSuccess: () => toast.success(`Notifications activées sur ${here}`),
      onError: (e) => toast.error(enableErrorMessage(e)),
    });
  };

  const onTest = () => test.mutate(audience === "coach", {
    onSuccess: (delivered) => delivered
      ? toast.success("Essai envoyé : la notification arrive dans quelques secondes.")
      : toast.error("L'essai n'est arrivé sur aucun appareil. Désactive puis réactive les notifications."),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Essai impossible"),
  });

  let status: React.ReactNode;
  if (availability === "ios-install") {
    status = (
      <div className="flex flex-col items-start gap-2 text-[11px] leading-normal text-agon-tx3">
        Sur iPhone, les notifications marchent quand Agon est installée sur l'écran d'accueil.
        <button type="button" className={btn} onClick={openGate}>Voir comment faire, en images</button>
      </div>
    );
  } else if (availability === "denied") {
    status = <div className="text-[11px] leading-normal text-agon-tx3">Notifications bloquées pour Agon. Autorise-les dans les réglages, puis reviens ici.</div>;
  } else if (availability === "unsupported" || availability === "not-configured" || device === "no-worker") {
    status = <div className="text-[11px] leading-normal text-agon-tx3">Ce navigateur ne permet pas les notifications. Ouvre Agon dans Chrome (Android, ordinateur) ou installe-la sur l'écran d'accueil (iPhone, iOS 16.4 au moins).</div>;
  } else if (device === "needs-update") {
    status = (
      <div className="flex flex-col items-start gap-2 text-[11px] leading-normal text-agon-tx3">
        Une nouvelle version d'Agon est nécessaire pour les notifications.
        <button type="button" className={btn} onClick={() => void reloadToLatestVersion()}>Mettre à jour l'app</button>
      </div>
    );
  }

  const canToggle = availability === "available" && (device === "on" || device === "off");

  return (
    <div className="rounded-md border border-agon-brd bg-agon-s1 px-3.5 pb-3 pt-3.5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="mb-0.5 text-[12px] font-bold text-agon-tx">Notifications</div>
          <div className="text-[11px] text-agon-tx3">
            {device === "checking" && availability === "available" ? "Vérification…" : on ? `Activées sur ${here}` : `Pas activées sur ${here}`}
            {otherDevices > 0 && ` · ${otherDevices} autre${otherDevices > 1 ? "s" : ""} appareil${otherDevices > 1 ? "s" : ""}`}
          </div>
        </div>
        {canToggle && (
          <Switch on={on} label={`Notifications sur ${here}`} busy={activating || disable.isPending} onClick={onToggleDevice} />
        )}
      </div>
      {status && <div className="mt-2.5">{status}</div>}
      {(on || otherDevices > 0) && (
        <>
          <div className="mt-3 text-[11px] text-agon-tx3">{AUDIENCE[audience].rhythm}</div>
          <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
            {AUDIENCE[audience].types.map((t) => (
              <li key={t.type} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[12px] text-agon-tx">{t.label}</div>
                  <div className="text-[10px] text-agon-tx3">{t.when}</div>
                </div>
                <Switch on={values[t.type]} label={t.label} onClick={() => toggleType.mutate(
                  { type: t.type, enabled: !values[t.type] },
                  { onError: () => toast.error("Réglage non enregistré") },
                )} />
              </li>
            ))}
          </ul>
          {on && (
            <button type="button" className={cn(btn, "mt-3")} onClick={onTest} disabled={test.isPending}>
              {test.isPending ? "Envoi…" : "M'envoyer un essai"}
            </button>
          )}
        </>
      )}
    </div>
  );
}
