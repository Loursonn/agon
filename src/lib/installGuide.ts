import { iosVersion, phoneBrowser } from "./push";

/**
 * Étapes « Ajouter Agon à l'écran d'accueil », adaptées au téléphone et au
 * navigateur. Libellés iPhone : ceux du guide d'Apple en français
 * (support.apple.com/fr-fr/guide/iphone/iphea86e5236/ios).
 */
export type InstallArtName =
  | "safari-menu" | "safari-share" | "browser-share" | "share-sheet" | "add-confirm" | "home-screen"
  | "in-app" | "android-menu" | "android-confirm";

export interface InstallStep {
  art: InstallArtName;
  title: string;
  text: string;
  /** Si l'écran ne ressemble pas à l'image. */
  hint?: string;
}

const HOME: InstallStep = {
  art: "home-screen",
  title: "Ouvre Agon depuis l'icône",
  text: "Ferme cette page et touche l'icône Agon sur ton écran d'accueil. Reconnecte-toi une seule fois : on activera les notifications juste après.",
};

const IN_APP = (browser: string): InstallStep => ({
  art: "in-app",
  title: `Ouvre d'abord Agon dans ${browser}`,
  text: `Tu es dans la fenêtre d'une autre app, qui ne permet pas l'installation. Touche le menu en haut à droite, puis « Ouvrir dans le navigateur ».`,
  hint: `Pas de menu ? Copie le lien ci-dessous et colle-le dans ${browser}.`,
});

/** Vrai si la seule chose à faire est de changer de navigateur. */
export const needsOtherBrowser = (ua: string): boolean => phoneBrowser(ua) === "in-app";

export function iosInstallSteps(ua: string, ipad = /iPad|Macintosh/i.test(ua)): InstallStep[] {
  const browser = phoneBrowser(ua);
  if (browser === "in-app") return [IN_APP("Safari")];

  const share: InstallStep = browser === "other"
    ? {
      art: "browser-share", title: "Touche Partager",
      text: "C'est le carré avec une flèche vers le haut, à côté de l'adresse.",
      hint: "Tu ne le trouves pas ? Ouvre Agon dans Safari, le navigateur de l'iPhone.",
    }
    : (iosVersion(ua)?.major ?? 0) >= 26 && !ipad
      ? {
        art: "safari-menu", title: "Touche ••• puis Partager",
        text: "Les trois points sont en bas à droite de Safari. Dans le menu, choisis « Partager ».",
        hint: "Tu vois déjà le carré avec une flèche ? Touche-le directement.",
      }
      : {
        art: ipad ? "browser-share" : "safari-share", title: "Touche Partager",
        text: `C'est le carré avec une flèche vers le haut, ${ipad ? "en haut à droite" : "en bas au milieu"} de Safari.`,
        hint: ipad ? undefined : "La barre a disparu ? Remonte un peu la page pour la revoir.",
      };

  return [
    share,
    {
      art: "share-sheet", title: "Choisis « Sur l'écran d'accueil »",
      text: "Fais défiler la liste vers le bas jusqu'à cette ligne, puis touche-la.",
      hint: "Elle n'y est pas ? Tout en bas, touche « Modifier les actions » et ajoute-la.",
    },
    {
      art: "add-confirm", title: "Touche « Ajouter »",
      text: "Laisse « Ouvrir comme app web » activé si tu le vois, puis touche « Ajouter » en haut à droite.",
    },
    HOME,
  ];
}

export function androidInstallSteps(ua: string): InstallStep[] {
  if (phoneBrowser(ua) === "in-app") return [IN_APP("Chrome")];
  return [
    {
      art: "android-menu", title: "Ouvre le menu ⋮",
      text: "Touche les trois points en haut à droite, puis « Ajouter à l'écran d'accueil ».",
      hint: "Selon ton téléphone, la ligne s'appelle « Installer l'application ».",
    },
    {
      art: "android-confirm", title: "Touche « Installer »",
      text: "L'icône Agon arrive sur ton écran d'accueil. Reviens ensuite ici pour activer les notifications.",
    },
  ];
}
