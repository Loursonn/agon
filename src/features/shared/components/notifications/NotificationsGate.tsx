import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Bell, Check, ChevronLeft } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { reloadToLatestVersion, usePushNotifications } from "@/features/shared/hooks/usePushNotifications";
import { detectPlatform } from "@/lib/push";
import { dismissGate, gateSession, gateView, gateVisibility, subscribeGate, type GateView } from "@/lib/notificationsGate";
import { androidInstallSteps, iosInstallSteps, needsOtherBrowser, type InstallStep } from "@/lib/installGuide";
import { canPromptInstall, promptInstall, subscribeInstallPrompt } from "@/lib/installPrompt";
import { InstallArt } from "./InstallArt";
import { AUDIENCE, deniedSteps, deviceWord, enableErrorMessage, type NotificationAudience } from "./notificationCopy";

const PRIMARY = "h-12 w-full cursor-pointer rounded-full border-none bg-agon-accent px-5 font-[inherit] text-[15px] font-bold text-agon-ink disabled:cursor-wait disabled:opacity-60";
const SECONDARY = "h-11 w-full cursor-pointer rounded-full border border-agon-brd-l bg-transparent px-5 font-[inherit] text-[14px] text-agon-tx2 disabled:cursor-wait";

/**
 * Fenêtre plein écran « Active tes notifications » : à chaque ouverture tant que
 * cet appareil n'est pas activé (src/lib/notificationsGate.ts). Guide en images
 * pour l'écran d'accueil, puis activation, puis essai.
 */
