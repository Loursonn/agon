import { useState } from "react";
import { toast } from "sonner";
import { reloadToLatestVersion, usePushNotifications } from "@/features/athlete/hooks/usePushNotifications";
import { isPromptSnoozed, snoozePrompt } from "@/lib/push";
import { IOS_INSTALL_STEPS, enableErrorMessage } from "./notificationCopy";

/**
 * Accueil athlète : propose d'activer les notifications sur ce téléphone.
 * « Plus tard » le cache 3 jours. Rien tant que l'état n'est pas connu.
 */
export function NotificationsPromptBanner() {
  const { availability, device, enable } = usePushNotifications();
  const [hidden, setHidden] = useState(() => isPromptSnoozed());
  const [showSteps, setShowSteps] = useState(false);

  if (hidden) return null;
  const ios = availability === "ios-install";
  const offer = availability === "available" && (device === "off" || device === "needs-update");
  if (!ios && !offer) return null;

  const later = () => { snoozePrompt(); setHidden(true); };
  const activate = () => {
    if (ios) { setShowSteps((v) => !v); return; }
    if (device === "needs-update") { void reloadToLatestVersion(); return; }
    enable.mutate(undefined, {
      onSuccess: () => { toast.success("Notifications activées"); setHidden(true); },
      onError: (e) => toast.error(enableErrorMessage(e)),
    });
  };

  return (
    <div className="rounded-[14px] border border-agon-accent/40 bg-agon-s1 p-4">
      <div className="text-[14px] font-semibold text-agon-tx">Ne rate plus un retour de ton coach</div>
      <div className="mt-1 text-[12px] leading-normal text-agon-tx2">
        Un rappel pour ton état du jour, ta séance à saisir, ton programme mis à jour. Trois messages par jour au plus.
      </div>
      {showSteps && (
        <ol className="m-0 mt-2 list-decimal pl-4 text-[12px] leading-normal text-agon-tx2">
          {IOS_INSTALL_STEPS.map((s) => <li key={s}>{s}</li>)}
        </ol>
      )}
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={activate} disabled={enable.isPending}
          className="h-9 cursor-pointer rounded-[18px] border-none bg-agon-accent px-4 font-[inherit] text-[12px] font-bold text-agon-ink disabled:cursor-wait">
          {ios ? (showSteps ? "Masquer" : "Comment faire sur iPhone") : device === "needs-update" ? "Mettre à jour et activer" : "Activer"}
        </button>
        <button type="button" onClick={later}
          className="h-9 cursor-pointer rounded-[18px] border border-agon-brd bg-transparent px-4 font-[inherit] text-[12px] text-agon-tx2">
          Plus tard
        </button>
      </div>
    </div>
  );
}