export function NotificationsGate({ audience }: { audience: NotificationAudience }) {
  const push = usePushNotifications();
  const session = useSyncExternalStore(subscribeGate, gateSession);
  // L'activation réussie garde la fenêtre ouverte le temps de le dire.
  const [done, setDone] = useState(false);
  const [skipInstall, setSkipInstall] = useState(false);

  useEffect(() => {
    const onChange = () => gateVisibility(document.hidden);
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  const { env } = push;
  const platform = detectPlatform(env.userAgent, env.maxTouchPoints);
  const wanted = gateView({
    availability: push.availability,
    permission: env.permission,
    device: push.device,
    standalone: env.standalone,
    platform,
    registered: push.devices.data?.map((d) => d.platform) ?? null,
    forced: session.forced,
  });
  const view: GateView | "done" | null = done ? "done"
    : session.dismissed ? null
      : wanted === "android-guide" && skipInstall ? "activate" : wanted;

  if (!view) return null;

  const close = () => { setDone(false); dismissGate(); };
  const activate = () => push.activate({
    onSuccess: () => {
      setDone(true);
      push.test.mutate(audience === "coach");
    },
    onError: (e) => toast.error(enableErrorMessage(e)),
  });

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) close(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[300] bg-agon-bg/90" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onInteractOutside={(e) => e.preventDefault()}
          className={cn(
            "fixed inset-0 z-[301] flex flex-col bg-agon-bg font-ui text-agon-tx outline-none",
            "pb-[max(20px,env(safe-area-inset-bottom))] pt-[max(12px,env(safe-area-inset-top))]",
            "md:inset-auto md:left-1/2 md:top-1/2 md:max-h-[92vh] md:w-[460px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl md:border md:border-agon-brd md:py-5",
          )}
        >
          {view === "ios-guide" && <Guide key="ios" steps={iosInstallSteps(env.userAgent)} inApp={needsOtherBrowser(env.userAgent)} lastLabel="J'ai compris" onLast={close} onLater={close} />}
          {view === "android-guide" && (
            <AndroidGuide userAgent={env.userAgent} onInstalled={() => setSkipInstall(true)} onLater={close} />
          )}
          {view === "activate" && (
            <Screen
              title="Active tes notifications" onLater={close}
              footer={(
                <button type="button" className={PRIMARY} onClick={activate} disabled={push.activating}>
                  {push.activating ? "Activation…" : "Activer mes notifications"}
                </button>
              )}
            >
              <InstallArt name="allow" />
              <p className="m-0 text-center text-[15px] leading-normal text-agon-tx2">Touche le bouton, puis « Autoriser ». Agon te préviendra quand :</p>
              <Benefits audience={audience} />
              {platform === "desktop" && (
                <p className="m-0 text-center text-[13px] leading-normal text-agon-tx3">Ouvre aussi Agon sur ton téléphone : c'est là que les messages servent le plus.</p>
              )}
            </Screen>
          )}
          {view === "denied" && (
            <Screen title="Tes notifications sont bloquées" onLater={close} footer={<button type="button" className={PRIMARY} onClick={() => window.location.reload()}>C'est fait</button>}>
              <Bell aria-hidden className="mx-auto h-10 w-10 text-agon-accent" strokeWidth={1.5} />
              <p className="m-0 text-center text-[15px] leading-normal text-agon-tx2">Elles ont été refusées sur {deviceWord(platform)}. Pour les rouvrir :</p>
              <ol className="m-0 flex list-none flex-col gap-3 p-0">
                {deniedSteps(platform, env.standalone).map((s, i) => (
                  <li key={s} className="flex gap-3 text-[15px] leading-normal">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-agon-accent-doux text-[13px] font-bold text-agon-accent">{i + 1}</span>
                    {s}
                  </li>
                ))}
              </ol>
            </Screen>
          )}
          {view === "needs-update" && (
            <Screen title="Mets Agon à jour" onLater={close} footer={<button type="button" className={PRIMARY} onClick={() => void reloadToLatestVersion()}>Mettre à jour</button>}>
              <Bell aria-hidden className="mx-auto h-10 w-10 text-agon-accent" strokeWidth={1.5} />
              <p className="m-0 text-center text-[15px] leading-normal text-agon-tx2">Cette version ne sait pas encore afficher les notifications. L'app se recharge, puis tu pourras les activer.</p>
            </Screen>
          )}
          {view === "done" && (
            <Screen title="C'est activé" footer={<button type="button" className={PRIMARY} onClick={close}>Continuer</button>}>
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-agon-succes-doux text-agon-succes"><Check aria-hidden className="h-8 w-8" /></span>
              <p className="m-0 text-center text-[15px] leading-normal text-agon-tx2">Un message d'essai arrive sur {deviceWord(platform)} dans quelques secondes.</p>
              <p className="m-0 text-center text-[13px] leading-normal text-agon-tx3">
                {AUDIENCE[audience].rhythm} Tu choisis lesquelles recevoir dans {audience === "coach" ? "tes Paramètres" : "ton Profil"}.
              </p>
            </Screen>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function Screen({ title, kicker, onBack, onLater, footer, children }: {
  title: string; kicker?: string; onBack?: () => void; onLater?: () => void; footer: ReactNode; children: ReactNode;
}) {
  return (
    <>
      <div className="flex h-11 shrink-0 items-center justify-between px-4">
        {onBack ? (
          <button type="button" onClick={onBack} aria-label="Étape précédente" className="-ml-2 flex h-11 w-11 cursor-pointer items-center justify-center border-none bg-transparent text-agon-tx2">
            <ChevronLeft className="h-6 w-6" />
          </button>
        ) : <span />}
        {onLater && (
          <button type="button" onClick={onLater} className="h-11 cursor-pointer border-none bg-transparent px-2 font-[inherit] text-[14px] text-agon-tx2">Plus tard</button>
        )}
      </div>
      {/* Seul le milieu défile : le bouton reste visible sur un petit téléphone. */}
      <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-[420px] flex-col justify-center gap-4 px-6 py-3">
        <div className="text-center">
          {kicker && <div className="mb-1.5 text-[13px] text-agon-accent">{kicker}</div>}
          <DialogPrimitive.Title className="m-0 font-display text-[24px] font-semibold leading-tight text-agon-tx">{title}</DialogPrimitive.Title>
        </div>
        {children}
      </div>
      </div>
      <div className="mx-auto flex w-full max-w-[420px] shrink-0 flex-col gap-2.5 px-6 pt-3">{footer}</div>
    </>
  );
}

function Benefits({ audience }: { audience: NotificationAudience }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
      {AUDIENCE[audience].benefits.map((b) => (
        <li key={b} className="flex items-start gap-3 text-[15px] leading-snug"><Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-agon-accent" />{b}</li>
      ))}
    </ul>
  );
}

/** Une étape par écran : l'image, ce qu'il faut toucher, et quoi faire si l'écran diffère. */
function Guide({ steps, inApp, lastLabel, onLast, onLater, extra }: {
  steps: InstallStep[]; inApp: boolean; lastLabel: string; onLast: () => void; onLater: () => void; extra?: ReactNode;
}) {
  const [index, setIndex] = useState(0);
  const step = steps[Math.min(index, steps.length - 1)];
  const last = index >= steps.length - 1;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      toast.success("Lien copié");
    } catch {
      toast.error(`Copie impossible. L'adresse : ${window.location.host}`);
    }
  };

  return (
    <Screen
      title={step.title}
      kicker={inApp ? "Pour recevoir tes notifications" : `Mets Agon sur ton écran d'accueil · ${index + 1} sur ${steps.length}`}
      onBack={index > 0 ? () => setIndex(index - 1) : undefined}
      onLater={onLater}
      footer={(
        <>
          {inApp
            ? <button type="button" className={PRIMARY} onClick={() => void copyLink()}>Copier le lien</button>
            : <button type="button" className={PRIMARY} onClick={() => (last ? onLast() : setIndex(index + 1))}>{last ? lastLabel : "Étape suivante"}</button>}
          {!last && extra}
        </>
      )}
    >
      <InstallArt name={step.art} />
      <p className="m-0 text-center text-[16px] leading-normal text-agon-tx">{step.text}</p>
      {step.hint && <p className="m-0 text-center text-[13px] leading-normal text-agon-tx2">{step.hint}</p>}
      {index === 0 && !inApp && (
        <p className="m-0 text-center text-[13px] leading-normal text-agon-tx3">C'est nécessaire pour recevoir les notifications. Une minute suffit.</p>
      )}
    </Screen>
  );
}

/** Android : un seul bouton quand Chrome le permet, sinon les étapes. */
function AndroidGuide({ userAgent, onInstalled, onLater }: { userAgent: string; onInstalled: () => void; onLater: () => void }) {
  const canPrompt = useSyncExternalStore(subscribeInstallPrompt, canPromptInstall);
  const [installing, setInstalling] = useState(false);
  const inApp = needsOtherBrowser(userAgent);
  const skip = <button type="button" className={SECONDARY} onClick={onInstalled}>Activer sans installer</button>;

  if (!inApp && (canPrompt || installing)) {
    const install = async () => {
      setInstalling(true);
      try {
        if (await promptInstall()) onInstalled();
      } finally {
        setInstalling(false);
      }
    };
    return (
      <Screen
        title="Installe Agon" kicker="Mets Agon sur ton écran d'accueil" onLater={onLater}
        footer={<><button type="button" className={PRIMARY} onClick={() => void install()} disabled={installing}>Installer Agon</button>{skip}</>}
      >
        <InstallArt name="android-confirm" />
        <p className="m-0 text-center text-[16px] leading-normal text-agon-tx">Touche le bouton, puis « Installer ». L'icône Agon arrive sur ton écran d'accueil, et on active les notifications juste après.</p>
      </Screen>
    );
  }
  return (
    <Guide
      key="android" steps={androidInstallSteps(userAgent)} inApp={inApp} lastLabel="C'est fait, activer"
      onLast={onInstalled} onLater={onLater} extra={inApp ? undefined : skip}
    />
  );
}
