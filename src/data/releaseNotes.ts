import { IMPORT_PROMPT, IMPORT_PROMPT_FILENAME } from "./importPrompt";
import { COACH_API_PROMPT, COACH_API_PROMPT_FILENAME } from "./coachApiPrompt";

/**
 * Nouveautés de l'app, affichées aux coachs (accueil + page Nouveautés).
 * Entrée la plus récente EN TÊTE. `id` unique et stable (sert d'accusé de
 * lecture en base : app_update_reads.update_id) — ne jamais le modifier.
 * Rédaction : pour un coach, l'utilité concrète avant tout, pas de jargon.
 */

export interface ReleaseNoteSection {
  title: string;
  /** Une phrase par point : ce que ça permet, où le trouver */
  points: string[];
}

/** Texte prêt à l'emploi joint à une nouveauté (copier / télécharger). */
export interface ReleaseNoteResource {
  label: string;
  description?: string;
  text: string;
  /** Nom du fichier proposé au téléchargement (.md) */
  filename?: string;
}

/** feature = nouvelle fonctionnalité, fix = correction de bug */
export type ReleaseNoteKind = "feature" | "fix";

export interface ReleaseNote {
  id: string;
  date: string; // yyyy-MM-dd
  kind: ReleaseNoteKind;
  title: string;
  summary: string;
  sections: ReleaseNoteSection[];
  resources?: ReleaseNoteResource[];
}

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    id: "2026-12-31-appliquer-claude",
    date: "2026-12-31",
    kind: "fix",
    title: "« Appliquer » une proposition de Claude fonctionne de nouveau",
    summary: "Le bouton du panneau Claude, dans la fiche de l'athlète, répondait par une erreur. « Annuler » aussi.",
    sections: [{ title: "Rien à refaire", points: ["Tes propositions en attente sont toujours là : tu peux les appliquer."] }],
  },
  {
    id: "2026-12-31-assistant-rendez-vous",
    date: "2026-12-31",
    kind: "feature",
    title: "Claude peut préparer tes rendez-vous",
    summary: "Ton assistant lit tes prochains rendez-vous et en propose un. Rien ne part sans ton accord, et tout s'annule.",
    sections: [
      {
        title: "Ce que tu peux lui demander",
        points: [
          "« Quels sont mes prochains rendez-vous ? » : date, réponse de l'athlète et lien de l'appel.",
          "« Propose un point à Léa mardi à 18 h » : la proposition t'attend dans la fiche de l'athlète, badge « Claude ». Agon te prévient si l'heure est déjà prise.",
          "Une fois appliquée, ton athlète la reçoit et répond comme d'habitude.",
        ],
      },
      {
        title: "Ce qu'il ne voit pas",
        points: [
          "Ton agenda Google et le mot laissé par ton athlète ne lui sont jamais transmis.",
          "Il ne lit les rendez-vous d'un athlète qu'après son accord sur le nouveau texte.",
        ],
      },
      {
        title: "Pour en profiter",
        points: ["Redonne à Claude le mode d'emploi à jour, à télécharger dans les Nouveautés."],
      },
    ],
  },
  {
    id: "2026-12-31-point-hebdo",
    date: "2026-12-31",
    kind: "feature",
    title: "Le point hebdo se propose tout seul",
    summary: "Règle une fois le jour et l'heure de chaque athlète : Agon envoie la proposition chaque semaine, ton athlète répond.",
    sections: [
      {
        title: "Chaque athlète à son rythme",
        points: [
          "« Point hebdo », en haut de la fiche d'un athlète : jour, heure, durée, chaque semaine ou plus espacé, et combien de jours avant la proposition part.",
          "Tous tes points hebdo se retrouvent dans Paramètres › Rendez-vous.",
          "Sans réponse, le rendez-vous reste en attente : jamais accepté à la place de ton athlète.",
          "S'il déplace une semaine, la suivante revient à l'heure habituelle. Cette heure n'est jamais proposée à un autre.",
        ],
      },
      {
        title: "Mettre en pause",
        points: ["Vacances, blessure : mets le point en pause, avec ou sans date de reprise. Un rendez-vous déjà confirmé reste."],
      },
    ],
  },
  {
    id: "2026-12-31-google-agenda",
    date: "2026-12-31",
    kind: "feature",
    title: "Relie ton Google Agenda à Agon",
    summary: "Tes rendez-vous s'écrivent dans ton agenda, et ce que tu y as déjà bloque l'heure pour tes athlètes. Facultatif : sans Google, rien ne change.",
    sections: [
      {
        title: "Connecter ton agenda",
        points: [
          "Dans Paramètres › Rendez-vous, touche « Connecter Google Agenda », puis choisis l'agenda à utiliser. Tu peux le déconnecter quand tu veux.",
          "Tes athlètes ne voient que tes heures libres, jamais ce qu'il y a dans ton agenda.",
        ],
      },
      {
        title: "Dans les deux sens",
        points: [
          "Un rendez-vous proposé apparaît en attente dans ton agenda, passe en vert quand ton athlète confirme, et bouge s'il choisit une autre heure.",
          "Tu déplaces ou supprimes l'événement dans Google ? Agon suit et prévient ton athlète.",
          "Choisis « Google Meet » comme type d'appel : le lien se crée tout seul.",
        ],
      },
      {
        title: "Tes rendez-vous déjà notés",
        points: [
          "« Relier mes rendez-vous existants » affiche ce que tu avais dans ton agenda : dis à quel athlète appartient chacun, sans doublon.",
        ],
      },
      {
        title: "Si Google ne répond pas",
        points: [
          "Les réponses sont quand même enregistrées. Ton accueil affiche « Agenda pas à jour » et Agon réessaie tout seul.",
        ],
      },
    ],
  },
  {
    id: "2026-12-31-rendez-vous-agon",
    date: "2026-12-31",
    kind: "feature",
    title: "Tes rendez-vous avec tes athlètes, dans Agon",
    summary: "Propose un appel depuis le planning : ton athlète répond en un geste, ou choisit un autre créneau libre. Tu vois le prochain rendez-vous à côté de son prénom.",
    sections: [
      {
        title: "Proposer un rendez-vous",
        points: [
          "Dans le planning, touche « + » sur un jour, puis « Rendez-vous » : date, heure, durée, lien de visio ou téléphone. Tu peux le répéter chaque semaine.",
          "Agon te prévient si tu as déjà quelqu'un à cette heure-là.",
          "Le rendez-vous s'affiche dans la semaine de ton athlète et dans la tienne : En attente, Confirmé ou À recaler.",
        ],
      },
      {
        title: "Chez ton athlète",
        points: [
          "À l'ouverture d'Agon, ta proposition s'affiche. La réponse tient en un geste : « Je serai là » ou « Je ne peux pas ».",
          "Pas disponible ? Ton athlète choisit une autre heure parmi tes créneaux libres : c'est confirmé tout de suite. Sinon, tu reçois un mot et tu proposes une autre date.",
          "Vous recevez tous les deux une notification à chaque réponse ou changement, et ton athlète un rappel dans l'heure qui précède l'appel.",
        ],
      },
      {
        title: "Tes disponibilités",
        points: [
          "Dans Paramètres › Rendez-vous, indique tes heures libres, ta durée habituelle et ton lien de visio, puis ouvre tes créneaux.",
          "Tes athlètes peuvent alors réserver seuls, avec le « + » d'un jour de leur semaine. Tant que tes créneaux sont fermés, ton lien Calendly continue de marcher.",
          "Sans agenda relié, Agon ne connaît que les rendez-vous pris ici : n'ouvre que des heures vraiment libres.",
        ],
      },
      {
        title: "Sur ton accueil",
        points: [
          "Sous le prénom de chaque athlète : le prochain rendez-vous, son état, « Copier le lien » et « Rejoindre ». S'il n'y en a pas, « Proposer » ouvre la fenêtre.",
        ],
      },
    ],
  },
  {
    id: "2026-12-30-notifications-clic-precis",
    date: "2026-12-30",
    kind: "feature",
    title: "Une notification ouvre directement ce dont elle parle",
    summary: "Tu touches la notification, tu arrives sur la blessure, le mot ou le bilan concerné. Plus besoin de chercher.",
    sections: [
      {
        title: "Pour toi",
        points: [
          "« A signalé quelque chose d'important » ouvre la blessure concernée, mise en évidence dans Santé.",
          "« A commenté sa séance » ouvre le mot de ton athlète, sur la séance et sur chaque exercice. Il se lit aussi sur téléphone.",
          "« A envoyé sa weekly review » ouvre son bilan, à la bonne semaine.",
          "Si la notification parle de plusieurs choses à la fois, elle ouvre ton accueil.",
        ],
      },
      {
        title: "Pour tes athlètes",
        points: [
          "Ton commentaire sur un exercice s'affiche maintenant en haut de leur séance, et la notification l'ouvre directement.",
          "Un commentaire sur une fiche ouvre la fiche. Ton retour de la semaine s'ouvre sur leur accueil.",
        ],
      },
    ],
  },
  {
    id: "2026-12-30-blessures-sante-telephone",
    date: "2026-12-30",
    kind: "fix",
    title: "Les blessures s'affichent dans Santé sur téléphone",
    summary: "La notification « a signalé quelque chose d'important » ouvrait Santé, où la blessure n'apparaissait pas. Elle y est maintenant.",
    sections: [
      {
        title: "Ce que ça change",
        points: [
          "Dans Suivi, puis Santé, une blessure en cours s'affiche tout en haut : zone, douleur, impact sur l'entraînement et étape de résolution.",
          "Dessous, tu lis les dernières douleurs notées en fin de séance, avec le mot de ton athlète.",
          "Le même détail s'affiche dans le bilan de la semaine.",
        ],
      },
    ],
  },
  {
    id: "2026-12-30-montre-chrono-par-cote",
    date: "2026-12-30",
    kind: "fix",
    title: "Garmin : un chrono par côté pour les exercices unilatéraux",
    summary: "Pour un maintien « par côté », la montre ne lançait qu'un seul chrono : ton athlète n'avait le temps de faire qu'un côté. Elle en lance maintenant deux.",
    sections: [
      {
        title: "Ce que ça change",
        points: [
          "30 s par côté : la montre lance 30 s à gauche, puis 30 s à droite, puis le repos.",
          "Agon le reconnaît si tu écris « Par côté » ou « Par jambe » dans la consigne, ou si l'exercice est coché « Unilatéral » dans ta banque.",
          "Les exercices en répétitions ne changent pas : ton athlète fait ses deux côtés à son rythme.",
          "Si tu programmes déjà un exercice par côté, écris « gauche » ou « droite » dans son nom : il n'est pas doublé.",
        ],
      },
    ],
  },
  {
    id: "2026-12-30-rendez-vous-coach-semaine",
    date: "2026-12-30",
    kind: "feature",
    title: "Tes athlètes réservent leur appel depuis leur semaine",
    summary: "Le « + » d'un jour propose maintenant « Rendez-vous avec le coach » : ton calendrier s'ouvre directement à ce jour.",
    sections: [
      {
        title: "Chez ton athlète",
        points: [
          "Dans sa semaine, il touche « + » sur un jour à venir, puis « Rendez-vous avec le coach ». Il choisit son créneau sans quitter Agon.",
          "Sur l'accueil, le même bouton est dans le détail d'un jour. « Réserver mon point hebdo » reste dans son profil.",
          "Le rendez-vous arrive dans vos mails et vos agendas. Il ne s'affiche pas encore dans la semaine Agon.",
        ],
      },
      {
        title: "De ton côté",
        points: [
          "Le bouton apparaît seulement si tu as collé ton lien Calendly dans Réglages. Un lien Meet seul ne suffit pas : il ne permet pas de choisir un créneau.",
        ],
      },
    ],
  },
  {
    id: "2026-12-29-erreur-apres-mise-a-jour",
    date: "2026-12-29",
    kind: "fix",
    title: "Plus d'écran « Erreur au chargement » après une mise à jour",
    summary: "Quand Agon était resté ouvert pendant une mise à jour, une page pouvait refuser de s'ouvrir. L'app se recharge maintenant toute seule.",
    sections: [
      {
        title: "Ce que ça change",
        points: [
          "Agon se recharge une fois tout seul et ouvre la page demandée.",
          "Si ça ne suffit pas (connexion coupée, par exemple), un bouton « Recharger » s'affiche.",
        ],
      },
    ],
  },
  {
    id: "2026-12-29-bilan-4-semaines",
    date: "2026-12-29",
    kind: "feature",
    title: "Le bilan des 4 semaines, à partager à ton athlète",
    summary: "Agon calcule le bilan de la période. Tu ajoutes ton mot, tu le partages ou tu en fais un PDF.",
    sections: [
      {
        title: "Dans Suivi › Bilan 4 semaines",
        points: [
          "À retenir, assiduité, course, séries, wellness, puis le tableau semaine par semaine, les records et les tests.",
          "Les 4 semaines se comptent depuis le début du coaching. Les flèches changent de période, et tu peux choisir tes dates (90 jours au plus).",
          "« Pour toi seulement » : les raisons d'annulation et ce que l'athlète n'a pas rempli. Rien de ça ne part chez lui, ni dans le PDF.",
        ],
      },
      {
        title: "Chez ton athlète",
        points: [
          "Le bilan apparaît sur son accueil, avec ton mot. Il le retrouve ensuite dans son profil.",
          "Les chiffres sont figés le jour du partage. Tu vois s'il l'a lu, et tu peux partager à nouveau ou retirer le partage.",
        ],
      },
    ],
  },
  {
    id: "2026-12-29-six-zones",
    date: "2026-12-29",
    kind: "feature",
    title: "Les zones donnent la fréquence cardiaque et l'allure",
    summary: "Un nouveau modèle à 6 zones coupe le seuil en deux. Chaque zone affiche ses battements et son allure, chez toi et chez ton athlète.",
    sections: [
      {
        title: "Dans Profil › Performance",
        points: [
          "Le 6 zones : endurance fondamentale, endurance active, tempo, sous le SV2 (Z4a), SV2 (Z4b), VO₂max, et le sprint en allure seulement.",
          "Le 5 zones affiche aussi ses allures. Le 3 zones (SV1 et SV2) ne change pas.",
          "Les allures viennent de la vitesse critique. « ≈ » : elle est estimée depuis la VMA.",
          "Tes athlètes en 7 zones y restent. Le bouton « Passer en 6 zones » montre l'avant et l'après, puis s'applique à partir du jour que tu choisis.",
        ],
      },
      {
        title: "Dans les séances",
        points: [
          "Quand tu programmes « Zone 2 », tu vois les battements et l'allure de ton athlète, et lui aussi.",
          "En 6 zones, « Zone 4 » couvre Z4a et Z4b.",
        ],
      },
    ],
  },
  {
    id: "2026-12-29-semaine-type-materiel",
    date: "2026-12-29",
    kind: "feature",
    title: "Tes athlètes te disent quand ils sont dispos, et avec quel matériel",
    summary: "Chaque athlète règle sa semaine type et son matériel dans son profil. Tu les vois dans son planning au moment de programmer.",
    sections: [
      {
        title: "Côté athlète, dans Profil",
        points: [
          "« Ma semaine type » : pour chaque jour, dispo ou indisponible chaque semaine, plutôt le matin, le midi ou le soir, et combien de temps au maximum.",
          "« Mon matériel » : oui ou non pour chaque équipement (SkiErg, sled, rameur, piste…), avec un champ libre.",
          "Les vacances et les rendez-vous restent des événements avec une date.",
        ],
      },
      {
        title: "Côté coach, dans le Planning",
        points: [
          "En vue Semaine, chaque jour affiche « Dispo 1 h 30 · matin » ou « Indispo chaque semaine ». En vue Mois, les jours indisponibles sont hachurés.",
          "Le bouton « Dispos et matériel » montre tout au même endroit, ce qui manque en premier. Tu peux le remplir à la place de l'athlète.",
          "Tu peux quand même poser une séance un jour indisponible : Agon te prévient.",
          "Une indisponibilité chaque semaine n'excuse pas une séance manquée dans l'assiduité. Un événement daté, si.",
        ],
      },
    ],
  },
  {
    id: "2026-12-29-cycle-coup-d-oeil",
    date: "2026-12-29",
    kind: "feature",
    title: "Tout le cycle en un coup d'œil, et des séances plus faciles à lire",
    summary: "La Frise s'ouvre sur ta préparation semaine par semaine. Dans la semaine, tu ajoutes une séance d'un clic et tu lis la muscu bloc par bloc.",
    sections: [
      {
        title: "Planning, vue Frise",
        points: [
          "Une colonne par semaine et une accolade par bloc : mise en route, charge, décharge, tests et courses se repèrent à la couleur.",
          "En dessous : les séances importantes, la part d'intensité et le volume prévus de chaque semaine.",
          "Clique sur une semaine pour voir ses séances.",
          "Clique sur le nom d'un bloc pour le décaler d'une semaine : les blocs suivants suivent. Les séances déjà posées restent à leur date.",
        ],
      },
      {
        title: "Planning, vue Semaine",
        points: [
          "Un « + » en bas de chaque jour ajoute une séance à cette date.",
          "Le détail d'une séance de muscu est présenté par blocs A, B, C.",
        ],
      },
    ],
  },
  {
    id: "2026-12-28-api-notes-blocs",
    date: "2026-12-28",
    kind: "feature",
    title: "Ton assistant lit les chronos que tes athlètes tapent après une séance",
    summary: "Les notes saisies bloc par bloc sur une séance d'énergie arrivent à ton assistant Claude. Il peut faire le retour sur les vrais chronos.",
    sections: [
      {
        title: "Ce que ça change",
        points: [
          "Demande à ton assistant le retour d'une séance : il voit la note de chaque bloc, avec la distance ou la durée prévue.",
          "Chaque athlète doit d'abord accepter le nouveau texte, qu'Agon lui propose à l'ouverture. Sans son accord, rien ne change.",
          "Les mesures Garmin et COROS ne lui sont toujours pas transmises, ni le commentaire de séance.",
          "Remplace le mode d'emploi donné à ton assistant par celui joint ici.",
        ],
      },
    ],
    resources: [
      {
        label: "Mode d'emploi pour Claude",
        description: "À donner à ton assistant à la place de l'ancien.",
        text: COACH_API_PROMPT,
        filename: COACH_API_PROMPT_FILENAME,
      },
    ],
  },
  {
    id: "2026-12-24-notifications-coach",
    date: "2026-12-24",
    kind: "feature",
    title: "Agon te prévient quand il se passe quelque chose chez tes athlètes",
    summary: "Tu reçois maintenant des notifications sur ton téléphone ou ton ordinateur. Tes athlètes sont guidés en images pour activer les leurs.",
    sections: [
      {
        title: "Ce que tu reçois",
        points: [
          "Un athlète signale une douleur ou une blessure : tu es prévenu dans le quart d'heure. Le message dit seulement « quelque chose d'important », le détail se lit dans l'app.",
          "Un mot laissé sur une séance ou une weekly review envoyée : regroupés, un message par heure au plus.",
          "À 8 h : un seul message avec les athlètes qui n'ont pas validé leur séance d'hier.",
          "Un athlète vient d'activer ses notifications.",
          "Rien entre 21 h et 7 h. Tu choisis ce que tu reçois dans Paramètres, partie Notifications.",
        ],
      },
      {
        title: "Chez tes athlètes",
        points: [
          "À l'ouverture d'Agon, une fenêtre leur propose d'activer les notifications. Elle revient à chaque ouverture tant que ce n'est pas fait.",
          "Si Agon n'est pas sur leur écran d'accueil, des images leur montrent où toucher, étape par étape.",
          "Sur iPhone, ils devront se reconnecter une fois en ouvrant Agon depuis la nouvelle icône : garde ça en tête si on te pose la question.",
        ],
      },
    ],
  },
  {
    id: "2026-12-24-programme-erreur-chargement",
    date: "2026-12-24",
    kind: "fix",
    title: "La page Programme s'ouvre de nouveau chez tous les athlètes",
    summary: "Après la mise à jour du 22 décembre, certains athlètes voyaient « Erreur au chargement » en ouvrant Programme. C'est corrigé.",
    sections: [
      {
        title: "Ce que ça change",
        points: [
          "L'athlète n'a rien à faire : la page s'ouvre dès que son app est à jour.",
          "Aucune séance ni aucune saisie n'a été perdue.",
        ],
      },
    ],
  },
  {
    id: "2026-12-23-api-raisons-annulation",
    date: "2026-12-23",
    kind: "feature",
    title: "Ton assistant Claude sait pourquoi une séance est annulée",
    summary: "Temps, fatigue, douleur, imprévu… : la raison choisie par l'athlète entre dans le bilan et dans l'analyse de la semaine, s'il est d'accord.",
    sections: [
      {
        title: "Ce que ça change",
        points: [
          "Séance par séance, et en nombre pour chaque raison dans le bilan des 4 semaines.",
          "Seulement la raison choisie dans la liste : aucune phrase écrite par l'athlète ne part.",
        ],
      },
      {
        title: "L'accord de tes athlètes",
        points: [
          "Un écran leur pose la question à la prochaine ouverture d'Agon. Ceux qui ont déjà refusé l'IA ne sont pas redérangés.",
          "Tant qu'un athlète n'a pas répondu, ton assistant lit la même chose qu'avant, sans les raisons.",
          "S'il refuse, ton assistant ne lit plus aucune de ses données. Il peut changer d'avis dans son profil, rubrique Confidentialité.",
        ],
      },
      {
        title: "Pour l'utiliser",
        points: ["Redonne à Claude le mode d'emploi ci-dessous : il saura lire ces raisons."],
      },
    ],
    resources: [
      {
        label: "Mode d'emploi pour Claude",
        description: "À donner à Claude Code sur ton ordinateur, avec ta clé (Paramètres → Assistant IA).",
        text: COACH_API_PROMPT,
        filename: COACH_API_PROMPT_FILENAME,
      },
    ],
  },
  {
    id: "2026-12-23-api-bilan-4-semaines",
    date: "2026-12-23",
    kind: "feature",
    title: "Ton assistant Claude prépare le bilan des 4 semaines",
    summary: "Avant ton appel de la 4e semaine, demande-lui le bilan : séances faites, prévu et réalisé, bien-être et progrès, semaine par semaine.",
    sections: [
      {
        title: "Ce qu'il peut te dire",
        points: [
          "Séances faites sur séances dues, au total, par type et de la semaine 1 à la semaine 4 depuis le début du coaching.",
          "Durée, kilomètres, séries, charges et RIR prévus, en face de ce que l'athlète a vraiment fait.",
          "Records, tests, bien-être, et une proposition de points forts et de leviers à travailler.",
          "Ce qui manque pour conclure, par exemple une durée jamais confirmée.",
        ],
      },
      {
        title: "Ce qu'il ne voit pas",
        points: [
          "Les données de montre et la nutrition restent dans Agon.",
          "Une séance vue seulement par la montre lui apparaît « sans réponse ».",
        ],
      },
      {
        title: "Pour l'utiliser",
        points: ["Redonne-lui le mode d'emploi ci-dessous, puis dis-lui : « prépare le bilan des 4 semaines de » suivi du prénom."],
      },
    ],
    resources: [
      {
        label: "Mode d'emploi pour Claude",
        description: "À donner à Claude Code sur ton ordinateur, avec ta clé (Paramètres → Assistant IA).",
        text: COACH_API_PROMPT,
        filename: COACH_API_PROMPT_FILENAME,
      },
    ],
  },
  {
    id: "2026-12-23-programme-lisible-ordinateur",
    date: "2026-12-23",
    kind: "fix",
    title: "Programme de l'athlète : les séances sont de nouveau lisibles",
    summary: "Sur ordinateur, dans « Vue athlète » comme chez l'athlète, les noms des séances étaient coupés (« H… ») et les boutons se chevauchaient.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Le nom de chaque séance s'affiche en entier, avec ses boutons en dessous.",
          "Sur un petit écran d'ordinateur, la semaine passe en liste, comme sur téléphone.",
          "Si les séances n'arrivent pas (réseau, serveur), l'athlète voit un message et un bouton « Réessayer ». Avant, l'app affichait « Repos » ou « Aucune séance ».",
          "Le rappel « Séance non terminée » prend moins de place sur téléphone et ne cache plus le bas de la page.",
        ],
      },
    ],
  },
  {
    id: "2026-12-23-series-par-muscle-faites",
    date: "2026-12-23",
    kind: "fix",
    title: "Séries par muscle : seules les séries cochées comptent",
    summary: "Dans Suivi, onglet Performance, une séance terminée comptait toutes ses séries comme faites, même si l'athlète n'en avait fait qu'une.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "« Fait » compte maintenant les séries que l'athlète a cochées, pas celles que tu avais prévues.",
          "Une séance terminée sans aucune série cochée compte 0 série faite.",
          "Les exercices de la banque ajoutés par l'athlète comptent aussi : « fait » peut donc dépasser « prévu ».",
          "Les semaines passées sont recalculées : certains chiffres vont baisser.",
        ],
      },
    ],
  },
  {
    id: "2026-12-23-saisies-completes",
    date: "2026-12-23",
    kind: "feature",
    title: "Des retours de séance plus complets",
    summary: "Tu écris ce qui valide la séance, l'athlète répond oui ou non. Et tu sais si une durée ou une distance est vraiment la sienne.",
    sections: [
      {
        title: "« Séance validée si… »",
        points: [
          "Nouveau champ dans l'éditeur de séance (muscu, énergie, spécifique), sur ordinateur et sur téléphone.",
          "L'athlète voit ta phrase à la fin et répond oui ou non. Tu lis sa réponse dans les Retours.",
          "Tu l'écrivais déjà dans la consigne (« Séance validée si : ») ? Agon la reprend, rien à refaire.",
        ],
      },
      {
        title: "Durée et distance",
        points: [
          "Muscu : la durée de la séance est proposée à la fin, l'athlète la corrige si besoin.",
          "Endurance : la durée, la distance et le sport prévus sont proposés. Tant que l'athlète n'y touche pas, tu vois « prévu, non confirmé ».",
          "Les blocs ne sont plus cochés d'avance : une coche veut dire que l'athlète l'a fait.",
        ],
      },
      {
        title: "Séances sans réponse",
        points: [
          "Dans son bilan de la semaine, l'athlète répond pour chaque séance oubliée : faite, pas faite (avec la raison) ou déplacée.",
        ],
      },
      {
        title: "Le prévu du jour est gardé",
        points: [
          "Tu modifies le programme après une séance ? Le retour montre toujours ce qui était prévu ce jour-là, avec la mention « programme modifié depuis ».",
        ],
      },
    ],
  },
  {
    id: "2026-12-23-specifique-depuis-programme",
    date: "2026-12-23",
    kind: "fix",
    title: "Séance spécifique ouverte depuis le Programme",
    summary: "Ouverte depuis l'onglet Programme, une séance spécifique n'enregistrait presque rien.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "L'athlète a maintenant le même écran que depuis l'accueil : ses blocs, la durée, la distance, le RPE et son commentaire.",
          "Avant, les blocs pouvaient ne pas s'afficher et ces informations n'arrivaient pas jusqu'à toi.",
        ],
      },
    ],
  },
  {
    id: "2026-12-23-vmax-basse-date-reference",
    date: "2026-12-23",
    kind: "fix",
    title: "Profil sportif : Vmax trop basse et date des références",
    summary: "Deux petites corrections dans le profil sportif de tes athlètes.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Si la Vmax enregistrée est plus basse que la vitesse critique, Agon le dit clairement et t'explique comment la corriger. Avant, il écrivait qu'elle manquait.",
          "Une référence ou une allure fixée juste après minuit porte la bonne date, et plus celle de la veille.",
        ],
      },
    ],
  },
  {
    id: "2026-12-23-sept-allures-telephone",
    date: "2026-12-23",
    kind: "fix",
    title: "Les 7 allures se lisent sur téléphone",
    summary: "Dans le profil sportif, la carte « Les 7 allures » était écrasée sur un écran de téléphone.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Sur téléphone, le nom de l'allure et sa règle sont en haut, l'allure et les km/h juste en dessous.",
          "Le crayon pour fixer une allure à la main fonctionne aussi sur petit écran.",
          "Sur ordinateur, rien ne change.",
        ],
      },
    ],
  },
  {
    id: "2026-12-22-test-vc-efforts-libres",
    date: "2026-12-22",
    kind: "feature",
    title: "Test de vitesse critique : tes propres efforts, et un écran plus simple",
    summary: "Tu choisis librement 3 à 6 efforts, en minutes ou en mètres, mélangés si tu veux : par exemple 1 200 m, 6 min et 12 min. Les résultats vont à l'essentiel.",
    sections: [
      {
        title: "Programmer le test",
        points: [
          "« Programmer un test VC » : écris la valeur de chaque effort et choisis minutes ou mètres. « 7:30 » marche aussi.",
          "Plus besoin de créer le test dans ta banque avant : une valeur nouvelle y est ajoutée toute seule, prête à resservir.",
          "Agon te prévient si tes efforts sont trop proches : le plus long doit durer au moins 30 % de plus que le plus court.",
        ],
      },
      {
        title: "Lire les résultats",
        points: [
          "Le profil sportif garde la VC, D′, le facteur d'endurance, le seuil 1, la lecture et le conseil, le type de coureur et la Vmax estimée.",
          "La courbe, le tableau des allures par % de VC, les domaines d'intensité et la barre aérobie / anaérobie ne s'affichent plus. Les allures restent dans les séances.",
        ],
      },
    ],
  },
  {
    id: "2026-12-22-assiduite-unique",
    date: "2026-12-22",
    kind: "feature",
    title: "Assiduité : les mêmes chiffres partout",
    summary: "Chaque séance a maintenant un seul état, compté de la même façon dans l'app de l'athlète, la tienne, le bilan de la semaine et ton assistant.",
    sections: [
      {
        title: "Comment c'est compté",
        points: [
          "Toujours « faites sur dues », par exemple 18 sur 21. Une séance du jour n'est due que le lendemain, ou dès qu'elle est faite.",
          "Sous 80 % des séries prévues : « Faite en partie ». Commencée mais jamais validée : « À confirmer ».",
          "Une séance que tu retires n'est pas due. Une séance déplacée compte une seule fois, à sa nouvelle date.",
          "Une séance annulée par l'athlète reste due, sauf douleur, maladie, blessure ou indisponibilité ce jour-là.",
          "Les anciennes séances sont reclassées avec la même règle : ton pourcentage peut bouger.",
        ],
      },
      {
        title: "Nouveau",
        points: [
          "Dans le profil de l'athlète, « Début du coaching » : rien n'est compté avant cette date. Tu peux la changer.",
          "Quand l'athlète passe une séance en repos, il dit pourquoi en un tap, et tu le vois.",
          "Une note d'effort (RPE) sur une séance passée la valide, avec « Annuler » juste après.",
        ],
      },
    ],
  },
  {
    id: "2026-12-22-assiduite-corrections",
    date: "2026-12-22",
    kind: "fix",
    title: "Bien-être sur 100 et séances commencées protégées",
    summary: "Deux corrections repérées en route.",
    sections: [
      {
        title: "Corrigé",
        points: [
          "Retours par cycle : le bien-être moyen s'affichait « sur 5 » alors qu'il est sur 100.",
          "Une séance dont l'athlète avait déjà saisi des séries pouvait encore être déplacée. Elle ne peut plus.",
        ],
      },
    ],
  },
  {
    id: "2026-12-22-apercu-exercice-athlete",
    date: "2026-12-22",
    kind: "feature",
    title: "Tes athlètes découvrent chaque exercice avant de démarrer",
    summary: "Dans l'aperçu d'une séance de muscu, un appui sur un exercice ouvre sa vidéo, sa prescription et ton commentaire. Plus besoin de lancer la séance pour les voir.",
    sections: [
      {
        title: "Ce que voit l'athlète",
        points: [
          "Un ▶ signale les exercices qui ont une vidéo. Si tu as mis une vidéo propre à la séance, c'est elle qui s'affiche.",
          "La fiche montre les séries, la charge, le RIR, le tempo et ton commentaire en entier. « Précédent » et « Suivant » font défiler toute la séance.",
          "La consigne de chaque bloc s'affiche maintenant sous son titre, dès l'aperçu.",
          "Regarder un exercice ne démarre pas la séance et ne lance pas le chrono.",
        ],
      },
    ],
  },
  {
    id: "2026-12-22-assistant-sans-montre",
    date: "2026-12-22",
    kind: "fix",
    title: "Assistant IA : plus aucune valeur venue d'une montre",
    summary: "Trois valeurs calculées ou recopiées depuis la montre pouvaient encore arriver à ton assistant. C'est corrigé. Rien ne change dans tes écrans.",
    sections: [
      {
        title: "Ce que ton assistant ne reçoit plus",
        points: [
          "Le feu (vert, orange, rouge) du bilan hebdo de l'athlète. Tu le vois toujours dans Agon.",
          "Les heures de sommeil relevées par la montre. Celles que l'athlète saisit lui-même arrivent toujours, comme sa note de sommeil de 1 à 5.",
          "Une vitesse critique calculée avec un effort trouvé dans une sortie. Ton assistant part alors de la VMA.",
        ],
      },
      {
        title: "À savoir",
        points: [
          "Pour les nuits déjà enregistrées, Agon ne sait pas si elles viennent de la montre. Si l'athlète a une montre reliée, ton assistant ne les voit pas.",
        ],
      },
    ],
  },
  {
    id: "2026-12-22-programmer-test-vc",
    date: "2026-12-22",
    kind: "feature",
    title: "Programmer un test de vitesse critique, et un profil plus complet",
    summary: "Trois efforts et trois dates proposés en un clic, au temps ou à la distance. Le profil montre en plus la courbe de l'athlète, son type de coureur et le travail à privilégier.",
    sections: [
      {
        title: "Programmer les tests",
        points: [
          "Dans le profil sportif de l'athlète, « Programmer un test VC » propose trois efforts et trois dates avec un jour de repos entre chaque. Tu changes ce que tu veux avant de valider.",
          "Au choix : au temps (3, 6 et 12 min) ou à la distance (1 000, 2 000 et 3 000 m).",
          "« Semaine de tests endurance » fait la même chose avec un sprint 100 m en plus, et tu peux y ajouter les autres tests d'endurance de ta banque.",
          "Les deux boutons sont aussi dans le planning, quand vous ajoutez un test, sur ordinateur et sur téléphone.",
          "Dans ta banque, un test de vitesse critique peut maintenant se faire sur une distance fixe : l'athlète note son temps.",
        ],
      },
      {
        title: "Lire le profil",
        points: [
          "Une courbe montre la vitesse que l'athlète peut tenir selon la durée, avec ses efforts mesurés.",
          "Le profil locomoteur compare vitesse critique et vitesse maximale, donne le type de coureur et le travail à privilégier. Une case adapte la lecture aux sports intermittents.",
          "Un temps sur 100 m suffit pour estimer la vitesse maximale.",
          "La fréquence cardiaque moyenne des efforts donne un repère de fréquence au seuil. Les zones restent calculées sur la fréquence maximale.",
        ],
      },
    ],
  },
  {
    id: "2026-12-22-accueil-tous-athletes",
    date: "2026-12-22",
    kind: "feature",
    title: "Accueil : tous tes athlètes dans « Aujourd'hui », rangés par urgence",
    summary: "« Aujourd'hui » montre maintenant tous les athlètes que tu suis, même au repos ou sans wellness, avec les plus urgents en premier.",
    sections: [
      {
        title: "Ce que ça change",
        points: [
          "Cinq groupes, dans l'ordre : Blessé / malade, Alerte wellness, À traiter (séance manquée hier ou jamais clôturée), Wellness non rempli, Rien à signaler.",
          "Chaque athlète apparaît une seule fois, avec sa séance du jour et son wellness. S'il a plusieurs signaux, ils sont tous affichés sous son nom sur ordinateur : un clic ouvre la bonne page.",
          "Dans « Wellness non rempli », « Envoyer une notif » relance l'athlète directement depuis l'accueil sur ordinateur.",
          "Sur téléphone, la liste « Aujourd'hui » suit les mêmes groupes.",
        ],
      },
    ],
  },
  {
    id: "2026-12-22-wellness-planning-semaine",
    date: "2026-12-22",
    kind: "fix",
    title: "Le wellness est de retour dans le Planning semaine",
    summary: "La note de wellness n'était plus visible sur les jours de la semaine. Elle a retrouvé sa place en haut de chaque jour.",
    sections: [
      {
        title: "Ce que ça change",
        points: [
          "Planning › Semaine : chaque jour affiche la note sur 100 et les 5 réponses (récupération, sommeil, sérénité, énergie, fraîcheur).",
          "Un clic sur le wellness ouvre le détail du jour.",
          "Un jour passé sans réponse affiche « — », pour voir tout de suite ce qui manque.",
        ],
      },
    ],
  },
  {
    id: "2026-12-21-efforts-detectes-vc",
    date: "2026-12-21",
    kind: "feature",
    title: "Efforts de 3, 6 et 12 min repérés dans les séances de course",
    summary: "Agon cherche dans les séances de course de l'athlète (montre ou fichier importé) ses meilleurs 3, 6 et 12 min et te propose de les compter comme tests de vitesse critique.",
    sections: [
      {
        title: "Comment ça marche",
        points: [
          "Dans le Profil sportif, sous la carte Profil VC, la liste « Efforts détectés » montre date, séance, distance et allure des efforts qui ressemblent à un effort maximal sur les 60 derniers jours (pas les footings).",
          "« Compter comme test » crée le résultat « Course 3 min », « 6 min » ou « 12 min » : la VC se met à jour. « Ignorer » ne le proposera plus. Rien n'est créé sans ton clic.",
          "Quand la montre n'enregistre que les tours, seuls les tours de durée proche de 3, 6 ou 12 min sont repérés.",
        ],
      },
    ],
  },
  {
    id: "2026-12-21-resultats-test-vc",
    date: "2026-12-21",
    kind: "feature",
    title: "Résultats du test de vitesse critique plus détaillés, et zones FC plus claires",
    summary: "Après un test VC, le profil sportif donne les zones de vitesse, les zones de FC et un conseil d'entraînement. Le panneau des zones FC peut reprendre la FC max des tests.",
    sections: [
      {
        title: "Résultats du test VC",
        points: [
          "Profil sportif › Cardio : une carte « Résultats du test VC » montre la VC et son allure, la réserve D′, le facteur d'endurance et le seuil 1.",
          "Selon le facteur d'endurance, un conseil de séances types (intervalles longs sous la VC, ou courts au-dessus) avec les allures à viser.",
          "Six zones de vitesse en % de la VC (km/h et allure), trois domaines d'intensité et une table « % de VC → allure » de 80 à 110 %.",
          "Zones de FC en % de la FC max, calculées avec la FC max la plus haute entre tests et profil (l'écran dit laquelle).",
          "Si le profil a une vitesse max (sprint), la vitesse de réserve (Vmax − VC) s'affiche.",
        ],
      },
      {
        title: "Zones de fréquence cardiaque",
        points: [
          "Nouveau bouton « Calculer depuis les tests VC » : propose la FC max atteinte aux tests et recalcule les zones ; rien n'est modifié tant que tu n'as pas validé.",
          "SV1 et SV2 ne se déduisent pas d'un test de VC : ils restent à saisir ou à prendre d'un test de seuil.",
          "Nouveau bloc « Source des valeurs » : pour FC max, FC repos, SV1 et SV2, la valeur utilisée, d'où elle vient (test VC, montre, saisie) et la règle de priorité.",
        ],
      },
    ],
  },
  {
    id: "2026-12-21-pct-vc-estimee",
    date: "2026-12-21",
    kind: "feature",
    title: "« 90 % VC » marche aussi pour un athlète sans vitesse critique",
    summary: "Si l'athlète n'a pas de VC mais une VMA, Agon estime sa VC (environ 85 % de la VMA) et affiche l'allure avec « ≈ » et « VC estimée depuis la VMA ».",
    sections: [
      {
        title: "Ce que ça change",
        points: [
          "L'allure d'une cible en % VC s'affiche dans l'éditeur, l'aperçu, la séance de l'athlète, le km prévu et la séance envoyée sur la montre, avec la mention de l'estimation.",
          "Sans VC ni VMA, la cible reste en pourcentage et l'allure s'affiche « — » : rien n'est inventé.",
          "Import texte : « 90 % de VC », « 90%VC », « à 95-98 % VC » et « 90 % de la VMA » sont reconnus.",
          "Les cibles s'écrivent plus proprement : « 90 % VC » (au lieu de « 90–90%VC »), « 95–100 % VMA ».",
          "Assistant IA : la cible en % VC est acceptée à la création et à la modification de séance, avec l'allure estimée quand la VC manque.",
        ],
      },
    ],
  },
  {
    id: "2026-12-21-bilan-semaine-passee",
    date: "2026-12-21",
    kind: "fix",
    title: "Le bilan hebdo ne part plus sur la mauvaise semaine",
    summary: "Le lundi, on écrivait parfois le bilan sur la semaine qui commence au lieu de celle qui vient de finir. Agon prévient maintenant quand la semaine n'est pas finie et t'emmène sur la bonne.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Sur téléphone, Retours s'ouvre sur la semaine passée du lundi au samedi (dès le dimanche, sur la semaine qui se termine). Sur ordinateur, le Planning reste sur la semaine en cours pour programmer.",
          "Sur une semaine pas finie, un bandeau « Bilan : semaine pas finie » au-dessus du bilan te propose d'aller à la semaine passée.",
          "Valider le bilan d'une semaine pas finie demande confirmation : tu peux « Enregistrer quand même » ou aller à la semaine passée.",
        ],
      },
    ],
  },
  {
    id: "2026-12-21-relance-wellness-notif",
    date: "2026-12-21",
    kind: "feature",
    title: "Relancer un athlète qui n'a pas rempli son wellness",
    summary: "Quand le wellness du jour n'est pas rempli, un bouton « Envoyer une notif » prévient l'athlète sur son téléphone : « Ton coach attend ton wellness ».",
    sections: [
      {
        title: "Où le trouver",
        points: [
          "Sur l'accueil (ligne de l'athlète dans « Aujourd'hui »), dans Santé sur ordinateur et dans le wellness sur téléphone.",
          "Tu peux relancer une fois par minute ; ces relances ne comptent pas dans les 3 rappels automatiques du jour.",
          "Si l'athlète n'a pas activé les notifications ou a coupé les rappels wellness, Agon te le dit au lieu d'envoyer.",
        ],
      },
    ],
  },
  {
    id: "2026-12-21-planning-enchainement-un-cadre",
    date: "2026-12-21",
    kind: "fix",
    title: "Planning : un seul cadre par enchaînement en vue Semaine",
    summary: "Les séances enchaînées d'un même jour sont de nouveau réunies dans un seul cadre « Enchaînement », dans l'ordre, au lieu d'un cadre par séance.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Vue Semaine : un enchaînement (par exemple pliométrie puis VO2) tient dans un seul cadre pointillé, titré « Enchaînement » une seule fois.",
          "Les séances y sont rangées dans l'ordre de l'enchaînement, musculation et énergie mélangées, avec la récup et l'échauffement entre elles.",
          "Les séances seules et le statut de chaque séance (« À faire », faite…) ne bougent pas.",
        ],
      },
    ],
  },
  {
    id: "2026-12-21-video-exercice-fiche",
    date: "2026-12-21",
    kind: "feature",
    title: "La vidéo de l'exercice en un clic dans sa fiche",
    summary: "Quand tu ouvres un exercice d'une séance, un lien sous son nom ouvre sa vidéo de démonstration, ou te dit qu'il n'y en a pas.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Sous le nom de l'exercice : « Voir la vidéo de l'exercice » s'il en a une.",
          "Sinon : « Aucune vidéo pour cet exercice », avec la possibilité d'en ajouter une (lien YouTube).",
          "Marche dans le Planning comme dans l'éditeur de programme.",
        ],
      },
    ],
  },
  {
    id: "2026-12-21-planning-semaine-evenements-athlete",
    date: "2026-12-21",
    kind: "feature",
    title: "Planning Semaine : les événements de tes athlètes en un coup d'œil",
    summary: "Voyage, examen, kiné, compétition : ce que l'athlète ajoute dans son calendrier s'affiche en haut de son jour, sans ouvrir le jour.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "En vue Semaine du Planning, chaque événement de l'athlète apparaît en bandeau en tête du jour, avec son type (voyage, soin, examen…).",
          "« indispo » signale les jours où l'athlète ne peut pas s'entraîner.",
          "Les compétitions s'y affichent aussi, en rouge, comme en vue Mois.",
          "Un clic sur le bandeau ouvre le détail du jour.",
        ],
      },
    ],
  },
  {
    id: "2026-12-21-api-coach-evenements-de-vie",
    date: "2026-12-21",
    kind: "feature",
    title: "Ton assistant IA peut noter les indispos de tes athlètes",
    summary: "Rdv kiné, examen, voyage, vacances : l'assistant propose de les ajouter au calendrier de l'athlète. Tu valides, et « Annuler » remet tout comme avant.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Dans une proposition de l'assistant (planification ou semaine), il peut ajouter, modifier ou retirer un événement du calendrier de l'athlète.",
          "L'athlète est indisponible par défaut, sauf pour un soin ou un rdv.",
          "Annuler la proposition retire les événements ajoutés et remet ceux modifiés ou retirés.",
        ],
      },
    ],
  },
  {
    id: "2026-12-21-planning-suppression-annuler",
    date: "2026-12-21",
    kind: "fix",
    title: "Planning : suppression avec « Annuler » et enchaînements de nouveau visibles",
    summary: "En vue Semaine, survole une séance : la petite bande rouge à droite la supprime de nouveau. Clic par erreur ? « Annuler » la remet pendant quelques secondes.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Vue Semaine : la bande rouge à droite de chaque séance (musculation, énergie, test) est de retour au survol.",
          "Après une suppression, un message « Annuler » reste affiché 6 secondes : un clic et la séance revient, rien n'a été effacé.",
          "Valable partout où tu supprimes une séance : Semaine, Mois, détail du jour et téléphone.",
          "Vue Semaine : les séances enchaînées sont de nouveau encadrées en pointillé, avec leur rang (1/2, 2/2), la récup et l'échauffement.",
        ],
      },
    ],
  },
  {
    id: "2026-12-21-notifications-athlete",
    date: "2026-12-21",
    kind: "feature",
    title: "Tes athlètes reçoivent des notifications sur leur téléphone",
    summary: "Quelques rappels utiles, jamais plus de 3 par jour : wellness du matin, ton retour, programme modifié, test du lendemain. Tu vois qui les a activées.",
    sections: [
      {
        title: "Ce que reçoit l'athlète",
        points: [
          "8 h : un seul message si son wellness n'est pas rempli ou si la séance d'hier n'est pas saisie ; rappel du wellness à 11 h s'il ne l'a toujours pas fait.",
          "Ton retour (commentaire, retour hebdo) : prévenu tout de suite, au plus une fois par heure, jamais entre 21 h et 7 h.",
          "19 h : un message si tu as modifié son programme ou s'il a un test ou une compétition le lendemain.",
          "Montre déconnectée : prévenu une fois.",
          "Rien à signaler = aucune notification. Jamais plus de 3 par jour, et jamais de chiffre de santé dans le message.",
        ],
      },
      {
        title: "Côté athlète",
        points: [
          "Un bandeau sur « Aujourd'hui » propose d'activer ; réglages type par type dans Profil, avec un bouton d'essai.",
          "Sur iPhone, il faut d'abord ajouter Agon à l'écran d'accueil (Partager › Sur l'écran d'accueil) : l'app lui explique comment.",
        ],
      },
      {
        title: "Côté coach",
        points: [
          "Dans la liste des athlètes, une cloche barrée signale ceux qui n'ont pas activé les notifications.",
          "Sur la fiche de l'athlète (Profil › Identité) : « activées sur N appareils » ou « pas activées ».",
        ],
      },
    ],
  },
  {
    id: "2026-12-21-api-coach-km-prevus",
    date: "2026-12-21",
    kind: "fix",
    title: "Assistant IA : les km prévus des séances de course sont enfin justes",
    summary: "L'assistant connecté à ton compte lisait seulement les blocs en distance d'une séance : un footing de 45 minutes comptait pour 300 m. Il donne maintenant les mêmes km que la carte « Course à pied » du Planning.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Les blocs en durée sont convertis en km avec leur allure cible (allure, % VMA, % VC, zone) : même chiffre que les « km prévus » du Planning.",
          "Les blocs sur vélo, rameur ou SkiErg ne comptent plus dans les km de course.",
          "L'assistant voit aussi le sport de chaque séance (course, vélo, natation, rameur), les séances énergie des 4 prochaines semaines, et peut relire en entier une proposition qu'il t'a faite.",
        ],
      },
    ],
  },
  {
    id: "2026-12-21-planning-muscu-resultat-montre",
    date: "2026-12-21",
    kind: "feature",
    title: "Séance de muscu faite avec une montre : le résultat de la montre s'affiche",
    summary: "Quand une séance de muscu est liée à une activité Garmin ou COROS, le clic dans le Planning montre d'abord ce que la montre a enregistré, puis le récap des exercices.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Planning sur ordinateur et sur téléphone : un bloc « Résultat de la montre » donne la durée, la FC moyenne (et distance et allure si la montre en a) avec le nom de l'appareil.",
          "Un lien « Voir le détail de la montre » ouvre la séance complète (courbes, tours). Le récap des exercices reste juste en dessous.",
          "Une mesure que la montre n'a pas donnée s'affiche « — ».",
        ],
      },
    ],
  },
  {
    id: "2026-12-21-planning-details-fenetre-centree",
    date: "2026-12-21",
    kind: "feature",
    title: "Planning : les détails des cartes s'ouvrent dans une fenêtre centrée",
    summary: "Wellness moyen, Séances, Tests, Compétitions et Nutrition s'ouvrent comme le détail d'un jour, avec la période en haut et des flèches pour changer de semaine ou de mois.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Planning, en Semaine comme en Mois : la fenêtre est centrée, se ferme avec la croix, la touche Échap ou un clic à côté.",
          "La période (par exemple « 14 → 20 déc. ») s'affiche en haut, avec des flèches pour passer à la précédente ou à la suivante sans fermer la fenêtre.",
          "Une séance passée et jamais faite est marquée « Manquée » au lieu de « Planifiée », et le score wellness d'une séance s'affiche sur 100.",
          "Les textes parlent de « cette semaine » ou « ce mois » selon la vue, et la courbe wellness se resserre sur les valeurs réelles.",
        ],
      },
    ],
  },
  {
    id: "2026-12-20-deplacer-seances-raison-claire",
    date: "2026-12-20",
    kind: "fix",
    title: "Déplacer une séance : la raison d'un refus est enfin affichée",
    summary: "Quand une séance ne peut pas être déplacée, le message dit pourquoi, au lieu d'une erreur sans explication. Les séances enchaînées ne se retrouvent plus coupées sur deux jours.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Planning sur ordinateur et sur téléphone : le message nomme la séance et la cause (déjà commencée, notée ou faite, déjà prévue le jour choisi, supprimée entre-temps, pas de connexion).",
          "Séances enchaînées : si l'une d'elles est déjà commencée ou faite, rien n'est déplacé et le message propose de déplacer l'autre seule.",
          "Côté athlète, le Programme explique aussi la limite de dates : au plus 14 jours après aujourd'hui, une semaine en arrière au maximum.",
        ],
      },
    ],
  },
  {
    id: "2026-12-17-planning-semaine-epure",
    date: "2026-12-17",
    kind: "feature",
    title: "Planning plus clair, pages en pleine largeur",
    summary: "Les vues Semaine et Mois du planning sont rangées en blocs lisibles, le détail d'un jour s'ouvre au centre de l'écran, et les pages coach utilisent toute la largeur de l'ordinateur.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Semaine : quatre blocs repliables, Moyennes, Programme, Charge et Retour coach avec le bilan. Les séances faites sont sur fond vert, les séances manquées sur fond rouge.",
          "Une séance d'endurance pas encore faite s'ouvre d'un clic pour la modifier.",
          "Mois : une pastille « Douleur » sur le jour concerné, et un résumé des douleurs du mois dans les Moyennes.",
          "Un clic sur un jour ouvre son détail au centre de l'écran, le même en vue Semaine et en vue Mois.",
          "Paramètres, Communauté, Athlètes, Bilans, Synthèse et Compétitions passent en pleine largeur sur ordinateur, avec le même en-tête.",
        ],
      },
    ],
  },
  {
    id: "2026-12-14-tests-profil-vc",
    date: "2026-12-14",
    kind: "feature",
    title: "Tests de course : la VC, le facteur d'endurance et la VMA se calculent seuls",
    summary: "Planifiez « Course 3 min », « Course 6 min » et « Course 12 min » : dès que l'athlète a saisi deux durées, son profil (VC, facteur d'endurance, seuil 1, VMA) et ses allures se mettent à jour, sans ressaisie.",
    sections: [
      {
        title: "Pour l'athlète",
        points: [
          "Sur son téléphone, il note la distance parcourue, ou son allure moyenne : Agon la convertit en distance (3:20 /km sur 3 min = 900 m). La FC moyenne reste facultative.",
          "Ses allures de course (« Mes seuils et mes zones », séances en % VC ou en zone d'allure) suivent aussitôt le nouveau profil.",
        ],
      },
      {
        title: "Pour vous",
        points: [
          "Profil sportif de l'athlète, carte « Profil VC » : VC, D′, facteur d'endurance, seuil 1, et la liste de ses efforts. Par défaut, le plus récent de chaque durée compte ; cochez ou décochez n'importe quel effort, le calcul suit.",
          "Le 6 min donne aussi la VMA (distance ÷ 100).",
          "D'autres durées ? Dans votre banque de tests, créez par exemple « Course 9 min » et cochez « Effort de vitesse critique » : ses résultats entrent dans le même profil.",
          "Dans l'aperçu d'une séance, une cible « Allure SV2 » ou « 60–70 % VC » affiche maintenant l'allure chiffrée de l'athlète.",
        ],
      },
    ],
  },
  {
    id: "2026-12-14-saisie-test-telephone",
    date: "2026-12-14",
    kind: "fix",
    title: "Saisie d'un test au téléphone : les cases restent dans l'écran",
    summary: "Pour un test à plusieurs valeurs (distance, FC moyenne, FC max…), les cases de saisie dépassaient à droite de l'écran. Elles tiennent maintenant dans la largeur du téléphone.",
    sections: [],
  },
  {
    id: "2026-12-14-zones-allure-assistant-import",
    date: "2026-12-14",
    kind: "feature",
    title: "Zones d'allure : aussi dans l'import texte et l'assistant IA",
    summary: "Écrivez « @ SV2 » ou « @ 95 % VC » dans une séance importée en texte : la cible devient l'allure propre à chaque athlète. Votre assistant IA connecté sait aussi lire et programmer ces zones.",
    sections: [
      {
        title: "Import texte (format YOXX)",
        points: [
          "Les cibles « EF », « allure Z2 », « SV1 », « tempo », « SV2 », « VO2max » et « VMA » sont reconnues et deviennent une zone d'allure : chaque athlète verra sa propre allure au kilomètre.",
          "« 90 % VMA » ou « 95 % VC » restent des pourcentages de la VMA ou de la vitesse critique de l'athlète.",
          "« Z2 » seul reste la zone 2 de fréquence cardiaque : pour la zone 2 d'allure, écrivez « allure Z2 ».",
        ],
      },
      {
        title: "Assistant IA connecté à Agon",
        points: [
          "L'assistant peut créer ou modifier une séance de course en zones d'allure (SV2, tempo…) ou en % VMA / VC, comme dans l'éditeur.",
          "Quand il lit le bilan d'un athlète, il voit ses 7 allures de course et, sous chaque séance, l'allure que l'athlète doit tenir.",
        ],
      },
    ],
  },
  {
    id: "2026-12-14-course-zones-allure",
    date: "2026-12-14",
    kind: "feature",
    title: "Course : programmez en % VMA, % VC ou en zone d'allure",
    summary: "Écrivez « 90 % VC » ou « SV2 » dans un bloc : chaque athlète voit directement son allure au kilomètre, calculée depuis sa VMA et sa vitesse critique.",
    sections: [
      {
        title: "Dans l'éditeur de séance",
        points: [
          "La cible d'un bloc propose deux nouveaux types : « % VMA/VC » (par exemple 90 à 95 % VMA) et « Zone allure » (endurance fondamentale, zone 2, SV1, tempo, SV2, VO2max, VMA / sprint).",
          "Pour une séance d'athlète, l'allure correspondante s'affiche sous la cible : « Pour l'athlète : 4:27–4:38 /km ». En banque, la séance reste valable pour tous : chacun aura sa propre allure.",
          "Over-under : enchaînez par exemple 95 % VC puis 105 % VC pour passer un peu sous la SV2, puis un peu au-dessus.",
        ],
      },
      {
        title: "Côté athlète",
        points: [
          "Dans sa séance, l'athlète voit l'allure en grand et la zone dessous (« 4:27–4:38 /km · Allure SV2 »), au minuteur comme dans l'aperçu. Sans VMA ni VC renseignée, seul le nom de la zone s'affiche, jamais une allure inventée.",
          "Dans « Mes seuils et mes zones », l'athlète retrouve ses 7 allures de course en lecture seule. Vous seul pouvez les modifier, depuis son profil sportif.",
          "La vitesse critique retenue est la plus récente entre son dernier test et celle saisie au profil, partout la même.",
        ],
      },
    ],
  },
  {
    id: "2026-12-13-muscu-serie-bonus-retiree",
    date: "2026-12-13",
    kind: "fix",
    title: "Muscu : une série bonus retirée ne revient plus",
    summary: "Quand un athlète ajoutait une série bonus puis la retirait aussitôt, elle pouvait réapparaître quelques secondes plus tard et finir dans ses retours.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Une série bonus retirée par l'athlète reste retirée, même si son ajout était encore en cours d'enregistrement : vos retours n'affichent plus de série vide en trop.",
        ],
      },
    ],
  },
  {
    id: "2026-12-13-retours-charge-duree-reelle",
    date: "2026-12-13",
    kind: "fix",
    title: "Retours : la charge ne reprend plus la durée prévue",
    summary: "Dans « Le mois semaine par semaine », la charge d'une séance de course ou d'énergie se calcule uniquement sur sa durée réelle.",
    sections: [
      {
        title: "Ce qui est corrigé",
        points: [
          "La durée utilisée est celle saisie par l'athlète, sinon celle de sa montre si la sortie est rattachée à la séance.",
          "Sans durée réelle, la séance n'ajoute plus de charge inventée à partir de la durée prévue. Une semaine sans aucune charge mesurable affiche « — ».",
        ],
      },
    ],
  },
  {
    id: "2026-12-13-accueil-bilan-semaine-choix",
    date: "2026-12-13",
    kind: "feature",
    title: "Accueil : choisissez la semaine du bilan à valider",
    summary: "Le bloc « Bilan de la semaine » de l'accueil passe à la nouvelle semaine dès le dimanche, et des flèches permettent d'en choisir une autre.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Le dimanche, l'accueil propose déjà la semaine qui se termine : vous pouvez faire le retour et la valider la veille de la semaine suivante.",
          "Flèches ‹ › à côté des dates : revenez sur une semaine passée, ou avancez jusqu'à la semaine en cours. Sur ordinateur comme sur téléphone.",
        ],
      },
    ],
  },
  {
    id: "2026-12-13-charge-semaine-seances-decalees",
    date: "2026-12-13",
    kind: "fix",
    title: "Charge de la semaine : les séances décalées ne comptent plus deux fois",
    summary: "Quand un athlète décale une séance, le compteur « x / y prévues » et la charge prévue la comptaient à son ancienne place et à la nouvelle.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Planning, panneau « Charge de la semaine » : une séance décalée ou annulée n'est plus comptée dans les séances prévues, ni dans la charge prévue de la semaine.",
          "Le rapport charge de la semaine / charge habituelle et les km de course prévus suivent la même règle.",
          "Si une séance annulée a quand même une sortie de montre rattachée, seule la charge réellement faite compte.",
        ],
      },
    ],
  },
  {
    id: "2026-12-13-seances-enchainees",
    date: "2026-12-13",
    kind: "feature",
    title: "Enchaîner des séances le même jour",
    summary: "Une séance de pliométrie en échauffement d'une course, un gainage juste après le fractionné : liez jusqu'à 3 séances du même jour, l'athlète les voit comme un seul enchaînement.",
    sections: [
      {
        title: "Pour vous, au Planning",
        points: [
          "Ouvrez une séance du jour puis « Enchaîner… » : ajoutez une ou deux autres séances du même jour (muscu, énergie ou HYROX) et mettez-les dans l'ordre.",
          "Cochez « La première séance sert d'échauffement » si besoin, et indiquez une récup entre deux séances (facultatif).",
          "À la création, « Toutes les semaines » répète l'enchaînement jusqu'à la fin du cycle.",
          "Au calendrier, les séances liées sont regroupées dans un même cadre. En déplaçant l'une d'elles, Agon vous demande si les autres suivent.",
          "Un enchaînement compte pour une séance dans les compteurs de la semaine.",
        ],
      },
      {
        title: "Pour l'athlète",
        points: [
          "Sur Aujourd'hui, une seule carte « Enchaînement » : les séances dans l'ordre, la récup à prendre entre deux, et un bouton pour enchaîner sur la suivante.",
          "S'il déplace une séance liée, il choisit : tout déplacer, ou seulement celle-ci (l'enchaînement est alors défait).",
          "Sur une montre Garmin, les séances arrivent avec « 1/2 », « 2/2 » devant leur nom.",
        ],
      },
    ],
  },
  {
    id: "2026-12-13-assistant-ia-bilan-seance-energie",
    date: "2026-12-13",
    kind: "feature",
    title: "Assistant IA : répondre au bilan de la semaine et modifier une séance énergie",
    summary: "Ton assistant IA peut maintenant écrire ton retour de la semaine, valider le bilan et corriger une séance énergie déjà posée, sans passer par le navigateur. Comme toujours, rien ne part sans ton accord et tout s'annule.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Bilan de la semaine : l'assistant propose ton retour (la case « Retour coach » de Suivi › Retours) et la validation de la semaine. L'athlète voit le retour dans son app, comme si tu l'avais écrit.",
          "Séance énergie : l'assistant peut changer le nom, le contenu, les notes ou le sport d'une séance énergie déjà prévue pour l'athlète. Une séance déjà faite, commencée ou notée ne change jamais, ni une séance de ta bibliothèque.",
          "Pliométrie : l'assistant compte les contacts en répétitions (et l'écrit dans la consigne), pour que l'athlète ne voie plus des secondes.",
          "Mets à jour le mode d'emploi de ton assistant (ci-dessous) pour qu'il connaisse ces gestes.",
        ],
      },
    ],
    resources: [
      {
        label: "Mode d'emploi pour ton assistant IA",
        description: "À donner à Claude Code sur ton ordinateur, avec ta clé.",
        text: COACH_API_PROMPT,
        filename: COACH_API_PROMPT_FILENAME,
      },
    ],
  },
  {
    id: "2026-12-13-assistant-ia-home-trainer-velo",
    date: "2026-12-13",
    kind: "fix",
    title: "Assistant IA : les séances home trainer partent en vélo sur la montre",
    summary: "Une séance vélo créée par ton assistant IA sans préciser le sport partait en course sur la montre Garmin. Le sport est maintenant repris de l'équipement des étapes.",
    sections: [
      {
        title: "Ce qui est corrigé",
        points: [
          "Quand toutes les étapes d'une séance sont sur vélo (home trainer, BikeErg), la séance est enregistrée en vélo et la montre démarre en cyclisme. Même chose pour le rameur.",
          "L'assistant peut aussi donner le sport lui-même : course, vélo, natation, rameur ou autre cardio.",
        ],
      },
    ],
  },
  {
    id: "2026-12-13-tours-fractionne-comme-garmin",
    date: "2026-12-13",
    kind: "fix",
    title: "Fractionné : les tours s'affichent comme sur la montre, récups comprises",
    summary: "Sur une séance de fractionné faite avec une montre (par exemple 20 × 100 m), le détail des tours montrait des 100 m recalculés sans les récups. Les tours sont maintenant ceux de la montre, dans l'ordre.",
    sections: [
      {
        title: "Ce qui est corrigé",
        points: [
          "En ouvrant une séance réalisée, tu vois chaque tour enregistré par la montre, efforts ET récups, avec sa distance, son temps, son allure et sa FC, exactement comme Garmin les présente.",
          "Chaque tour porte son type repris de la montre : Échauffement, Effort, Récup, Retour au calme.",
          "Le découpage automatique d'Agon ne s'applique plus d'office que si la montre n'a enregistré qu'un seul tour. Sinon, il reste disponible dans « Modifier les tours », et il compte maintenant les récups.",
        ],
      },
    ],
  },
  {
    id: "2026-12-13-bilan-semaine-partage",
    date: "2026-12-13",
    kind: "feature",
    title: "Bilan de la semaine : temps par sport et image à partager",
    summary: "Le bilan de la semaine de vos athlètes est plus lisible, et ils peuvent le partager en story Instagram avec leur propre photo.",
    sections: [
      {
        title: "Pour l'athlète",
        points: [
          "En haut du bilan : le temps d'entraînement réalisé, puis une case par sport avec sa durée et sa distance (course, muscu, vélo, rameur, ski, natation, rando…).",
          "Les sports portés (vélo, rameur, ski, natation…) sont comptés à part de la course. Dans Profil › Réglages, l'athlète choisit de les voir sport par sport ou en un seul total « Sports portés ».",
          "Bouton « Partager ma semaine » : une image story ou post, avec sa photo en fond, le logo Agon et une carte en bas : le temps total, les séances, le RPE, un anneau de répartition par sport et le détail sport par sport. Lisible sur n'importe quelle photo.",
          "La photo reste sur son téléphone : elle n'est pas envoyée à Agon.",
        ],
      },
      {
        title: "Pour vous",
        points: ["Dans Suivi, le bilan reçu affiche la même présentation, avec le temps par sport pour les bilans envoyés à partir d'aujourd'hui."],
      },
    ],
  },
  {
    id: "2026-12-13-bilan-semaine-chiffres",
    date: "2026-12-13",
    kind: "fix",
    title: "Bilan de la semaine : chiffres plus justes",
    summary: "Le bilan ne compte plus que ce que l'athlète a vraiment fait.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Une séance annulée ne compte plus dans les séances prévues.",
          "Une séance validée sans montre compte avec la durée et la distance saisies par l'athlète (avant : rien).",
          "Une même sortie reçue deux fois (montre et fichier) n'est plus comptée en double.",
          "Les km courus pendant une séance de muscu comptent dans la course à pied.",
        ],
      },
    ],
  },
  {
    id: "2026-12-10-corrections-check-general",
    date: "2026-12-10",
    kind: "fix",
    title: "Une série de corrections dans toute l'app",
    summary: "Suppressions protégées, dates justes après minuit, chiffres sans « 60 » et plusieurs affichages remis d'aplomb.",
    sections: [
      {
        title: "Côté coach",
        points: [
          "Planning : supprimer une séance déjà faite, commencée ou notée demande maintenant une confirmation (avant, un clic sur ✕ effaçait tout).",
          "Planning : reposer le même jour une séance que tu venais de supprimer fonctionne (avant : « Erreur lors de l'ajout »).",
          "Programmation : changer le jour d'une séance récurrente ne déplace plus une séance que l'athlète a commencée ou notée.",
          "Retours : en revenant sur une semaine déjà vue, ton commentaire hebdo s'affiche bien (avant la case restait vide, et l'enregistrer l'effaçait).",
          "Accueil : « Tests à venir · cette semaine » ne compte plus que les 7 prochains jours, et une séance supprimée aujourd'hui n'apparaît plus cochée.",
          "Les dates proposées par défaut (placer une séance, saisir un test ou un record) ne donnent plus la veille entre minuit et 1 h.",
        ],
      },
      {
        title: "Côté athlète",
        points: [
          "HYROX : terminer sans choisir de note n'enregistre plus un RPE de 5 inventé, et un bloc WOD n'est marqué fait que si son minuteur a été lancé.",
          "Muscu : « Préc. » ne montre plus la prescription d'une série que l'athlète n'avait pas faite la dernière fois.",
          "Accueil : un test rempli passe à « fait » tout de suite, sans recharger l'app.",
          "Une séance énergie annulée n'apparaît plus dans la saisie, et une séance libre créée après minuit est datée du bon jour.",
          "Programme : « Déplacer » propose les jours de la semaine de la séance, même en regardant la semaine prochaine.",
        ],
      },
      {
        title: "Chiffres",
        points: [
          "Plus de « 0:60 », « 3'60/km » ni « 1 h 60 » : les durées et allures s'arrondissent correctement.",
          "Allure prévue avec une seule borne : la vitesse, les km prévus et la charge ne sont plus doublés.",
          "Charge prévue d'un fractionné : la récup entre les répétitions n'est plus comptée une fois de trop.",
        ],
      },
    ],
  },
  {
    id: "2026-12-11-assistant-arreter-archiver-seance",
    date: "2026-12-11",
    kind: "feature",
    title: "Assistant IA : arrêter une séance récurrente ou l'archiver",
    summary: "Ton assistant IA peut maintenant arrêter une séance qui revient chaque semaine, ou archiver une séance du programme d'un athlète, au lieu de te laisser le faire à la main.",
    sections: [
      {
        title: "Ce que ça change",
        points: [
          "« Arrête le FullBody 1 du lundi » : la séance ne revient plus chaque semaine, et ses séances prévues à partir de demain quittent le calendrier.",
          "« Archive les vieilles séances » : comme le bouton « Archiver » du programme. Les séances faites, commencées, notées ou liées à une activité de montre restent toujours.",
          "Comme toute proposition de l'assistant, tu la valides, et tu peux l'annuler : les séances retirées reviennent.",
          "Télécharge le nouveau mode d'emploi ci-dessous et redonne-le à ton assistant.",
        ],
      },
    ],
    resources: [
      {
        label: "Mode d'emploi pour ton assistant IA",
        description: "À donner à Claude Code sur ton ordinateur, avec ta clé. Claude dans le navigateur (claude.ai) ne peut pas appeler l'API.",
        text: COACH_API_PROMPT,
        filename: COACH_API_PROMPT_FILENAME,
      },
    ],
  },
  {
    id: "2026-12-11-records-jour-seance-assistant-montre",
    date: "2026-12-11",
    kind: "fix",
    title: "Records datés du bon jour, et l'assistant ne croit plus qu'il n'y a pas eu de sortie",
    summary: "Un record battu pendant une séance validée le lendemain prenait la date du lendemain. Et ton assistant IA pouvait conclure « aucune sortie » alors que l'athlète courait avec une montre Garmin.",
    sections: [
      {
        title: "Ce qui est corrigé",
        points: [
          "Les nouveaux records sont datés du jour de la séance, même quand l'athlète la valide le lendemain matin. Les records déjà enregistrés gardent leur date.",
          "Assistant IA : les sorties Garmin et COROS ne lui sont toujours pas transmises, mais il est maintenant prévenu qu'elles existent ailleurs. Il te renvoie vers Retours au lieu de dire que l'athlète ne s'est pas entraîné.",
        ],
      },
    ],
  },
  {
    id: "2026-12-10-tours-ajuster-et-rattacher",
    date: "2026-12-10",
    kind: "feature",
    title: "Tours : ajuste la séance prévue sur place, corrige les tours de la montre en un clic",
    summary: "Depuis le Planning, tu changes les répétitions, l'effort ou la récup d'une séance sans ouvrir tout l'éditeur. Et quand la montre a mal découpé, tu dis quel tour correspond à quel tour prévu.",
    sections: [
      {
        title: "Ajuster les tours depuis le Planning",
        points: [
          "Clique sur une séance d'énergie ou HYROX à venir, puis « Ajuster les tours » : les blocs s'ouvrent dans une petite fenêtre (répétitions, effort, récup entre les répétitions, ajouter, dupliquer, déplacer).",
          "Séance HYROX en stations : la prescription et la récup se tapent directement, et chaque station se duplique, monte, descend ou se supprime.",
          "Comme pour « Modifier la séance », tu choisis en enregistrant : cette séance seulement, ou celle-ci et les suivantes. « Éditeur complet » reste là pour le reste (nom, fiches, schéma).",
        ],
      },
      {
        title: "Tour fait ↔ tour prévu",
        points: [
          "Dans le tableau des tours d'une séance de montre, la case « Prévu » est un menu : choisis le tour prévu qui correspond.",
          "Les tours suivants se recalent tout seuls dans l'ordre : un tour en trop ou oublié par la montre se corrige en un seul choix.",
          "Les séances de course et de vélo liées à une séance prévue ont maintenant aussi cette colonne « Prévu ». Au téléphone, ouvre un tour pour la trouver.",
          "Ton athlète peut faire la même correction de son côté.",
        ],
      },
    ],
  },
  {
    id: "2026-12-10-telephone-ajout-jour-occupe",
    date: "2026-12-10",
    kind: "fix",
    title: "Téléphone : ajouter une séance un jour qui en a déjà une",
    summary: "Dans le planning d'un athlète sur téléphone, tu peux de nouveau ajouter une séance un jour où une autre est déjà prévue, comme sur ordinateur.",
    sections: [
      {
        title: "Ce qui est corrigé",
        points: [
          "Le bouton « + Ajouter » n'apparaissait que sur les jours vides. Il est maintenant aussi sous les séances d'un jour à venir : plusieurs séances par jour sont possibles.",
        ],
      },
    ],
  },
  {
    id: "2026-12-10-lier-activite-telephone",
    date: "2026-12-10",
    kind: "feature",
    title: "Sur téléphone aussi : lier une activité de montre à une séance manquée",
    summary: "Depuis ton téléphone, tu peux maintenant rattacher une activité de montre à une séance restée « Manquée », ou défaire un mauvais rattachement, comme sur ordinateur.",
    sections: [
      {
        title: "Où le trouver",
        points: [
          "Suivi › Retours : la nouvelle partie « Activités de montre » liste les séances manquées de la semaine (bouton « Lier ») et celles déjà rattachées (bouton « Délier »).",
          "Planning : touche une séance manquée, puis « Lier une activité de montre ».",
          "Tu choisis l'activité de la semaine qui correspond : la séance passe « Faite » partout. Une activité déjà proposée pour une autre séance est signalée.",
        ],
      },
    ],
  },
  {
    id: "2026-12-10-sport-seance-energie",
    date: "2026-12-10",
    kind: "fix",
    title: "Séances d'énergie : le sport choisi est gardé",
    summary: "Une séance vélo, natation ou rameur reste dans son sport, jusqu'à la montre.",
    sections: [
      {
        title: "Ce qui est corrigé",
        points: [
          "Planning : après « Appliquer sur cette séance uniquement », la séance rouverte affiche bien le sport choisi. Avant, elle montrait encore l'ancien sport, et l'enregistrer à nouveau remettait la course.",
          "Assistant IA : il peut préciser le sport d'une séance d'énergie qu'il te propose (vélo, natation, rameur, autre cardio). Le sport apparaît dans l'aperçu de la proposition, et la séance part sur la montre dans le bon mode. Pense à redonner le mode d'emploi ci-dessous à ton assistant.",
        ],
      },
    ],
    resources: [
      {
        label: "Mode d'emploi pour ton assistant IA",
        description: "À donner à Claude Code sur ton ordinateur, avec ta clé. Claude dans le navigateur (claude.ai) ne peut pas appeler l'API.",
        text: COACH_API_PROMPT,
        filename: COACH_API_PROMPT_FILENAME,
      },
    ],
  },
  {
    id: "2026-12-09-garmin-tours-seance-prevue",
    date: "2026-12-09",
    kind: "fix",
    title: "Garmin : les tours de la montre correspondent à ta séance",
    summary: "Une séance envoyée sur une montre Garmin fait maintenant exactement les tours que tu as prévus, et Agon les relie bien à tes blocs.",
    sections: [
      {
        title: "Ce qui est corrigé",
        points: [
          "Répétitions avec une récup « entre » (ex. 10 × 400 m, récup 200 m) : la montre ne fait plus de récup après la dernière répétition. Avant, ce tour en trop empêchait Agon de nommer les tours d'après ta séance.",
          "Séance spécifique en format classique : « 3 × 45 s » donne 3 tours sur la montre, un par série.",
          "Si l'athlète laisse tourner sa montre quelques secondes après la fin de la séance, ce petit tour en plus ne bloque plus le rapprochement avec la séance prévue.",
          "Les séances déjà envoyées sont renvoyées corrigées à la prochaine synchronisation.",
        ],
      },
    ],
  },
  {
    id: "2026-12-09-app-athlete-plus-lisible",
    date: "2026-12-09",
    kind: "feature",
    title: "App athlète : la séance du jour plus lisible",
    summary: "Tes athlètes voient d'un coup d'œil ce qu'ils ont à faire, et notent leur effort de la même façon partout.",
    sections: [
      {
        title: "Ce qui change chez l'athlète",
        points: [
          "Accueil : toutes les séances du jour sont ouvertes, même quand il y en a deux.",
          "Chaque carte de séance montre l'intensité du jour que tu as posée (Easy, Moyen, Hard…), et la durée prévue pour l'énergie.",
          "Séance d'énergie : tes consignes sont ouvertes, en haut, sans clic.",
          "Séance de musculation : la pastille « Musculation » apparaît au-dessus du nom, comme pour l'énergie.",
          "Note d'effort (RPE) : le même sélecteur en muscu, énergie et HYROX, du vert au rouge, avec l'échelle de Foster. Les couleurs de RPE sont aussi les mêmes chez toi.",
        ],
      },
    ],
  },
  {
    id: "2026-12-07-lier-activite-seance-manquee",
    date: "2026-12-07",
    kind: "feature",
    title: "Lier toi-même une activité de montre à une séance manquée",
    summary: "Quand Agon n'a pas reconnu la sortie de ton athlète, la séance restait « Manquée ». Tu peux maintenant la lier toi-même, ou défaire un mauvais rattachement.",
    sections: [
      {
        title: "Suivi › Retours",
        points: [
          "Sur une séance manquée, « Lier » montre les activités de la semaine (montre ou fichier importé) : choisis la bonne, la séance passe « Faite » et compte dans les séances réalisées.",
          "Une activité qu'Agon avait proposée pour une autre séance est signalée : la lier ici la déplace.",
          "Sur une séance liée, « Délier » la remet « Manquée » ; l'activité redevient libre et ne sera plus proposée pour cette séance.",
          "Ça marche pour l'énergie, le spécifique et la musculation. Le lien est le même partout : Planning et app de l'athlète le voient aussi.",
        ],
      },
    ],
  },
  {
    id: "2026-12-07-planning-apercu-centre",
    date: "2026-12-07",
    kind: "feature",
    title: "Planning : chaque séance s'ouvre en aperçu, un seul bouton pour la modifier",
    summary: "Musculation, énergie ou HYROX : un clic sur une séance du Planning ouvre son contenu au centre de l'écran. « Modifier la séance » ouvre l'éditeur dans une fenêtre, et tu choisis en enregistrant si le changement vaut pour ce jour ou pour la suite.",
    sections: [
      {
        title: "Planning › clic sur une séance",
        points: [
          "L'aperçu montre directement les exercices ou les blocs prévus et le statut de la séance.",
          "« Modifier la séance » : nom et contenu dans une fenêtre, sans quitter le Planning (l'énergie et l'HYROX ne passent plus par une page à part).",
          "En enregistrant : « Appliquer sur cette séance uniquement » ou « Appliquer sur cette séance et les suivantes ».",
          "Une séance déjà faite s'ouvre en lecture seule : Prévu / Réalisé.",
        ],
      },
      {
        title: "Ce que change « et les suivantes »",
        points: [
          "Musculation : la séance du programme change à partir de cette date ; les séances d'avant gardent leur version.",
          "Énergie et HYROX : seulement pour cet athlète, de cette date à la suite. La séance de ta banque ne change pas.",
        ],
      },
    ],
  },
  {
    id: "2026-12-07-modifier-seance-depuis-planning",
    date: "2026-12-07",
    kind: "fix",
    title: "Modifier une séance depuis le Planning, sans passer par Programmation",
    summary: "Dans le Planning, une séance de musculation se modifie sur place : ce jour seulement, ou la séance du programme pour toutes les semaines, nom compris.",
    sections: [
      {
        title: "Planning › clic sur une séance",
        points: [
          "« Modifier ce jour seulement » : nom, exercices et charges pour cette date ; les autres semaines ne bougent pas.",
          "« Modifier la séance du programme » : l'éditeur s'ouvre dans le Planning ; le changement vaut pour toutes les semaines, et un nouveau nom passe aussi sur les séances encore prévues.",
          "Les séances déjà faites gardent le nom sous lequel elles ont eu lieu.",
        ],
      },
    ],
  },
  {
    id: "2026-12-07-bilan-semaine-valide",
    date: "2026-12-07",
    kind: "feature",
    title: "Bilan de la semaine : valide chaque athlète",
    summary:
      "Une fois la semaine relue, le retour écrit et la suite programmée, tu valides le bilan de la semaine de l'athlète. L'accueil te montre d'un coup d'œil qui est validé et qui reste à faire.",
    sections: [
      {
        title: "Dans la fiche athlète",
        points: [
          "Suivi › Retours, tout en bas : « Valider le bilan de la semaine » pour la semaine affichée. Le statut passe à « Validé » avec la date ; « Annuler la validation » le remet à valider.",
          "Pas encore de retour écrit ? Une fenêtre te propose de l'écrire avant de valider, ou de valider sans retour.",
          "L'athlète ne voit pas ce statut : c'est ton outil de suivi.",
        ],
      },
      {
        title: "Sur l'accueil",
        points: [
          "Nouvelle section « Bilan de la semaine », après Compétitions : chaque athlète avec son statut pour la semaine écoulée. Un clic ouvre ses Retours sur cette semaine.",
        ],
      },
    ],
  },
  {
    id: "2026-12-07-hyrox-allege-textes-courts",
    date: "2026-12-07",
    kind: "feature",
    title: "HYROX plus léger, textes plus courts, tout en français",
    summary:
      "La saison HYROX de l'athlète montre l'essentiel d'abord : dernière course et les 3 points à travailler. Le reste de l'analyse se déplie d'un clic. Les textes des montres et des accords sont raccourcis, et les dates s'écrivent partout de la même façon.",
    sections: [
      {
        title: "HYROX",
        points: [
          "Ma saison : dernier chrono et 3 leviers en haut, « Analyse détaillée » repliée en dessous. Le graphique chrono / objectif n'apparaît qu'à partir de 3 courses.",
          "Courses : quand la dernière course est aussi le record, une seule carte au lieu de deux identiques.",
          "Divisions et colonnes en français (Femmes open, Hommes pro, Course, Chrono…).",
        ],
      },
      {
        title: "Textes et libellés",
        points: [
          "Montres et données : une phrase par bloc, le détail sous « En savoir plus ». Garmin tient sur une ligne tant qu'il n'est pas ouvert.",
          "Accords (IA, données de santé, staff) : une phrase visible, le texte complet sous « Lire le détail ». Rien ne change à ce qui a été accepté.",
          "Menu : « Home » devient « Accueil », « Reviews » devient « Bilans ». La weekly review s'appelle « Bilan de la semaine ».",
          "Dates au même format partout : « 20 sept. », « 20 sept. 2026 » ou « dim. 20 sept. ».",
        ],
      },
    ],
  },
  {
    id: "2026-12-07-banques-en-listes",
    date: "2026-12-07",
    kind: "feature",
    title: "Banques et Programmation plus lisibles",
    summary:
      "La banque d'exercices et la banque de tests passent en listes compactes : tu vois beaucoup plus de lignes d'un coup, sans badges répétés. Dans Programmation, les actions d'une séance sont écrites en toutes lettres.",
    sections: [
      {
        title: "Banque d'exercices",
        points: [
          "Une ligne par exercice : nom, muscle, matériel, type et vidéo (oui / non). 50 exercices par page au lieu de 20.",
          "Le badge « Ma création » repère tes propres exercices ; les filtres restent discrets et « Effacer les filtres » remet tout à zéro.",
          "Un clic sur le type permet toujours de le changer, un clic sur la ligne ouvre la fiche de l'exercice.",
        ],
      },
      {
        title: "Banque de tests",
        points: [
          "Les tests sont rangés par catégorie dans une liste : mesures, rempli par l'athlète ou le coach, fiche rattachée. Un clic déplie le protocole.",
          "Recherche par nom ou par mesure, et filtre par catégorie ou « Mes tests ».",
          "Tes tests se modifient ou se suppriment depuis le menu ⋯ de la ligne. Les tests livrés avec Agon sont communs à tous les coachs : ils ne se modifient plus depuis ta banque.",
        ],
      },
      {
        title: "Programmation et Planning",
        points: [
          "Chaque séance affiche « Modifier » et « Planifier » ; dupliquer chez un autre athlète, archiver et supprimer sont dans le menu ⋯.",
          "Le bandeau du cycle tient sur une ligne, et le tableau des séries par muscle passe en teintes neutres.",
          "Planning semaine : « + Thème » n'apparaît qu'au survol d'un jour, et la charge de la semaine se résume en une ligne (clic pour le détail).",
        ],
      },
    ],
  },
  {
    id: "2026-12-07-fiche-athlete-5-onglets",
    date: "2026-12-07",
    kind: "feature",
    title: "Fiche athlète : 5 onglets au lieu de 10",
    summary:
      "La fiche d'un athlète tient maintenant en cinq onglets, les mêmes sur ordinateur et sur téléphone : Planning, Programmation, Suivi, Profil, et HYROX si l'athlète en fait. Tout ce qui se trouvait ailleurs est rangé dedans.",
    sections: [
      {
        title: "Suivi",
        points: [
          "Retours, Wellness, Santé, Historique et Bilan de la semaine sont réunis dans l'onglet Suivi.",
          "Ton retour de la semaine s'écrit à un seul endroit : Suivi › Retours, sous la semaine. Depuis le bilan de l'athlète, un bouton t'y emmène directement.",
          "L'historique wellness, jour par jour, est dans Suivi › Wellness.",
        ],
      },
      {
        title: "Profil",
        points: [
          "Profil sportif, Profil général, Tests, Fiches et Coachs & staff sont réunis dans l'onglet Profil.",
          "« Vue athlète » devient un bouton en haut de la fiche.",
          "Tes anciens liens et favoris continuent de marcher : ils ouvrent le bon onglet.",
        ],
      },
    ],
  },
  {
    id: "2026-12-07-faux-hors-ligne",
    date: "2026-12-07",
    kind: "fix",
    title: "Fini le bandeau « Hors ligne » quand Internet marche",
    summary:
      "Sur certains ordinateurs, l'espace coach affichait « Hors ligne : modifications désactivées » alors que la connexion fonctionnait. Agon vérifie maintenant auprès du serveur : si la connexion passe, le bandeau disparaît tout seul en quelques secondes et tu peux de nouveau modifier.",
    sections: [],
  },
  {
    id: "2026-12-07-retours-apercu-seance",
    date: "2026-12-07",
    kind: "feature",
    title: "Retours : la séance réalisée s'ouvre par-dessus la page",
    summary:
      "Dans l'onglet Retours, un clic sur une séance faite avec la montre (course, vélo, activité libre…) l'ouvre au centre de l'écran. Tu la fermes et tu retrouves ta semaine exactement où tu l'avais laissée.",
    sections: [
      {
        title: "Onglet Retours",
        points: [
          "La séance (chiffres clés, zones, tours, retour de l'athlète) s'affiche dans une fenêtre centrée, sans changer de page.",
          "Pour fermer : le bouton « Fermer » en haut, la touche Échap ou un clic à côté de la fenêtre.",
          "« Voir le prévu » et « Modifier la séance » restent disponibles dans la fenêtre.",
        ],
      },
    ],
  },
  {
    id: "2026-12-01-accueil-progres-athlete",
    date: "2026-12-01",
    kind: "feature",
    title: "App athlète : accueil plus court et onglet Progrès",
    summary:
      "Tes athlètes voient leur séance en premier en ouvrant l'app. Leurs tendances, leurs tests et leur suivi HYROX sont réunis dans un seul onglet, et leur profil ne contient plus que leur profil.",
    sections: [
      {
        title: "Accueil",
        points: [
          "L'ordre : séance du jour, forme du jour, semaine avec les événements, tes messages (retours, bilan, nouvelles fiches).",
          "La fenêtre « À faire », la grande citation et la compétition affichée deux fois disparaissent. La prochaine compétition tient sur une ligne sous la semaine.",
        ],
      },
      {
        title: "Onglet Progrès",
        points: [
          "Tendances sur 7 jours, 30 jours ou 3 mois : ressenti, sommeil, assiduité, fatigue, stress, derniers records et volume de course.",
          "Les tests et le suivi HYROX y sont aussi, à la place de leurs anciens onglets. Les anciens liens fonctionnent toujours.",
          "VMA, FC max et autres références se trouvent à un seul endroit, en bas des tendances.",
        ],
      },
      {
        title: "Profil et nutrition",
        points: [
          "Le menu en haut à droite disparaît : identité, blessures, coachs, staff, montres et réglages sont dans Profil.",
          "Le poids est à un seul endroit : dans Nutrition si tu as posé une stratégie, sinon dans Progrès. La pesée du jour s'y ajoute en deux touches.",
          "L'onglet Nutrition apparaît seulement si tu as posé une stratégie ou si l'athlète a déjà saisi des repas.",
          "La « Vue athlète » de ton espace coach montre les mêmes onglets.",
        ],
      },
    ],
  },
  {
    id: "2026-11-29-km-prevus-estimes",
    date: "2026-11-29",
    kind: "feature",
    title: "Km prévus : une estimation même sans allure",
    summary:
      "Un footing programmé en durée, sans allure ni distance, compte maintenant dans les km prévus de la semaine : l'app estime son allure à partir de l'intensité, et le total s'affiche « ≈ 32 km prévus ».",
    sections: [
      {
        title: "D'où vient l'allure estimée",
        points: [
          "Le RPE écrit dans la note du bloc ou la consigne du groupe : « RPE 2-3 » compte comme de la zone 2.",
          "Sinon, un mot de la note (footing, EF, tempo, seuil, VMA…), la zone de fréquence cardiaque, le type de bloc (échauffement, récup, retour au calme en EF) ou le type de séance (footing en zone 2, seuil en SV1…).",
          "L'allure retenue est celle de l'athlète (ses 7 allures, ou celle que vous avez fixée) ; sans VMA ni vitesse critique, celle d'un coureur loisir (zone 2 à 10,5 km/h).",
          "« ≈ » signale qu'une partie du total est estimée ; un total sans « ≈ » vient uniquement d'allures et de distances programmées.",
        ],
      },
    ],
  },
  {
    id: "2026-11-29-feu-sans-charge",
    date: "2026-11-29",
    kind: "fix",
    title: "Le feu du matin ne dépend plus de la charge",
    summary: "Le feu vert / orange / rouge dit seulement comment l'athlète va ce matin : ses ressentis et sa montre. Un athlète en pleine forme n'est plus en orange à cause de sa charge.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "La charge au-dessus du prévu, la hausse des kilomètres, la monotonie et la contrainte ne colorent plus le feu : ce sont vos indicateurs, ils restent dans le suivi de charge.",
          "Le feu reste orange pour une douleur, une envie ou une fatigue en baisse, une FC de repos ou une VFC hors habitude, et passe au rouge si ça se répète.",
          "Barre de gauche repliée : seul votre avatar reste en bas, la déconnexion est dans Réglages.",
        ],
      },
    ],
  },
  {
    id: "2026-11-29-sept-allures",
    date: "2026-11-29",
    kind: "feature",
    title: "Les 7 allures de course de chaque athlète",
    summary: "Le profil sportif donne les 7 allures de l'athlète, de l'endurance fondamentale au sprint, et l'athlète voit en séance à quelle allure correspond sa cible.",
    sections: [
      {
        title: "Profil sportif › Références",
        points: [
          "Endurance fondamentale, zone 2, SV1, tempo, SV2, VO2max et VMA / sprint, en min/km et en km/h.",
          "Calculées depuis le seuil 1 et la vitesse critique (EF 80–90 % du seuil 1, zone 2 90–100 %, SV1 autour du seuil 1, tempo entre seuil 1 et VC, SV2 autour de la VC) et depuis la VMA (VO2max 95–100 %, sprint 100–110 %).",
          "Sans vitesse critique, elles se calculent en % de VMA.",
          "Le crayon fixe une allure à la main pour cet athlète (par exemple SV1 à 4:45/km) ; la croix la rend au calcul.",
        ],
      },
      {
        title: "Côté athlète",
        points: [
          "Sur un bloc avec une allure ou un % de VMA, l'athlète lit « ≈ allure SV1 » (ou EF, tempo…) sous la cible, avec ses propres valeurs.",
        ],
      },
    ],
  },
  {
    id: "2026-11-29-commentaire-seance-montre",
    date: "2026-11-29",
    kind: "feature",
    title: "Séance faite avec la montre : le commentaire de l'athlète",
    summary:
      "Quand une séance d'énergie est faite avec une montre Garmin ou COROS, votre athlète peut la commenter et modifier son commentaire, et vous le lisez sans chercher.",
    sections: [
      {
        title: "Pour vos athlètes",
        points: [
          "Sur la séance reçue de la montre, « Noter ma séance » enregistre la difficulté ressentie et un commentaire.",
          "Une fois la séance notée, son retour reste affiché sur le même écran, avec « Modifier mon retour ».",
        ],
      },
      {
        title: "Pour vous",
        points: [
          "L'écran de l'activité réalisée affiche « Retour de [prénom] » (difficulté et commentaire), y compris quand vous l'ouvrez depuis les Retours.",
          "Dans les Retours, le commentaire s'affiche directement sur la carte de la séance faite avec la montre, sans clic.",
        ],
      },
    ],
  },
  {
    id: "2026-11-29-km-course-previsionnel",
    date: "2026-11-29",
    kind: "feature",
    title: "Course : les km prévus de la semaine à côté des km réalisés",
    summary:
      "Quand vous programmez des séances de course, l'app calcule les km prévus de la semaine et les affiche à côté du volume réalisé : « 18,4 / 32 km prévus ».",
    sections: [
      {
        title: "Le calcul",
        points: [
          "Un bloc en distance compte sa distance ; un bloc en durée compte durée × allure (allure cible, % VMA ou VC de l'athlète).",
          "Un bloc en zone de fréquence cardiaque prend la vitesse de sa zone, calculée sur la vitesse critique de l'athlète.",
          "Quand l'allure est introuvable (effort sans cible, % VMA sans VMA…), aucun km n'est inventé : la séance est signalée « dont 1 séance sans allure ».",
        ],
      },
      {
        title: "Où le voir",
        points: [
          "Sous la semaine du planning, carte « Volume course ».",
          "Dans le volume de course à pied de la fiche athlète, et sur le profil de l'athlète.",
          "Dans la tuile « Course à pied » des Retours, sur ordinateur et sur téléphone.",
        ],
      },
    ],
  },
  {
    id: "2026-11-29-statuts-seance-restes",
    date: "2026-11-29",
    kind: "fix",
    title: "Statut des séances : les derniers écrans alignés",
    summary:
      "Le planning sur ordinateur, les accueils, l'historique et le détail d'une journée affichent maintenant le même statut que Retours et le téléphone.",
    sections: [
      {
        title: "Ce qui est corrigé",
        points: [
          "Planning sur ordinateur : une séance rapprochée d'une activité de la montre (même à confirmer) s'affiche « Faite », et non plus « Manquée ».",
          "Détail d'une journée, récapitulatif de séance, accueil, historique des séances et microcycles : partout « À faire », « Faite », « Manquée » ou « Annulée ».",
          "Kiné, nutri ou coach adjoint sans accès au programme : une séance passée non validée s'affiche « Passée », sans dire si elle a été faite à la montre.",
          "La note de forme sur 100 ne prend plus de couleur ; seul le feu du matin en porte une.",
        ],
      },
    ],
  },
  {
    id: "2026-11-29-seance-apercu-relecture",
    date: "2026-11-29",
    kind: "feature",
    title: "Séance athlète : consulter, faire, relire",
    summary:
      "Sur le téléphone de vos athlètes, l'écran de séance distingue maintenant la séance qu'on regarde, celle qu'on fait et celle qu'on relit.",
    sections: [
      {
        title: "Ce qui change pour vos athlètes",
        points: [
          "Ouvrir une séance à faire, même depuis un lien partagé, montre l'aperçu : le chrono et la saisie démarrent seulement avec « Démarrer la séance ».",
          "Une séance faite se relit d'un coup d'œil : bilan en tête (durée si connue, RPE, tonnage, séries), puis charges × répétitions de chaque exercice.",
          "« Annuler la complétion » passe dans le menu ⋯ en haut de l'écran, avec une confirmation : fini le gros bandeau en bas.",
          "La saisie pendant la séance ne change pas, hors ligne compris.",
        ],
      },
    ],
  },
  {
    id: "2026-11-29-wellness-frise-periode",
    date: "2026-11-29",
    kind: "feature",
    title: "Wellness : une seule frise pour toute la période",
    summary:
      "Dans Retours › Wellness › Détails, le choix 7 j / 28 j / 3 mois s'applique maintenant à tout : ressenti, douleur, courbatures, jours malade et alertes s'alignent sur la même frise de dates.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Une ligne par donnée, alignée jour par jour : on voit d'un coup d'œil si la douleur monte quand le ressenti baisse.",
          "Sur 3 mois, une colonne par semaine (douleur la plus forte, nombre de jours de courbatures) pour rester lisible.",
          "La note de douleur est écrite au-dessus de chaque point, aussi sur 28 jours.",
          "Cliquez sur un jour pour voir sous la frise tout ce qu'il s'est passé : ressenti et ses 6 notes, douleur et zones, courbatures, zones et séance de la veille, malade, alertes.",
          "Cliquez sur « Ressenti » pour déplier les 6 questions.",
          "Les courbatures par zone et après les séances suivent aussi la période choisie.",
        ],
      },
    ],
  },
  {
    id: "2026-11-29-statuts-seance-unifies",
    date: "2026-11-29",
    kind: "fix",
    title: "Le statut d'une séance est le même sur tous les écrans",
    summary:
      "Une séance affiche désormais un seul des quatre statuts, avec le même mot et la même pastille partout : À faire, Faite, Manquée ou Annulée. Le nombre de séances faites est aussi le même partout.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Une séance passée qui n'a pas été faite s'affiche « Manquée » (pastille orange) dans Retours, le Planning, le Programme de l'athlète et chez le staff, au lieu de « Planifiée » ou « Prévue ».",
          "Une séance faite avec la montre compte comme « Faite », y compris dans Retours et le Planning sur téléphone.",
          "Le chiffre « Séances » du planning sur téléphone indique les séances faites sur les séances prévues de la semaine, comme dans Retours.",
        ],
      },
    ],
  },
  {
    id: "2026-11-29-feu-verdict-unique",
    date: "2026-11-29",
    kind: "feature",
    title: "Un seul verdict de forme : le feu du matin, partout pareil",
    summary:
      "Le feu vert, orange ou rouge est désormais le seul verdict de forme, avec sa phrase. Vous et l'athlète voyez le même, et il n'y a plus de couleur ou de conseil qui le contredit à côté.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Accueil (ordinateur et téléphone) : les alertes wellness suivent le feu de l'athlète. Feu orange ou rouge = une alerte avec la phrase du feu ; feu vert = pas d'alerte.",
          "Si l'athlète n'a pas encore ouvert l'app ce matin, son feu n'est pas encore connu : l'alerte habituelle (écart à son habitude) reste affichée.",
          "Retours : la note /100 et les tuiles (VFC, FC de repos, ressenti, courbatures) restent en détail, sans couleur de verdict.",
          "Chez l'athlète, la carte wellness d'Aujourd'hui affiche le feu et sa phrase ; la note /100 passe en petit dessous.",
        ],
      },
    ],
  },
  {
    id: "2026-11-29-clic-seance-montre",
    date: "2026-11-29",
    kind: "feature",
    title: "Une séance faite avec la montre s'ouvre directement sur la sortie réalisée",
    summary:
      "Quand une séance prévue a été faite avec une montre Garmin ou COROS, un clic dessus ouvre la sortie réalisée (fréquence cardiaque, allure, tours), comme si vous cliquiez sur l'activité elle-même.",
    sections: [
      {
        title: "Où ça marche",
        points: [
          "Planning, en vue semaine comme en vue mois, sur ordinateur et sur téléphone.",
          "Programmation sur téléphone, et les Retours (semaine, jour et détail des séances), pour les séances marquées « Réalisée — montre ».",
          "Une séance rapprochée automatiquement mais pas encore confirmée s'ouvre de la même façon.",
        ],
      },
      {
        title: "Le programme prévu reste à un clic",
        points: [
          "En haut de la sortie, « Voir le prévu » affiche le programme de la séance et « Modifier la séance » ouvre son éditeur.",
          "Une séance sans montre, ou de musculation, s'ouvre comme avant.",
        ],
      },
    ],
  },
  {
    id: "2026-11-29-video-exercice-seance",
    date: "2026-11-29",
    kind: "feature",
    title: "La vidéo de chaque exercice, directement dans la séance",
    summary:
      "Quand vous programmez une séance de musculation, chaque exercice a maintenant un petit bouton lecture : vous vérifiez la vidéo d'un clic et vous la changez sans passer par la banque d'exercices.",
    sections: [
      {
        title: "Voir la vidéo",
        points: [
          "Le bouton ▶ à droite de chaque exercice ouvre sa vidéo de démonstration. Il est en couleur quand l'exercice a une vidéo, grisé quand il n'en a pas.",
          "« Ouvrir sur YouTube » l'affiche en grand dans un nouvel onglet.",
        ],
      },
      {
        title: "Changer ou ajouter la vidéo",
        points: [
          "« Modifier la vidéo » : collez un lien YouTube (vidéo, Short, live), l'aperçu se met à jour avant d'enregistrer.",
          "Coach certifié : la vidéo change dans la banque, pour toutes les séances qui utilisent cet exercice.",
          "Sinon, la vidéo est enregistrée pour cette séance seulement : votre athlète la voit à la place de celle de la banque. Vous pouvez revenir à la vidéo de la banque à tout moment.",
        ],
      },
    ],
  },
  {
    id: "2026-11-29-evenements-soin-rdv",
    date: "2026-11-29",
    kind: "feature",
    title: "Vos athlètes notent leurs rendez-vous kiné comme des événements",
    summary:
      "Un rendez-vous kiné, ostéo ou médecin s'ajoute maintenant comme un événement de la semaine : il apparaît dans votre planning sans compter comme une séance faite.",
    sections: [
      {
        title: "Côté athlète",
        points: [
          "Le « + » d'un jour de la semaine propose « Entraînement libre », « Événement » et « Compétition ». Le même choix existe en touchant un jour sur l'accueil.",
          "Deux nouveaux types d'événement : « Soin » (kiné, ostéo, médecin) et « Rendez-vous ». Par défaut, ils ne rendent pas l'athlète indisponible ; il peut le cocher.",
          "« Activité libre » devient « Entraînement libre », pour qu'un rendez-vous ne soit plus saisi comme un entraînement.",
        ],
      },
      {
        title: "Côté coach",
        points: [
          "L'événement s'affiche sur le jour dans le planning de l'athlète.",
          "Il ne valide aucune séance et n'entre ni dans la charge, ni dans les statistiques, ni dans le suivi des séances faites.",
        ],
      },
    ],
  },
  {
    id: "2026-11-29-annuler-seance",
    date: "2026-11-29",
    kind: "fix",
    title: "Une séance lancée par erreur peut être annulée",
    summary:
      "Un athlète qui démarre une séance par erreur peut maintenant l'annuler : ce qu'il avait commencé à saisir est effacé et la séance reste à faire dans son programme.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "« Annuler la séance » se trouve en bas d'une séance de musculation en cours, dans la fenêtre « Terminer la séance », sur le rappel « Séance non terminée » et sur l'écran « Noter ma séance » d'une séance d'énergie.",
          "Une confirmation est demandée avant d'effacer quoi que ce soit. Votre adaptation du jour est gardée.",
          "Une séance déjà validée, notée ou reliée à une activité de montre ne peut pas être annulée.",
        ],
      },
    ],
  },
  {
    id: "2026-11-29-wellness-douleur-7-jours",
    date: "2026-11-29",
    kind: "feature",
    title: "Wellness : la courbe de douleur de la semaine",
    summary:
      "Dans Retours › Wellness › Détails, une petite courbe montre la douleur notée chaque matin du lundi au dimanche : pratique pour suivre un athlète blessé ou malade.",
    sections: [
      {
        title: "Ce que vous voyez",
        points: [
          "Une courbe de 0 à 10, avec la note de chaque jour en petit dessous (« — » si le wellness n'est pas rempli).",
          "Chaque point prend la couleur du feu : vert sous 4, orange à 4 et plus, rouge si la douleur était déjà à 4 et plus la veille.",
          "Survolez un jour pour voir les zones douloureuses et s'il était malade.",
        ],
      },
    ],
  },
  {
    id: "2026-11-29-archiver-seances-programme",
    date: "2026-11-29",
    kind: "feature",
    title: "Archiver une séance du programme d'un athlète",
    summary:
      "Une séance de musculation que l'athlète ne fait plus peut être archivée : elle quitte son programme et son calendrier à venir, sans perdre ce qu'il a déjà fait.",
    sections: [
      {
        title: "Où le trouver",
        points: [
          "Athlète → Programmation → Musculation : bouton « Archiver » (icône boîte) sur chaque séance, à côté de « Supprimer ».",
          "Le filtre « Archivées » les retrouve ; « Désarchiver » la remet dans le programme.",
        ],
      },
      {
        title: "Ce qui se passe",
        points: [
          "Les séances à venir (à partir de demain) quittent le calendrier de l'athlète ; celles faites, commencées ou notées restent avec leurs retours.",
          "Désarchiver ne replace pas les séances retirées : utilisez « Placer dans le planning » si besoin.",
        ],
      },
    ],
  },
  {
    id: "2026-11-29-retours-seances-montre",
    date: "2026-11-29",
    kind: "fix",
    title: "Retours : les séances faites avec la montre sont comptées",
    summary:
      "Le compteur « Séances » de l'onglet Retours oubliait les séances de course faites montre au poignet mais pas validées dans l'app. Elles sont maintenant comptées comme réalisées.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Une séance énergie marquée « réalisée — montre » compte désormais dans « Séances réalisées / prévues », en vue semaine comme en vue mois, et dans « Énergie faites » du détail.",
          "Une séance que l'athlète a choisi de sauter ne compte plus dans le total prévu.",
        ],
      },
    ],
  },
  {
    id: "2026-11-28-suivi-femme",
    date: "2026-11-28",
    kind: "feature",
    title: "Suivi de la femme : cycle et bilan d'entrée",
    summary:
      "Activez-le pour une athlète : son wellness du matin ajoute deux questions sur le cycle, et vous voyez quand une séance allégée peut l'aider et quand l'orienter.",
    sections: [
      {
        title: "Où l'activer",
        points: [
          "Profil de l'athlète → Général → « Suivi de la femme ». Désactivé par défaut, à activer athlète par athlète.",
          "Elle reçoit sur son accueil un bilan d'entrée de 2 minutes (contraception hormonale oui ou non, régularité, quelques signes à surveiller), à revoir tous les 3 mois.",
        ],
      },
      {
        title: "Ce que vous voyez",
        points: [
          "Sous le feu du matin, un « Point d'attention » quand ses symptômes du cycle sont inhabituels pour elle. La couleur du feu et le score ne changent pas.",
          "Retours → Wellness : les règles et les symptômes des 90 derniers jours, la longueur de ses cycles.",
          "Des alertes « à orienter » (pas de règles depuis 3 mois, cycles très courts ou très longs, fuites urinaires…) avec « C'est fait » une fois la discussion eue.",
        ],
      },
      {
        title: "Bon à savoir",
        points: [
          "Aucune phase du cycle ni programme par phase : on adapte la séance du jour à ce qu'elle ressent.",
          "Visible par elle, vous et son co-coach. Ni le staff ni l'IA n'y ont accès.",
          "Tous vos athlètes valideront une fois le texte d'accord mis à jour.",
        ],
      },
    ],
  },
  {
    id: "2026-11-28-masquer-seances",
    date: "2026-11-28",
    kind: "feature",
    title: "Masquer des séances de vos bibliothèques",
    summary:
      "Une séance dont vous ne vous servez plus peut être masquée : elle sort de vos listes et des choix de séances, sans être supprimée.",
    sections: [
      {
        title: "Où le trouver",
        points: [
          "Bibliothèque → Musculaire, Énergétique ou Spécifique : « Masquer » à côté de « Supprimer » sur chaque séance.",
          "Aussi dans « Depuis la banque » de la programmation muscu et dans les séances énergie / spécifiques d'un athlète.",
          "Le filtre « Masquées » les retrouve ; « Réafficher » les remet dans la liste.",
        ],
      },
      {
        title: "Ce qui ne change pas",
        points: [
          "Les séances déjà programmées ou faites par vos athlètes restent dans leur calendrier, avec leurs retours.",
        ],
      },
    ],
  },
  {
    id: "2026-11-25-partage-photos-iphone",
    date: "2026-11-25",
    kind: "fix",
    title: "La story partagée s'enregistre dans les Photos du téléphone",
    summary:
      "Sur téléphone, « Enregistrer » ne range plus l'image dans Fichiers : il ouvre le menu du téléphone, où « Enregistrer l'image » la met dans Photos.",
    sections: [
      {
        title: "Ce qui change pour vos athlètes",
        points: [
          "« Enregistrer » puis « Enregistrer l'image » : la story arrive dans les Photos, prête pour Instagram.",
          "Un appui long sur l'aperçu propose aussi « Ajouter à Photos ».",
          "À l'ordinateur, rien ne change : l'image se télécharge.",
        ],
      },
    ],
  },
  {
    id: "2026-11-25-partage-seance-partout",
    date: "2026-11-25",
    kind: "feature",
    title: "Le partage en story se trouve maintenant partout",
    summary:
      "Vos athlètes n'ont plus besoin d'ouvrir la séance pour la partager : le bouton partager est sur chaque carte de séance.",
    sections: [
      {
        title: "Où vos athlètes le trouvent",
        points: [
          "Accueil : sur la carte de la séance du jour, et sur le récapitulatif « Séance terminée » une fois la journée faite.",
          "Aperçu du jour : sur chaque séance de la journée.",
          "Programme : sur chaque séance de la semaine, prévue, faite ou manquée, y compris quand elle a été faite avec la montre, et dans le détail de la séance.",
          "Musculation, énergie et spécifique : la séance prévue, ou la séance faite avec ses vraies séries et les données de la montre.",
        ],
      },
    ],
  },
  {
    id: "2026-11-25-partage-seance-story",
    date: "2026-11-25",
    kind: "feature",
    title: "Vos athlètes partagent leur séance en story, avec votre nom",
    summary:
      "Une image au format story (Instagram, WhatsApp, Messages) de la séance prévue ou faite, signée discrètement « Programmé par » et votre prénom.",
    sections: [
      {
        title: "Ce qui change pour vos athlètes",
        points: [
          "À la fin d'une séance, après la note d'effort, un écran « Bravo ! » propose de partager la séance. « Plus tard » ferme sans rien partager.",
          "Le bouton partager est aussi en haut de chaque séance, prévue ou faite : musculation, énergie et spécifique (HYROX, WOD).",
          "Musculation faite : les séries réellement faites, les records battus mis en avant en or, l'effort ressenti. Jamais de tonnage ni de durée.",
          "Énergie faite avec une montre : distance, allure de chaque répétition, temps dans les zones. Spécifique : le temps de chaque segment et l'écart au prévu. Sans montre : la séance prévue, cochée.",
          "L'athlète choisit d'afficher ou non son prénom, ses charges et votre nom (prénom + initiale). Tout tient toujours dans l'image, même une séance très longue.",
          "Option « Mon objectif » : un compte à rebours en haut de l'image vers la compétition choisie (« J-180 · HYROX Paris »), compté depuis le jour de la séance.",
          "L'image est créée sur le téléphone : rien n'est envoyé à Agon.",
        ],
      },
    ],
  },
  {
    id: "2026-11-22-icone-video-exercice",
    date: "2026-11-22",
    kind: "fix",
    title: "Le bouton vidéo d'un exercice se reconnaît enfin",
    summary:
      "Quand un exercice de la banque a une vidéo, vos athlètes voient maintenant un bouton lecture ▶ à côté de son nom, au lieu d'un petit carré vide.",
    sections: [
      {
        title: "Ce qui change pour vos athlètes",
        points: [
          "Pendant la séance, un bouton ▶ à côté du nom de l'exercice ouvre sa vidéo, superset compris.",
        ],
      },
    ],
  },
  {
    id: "2026-11-19-modifier-competition-telephone",
    date: "2026-11-19",
    kind: "feature",
    title: "Une compétition se modifie aussi depuis le téléphone",
    summary:
      "Nom, date, importance ou lieu d'une compétition : vous et vos athlètes pouvez les corriger sur téléphone, sans la supprimer pour la recréer.",
    sections: [
      {
        title: "Ce qui change pour vous",
        points: [
          "Sur téléphone, dans le planning d'un athlète, touchez une compétition puis « Modifier » : le formulaire s'ouvre pré-rempli.",
          "L'athlète a le même bouton dans « Mes compétitions », sous « ⋯ ». Vous voyez le changement sur son planning.",
          "Une date de fin (compétition sur plusieurs jours) peut maintenant être retirée.",
          "Sur ordinateur, rien ne change : « Modifier » reste dans la fiche de la compétition du planning.",
        ],
      },
    ],
  },
  {
    id: "2026-11-17-assistant-cree-exercice-banque",
    date: "2026-11-17",
    kind: "feature",
    title: "Votre assistant Claude peut ajouter un exercice à votre banque, avec sa vidéo",
    summary:
      "Quand un exercice manque dans la banque, l'assistant peut le créer avec sa vidéo YouTube et l'utiliser tout de suite dans une séance : l'athlète a le bouton vidéo.",
    sections: [
      {
        title: "Ce qui change pour vous",
        points: [
          "La proposition de l'assistant affiche « Nouvel exercice dans la banque : <nom> (vidéo) » avant que vous l'appliquiez.",
          "L'exercice n'est créé que si vous appliquez la proposition. Coach certifié : il rejoint la banque commune ; sinon, il reste dans votre banque.",
          "Annuler la proposition retire l'exercice, sauf s'il sert déjà ailleurs : il reste alors, et l'assistant vous le dit.",
          "Si l'exercice existe déjà, l'assistant lui ajoute sa vidéo au lieu d'en créer un second.",
        ],
      },
    ],
  },
  {
    id: "2026-11-17-fix-ia-date-naissance-pas-coupee",
    date: "2026-11-17",
    kind: "fix",
    title: "Date de naissance : l'IA n'est finalement pas coupée le 22 novembre",
    summary:
      "Contrairement à ce qu'annonçait la nouveauté du 14 novembre, un athlète sans date de naissance garde l'accès aux analyses par IA après le 21 novembre.",
    sections: [
      {
        title: "Ce qui change pour vous",
        points: [
          "Le message « d'ici le 21 novembre pour garder l'IA » n'est plus affiché à vos athlètes.",
          "La date de naissance reste demandée une fois à chaque athlète qui ne l'a pas encore renseignée, et la mention sur sa fiche (Profil, bloc Identité) reste en place.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-fix-moins-de-requetes",
    date: "2026-11-16",
    kind: "fix",
    title: "Ouverture plus rapide, serveur moins sollicité",
    summary:
      "L'accueil de l'athlète et la fiche athlète demandent beaucoup moins de choses au serveur à l'ouverture : l'app s'affiche plus vite et reste plus stable aux heures chargées.",
    sections: [
      {
        title: "Ce qui change pour vous",
        points: [
          "Les données de l'athlète arrivent en quelques requêtes groupées au lieu de plusieurs dizaines.",
          "Revenir sur l'onglet de l'app ne recharge plus tout : seules les données de plus de 5 minutes sont relues.",
          "Une modification faite par votre athlète peut mettre jusqu'à 5 minutes à apparaître chez vous (et inversement). Pour la voir tout de suite : rechargez la page.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-hyrox-verdict-carte-partage",
    date: "2026-11-16",
    kind: "feature",
    title: "HYROX : le verdict de chaque course, et une carte à partager pour l'athlète",
    summary:
      "En haut de l'analyse d'une course : le niveau de l'athlète dans toute sa catégorie, ses points forts et ses freins, et le temps encore à gagner. L'athlète peut en faire une image pour ses réseaux.",
    sections: [
      {
        title: "Le verdict",
        points: [
          "Niveau : « top X % » de toute la catégorie sur le chrono (arrondi vers le haut), avec un palier (Élite, Très haut niveau, Avancé, Confirmé, En progression), la place et l'objectif du jour.",
          "Profil : une phrase qui résume la course (par exemple « Profil ergo : très forte sur les machines, freinée par les charges lourdes »), puis les points forts et les freins, station par station.",
          "Marge : le chrono possible avec les leviers de la course, qui n'est pas une prédiction.",
          "Pas de rang pour une simulation ni pour une catégorie sans données de référence : le verdict parle alors seulement de l'objectif.",
        ],
      },
      {
        title: "La carte à partager (athlète)",
        points: [
          "Format post ou story, avec le chrono, le « top X % », le radar des stations, les points forts et le frein.",
          "L'athlète choisit d'afficher ou non son nom, sa place et le chrono possible ; le frein et la source du classement restent toujours sur la carte.",
          "Seul l'athlète crée sa carte, sur son téléphone : rien n'est envoyé.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-competition-courbe-fc",
    date: "2026-11-16",
    kind: "feature",
    title: "Compétition : la sortie de la montre et sa courbe FC, directement depuis la compétition",
    summary:
      "Le jour J et après, la compétition affiche la sortie de la montre (Garmin, COROS ou fichier) avec sa courbe de fréquence cardiaque. On peut choisir une autre sortie, et l'analyse HYROX suit.",
    sections: [
      {
        title: "Dans la compétition",
        points: [
          "Coach : fiche de la compétition et panneau du jour du planning. Athlète : carte de la compétition (Aujourd'hui, Programme).",
          "La sortie proposée est la plus longue du jour ou la plus proche du chrono HYROX ; « C'est bien la course » la confirme, « Choisir une autre sortie » en prend une autre (l'échauffement par exemple).",
          "Mini-courbe de FC avec FC moyenne et maximale ; « Voir la séance » ouvre la séance complète (zones, tours).",
        ],
      },
      {
        title: "HYROX : une seule saisie",
        points: [
          "La sortie choisie depuis la compétition est celle de l'analyse de course HYROX, et inversement.",
          "Le dernier choix gagne : changer de sortie depuis la compétition remet le recalage de la montre en automatique (réglable ensuite dans l'analyse).",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-fix-bilan-semaine-course-velo",
    date: "2026-11-16",
    kind: "fix",
    title: "Bilan de la semaine : course à pied et vélo séparés",
    summary: "Les kilomètres du bilan de la semaine ne mélangent plus la course et le vélo.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Le bilan de la semaine affiche d'abord les kilomètres de course à pied, puis ceux de vélo s'il y en a. Une sortie vélo de 40 km ne gonfle plus le volume de course.",
          "Les bilans déjà envoyés gardent leur distance totale d'origine.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-modifier-tours-tableau",
    date: "2026-11-16",
    kind: "feature",
    title: "Modifier les tours : tout le tableau se corrige, et le graphique se zoome",
    summary:
      "Sur une séance de montre (course, vélo, rameur…), « Modifier les tours » rend chaque case du tableau modifiable, sauf la FC. On ajoute, supprime ou découpe des tours, et on zoome sur la courbe pour placer une limite à la seconde près.",
    sections: [
      {
        title: "Le tableau des tours",
        points: [
          "Nom, type (Échauffement, Effort, Récupération, Retour au calme), durée, distance, allure, allure max, cadence, D+ et D− se tapent directement dans le tableau.",
          "Une allure tapée recalcule la distance du tour ; une durée tapée déplace la limite du tour sur la courbe, le tour suivant suit.",
          "La FC reste celle de la montre (cadenas). Une case corrigée porte un point doré ; au survol, la valeur d'avant.",
          "La ligne Total et les chiffres clés de la séance suivent les tours corrigés. Le volume de la semaine et la charge gardent les données de la montre.",
        ],
      },
      {
        title: "Ajouter, supprimer, découper",
        points: [
          "« Tour à la main » ajoute un tour sans montre (montre oubliée ou arrêtée) : durée, distance et type tapés, sans FC.",
          "« Supprimer » rend le temps du tour au tour précédent.",
          "Couper et fusionner fonctionnent comme avant ; « Revenir aux tours de la montre » annule tout, les données de la montre ne sont jamais effacées.",
        ],
      },
      {
        title: "Zoomer sur le graphique",
        points: [
          "Ordinateur : glisser sur la courbe, ou la molette en mode modification (⌘ / Ctrl + molette en lecture). Boutons + / − et « Toute la séance ».",
          "Téléphone : pincer, ou les boutons + / −. La vue d'ensemble sous le graphique se glisse pour se déplacer.",
          "Votre athlète et vous (ou le co-coach) pouvez modifier les tours.",
          "Quand vous modifiez ses tours, votre athlète voit une petite mention « Tours modifiés par ton coach » sous le tableau, sans notification.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-fix-ajouter-exercice-seance",
    date: "2026-11-16",
    kind: "fix",
    title: "L'athlète peut de nouveau ajouter un exercice imprévu pendant sa séance",
    summary: "Un exercice fait en plus du programme se note maintenant pendant la séance de musculation, et vous le voyez dans la séance réalisée.",
    sections: [
      {
        title: "Côté athlète",
        points: [
          "En bas de la séance, « + Ajouter un exercice » : il cherche dans la banque d'exercices ou tape un nom libre s'il ne le trouve pas.",
          "L'exercice arrive avec une série à remplir (charge, reps, RIR) ; « + Série bonus » pour les suivantes.",
          "Ajouté par erreur ? « Retirer cet exercice » tant qu'aucune série n'est remplie.",
        ],
      },
      {
        title: "Côté coach",
        points: [
          "Dans le planning, le récap « Prévu vs Réalisé » montre l'exercice sous « Ajouté par l'athlète », avec ses séries.",
          "Il compte dans le badge « modifs » et dans les Retours (« +1 exercice ajouté ») ; votre programme, lui, ne change pas.",
          "Choisi dans la banque, il alimente aussi les records de l'athlète.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-hyrox-ma-saison-profil-effort",
    date: "2026-11-16",
    kind: "feature",
    title: "HYROX : Ma saison refaite, et le profil d'effort de chaque course",
    summary:
      "L'athlète suit sa saison course après course contre ses objectifs. Un radar montre, station par station, son rang parmi toute sa catégorie et son niveau contre l'objectif de la course.",
    sections: [
      {
        title: "Ma saison (athlète)",
        points: [
          "Choix de la saison en haut de page, avec les objectifs de saison que tu as fixés.",
          "Dernière course, chrono saison après saison, écart à l'objectif par station et par course, et la meilleure stratégie de la dernière course.",
          "Leviers de la saison : le temps à gagner en moyenne par course ; un levier qui revient sur 2 courses sur 3 est marqué « récurrent ».",
        ],
      },
      {
        title: "Profil d'effort",
        points: [
          "Radar à deux toiles, chacune masquable : le rang de l'athlète parmi toute sa catégorie, et son niveau contre l'objectif de la course.",
          "Tableau par station : son temps, le temps des 1 % les plus rapides de la catégorie, son rang et son niveau.",
          "Dans Ma saison côté athlète, et dans l'onglet Radar de la fiche HYROX côté coach.",
        ],
      },
      {
        title: "Vues coach",
        points: [
          "Stations : chaque station de la dernière course contre son objectif (en % et en secondes), avec les leviers de la saison.",
          "Évolution : l'écart à l'objectif de chaque station, course après course, avec ce qui progresse et ce qui stagne.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-fix-affichages-telephone",
    date: "2026-11-16",
    kind: "fix",
    title: "Trois corrections d'affichage côté athlète",
    summary: "Le dernier bouton d'une page n'est plus caché, et la comparaison du volume de course est juste en début de semaine.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Quand le rappel « Séance non terminée » est affiché, l'athlète peut descendre jusqu'au dernier bouton de la page (par exemple « Voir le débrief » en HYROX) : il n'est plus caché dessous.",
          "Volume de course : la semaine en cours se compare à la semaine dernière au même jour, et plus à la semaine dernière complète. Un lundi matin n'affiche plus « −100 % ».",
          "Étapes d'une blessure sur téléphone : libellés courts (Réhab, Fin réhab, Réathlé), les mots ne sont plus coupés en deux.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-hyrox-objectif-saison",
    date: "2026-11-16",
    kind: "feature",
    title: "HYROX : l'objectif part du run moyen, et chaque saison a le sien",
    summary:
      "L'onglet « Plan de course » devient « Objectif » : un run moyen visé suffit pour obtenir les 17 cibles de la course. Un objectif de saison s'ajoute, et les courses sont rangées par saison.",
    sections: [
      {
        title: "Objectif d'une course",
        points: [
          "Choisis un run moyen (/km, hors Roxzone) ou un chrono visé : Agon en tire les 8 runs, les 8 stations et la Roxzone, d'après les athlètes qui courent à cette allure, dans la division choisie (solo et duo).",
          "Le run moyen est proposé : objectif de saison, sinon la dernière course de la même division ou le dernier bilan de tests validé (le plus récent).",
          "Boutons −5 s / +5 s pour ajuster l'allure, chaque cible reste modifiable. Chrono verrouillé : une cible modifiée est compensée sur les autres ; « Revenir au modèle » remet les 17 cibles calculées.",
        ],
      },
      {
        title: "Saisons",
        points: [
          "Une saison va du 15 août au 14 août (Saison 26/27).",
          "Objectif de saison : un run moyen visé par division, fixé dans l'onglet Objectif. Il pré-remplit l'objectif des prochaines courses de la saison ; l'athlète le voit en haut de « Ma saison ».",
          "La liste des courses est rangée par saison, la plus récente en haut. Une course déjà faite sans objectif reste jugée sur son run du jour.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-hyrox-meilleure-strategie",
    date: "2026-11-16",
    kind: "feature",
    title: "HYROX : « Et avec une meilleure stratégie ? »",
    summary:
      "Pour chaque course, le chrono possible en revenant à l'objectif, levier par levier, en secondes : ce qui se gagne le jour J et ce qui se construit à l'entraînement.",
    sections: [
      {
        title: "Dans l'analyse de course",
        points: [
          "L'onglet Gains devient « Stratégie » : ton chrono, le chrono possible et la cascade de l'un à l'autre, en deux groupes, Stratégie (départ trop rapide, régularité des runs, course après les sleds, run 8, Roxzone, no reps) puis Capacité (chaque station, allure de course).",
          "Chaque seconde de retard n'est comptée qu'une fois, et un point sous 10 s n'est pas cité. Un départ trop rapide se paie environ 2,5 fois plus tard : il est chiffré à part.",
          "Si les 8 passages en Roxzone sont saisis, les 3 plus longs sont cités.",
          "Montre liée : la FC (au-dessus de SV2) et la cadence expliquent un levier (pastille « Indice montre »), sans ajouter de secondes.",
        ],
      },
      {
        title: "Côté coach",
        points: [
          "Les leviers de l'onglet Course sont désormais calculés contre l'objectif de la course (plus contre la médiane de la catégorie), avec une proposition de travail et « Ajouter au programme ».",
          "Si un bilan de tests validé existe, le levier affiche l'axe qui dit la même chose (« Déjà dans ses axes »).",
          "Le débrief et Ma saison de l'athlète reprennent les leviers qui rapportent le plus et le chrono possible.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-competition-seance",
    date: "2026-11-16",
    kind: "feature",
    title: "Le jour J, la compétition se remplit comme une séance",
    summary:
      "Compétition ou match : l'athlète saisit son résultat, un lien, son RPE, son bilan et une éventuelle douleur, et la lie à l'activité de sa montre.",
    sections: [
      {
        title: "Côté athlète",
        points: [
          "Dès le jour de la compétition, « Remplir ma séance » sur la carte de la compétition (Aujourd'hui, Programme) : résultat libre (« 12e / 80 », « 3-1 »…), lien vers les résultats, RPE, ressenti, douleur de fin de séance.",
          "Les activités de la montre du jour (Garmin, COROS ou fichier importé) sont listées : Agon propose la plus longue (la course, l'échauffement étant plus court). L'athlète peut choisir l'autre.",
          "L'échauffement reste une activité à part : il compte dans la charge du jour, séparément de la course.",
          "Tant que rien n'est saisi, la compétition reste « à remplir » dans la fenêtre « À faire ».",
        ],
      },
      {
        title: "Côté coach",
        points: [
          "Résultat, RPE et lien s'affichent avec le bilan de l'athlète : Retours, panneau du jour du planning, fiche de la compétition.",
          "Dans le planning, la course rattachée apparaît comme une séance réalisée (ou à confirmer), avec la montre et l'attribution Garmin.",
          "Une douleur déclarée en fin de compétition devient une blessure (contexte « compétition ») ou met à jour celle déjà en cours sur la zone.",
          "HYROX : l'analyse de course reprend d'office l'activité liée à la compétition.",
        ],
      },
    ],
  },
  {
    id: "2026-11-15-assistant-douleurs-bilan-hebdo",
    date: "2026-11-15",
    kind: "feature",
    title: "Ton assistant Claude lit les douleurs et le bilan de la semaine",
    summary:
      "Pour un bilan de semaine complet : ton assistant IA voit maintenant la douleur et la maladie du matin, les zones douloureuses et les bilans hebdo de tes athlètes, s'ils l'acceptent.",
    sections: [
      {
        title: "Ce qu'il voit en plus",
        points: [
          "Chaque matin : douleur sur 10, zones de douleur et de courbatures, malade ou non, envie de s'entraîner.",
          "La douleur notée en fin de séance pour une blessure déclarée, avec sa zone.",
          "Le bilan de la semaine : les 5 notes, les engagements tenus ou non, ce qui a bloqué (moi, programme, vie), la douleur de la semaine et le feu du matin.",
          "Jamais les phrases écrites par l'athlète : ses commentaires restent dans Agon.",
        ],
      },
      {
        title: "L'accord de tes athlètes",
        points: [
          "La question sur l'IA est reposée à tes athlètes majeurs à leur prochaine ouverture d'Agon.",
          "Tant qu'un athlète n'a pas répondu, ton assistant continue de voir ce qu'il voyait avant, sans ces nouveautés.",
        ],
      },
      {
        title: "Le bilan de semaine",
        points: [
          "Demande « fais-moi le bilan de la semaine de Léa » : il compare la semaine aux 4 précédentes (charge, sommeil, fatigue, douleurs zone par zone, bilan de l'athlète) et te propose 3 ajustements au plus.",
          "Télécharge le nouveau mode d'emploi ci-dessous et redonne-le à ton assistant.",
        ],
      },
    ],
    resources: [
      {
        label: "Mode d'emploi pour ton assistant IA",
        description: "À donner à Claude Code sur ton ordinateur, avec ta clé. Claude dans le navigateur (claude.ai) ne peut pas appeler l'API.",
        text: COACH_API_PROMPT,
        filename: COACH_API_PROMPT_FILENAME,
      },
    ],
  },
  {
    id: "2026-11-15-hyrox-course-contre-objectif",
    date: "2026-11-15",
    kind: "feature",
    title: "HYROX : chaque course est analysée contre son objectif",
    summary:
      "L'analyse d'une course HYROX ne compare plus l'athlète à la médiane de sa catégorie : chaque segment est jugé contre l'objectif de la course, en secondes.",
    sections: [
      {
        title: "L'objectif de la course",
        points: [
          "C'est le plan de course s'il y en a un. Sinon, Agon construit l'objectif à partir de l'allure moyenne des 8 runs du jour : les stations, la Roxzone et la forme des runs attendues chez les athlètes qui courent à cette allure.",
          "En haut de l'analyse : le chrono, puis l'écart à l'objectif (en avance, dans l'objectif ou en retard), avec l'allure de run visée.",
        ],
      },
      {
        title: "Segment par segment",
        points: [
          "La frise et le tableau des 17 segments montrent l'objectif et l'écart de chaque segment : vert en avance, gris dans l'objectif (2 % de marge), orange en retard.",
          "Un run 1 nettement plus rapide que prévu est signalé « départ rapide », jamais comme un point fort.",
          "Points forts, points à travailler et « où gagner du temps » sont comptés en secondes contre l'objectif.",
          "Côté coach, « Comparer à » propose l'objectif ou la course précédente.",
        ],
      },
      {
        title: "Ce qui disparaît",
        points: [
          "Les positions « top x % » calculées, les couleurs fort / dans la norme / à travailler, le profil runner / hybride et l'équivalence de chrono entre catégories. Seul le rang officiel de la course reste affiché.",
          "Dans Ma saison, le profil des stations devient l'écart de chaque station à l'objectif de la dernière course.",
        ],
      },
    ],
  },
  {
    id: "2026-11-15-volume-course-semaine",
    date: "2026-11-15",
    kind: "feature",
    title: "Volume de course : 12 semaines, et toutes les sorties d'une semaine d'un geste",
    summary:
      "Le graphique des km de course par semaine est plus lisible, et un clic (ou un toucher sur téléphone) sur une semaine affiche toutes ses sorties.",
    sections: [
      {
        title: "Le graphique",
        points: [
          "12 semaines au lieu de 8, avec la moyenne des semaines terminées en pointillé et la semaine en cours mise en avant.",
          "Une semaine sans course s'affiche « — », jamais 0 km.",
        ],
      },
      {
        title: "Les sorties de la semaine",
        points: [
          "En tête : le total de la semaine en grand, sa durée, son dénivelé, l'écart avec la semaine précédente (en km et en %), et une frise des 7 jours qui montre quand l'athlète a couru.",
          "Chaque sortie avec son nom, son jour, sa distance, sa durée, son allure, son D+ et d'où elle vient (montre, fichier importé, saisie). Un clic ouvre son détail.",
          "Le vélo, la natation ou le HYROX de la semaine apparaissent à part, hors du total de course.",
          "Les flèches passent d'une semaine à l'autre. Dans Profil athlète → Général, et dans le profil de l'athlète.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-inscription-sur-invitation",
    date: "2026-11-16",
    kind: "feature",
    title: "Inscription des coachs sur invitation",
    summary:
      "On ne peut plus s'inscrire comme coach sans y être invité. Si vous êtes certifié, vous pouvez inviter un confrère depuis la page Coachs.",
    sections: [
      {
        title: "Inviter un coach",
        points: [
          "Page Coachs › Inviter un coach : entrez son e-mail, le lien est copié, envoyez-le-lui.",
          "Le lien ne marche qu'avec cet e-mail, une seule fois, pendant 7 jours. Vous pouvez l'annuler tant qu'il n'a pas servi.",
          "La liste montre où en est chaque invitation : en attente, inscrit, expirée ou annulée.",
        ],
      },
      {
        title: "Vos athlètes et votre staff",
        points: [
          "Rien ne change pour eux : un athlète s'inscrit toujours avec votre code coach, un professionnel du staff avec le lien d'invitation que vous lui envoyez.",
          "Ces codes et ces liens sont maintenant vérifiés par le serveur au moment de l’inscription.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-echelle-douleur",
    date: "2026-11-16",
    kind: "fix",
    title: "Échelle de douleur : des mots plus justes pour les petites notes",
    summary:
      "Sur l'échelle de 0 à 10, 1 se lit « petite gêne », 2 « gêne modérée », et la douleur commence à 3 (« douleur légère »).",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "0 aucune douleur · 1 petite gêne · 2 gêne modérée · 3 douleur légère · 4-5 douleur modérée · 6-7 douleur forte · 8-9 douleur très forte · 10 douleur insupportable.",
          "Les mêmes mots partout : carte douleur du matin, question douleur de fin de séance, blessures dans le profil et dans Retours.",
          "Les notes déjà saisies ne changent pas, seul leur libellé change.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-hyrox-chrono-final",
    date: "2026-11-16",
    kind: "fix",
    title: "HYROX : la frise de course finit au chrono officiel",
    summary:
      "La frise d'une course HYROX finissait quelques secondes après le chrono officiel. Elle s'arrête maintenant pile sur le temps officiel.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Les temps intermédiaires HYROX sont arrondis à la seconde : leur somme dépasse souvent le chrono de quelques secondes. Les runs et stations gardent leur temps officiel, l'écart est absorbé par la roxzone.",
          "En collant un résultat, le chrono officiel (« Overall Time ») est reconnu même quand il est séparé de son temps par un simple espace : il n'est plus remplacé par la somme des temps intermédiaires.",
          "Une course déjà enregistrée avec la somme à la place du chrono : corrigez le chrono dans la course, la frise suit.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-etape-blessure",
    date: "2026-11-16",
    kind: "feature",
    title: "Blessures : l'étape de résolution, de « Blessé » à « Guéri »",
    summary:
      "Chaque blessure en cours a maintenant son étape : Blessé, Réhabilitation, Réhab presque finie, Réathlétisation, Guéri. Vous, votre athlète ou son staff la changez d'un geste, et chaque étape est datée.",
    sections: [
      {
        title: "Changer l'étape",
        points: [
          "Sur la carte de la blessure (fiche de l'athlète › Profil, et le profil de l'athlète) et dans Retours, sur ordinateur comme sur téléphone : touchez l'étape atteinte.",
          "Passer à « Guéri » clôt la blessure : elle n'apparaît plus comme blessure active. La rouvrir la remet à « Blessé ».",
          "Votre athlète peut aussi la changer lui-même depuis son profil, tout comme le staff qui a les droits sur les blessures.",
        ],
      },
      {
        title: "Suivre la guérison",
        points: [
          "Sous la frise : depuis quand l'athlète est à cette étape, et les dates des étapes précédentes (par exemple « Blessé 02/11 (6 j) → Réhab 08/11 »).",
          "Les blessures déjà déclarées démarrent à « Blessé » (ou « Guéri » si elles étaient guéries).",
          "L'assistant IA lit l'étape, pour adapter la charge à une réathlétisation plutôt qu'à une blessure toute fraîche.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-a-faire-athlete",
    date: "2026-11-16",
    kind: "feature",
    title: "« À faire aujourd'hui » à l'ouverture de l'app athlète, et weekly review au choix",
    summary:
      "À la première ouverture du jour, votre athlète voit ce qu'il lui reste à faire : wellness, séance à terminer, votre retour, une fiche, sa compétition à raconter, sa weekly review. La weekly review devient une option que vous activez athlète par athlète.",
    sections: [
      {
        title: "Côté athlète",
        points: [
          "Une fenêtre « À faire aujourd'hui » s'ouvre une fois par jour, seulement s'il reste quelque chose : wellness du jour, séance commencée mais pas terminée, retour du coach pas encore lu, nouvelle fiche, compétition passée sans bilan, weekly review (si vous l'avez activée).",
          "Chaque ligne mène directement au bon endroit. « Plus tard » la ferme jusqu'au lendemain.",
        ],
      },
      {
        title: "Weekly review : à activer",
        points: [
          "Tous les athlètes n'ont pas besoin d'une weekly review : elle est désormais désactivée par défaut.",
          "Pour l'activer : fiche de l'athlète › Profil › Identité › Accueil de l'athlète, case « Weekly review ».",
          "La page Weekly reviews ne liste plus que les athlètes pour qui elle est activée.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-saisie-allures",
    date: "2026-11-16",
    kind: "fix",
    title: "Séances d'énergie : les allures se modifient de nouveau",
    summary:
      "Dans l'éditeur de séance d'énergie, une allure tapée autrement que « 4'15 » (4.15, 4'15'', 415…) était refusée sans prévenir : le champ revenait à l'ancienne valeur. Toutes ces écritures sont maintenant acceptées.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Allure : 4'15, 4:15, 4.15, 4,15, 4'15'', 415 ou 4 min 15 donnent tous 4'15 /km.",
          "Si vous tapez les deux bornes à l'envers (4'25 à 4'15), elles sont remises dans l'ordre.",
          "Une saisie que l'app ne sait pas lire passe en rouge au lieu de disparaître ; Échap revient à la valeur d'avant.",
          "Éditeur détaillé : le champ d'allure ne se réécrit plus pendant que vous tapez, et une vitesse en km/h est bien enregistrée.",
          "Répétitions : vider le champ pour retaper un nombre ne remet plus 1 fois.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-douleur-de-seance",
    date: "2026-11-16",
    kind: "feature",
    title: "Douleur pendant la séance",
    summary: "En fin de séance, votre athlète dit s'il a eu mal : zone, note sur 10 et commentaire. La douleur devient une blessure déclarée, visible dans son profil, sur la séance dans Retours et dans sa weekly review.",
    sections: [
      {
        title: "Côté athlète",
        points: [
          "Après la validation d'une séance de muscu, d'énergie ou HYROX, avec le RPE : « Une douleur pendant la séance ? ». Non par défaut : la question ne bloque jamais la validation.",
          "S'il répond Oui : il touche la zone sur la même carte que le wellness du matin, la note de 0 à 10, et peut laisser un commentaire.",
          "La douleur rejoint ses blessures en cours ; il la clôture depuis son profil quand c'est passé.",
        ],
      },
      {
        title: "Côté coach",
        points: [
          "Chaque douleur de séance est une blessure déclarée : elle allume « blessure active » et apparaît dans le profil santé, en cours jusqu'à ce que l'athlète ou vous la clôturiez.",
          "Pas de doublon : si une blessure est déjà en cours sur la même zone, sa note de douleur est mise à jour.",
          "Dans Retours, la séance porte une pastille rouge « Douleur » ; le détail du jour donne les zones, les notes et le commentaire de l'athlète.",
        ],
      },
      {
        title: "Weekly review",
        points: [
          "Une douleur de séance déclenche les questions douleur de la weekly review, comme une douleur au wellness ou une blessure, et y est rappelée avec le nom de la séance.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-chargement-plus-rapide",
    date: "2026-11-16",
    kind: "fix",
    title: "L'app se charge plus vite",
    summary:
      "Sur un réseau mobile moyen, la fiche d'un athlète s'ouvre en 8 s au lieu de 13 s, et en moins de 3 s quand vous revenez dessus. Côté athlète, l'écran Aujourd'hui gagne 2 à 3 secondes à l'ouverture.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "L'app télécharge en même temps ce qu'elle téléchargeait l'un après l'autre (votre profil, vos accords, l'écran d'arrivée).",
          "Les graphiques et les fenêtres rarement ouvertes (bilan de bloc, frise, synthèse) ne sont chargés qu'au moment où vous les ouvrez.",
          "Rien ne change dans ce qui est affiché.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-fiches-categorie-test",
    date: "2026-11-16",
    kind: "feature",
    title: "Fiches : une catégorie « Test »",
    summary: "Rangez à part les fiches qui accompagnent vos tests : protocole, consignes de passation.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Dans Fiches, un nouveau filtre « Test » regroupe les fiches de vos tests (saut, biométrie, bilan…).",
          "Pour y ranger une fiche : ouvrez-la et choisissez la catégorie « Test ». Elle reste dans votre banque, sans être liée à un athlète tant que vous ne la donnez pas.",
          "Votre assistant Claude peut aussi déposer directement ses fiches de test dans cette catégorie.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-assistant-retire-ses-fiches",
    date: "2026-11-16",
    kind: "fix",
    title: "Assistant Claude : il retire de nouveau ses fiches",
    summary: "Une fiche déposée par votre assistant puis retouchée dans Agon ne lui était plus « connue » : il ne pouvait plus la retirer.",
    sections: [
      {
        title: "Ce qui est corrigé",
        points: [
          "Votre assistant reconnaît toujours les fiches qu'il a déposées, même si vous avez changé leurs tags ou leur catégorie : il peut retirer un doublon tant qu'aucun athlète ne l'a reçu.",
          "Quand une fiche est la vôtre (importée par vous dans Agon), il vous le dit clairement au lieu de répondre qu'elle n'existe pas.",
        ],
      },
    ],
  },
  {
    id: "2026-11-15-badge-modifs-athlete",
    date: "2026-11-15",
    kind: "fix",
    title: "Le badge « modifs » de la fiche athlète compte juste",
    summary: "Le badge orange en haut à droite ne compte plus que ce que votre athlète a vraiment changé, et vous montre quoi.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Avant, il comptait toutes les séances où l'athlète avait saisi ses charges, depuis toujours. Maintenant : les séances qu'il a déplacées (et les séries ou exercices qu'il a ajoutés), sur les 4 dernières semaines et à venir.",
          "Un clic sur le badge ouvre la liste : la séance, ce qui a changé (déplacée du mardi au jeudi…), par qui et quand. Les nouvelles ont un point orange.",
          "Une fois la liste refermée, elles sont vues : le badge disparaît jusqu'à la prochaine modification. « Tout voir dans Retours » mène à la liste complète.",
        ],
      },
    ],
  },
  {
    id: "2026-11-15-accueil-records-athletes",
    date: "2026-11-15",
    kind: "fix",
    title: "Accueil : records et tests de vos athlètes seulement",
    summary: "Si vous vous entraînez aussi dans Agon, vos propres mesures ne se mélangent plus à celles de vos athlètes sur l'accueil.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Le bloc « Records & tests » et la tuile « Tests à venir » ne montrent plus que vos athlètes, y compris ceux que vous suivez en co-coach.",
          "Vos propres résultats restent dans votre programme personnel.",
        ],
      },
    ],
  },
  {
    id: "2026-11-15-seance-hebdo-concrete-cycle",
    date: "2026-11-15",
    kind: "fix",
    title: "Planning : une séance hebdomadaire est posée sur tout le cycle",
    summary: "Une séance créée ou modifiée avec un jour (ex. lundi) n'apparaît plus en « prévu » : elle est posée chaque semaine du cycle.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Dans Programmation, quand vous créez ou modifiez une séance récurrente avec son jour, elle est posée tout de suite chaque semaine du cycle, à partir d'aujourd'hui. Votre athlète la voit dans son planning.",
          "Changer le jour déplace les séances à venir. Les séances faites, commencées ou déplacées par votre athlète restent où elles sont, et rien n'est supprimé.",
          "Une séance ajoutée en cours de cycle ne s'affiche plus « manquée » sur les semaines déjà passées.",
        ],
      },
    ],
  },
  {
    id: "2026-11-15-programmer-test-vue-semaine",
    date: "2026-11-15",
    kind: "fix",
    title: "Planning : trouver un test plus vite dans la vue Semaine",
    summary: "Les tests ne sont plus alignés sur une seule ligne : ils sont rangés par dominante, avec une recherche.",
    sections: [
      {
        title: "Vue Semaine",
        points: [
          "Onglet Tests du bandeau « Programmer » : les tests sont rangés par dominante (bilan articulaire, endurance, explosivité, vitesse, HYROX…). Une pastille par dominante pour n'afficher qu'elle.",
          "La recherche ignore les accents et trouve aussi une dominante : « explosivite » ou « hyrox » suffit.",
          "Les tests HYROX apparaissent aussi dans la colonne de la vue Mois.",
        ],
      },
      {
        title: "Sur téléphone",
        points: [
          "« Ajouter » sur un jour libre du planning propose maintenant Séance ou Test : même recherche et même rangement par dominante.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-hyrox-no-reps-wall-balls",
    date: "2026-11-16",
    kind: "feature",
    title: "HYROX : les no reps aux wall balls",
    summary: "Notez les no reps d'une course aux wall balls : cible ratée et pas sous la parallèle.",
    sections: [
      {
        title: "Saisir",
        points: [
          "Dans la saisie ou la modification d'une course : deux cases, « cible ratée » et « pas sous la parallèle ». Laissées vides, elles restent non renseignées.",
          "Votre athlète peut les remplir depuis son téléphone. Les résultats officiels ne les donnent pas : « Coller mon résultat » les laisse vides.",
        ],
      },
      {
        title: "Lire",
        points: [
          "Le débrief de la course les affiche sous la frise, à côté du temps des wall balls.",
          "« Comparer » ajoute une ligne no reps avant / après : moins, c'est mieux.",
        ],
      },
    ],
  },
  {
    id: "2026-11-16-hyrox-fc-montre-recalee",
    date: "2026-11-16",
    kind: "feature",
    title: "HYROX : la FC de la montre recalée sur la course",
    summary: "Liez une course à l'activité de la montre et calez la FC sur les temps officiels, station par station.",
    sections: [
      {
        title: "Lier la montre à la course",
        points: [
          "Dans l'analyse d'une course, onglet Course : l'activité de montre du même jour est proposée d'office ; vous pouvez en choisir une autre.",
          "Votre athlète peut faire la même chose depuis son téléphone.",
        ],
      },
      {
        title: "Recaler à la seconde",
        points: [
          "La montre et le chrono officiel ne démarrent jamais en même temps : l'app propose le décalage (cadence des runs ou montée de FC au départ).",
          "Ajustez avec le curseur ou les boutons ±1 s / ±10 s, la frise se met à jour en direct, puis enregistrez.",
        ],
      },
      {
        title: "Lire la FC par segment",
        points: [
          "FC moyenne et maximale de chaque run, station et Roxzone, et ce que fait la FC du début à la fin de chaque station.",
          "En Roxzone : la FC redescend-elle avant le run suivant ?",
        ],
      },
    ],
  },
  {
    id: "2026-11-15-energie-noter-seance",
    date: "2026-11-15",
    kind: "feature",
    title: "Séances d'énergie : « Noter ma séance » refait côté athlète",
    summary:
      "L'écran où l'athlète note sa séance d'énergie est plus clair et ne bloque plus : il s'ouvre en bas de l'écran du téléphone, avec le nom de la séance et ce qui était prévu.",
    sections: [
      {
        title: "Ce qui change pour vos athlètes",
        points: [
          "Chaque bloc est nommé par son contenu (« 20 min à Z1 », « 6 min à 4:08–4:17/km ») au lieu de « Bloc 1 », « Bloc 2 ».",
          "Tous les blocs sont comptés faits : l'athlète décoche seulement ce qu'il n'a pas fait. Le bouton « Valider la séance » n'est plus grisé.",
          "La note par bloc reste possible, repliée derrière « + note ». La durée réelle est préremplie (prévu ou temps du minuteur) et se règle par 5 minutes.",
          "Vous recevez les mêmes informations qu'avant : blocs faits ou non, notes, durée, activité et distance.",
        ],
      },
    ],
  },
  {
    id: "2026-11-15-weekly-review-douleur-de-la-semaine",
    date: "2026-11-15",
    kind: "fix",
    title: "Weekly review : la douleur n'est demandée qu'aux athlètes qui en ont eu",
    summary:
      "Avant, la question douleur dépendait du feu du matin : un athlète en orange sans aucune douleur devait quand même en décrire une. Maintenant, elle n'apparaît que si l'athlète a signalé une douleur pendant la semaine, et on lui rappelle ce qu'il avait noté.",
    sections: [
      {
        title: "Ce qui change pour vos athlètes",
        points: [
          "La question « Ta douleur » apparaît seulement si une douleur a été signalée dans la semaine : dans le wellness du matin (même une gêne de 1 à 3 sur 10) ou en déclarant une blessure.",
          "Au-dessus de la question, l'athlète retrouve ce qu'il a signalé : le jour, la zone, la note et son commentaire.",
          "Le feu du matin ne décide plus de cette question.",
        ],
      },
    ],
  },
  {
    id: "2026-11-15-hyrox-debrief-saison",
    date: "2026-11-15",
    kind: "feature",
    title: "HYROX : débrief de course et « Ma saison »",
    summary: "L'onglet HYROX devient plus visuel : chaque course a son débrief, et vos athlètes voient leur saison d'un coup d'œil.",
    sections: [
      {
        title: "Débrief de course",
        points: [
          "En haut de l'analyse : la course segment par segment, en vert ce qui est fort (top 35 % de la catégorie), en orange ce qui est à travailler.",
          "Trois colonnes : points forts, ce qui a coûté le plus de temps, et où gagner du temps avec le chrono possible.",
          "Ce qui a bougé depuis la course précédente du même format : chrono, stations, runs, Roxzone et position.",
        ],
      },
      {
        title: "Côté athlète",
        points: [
          "Trois onglets : Ma saison, Courses, Tests. Stations, runs et radar sont regroupés dans Ma saison.",
          "Ma saison : la dernière course en grand, la courbe du chrono (solo et duo séparés), les progrès, le profil des stations et ce qui fera gagner du temps.",
          "Sur téléphone, une course s'ouvre sur son débrief : ce qui a marché, ce qui a coûté, quoi travailler.",
        ],
      },
      {
        title: "Évolution",
        points: [
          "Les positions par station deviennent une carte de couleurs, course par course, avec ce qui a progressé et ce qui stagne.",
        ],
      },
      {
        title: "Comparer deux courses",
        points: [
          "Nouvel onglet « Comparer » dans chaque course : choisissez n'importe quelle autre course de l'athlète, elles s'affichent côte à côte.",
          "Chrono, position, runs, stations et Roxzone ligne à ligne, avec ce qui a progressé et ce qui a reculé. Le run 1 (départ) s'affiche sans être jugé.",
          "Solo contre duo, open contre pro : c'est indiqué clairement, et seules les mesures comparables sont jugées.",
          "Toujours possible aussi depuis la liste : cochez deux courses puis « Comparer ».",
        ],
      },
    ],
  },
  {
    id: "2026-11-15-planification-plus-rapide",
    date: "2026-11-15",
    kind: "fix",
    title: "La planification s'ouvre plus vite",
    summary:
      "Le serveur vérifiait de façon coûteuse qui a le droit de voir chaque semaine d'un cycle. Les règles et la confidentialité restent exactement les mêmes, mais le calcul est bien plus léger : la planification et le programme de vos athlètes se chargent plus vite.",
    sections: [],
  },
  {
    id: "2026-11-15-hyrox-calculs-justes",
    date: "2026-11-15",
    kind: "fix",
    title: "HYROX : runs, positions et points faibles calculés plus justement",
    summary:
      "Le run 1 ne sert plus de référence, les positions se lisent dans toute la catégorie, et une station n'est « point faible » que si elle l'est vraiment. Le duo se compare enfin au duo.",
    sections: [
      {
        title: "Runs",
        points: [
          "Le run 1 change d'une course à l'autre (départ, longueur) : il s'affiche mais ne sert plus de point de comparaison.",
          "L'allure de croisière est la médiane des runs 2 à 7. Le coût d'une station se lit sur le run qui suit, à côté du ralentissement habituel des athlètes du même niveau au même endroit.",
          "Le run 8 compte (il suit les fentes) mais il est signalé : l'arrivée est parfois différente.",
        ],
      },
      {
        title: "Positions et points forts / faibles",
        points: [
          "Le « top x % » place maintenant chaque temps dans toute la catégorie (ex. tous les hommes open), et non plus seulement parmi les athlètes du même chrono. Le gain possible reste mesuré face à la médiane du niveau.",
          "Point fort = top 35 %, point faible = les 35 % les plus lents ; entre les deux, la station est dans la norme. Le radar ne cite plus trois « points faibles » d'office.",
          "Positions calculées sur tous les percentiles des références HYROX (p1 à p90), plus précises.",
        ],
      },
      {
        title: "Solo, duo, relais",
        points: [
          "Une course saisie « Doubles » se compare aux duos, même si la division indique Men ou Women.",
          "Dans l'analyse, « Comparer à la catégorie » change les médianes et positions (open, pro, duo, mixte, relais), et une carte donne le chrono équivalent au même rang dans chaque catégorie.",
          "Dans l'Évolution, solo, duo et relais ont chacun leur courbe.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-biometrie-taille-envergure-myjump",
    date: "2026-11-14",
    kind: "feature",
    title: "Biométrie : taille, envergure, segments et mesures MyJump",
    summary:
      "La saisie Mensurations / Photos de vos athlètes enregistre maintenant aussi leur taille debout, leur envergure, la longueur de leur cuisse, de leur jambe et de leur bras, et les deux longueurs que l'app MyJump demande : longueur du membre inférieur et hauteur de départ.",
    sections: [
      {
        title: "Côté athlète",
        points: [
          "Dans Tests › Mensurations / photos (ou depuis une mesure biométrique que vous avez planifiée), trois nouveaux blocs : « Biométrie », « Segments » et « Mesures MyJump ».",
          "Chaque champ dit comment prendre la mesure, par exemple : accroupi genoux à 90°, du haut de la hanche au sol.",
          "Pas besoin de tout remesurer à chaque fois : les dernières valeurs restent affichées en haut, prêtes à recopier dans MyJump.",
        ],
      },
      {
        title: "Côté coach",
        points: [
          "Profil sportif › Biométrie : les dernières valeurs (taille, envergure, segments, longueur du membre inférieur, hauteur de départ) et leur date, au-dessus de l'évolution des mensurations.",
          "Chaque nouvelle mesure a sa pastille dans l'évolution, comme les tours.",
          "L'ancien champ « Taille » des mensurations s'appelle maintenant « Tour de taille », pour ne plus le confondre avec la taille debout.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-feu-du-matin-signaux-repetes",
    date: "2026-11-14",
    kind: "feature",
    title: "Feu du matin : un signal qui se répète passe au rouge",
    summary:
      "Le feu regarde maintenant les 2-3 derniers jours : un signal isolé met le feu à l'orange, le même signal deux jours de suite le passe au rouge. Une phrase dit toujours pourquoi.",
    sections: [
      {
        title: "Les signaux suivis",
        points: [
          "Douleur à 4/10 ou plus (de 1 à 3, c'est une gêne : elle ne compte pas).",
          "Envie de s'entraîner à 2/5 ou moins, ou nettement sous l'habitude de l'athlète.",
          "Fatigue : récupération à 2/5 ou moins, ou nettement sous l'habitude.",
          "FC de repos au-dessus de l'habitude, VFC sous sa zone ou anormalement au-dessus (avec une montre reliée).",
        ],
      },
      {
        title: "Orange, puis rouge",
        points: [
          "Un signal un seul jour : feu orange, à surveiller.",
          "Le même signal deux jours de suite ou plus : feu rouge, avec « depuis 2 jours », « depuis 3 jours ».",
          "Un jour sans saisie ou sans mesure ne compte pas et coupe la série.",
          "La phrase sous le feu explique la couleur, sur l'accueil de l'athlète comme dans Retours et le wellness de l'athlète.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-date-naissance-ia",
    date: "2026-11-14",
    kind: "feature",
    title: "Date de naissance : rappel avant le 21 novembre pour garder l'IA",
    summary:
      "Les analyses par IA sont réservées aux 18 ans et plus. À partir du 22 novembre, un athlète sans date de naissance n'y aura plus accès tant qu'il ne l'aura pas renseignée.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "À sa prochaine connexion, l'athlète sans date de naissance la renseigne en une fois ; s'il a accepté l'IA, un message lui rappelle de le faire avant le 21 novembre.",
          "Sur la fiche de ton athlète (Profil, bloc Identité), une petite mention t'indique s'il doit encore la renseigner : tu peux l'inviter à ouvrir l'app.",
          "Dès que la date est saisie (18 ans ou plus), l'IA reprend sans rien à refaire.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-ia-echelles-forme",
    date: "2026-11-14",
    kind: "fix",
    title: "Synthèse IA : la forme et le stress lus dans le bon sens",
    summary:
      "Dans « Ce qu'on retient » du profil athlète, l'IA prenait parfois une forme de 4 sur 5 pour de la fatigue. Elle sait maintenant que 5 veut dire très en forme et très détendu.",
    sections: [],
  },
  {
    id: "2026-11-14-energie-durees-longues",
    date: "2026-11-14",
    kind: "fix",
    title: "Séances d'énergie : les durées longues tiennent à l'écran",
    summary:
      "Un chrono ou une durée de plusieurs dizaines de minutes (« 45:00 », « 1:20:00 ») débordait de sa zone. Les chiffres s'ajustent maintenant à la place disponible, sur téléphone comme sur ordinateur.",
    sections: [
      {
        title: "Ce qui est corrigé",
        points: [
          "Minuteur de l'athlète : le chrono reste dans l'anneau et l'allure visée sur une ligne, même pour un bloc d'1 h 20.",
          "Lecture de la séance et séance faite sur la montre (prévu / fait) : les cibles et les durées longues restent dans leur colonne.",
          "Éditeur de séance : le résumé d'un bloc s'affiche en entier au lieu d'être coupé par « … », et les durées sous le profil ne sont plus tronquées.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-garmin-seances-sur-la-montre-pour-tous",
    date: "2026-11-14",
    kind: "feature",
    title: "Garmin : vos séances arrivent sur la montre de vos athlètes",
    summary:
      "Pour chaque athlète qui a relié sa montre Garmin, les séances que vous programmez pour les 7 prochains jours partent dans son calendrier Garmin Connect, puis sur sa montre à la synchronisation.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Séances d'énergie et de musculation : allures, zones de fréquence cardiaque et charges sont calculées par Agon pour l'athlète.",
          "Vous modifiez, déplacez ou supprimez une séance : la montre suit dans les 10 minutes. Une séance déjà faite ou commencée n'est jamais retirée.",
          "L'athlète peut couper l'envoi dans Montres. S'il n'a pas autorisé l'import de séances chez Garmin, l'écran lui explique comment le faire.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-garmin-envoyer-sur-ma-montre",
    date: "2026-11-14",
    kind: "feature",
    title: "Garmin : l'athlète envoie une séance sur sa montre en un appui",
    summary:
      "Sur une séance prévue, l'athlète qui a une montre Garmin voit « Envoyer sur ma montre ». La séance part tout de suite dans son calendrier Garmin Connect, même si elle est dans plus de 7 jours.",
    sections: [
      {
        title: "Côté athlète",
        points: [
          "Le bouton est en haut de la séance d'énergie et de la séance de musculation, tant qu'elle est prévue et pas encore commencée.",
          "Une séance déjà envoyée affiche « Sur ta montre » : un appui la renvoie, utile si elle a été effacée du calendrier Garmin.",
          "Une séance envoyée à l'avance reste à jour : si vous la modifiez ou la déplacez, la montre suit ; si vous la supprimez, elle disparaît de la montre.",
          "Si l'envoi des séances est coupé dans Montres, le bouton l'indique et y renvoie, sans rien envoyer.",
        ],
      },
    ],
  },
  {
    id: "2026-11-15-hyrox-coller-resultat",
    date: "2026-11-15",
    kind: "feature",
    title: "HYROX : « Coller mon résultat » remplit toute la course",
    summary:
      "Dans HYROX › Courses, vos athlètes collent la page de leur résultat results.hyrox.com : la course, la date, la division, le chrono officiel, les classements et les 17 temps se remplissent seuls. Plus rien à taper.",
    sections: [
      {
        title: "Comment ça marche",
        points: [
          "L'athlète ouvre son résultat sur results.hyrox.com, copie toute la page (sur téléphone aussi), puis touche « Coller mon résultat ».",
          "La fiche s'ouvre pré-remplie : il vérifie et enregistre. Ce qu'Agon n'a pas trouvé est signalé en orange, à compléter.",
          "La date et la compétition sont reprises du calendrier de l'athlète quand la course y figure.",
          "Une capture d'écran du résultat marche aussi : copier son texte depuis Photos, puis coller.",
        ],
      },
      {
        title: "Contrôles",
        points: [
          "Si la somme des temps ne correspond pas au chrono officiel, Agon le signale avant l'enregistrement.",
          "Une course déjà enregistrée n'est pas créée deux fois : Agon propose de la mettre à jour.",
          "Agon ne va jamais lire le site HYROX lui-même : seul le texte collé par l'athlète est utilisé.",
        ],
      },
    ],
  },
  {
    id: "2026-11-15-hyrox-analyse-course",
    date: "2026-11-15",
    kind: "feature",
    title: "HYROX : l'analyse de course en un clic, le plan de course et l'évolution",
    summary:
      "Dans HYROX › Courses, « Analyse › » ouvre directement l'analyse complète d'une course. Vous pouvez préparer un plan de course, comparer la course à ce plan, et voir les leviers qui font gagner le plus de temps.",
    sections: [
      {
        title: "Analyse d'une course",
        points: [
          "Le haut de page donne le chrono, la position dans le niveau (top x %), l'écart au record et l'écart au plan de course.",
          "« Comparer à » : course précédente, plan de course ou médiane du niveau. Le tableau des 17 segments, la frise et les écarts suivent ce choix.",
          "« Où gagner du temps » classe les stations par gain possible, avec la raison (FC, cadence, Roxzone) et une proposition de travail.",
          "« Ajouter au programme » copie la proposition et ouvre la programmation de l'athlète, pour la coller dans une séance.",
        ],
      },
      {
        title: "Plan de course",
        points: [
          "Onglet « Plan de course » : entrez un chrono cible, Agon le répartit sur les 17 segments selon la médiane du niveau. Chaque objectif reste modifiable.",
          "Le plan est lié à une compétition : l'analyse de cette course le reprend automatiquement.",
        ],
      },
      {
        title: "Évolution (remplace Bilan)",
        points: [
          "Le bouton « Évolution » montre le chrono course après course (simulations comprises, filtre « Officielles » possible), la part du temps par bloc et la position par station.",
          "Une estimation du prochain chrono s'affiche quand l'athlète a des tests récents, avec sa fourchette et sa fiabilité.",
        ],
      },
      {
        title: "Côté athlète",
        points: [
          "Toucher une course ouvre son analyse. L'onglet Gains propose « En parler à » son coach : le message arrive dans le commentaire de la course.",
        ],
      },
    ],
  },
  {
    id: "2026-11-15-hyrox-references-completes",
    date: "2026-11-15",
    kind: "fix",
    title: "HYROX : positions et médianes calculées sur toutes les références",
    summary:
      "Une partie des références HYROX n'était pas lue : certaines positions (top x %), certains profils et certaines médianes manquaient ou étaient faux. Tout est maintenant pris en compte.",
    sections: [],
  },
  {
    id: "2026-11-15-acces-base-plus-rapide",
    date: "2026-11-15",
    kind: "fix",
    title: "Pages plus rapides : les contrôles d'accès allégés",
    summary:
      "Le serveur vérifiait qui a le droit de voir chaque donnée de façon très coûteuse. Même règles, même confidentialité, mais calculées bien plus vite : les fiches athlètes, le planning et les séances s'ouvrent plus vite, surtout aux heures chargées.",
    sections: [],
  },
  {
    id: "2026-11-14-wellness-poids-virgule",
    date: "2026-11-14",
    kind: "fix",
    title: "Wellness : le poids se tape avec une virgule",
    summary: "Sur téléphone, l'athlète peut écrire 72,4 kg dans son wellness du matin : la virgule n'efface plus la pesée.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Le champ Poids du wellness ouvre le clavier chiffres avec la virgule et garde la décimale (72,4).",
          "La pesée arrive bien dans la courbe de poids de l'athlète, comme avant.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-wellness-carte-douleur",
    date: "2026-11-14",
    kind: "feature",
    title: "Wellness : la douleur a sa propre carte du corps",
    summary:
      "Le matin, l'athlète répond « Douleur : oui / non ». Si oui, il touche la zone sur un 2ᵉ corps (genou, cheville, lombaires…), distinct de celui des courbatures, et la note de 0 à 10.",
    sections: [
      {
        title: "Côté athlète",
        points: [
          "Deux cartes séparées : courbatures (muscles sollicités la veille) et douleur (articulations, dos, tendons), pour ne plus confondre les deux.",
          "Une note de 0 à 10 par zone, avec les repères sous l'échelle : 0 aucune, 1 à 3 gêne, 4 douleur, 10 insupportable. Plusieurs zones possibles.",
        ],
      },
      {
        title: "Côté coach",
        points: [
          "Dans les Retours, le détail du jour affiche une pastille par zone douloureuse (« Douleur genou · 6/10 »), à côté des courbatures.",
          "La note « Blessé / malade » reprend les zones et leurs notes ; le feu du matin compte la zone la plus douloureuse.",
          "Les douleurs saisies avant aujourd'hui restent affichées telles quelles, sans zone.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-citation-sans-jaime",
    date: "2026-11-14",
    kind: "fix",
    title: "Accueil plus léger : la citation du jour sans « J'aime »",
    summary:
      "La citation du jour reste sur l'accueil de vos athlètes, sans bouton « J'aime » ni compteur. L'accueil s'ouvre plus vite et sollicite moins le serveur.",
    sections: [],
  },
  {
    id: "2026-11-14-competitions-annuler-supprimer",
    date: "2026-11-14",
    kind: "feature",
    title: "Annuler ou supprimer une compétition, bascule coach / athlète plus visible",
    summary: "Une compétition annulée reste visible, barrée, mais ne compte plus dans les décomptes. Une compétition saisie par erreur se supprime. Sur téléphone, passer du mode coach au mode athlète se fait en un geste.",
    sections: [
      {
        title: "Compétitions",
        points: [
          "Annuler : la compétition reste dans la liste et le calendrier, barrée, avec qui l'a annulée. Elle sort de la prochaine compétition, des J-x, de la frise et de ce que lit l'assistant. « Rétablir » la remet.",
          "Supprimer : pour une faute de frappe. La confirmation prévient si un résultat HYROX, un plan de course ou un bilan de l'athlète y est rattaché (les résultats sont gardés, le bilan est perdu).",
          "Où : Planning › Compétitions (icônes à droite de chaque ligne), en ouvrant une compétition depuis le calendrier, et sur téléphone en touchant la compétition dans le planning de l'athlète.",
          "L'athlète peut aussi annuler ou supprimer ses compétitions, depuis « Mes compétitions » (bouton ⋯).",
        ],
      },
      {
        title: "Coach qui s'entraîne aussi",
        points: [
          "Côté athlète, la pastille « Mode coach » en haut de chaque page est plus lisible, et une carte « Passer à ton espace coach » ouvre l'onglet Profil.",
          "Côté coach sur téléphone, une pastille « Athlète » est à côté de « Bonjour » sur l'accueil (le bouton reste aussi dans Plus).",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-ia-claude",
    date: "2026-11-14",
    kind: "feature",
    title: "Analyses IA de vos athlètes : nouveau moteur, données mieux protégées",
    summary:
      "Les phrases d'analyse que vos athlètes lisent dans « Mon profil » sont maintenant rédigées par Claude (Anthropic). Leurs données ne servent jamais à entraîner les modèles.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Les analyses rédigées par l'IA s'appuient toujours sur les chiffres de l'athlète : poids, sommeil, fatigue, assiduité, records.",
          "Les données envoyées ne servent pas à entraîner les modèles et sont effacées au bout de 30 jours au plus.",
          "Rien ne change pour vos athlètes : ceux qui ont accepté l'IA gardent leurs analyses, les autres gardent leurs statistiques sans texte rédigé.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-onglets-fiche-athlete-ecran-moyen",
    date: "2026-11-14",
    kind: "fix",
    title: "Onglets de la fiche athlète visibles en entier",
    summary: "Sur un écran d'ordinateur moyen (environ 1100 px de large), « Historique » était coupé au bord et la barre d'onglets défilait sur le côté. Tous les onglets tiennent maintenant sur une ligne.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Sur un écran de moins de 1280 px, « Profil athlète » devient « Profil » et « Coachs & staff » devient « Staff ». Survole l'onglet pour lire le nom complet.",
          "Sur un grand écran, rien ne change.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-staff-cycle-en-cours",
    date: "2026-11-14",
    kind: "feature",
    title: "Ton staff voit où en est l'athlète dans son cycle",
    summary: "Sur l'accueil d'un kiné, d'un ostéo ou d'un nutritionniste, chaque athlète affiche maintenant son cycle en cours et la semaine du jour, par exemple « HYROX PARIS · S1 / 5 ».",
    sections: [
      {
        title: "Qui le voit",
        points: [
          "Seulement les pros à qui tu as ouvert la planification, en lecture ou en écriture : c'est déjà le cas par défaut pour tous les métiers sauf « Autre ».",
          "Si tu fermes la planification, ou si l'athlète n'a pas donné son accord au partage avec son staff, le badge n'apparaît pas.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-avis-app-etoiles",
    date: "2026-11-14",
    kind: "fix",
    title: "Avis sur l'app : les étoiles sont de retour",
    summary: "Dans le formulaire « Donne ton avis » de l'athlète, les cinq étoiles de la note étaient devenues des boutons vides, et l'écran de remerciement n'avait plus d'icône. Elles s'affichent de nouveau et se remplissent en or jusqu'à la note choisie.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Tes athlètes voient à nouveau les cinq étoiles pour noter l'app.",
          "Après l'envoi, une coche verte confirme que l'avis est bien parti.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-pastille-importance-competitions",
    date: "2026-11-14",
    kind: "fix",
    title: "Liste des compétitions : importance lisible",
    summary: "Dans Planning › Compétitions, la pastille d'importance affiche la lettre (A, B, C) au lieu d'un texte qui débordait.",
    sections: [
      {
        title: "Planning",
        points: [
          "Survole la pastille pour lire l'importance en toutes lettres.",
          "Sur un écran étroit, « + Thème » et le thème du jour restent sur une ligne dans l'en-tête de chaque jour.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-invitation-staff-finitions",
    date: "2026-11-14",
    kind: "fix",
    title: "Page d'invitation du staff plus nette",
    summary: "La page qu'ouvre un kiné, un ostéo ou un nutritionniste quand tu l'invites dans le staff d'un athlète a été relue écran par écran.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Les champs mot de passe et métier ont enfin le même aspect que les autres champs du formulaire.",
          "Sur téléphone, la page respire : la carte prend toute la largeur et les deux onglets tiennent sur une ligne.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-vue-athlete-ordinateur",
    date: "2026-11-14",
    kind: "fix",
    title: "« Vue athlète » lisible sur ordinateur",
    summary: "L'aperçu de ce que voit ton athlète tenait dans une bande étroite : sur ordinateur, le programme de la semaine s'y écrasait (« Cette semaine » écrit à la verticale). Il prend maintenant toute la largeur, comme l'app de l'athlète sur ordinateur.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Sur ordinateur, l'aperçu montre les écrans de l'athlète en grand ; sur tablette et téléphone, il garde le format téléphone.",
          "Alimentation : sur un écran moyen, les glucides, lipides et protéines passent sous l'anneau du jour au lieu d'être tassés.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-staff-semaine-entiere",
    date: "2026-11-14",
    kind: "feature",
    title: "Ton staff voit toute la semaine d'un coup",
    summary: "Dans l'onglet Programme de l'espace staff, les 7 jours tiennent à l'écran sans défiler sur le côté.",
    sections: [
      {
        title: "Pour ton staff",
        points: [
          "Sur ordinateur, l'onglet Programme affiche la semaine entière ; le détail des accès s'ouvre avec le bouton « Tes accès ».",
          "Les séances de la semaine sont plus lisibles : titre sur toute la largeur, statut juste en dessous, couleurs des tests et compétitions comme dans le reste d'Agon.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-competitions-semaine-ordinateur",
    date: "2026-11-14",
    kind: "fix",
    title: "Compétitions lisibles dans la semaine sur ordinateur",
    summary: "Côté athlète, sur ordinateur, une compétition dans la vue semaine du Programme s'écrivait lettre par lettre à la verticale. Elle s'affiche maintenant en carte horizontale : type, nom, importance A/B/C, compte à rebours (J-21) et lieu.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "La carte compétition tient dans la colonne du jour, sans couper les mots.",
          "Les périodes « Indisponible » s'affichent sur deux lignes au lieu d'être écrasées.",
          "Le bouton « Compétition » du menu + a retrouvé sa bordure rouge.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-theme-du-jour-menu-rapide",
    date: "2026-11-14",
    kind: "feature",
    title: "Thème du jour en un clic",
    summary: "Dans le planning, clique sur l'en-tête d'un jour : un petit menu s'ouvre sur place, sans panneau sur le côté.",
    sections: [
      {
        title: "Dans le planning (semaine et mois)",
        points: [
          "Choisis Hard, Moyen, Easy, Récup active ou Repos : c'est enregistré tout de suite.",
          "« Ajouter un commentaire » te laisse écrire un mot sur la journée ; ton athlète le lit sous le thème de son jour.",
          "« Retirer le thème » l'efface, et « Plus d'options… » ouvre le panneau complet (nom, dominante, couleur).",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-blessures-et-staff-lisibles",
    date: "2026-11-14",
    kind: "feature",
    title: "Blessures et espace staff plus lisibles",
    summary: "Une blessure en cours se repère d'un coup d'œil, et ton staff retrouve fiches et commentaires dans le même style que le reste d'Agon.",
    sections: [
      {
        title: "Blessures",
        points: [
          "Une blessure en cours apparaît sur une carte rouge avec une pastille « En cours » ; une fois guérie, la carte redevient neutre avec une pastille verte.",
        ],
      },
      {
        title: "Pour ton staff",
        points: [
          "Dans la fiche d'un athlète, les fiches s'affichent avec une icône à la couleur de leur catégorie, et les commentaires sont plus faciles à lire.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-analyse-course-hyrox-montre",
    date: "2026-11-14",
    kind: "feature",
    title: "Analyse de course HYROX : la montre se lit mieux",
    summary: "La frise d'une course HYROX sépare la fréquence cardiaque, l'allure et la cadence, et l'évolution de ton athlète se lit d'un coup d'œil.",
    sections: [
      {
        title: "Sur ordinateur",
        points: [
          "La frise de course montre les 17 segments en tête (R1 à R8 et les pictos des stations), puis trois pistes alignées : FC par zone, allure des runs et cadence, avec les départs des runs en repère.",
          "Le bilan HYROX devient « Évolution HYROX » : chrono de chaque course (le plus rapide en haut), où passe le temps et position par station, rangés en trois parties.",
        ],
      },
      {
        title: "Sur le téléphone de ton athlète",
        points: [
          "L'analyse de course s'ouvre sur le chrono en grand, le rang et le profil, puis une frise lisible : cases numérotées, pictos des stations et durée de la course.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-coach-telephone-et-staff-peps",
    date: "2026-11-14",
    kind: "feature",
    title: "Agon sur ton téléphone et l'espace staff passent au nouveau style",
    summary: "Les écrans coach sur téléphone et l'espace de ton staff (kiné, coach adjoint, nutri) prennent le style « peps » : plus lisibles d'un coup d'œil.",
    sections: [
      {
        title: "Sur ton téléphone",
        points: [
          "Wellness : un feu vert, orange ou rouge en tête, puis des tuiles avec l'historique de 28 jours.",
          "Santé : les mesures hors de sa normale passent en tuiles avec leur courbe, les autres restent en liste avec une petite courbe.",
          "Tests, fiches et banque d'exercices sont rangés par groupes de couleur, avec une vignette par fiche et par exercice.",
          "« Modifier une séance » : boutons − / + plus grands et dernier résultat rappelé sous l'exercice.",
        ],
      },
      {
        title: "Pour ton staff",
        points: [
          "Son accueil montre ses athlètes et ce qui est à surveiller côte à côte.",
          "Dans l'espace d'un athlète, il voit tous les onglets : ceux que tu ne partages pas restent grisés avec un cadenas.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-app-athlete-nouveau-style",
    date: "2026-11-14",
    kind: "feature",
    title: "L'app de tes athlètes prend le nouveau style",
    summary: "Sur téléphone comme sur ordinateur, tes athlètes retrouvent des couleurs franches et des écrans plus lisibles.",
    sections: [
      {
        title: "Sur téléphone",
        points: [
          "Fiches : la fiche que tu viens d'envoyer s'affiche en grande carte avec ton mot, et chaque fiche porte la couleur de sa catégorie.",
          "Aperçu d'une séance depuis le Programme : chaque bloc garde sa couleur, comme dans ta programmation.",
          "Santé : les phases de sommeil (profond, léger, paradoxal, éveil) en une barre colorée, et un état Normal / Bas / Haut plus visible.",
        ],
      },
      {
        title: "Sur ordinateur",
        points: [
          "En-tête plus compact sur toutes les pages, avec le nom et les initiales de l'athlète en haut à droite.",
          "Alimentation : le suivi du jour sur deux colonnes, calories actives et enregistrement à droite.",
          "HYROX utilise toute la largeur de l'écran et les fiches s'ouvrent à côté de la liste.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-vue-coach-ordinateur-relookee",
    date: "2026-11-14",
    kind: "feature",
    title: "Ton espace coach sur ordinateur prend le nouveau style",
    summary: "Accueil, menu, fiche athlète, tests, fiches et banque : des couleurs franches pour repérer d'un coup d'œil ce qui demande ton attention.",
    sections: [
      {
        title: "Accueil et menu",
        points: [
          "En-tête avec la citation du jour et deux tuiles colorées : séances manquées hier et tests de la semaine.",
          "Chaque athlète du jour affiche son wellness dans une pastille de couleur et l'état de sa séance (en cours, terminée, RPE).",
          "Les alertes (blessure, séance manquée, wellness en baisse) ressortent en cartes colorées.",
        ],
      },
      {
        title: "Fiche athlète",
        points: [
          "Planning semaine : chaque jour a son en-tête coloré selon son thème, et chaque séance sa couleur de type.",
          "Retours : tuiles chiffrées colorées, colonnes des jours à la couleur du wellness, statut de chaque séance en pastille (faite, manquée, déplacée).",
          "Santé : les mesures de la montre et le wellness déclaré côte à côte, sur toute la largeur de l'écran.",
        ],
      },
      {
        title: "Tests, fiches et banque",
        points: [
          "Chaque catégorie a sa couleur, reprise dans les titres, les filtres et les cartes.",
          "Banque d'exercices : recherche et filtres sur une seule ligne, chaque type d'exercice a sa couleur (Musculaire en or, Haltérophilie en rose, Pliométrie en orange, Mobilité en turquoise).",
        ],
      },
      {
        title: "Avis, paramètres et HYROX",
        points: [
          "Avis athlètes : chaque retour en carte, type en pastille (bug en rouge, idée en or), filtres regroupés en haut à droite.",
          "Course HYROX : en-tête orange avec le nom de la course en grand et le chrono, temps course / stations / roxzone en tuiles.",
          "Ajuster les tours d'une séance HYROX : la barre d'outils passe au-dessus du graphique et le tour choisi s'édite dans un panneau à droite du graphique.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-seance-energie-athlete-telephone",
    date: "2026-11-14",
    kind: "feature",
    title: "Séances d'énergie : plus lisibles pour tes athlètes, avec un minuteur plein écran",
    summary: "Sur son téléphone, ton athlète lit ta séance de course, de vélo ou de rameur en quelques secondes, puis la suit en plein écran pendant l'effort.",
    sections: [
      {
        title: "Avant la séance",
        points: [
          "Durée et distance en une ligne, puis le profil de la séance en barres colorées par zone.",
          "Chaque bloc se lit comme une phrase (« 2 × (5 × 400 m, récup 1 min 30 s trot) ») avec une seule cible en grand : allure, watts ou zone.",
          "Tes consignes restent repliées sous « Consignes du coach », le détail complet est toujours accessible.",
        ],
      },
      {
        title: "Pendant la séance",
        points: [
          "Chrono géant à la couleur de la zone visée, bleu pendant les récups, et le bloc suivant toujours affiché.",
          "Un bloc en distance se termine au bouton (« 400 m fait »), comme le bouton tour d'une montre ; les départs fixes partent à l'heure.",
          "Pause, « Passer » et « Terminer » à portée de pouce ; à la fin, la durée réelle est reprise dans la notation.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-direction-peps",
    date: "2026-11-14",
    kind: "feature",
    title: "Un style plus net, partout",
    summary: "Les écrans coach et athlète passent au style « peps » : couleurs franches en aplat, plus de halos ni de dégradés.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Cartes, alertes et séances prennent la couleur de leur type en aplat léger, sans halo lumineux.",
          "Un seul bouton principal or par écran ; les autres boutons ont un contour fin et un texte blanc.",
          "Les libellés discrets sont un peu plus clairs, donc plus faciles à lire.",
          "Les graphiques à 5 zones de fréquence cardiaque vont maintenant du vert au rouge.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-comptes-pre-crees-6-mois",
    date: "2026-11-14",
    kind: "feature",
    title: "Athlètes créés par toi et jamais activés : supprimés après 6 mois sans séance",
    summary: "Pour ne pas garder des données sans raison (RGPD), un athlète que tu as créé toi-même et qui n'a jamais activé son compte est supprimé au bout de 6 mois, seulement si aucune séance ne lui a été programmée ou modifiée pendant ces 6 mois.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Tu programmes encore pour un athlète sans application ? Rien ne change : chaque séance créée ou modifiée repousse l'échéance de 6 mois.",
          "Un athlète que tu as créé puis oublié disparaît de ta liste après 6 mois sans séance, avec ses données.",
          "Les comptes que tes athlètes ont activés ne sont pas concernés par cette règle.",
        ],
      },
    ],
  },
  {
    id: "2026-11-14-date-de-naissance-anciens-comptes",
    date: "2026-11-14",
    kind: "feature",
    title: "Date de naissance demandée aux comptes qui n'en ont pas",
    summary: "Les comptes créés avant le contrôle d'âge saisissent leur date de naissance au prochain lancement, une seule fois. Elle permet de réserver les analyses par intelligence artificielle aux 18 ans et plus, comme l'exigent Google (Gemini) et Anthropic (Claude).",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Un écran court demande la date de naissance avant d'ouvrir l'app, à toi comme à tes athlètes. Il ne revient plus une fois la date enregistrée.",
          "Tant qu'un athlète n'a pas donné sa date, l'accord pour l'intelligence artificielle ne lui est pas proposé ; le reste de l'app fonctionne normalement.",
          "Un athlète de moins de 18 ans qui avait accepté l'IA voit cet accord retiré automatiquement à la saisie de sa date.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-nouveautes-relookees",
    date: "2026-11-13",
    kind: "fix",
    title: "Page Nouveautés plus lisible",
    summary: "Les nouveautés non vues ressortent mieux et « J'ai vu » ne prend plus toute l'attention.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Chaque nouveauté non vue porte une pastille « Non vue » et un contour doré.",
          "Les points de détail sont listés plus clairement, avec une puce par point.",
          "Un professionnel qui ouvre un lien d'invitation expiré peut maintenant se connecter directement depuis la page.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-charte-finale-couleurs",
    date: "2026-11-13",
    kind: "fix",
    title: "Couleurs et boutons harmonisés",
    summary: "Menus, fenêtres et listes déroulantes prennent exactement l'or et les fonds du reste de l'app. Les boutons de suppression sont désormais bordés de rouge au lieu d'être pleins, comme partout ailleurs.",
    sections: [],
  },
  {
    id: "2026-11-13-ecrans-alignes-maquettes",
    date: "2026-11-13",
    kind: "feature",
    title: "Santé, HYROX, Paramètres : les écrans suivent les nouvelles maquettes",
    summary: "Plusieurs pages ont été complétées pour coller aux maquettes : santé de l'athlète plus complète, analyse de course HYROX plus détaillée, Paramètres et Avis athlètes plus lisibles.",
    sections: [
      {
        title: "Santé d'un athlète",
        points: [
          "Retours › Santé ajoute « Wellness déclaré » (la note du jour, les réponses qui contredisent la montre) et « Ressenti et mesuré » sur 28 jours, en sommeil, énergie ou sérénité.",
          "Sur téléphone, « Détails sur 28 jours » ouvre directement la mesure qui sort de la normale.",
        ],
      },
      {
        title: "HYROX",
        points: [
          "Analyse d'une course : fil d'Ariane, position course et stations, cadence qui chute, tableau des segments avec la position et le coût sur le run suivant.",
          "Onglet Gains : une cascade montre le chrono actuel, ce que chaque station peut faire gagner, et le chrono possible.",
          "Bilan : la part du temps en course, stations et Roxzone par course, et la position de l'athlète station par station.",
        ],
      },
      {
        title: "Ailleurs",
        points: [
          "Paramètres : « Données et confidentialité » ouvert, export en un clic, zone de suppression du compte clairement signalée, date de dernière utilisation de ta clé d'assistant IA.",
          "Avis athlètes : initiales, page concernée en clair, compteur de nouveaux retours.",
          "Éditeur de séance énergétique : la VMA et les seuils de l'athlète utilisés pour l'estimation s'affichent sous le profil.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-mot-de-passe-8-caracteres",
    date: "2026-11-13",
    kind: "fix",
    title: "Mot de passe : 8 caractères minimum",
    summary: "Pour les nouveaux comptes et les changements de mot de passe, il faut désormais 8 caractères au lieu de 6. Les mots de passe déjà choisis restent valables.",
    sections: [],
  },
  {
    id: "2026-11-13-blessures-sans-soins",
    date: "2026-11-13",
    kind: "feature",
    title: "Blessures : Agon garde le sportif, pas le médical",
    summary: "La section « Antécédents médicaux » devient « Blessures ». On y suit la blessure sportive (zone, douleur, impact sur l'entraînement, arrêt, retour, notes) ; diagnostic, traitement, antécédents et documents médicaux ne sont plus enregistrés dans Agon.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Chaque blessure garde sa zone, sa date, son statut, son détail (type, mécanisme, contexte, douleur, impact, jours d'arrêt, retour prévu) et ses notes.",
          "Les champs « Diagnostic du médecin », « Traitement », « Vu par », les allergies et traitements en cours, et l'ajout de photos ou PDF médicaux sont retirés.",
          "Les quelques diagnostics et traitements déjà saisis ont été recopiés dans les notes de la blessure concernée : rien n'est perdu.",
          "Pourquoi : ces informations relèvent du soin et imposent un hébergement médical certifié. Le suivi médical reste chez le médecin ou le kiné de l'athlète.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-banque-grille-exercices",
    date: "2026-11-13",
    kind: "feature",
    title: "Banque : nouvelle grille d'exercices",
    summary: "La banque d'exercices s'affiche en grande grille sur ordinateur, avec la couleur du type sur chaque carte.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Jusqu'à 4 exercices par ligne sur ordinateur, avec l'aperçu vidéo et « Voir la vidéo ».",
          "Chaque carte montre « Officiel » ou « Communauté », le type d'exercice (clic pour le changer), le muscle principal et le matériel.",
          "Une légende des types en haut de la grille.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-affichage-ordi-corrige",
    date: "2026-11-13",
    kind: "fix",
    title: "Affichage ordinateur : petites corrections",
    summary: "Planning, Retours, Wellness, Profil sportif et Fiches s'affichent plus proprement sur ordinateur.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Planning en semaine : le type de séance n'est plus coupé, une coche verte indique une séance réalisée.",
          "Retours : les chiffres de la semaine occupent toute la largeur.",
          "Wellness : la période affichée suit le choix 7 j / 28 j / 3 mois.",
          "Profil sportif : le titre n'apparaît plus deux fois.",
          "Fiches : 3 fiches par ligne, titres moins coupés.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-droits-seances-resserres",
    date: "2026-11-13",
    kind: "fix",
    title: "Séances : droits d'écriture resserrés",
    summary: "Une séance énergie destinée à un athlète ne peut être créée que par son coach (référent ou co-coach), et une séance de votre banque reste à votre nom. Un athlète ne peut plus supprimer lui-même une séance de son programme.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Une séance énergie se crée dans votre banque, pour vous-même, ou pour un athlète que vous suivez (référent ou co-coach) : plus pour l'athlète d'un autre coach.",
          "Vos athlètes voient, remplissent et valident leurs séances comme avant ; seule la suppression leur est retirée. Vous gardez la main pour supprimer depuis le planning.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-documents-legaux-revus",
    date: "2026-11-13",
    kind: "feature",
    title: "Conditions d'utilisation et confidentialité revues",
    summary: "Les conditions d'utilisation et la politique de confidentialité ont été relues en entier. À votre prochaine connexion, vous et vos athlètes serez invités à accepter la nouvelle version.",
    sections: [
      {
        title: "Ce qui change pour vous",
        points: [
          "Vos engagements de coach sont écrits noir sur blanc : les données de vos athlètes servent seulement à les accompagner, restent confidentielles et ne sortent pas d'Agon sans leur accord.",
          "Si vous créez le compte d'un athlète avant sa première connexion, prévenez-le et n'y saisissez que le nécessaire.",
          "Les analyses par intelligence artificielle sont réservées aux athlètes de 18 ans et plus : l'accord n'est plus proposé aux 15-17 ans.",
          "Les professionnels de santé de votre staff ne doivent pas déposer de documents issus de leurs soins (comptes rendus, ordonnances) : Agon n'est pas un dossier patient.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-banque-ordi",
    date: "2026-11-13",
    kind: "feature",
    title: "Banque : onglets aux couleurs des types",
    summary: "Dans la Banque, les onglets Musculaire, Énergétique et Spécifique reprennent les couleurs de la Programmation, et les sous-onglets (Exercices, Méthodes, Blocs, Séances) deviennent des pastilles.",
    sections: [],
  },
  {
    id: "2026-11-13-fiches-ordi",
    date: "2026-11-13",
    kind: "feature",
    title: "Fiches : rubriques numérotées",
    summary: "Vos fiches sont rangées en rubriques numérotées par catégorie, avec une pastille verte pour celles en libre-service.",
    sections: [],
  },
  {
    id: "2026-11-13-tests-ordi",
    date: "2026-11-13",
    kind: "feature",
    title: "Banque de tests : rubriques numérotées",
    summary: "La banque de tests est rangée en rubriques numérotées par catégorie (bilan articulaire, endurance, force…), vos tests personnalisés à la fin.",
    sections: [],
  },
  {
    id: "2026-11-13-wellness-nuit-montre",
    date: "2026-11-13",
    kind: "feature",
    title: "Wellness : la nuit vient de la montre",
    summary: "Si l'athlète a relié une montre qui mesure son sommeil, le wellness du matin affiche sa nuit (durée, coucher, réveil, modèle de la montre) au lieu de lui demander ses heures. Il peut toujours corriger à la main.",
    sections: [],
  },
  {
    id: "2026-11-13-retours-ordi",
    date: "2026-11-13",
    kind: "feature",
    title: "Retours : rubriques numérotées",
    summary: "Sous le calendrier des Retours, les rubriques sont numérotées comme sur les autres pages : modifications du planning par l'athlète, séries par muscle, blessures.",
    sections: [],
  },
  {
    id: "2026-11-13-analyse-course-hyrox",
    date: "2026-11-13",
    kind: "feature",
    title: "Analyse de course HYROX : le résultat officiel croisé avec la montre",
    summary: "Dans HYROX › Courses, ouvrez une course puis « Analyse de course ». Les temps officiels sont placés sur une frise, avec la fréquence cardiaque et la cadence de la montre si l'athlète a enregistré la course. Même écran pour vous et pour l'athlète.",
    sections: [
      {
        title: "Ce que vous y trouvez",
        points: [
          "Course : la frise des 17 segments avec la FC, jusqu'à 3 constats chiffrés, et ce que dit la montre (course compromise après chaque station, dérive cardiaque, récupération en Roxzone, temps au-dessus de SV2).",
          "Runs : l'allure de chaque km comparée au run 1, avec la station juste avant, pour voir laquelle coûte le plus.",
          "Gains : combien de temps l'athlète gagnerait en revenant à la médiane de son niveau, station par station.",
          "Partager : une image prête pour les réseaux (chrono, record, rang, stations, « Coaché par »), fond sombre ou clair, FC masquable. Elle est créée sur le téléphone, rien n'est envoyé.",
          "Les constats sont des règles calculées par Agon, sans IA. Sans montre ce jour-là, seuls les temps sont analysés.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-programmation-ordi",
    date: "2026-11-13",
    kind: "feature",
    title: "Programmation : nouveau look sur ordinateur",
    summary: "La page Programmation d'un athlète reprend le style des autres pages.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Le cycle en cours s'affiche dans un bandeau doré avec la semaine en cours.",
          "Les onglets Musculation, Énergétique et Spécifique ont chacun leur couleur.",
          "Les cartes de séance sont plus lisibles : jour et code de la séance en pastilles, la séance ouverte ressort en doré.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-logo-agon",
    date: "2026-11-13",
    kind: "fix",
    title: "Le vrai logo Agon à la connexion",
    summary: "Sur la page de connexion, le premier lancement et les pages légales, le logo s'affichait comme un simple cercle doré. C'est maintenant le symbole Agon.",
    sections: [],
  },
  {
    id: "2026-11-13-athletes-ordi",
    date: "2026-11-13",
    kind: "feature",
    title: "Liste des athlètes rafraîchie",
    summary: "La page Athlètes prend le style des autres pages sur ordinateur.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Votre code coach est mis en avant en haut de page, avec un bouton pour le copier.",
          "Chaque athlète a sa carte : « 2 coachs » ou « Co-coach » en pastille, et les athlètes en attente de première connexion ressortent en orange avec le lien à leur envoyer.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-editeur-energie-cartes",
    date: "2026-11-13",
    kind: "feature",
    title: "Séance d'énergie : des blocs en cartes",
    summary: "L'éditeur de séance d'énergie se remplit bloc par bloc, et s'enregistre directement au bon jour.",
    sections: [
      {
        title: "Les blocs",
        points: [
          "Ajoutez un échauffement, des intervalles, une récup ou un retour au calme : chaque bloc est une carte que vous dépliez pour régler répétitions, effort (durée ou distance), cible (allure, FC, zone ou watts) et récup entre les répétitions.",
          "Glissez une carte pour changer l'ordre, dupliquez-la ou supprimez-la d'un clic.",
          "Les séances déjà créées s'ouvrent telles quelles. Un bloc plus complexe (groupe dans un groupe, départ fixe) s'ouvre dans l'éditeur détaillé.",
        ],
      },
      {
        title: "Enregistrer",
        points: [
          "Choisissez la date directement dans l'éditeur : la séance arrive au planning de l'athlète.",
          "« Garder aussi une copie dans ma banque » pour la réutiliser avec d'autres athlètes, ou « Ma banque seulement » pour la programmer plus tard.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-tuto-import-strava",
    date: "2026-11-13",
    kind: "feature",
    title: "Vos athlètes importent eux-mêmes leur historique Strava",
    summary: "Dans Profil › Montres et données, le tutoriel « Importer mon historique Strava » a une nouvelle vidéo de 30 secondes et des étapes simples : demander l'archive sur Strava, la télécharger depuis l'e-mail, la décompresser, puis glisser le dossier dans la zone d'import. Plus besoin de vous transférer l'e-mail de Strava.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "L'athlète fait tout depuis un ordinateur, en 5 étapes, et ses sorties arrivent directement dans son historique.",
          "Conseil donné dans le tuto : glisser le dossier plutôt que le choisir, l'ordinateur ne sélectionnant pas toujours tous les fichiers.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-seance-hyrox-coach",
    date: "2026-11-13",
    kind: "feature",
    title: "Séance HYROX : revenir à la proposition d'Agon",
    summary: "Sur l'onglet Séance d'une simulation HYROX, vous pouvez repartir du découpage proposé par Agon à tout moment.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "« Revenir à la proposition d'Agon » à côté de « Modifier les tours » : le découpage d'Agon s'ouvre en modification, rien n'est enregistré tant que vous ne cliquez pas sur « Enregistrer ».",
          "Le graphique indique combien de tours sont posés et s'ils l'ont été automatiquement.",
          "En zoom sur un tour, la mini-courbe dessous montre où se situe le tour dans la séance.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-import-export-garmin",
    date: "2026-11-13",
    kind: "feature",
    title: "Historique Garmin d'avant la connexion",
    summary: "L'archive d'export du compte Garmin se dépose comme l'archive Strava : toutes les sorties passées entrent dans Agon.",
    sections: [
      {
        title: "Comment faire",
        points: [
          "L'athlète demande l'export de ses données sur son compte Garmin (Gestion des données → Exporter vos données) et reçoit un zip par e-mail.",
          "Il le dépose dans Montres › Importer mes fichiers, ou toi depuis sa fiche : les sorties sont lues sur l'appareil, rien n'est envoyé.",
          "Une sortie déjà reçue par la connexion Garmin est complétée, jamais dupliquée, et reste attribuée à sa montre Garmin.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-sante-modele-montre",
    date: "2026-11-13",
    kind: "fix",
    title: "Santé : le modèle de la montre est indiqué",
    summary: "Les mesures de la nuit (sommeil, VFC, Body Battery…) disent maintenant de quelle montre elles viennent.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Dans Retours › Santé, « Mesuré par la montre » devient « Mesuré par Garmin Forerunner 265 » (le modèle de l'athlète).",
          "Même chose sur la page Santé de l'athlète : chaque mesure porte le nom de la montre qui l'a prise.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-wellness-coach",
    date: "2026-11-13",
    kind: "feature",
    title: "Retours : un onglet Wellness complet",
    summary: "Dans les Retours d'un athlète, l'onglet Wellness résume la forme du jour en une page, puis détaille ce qui l'explique.",
    sections: [
      {
        title: "Vue d'ensemble",
        points: [
          "Le feu du matin avec sa phrase, puis quatre tuiles : VFC de nuit, FC de repos, ressenti sur 7 jours et courbatures.",
          "« Ce matin » : les réponses du jour (récupération, sommeil, sérénité, énergie, fraîcheur, envie, douleur, malade).",
        ],
      },
      {
        title: "Détails",
        points: [
          "Les critères du feu cochés un par un, et ce qu'il manque pour passer au rouge.",
          "Les courbes de VFC et de FC de repos avec la zone habituelle de l'athlète.",
          "Une grille des 6 questions jour par jour, avec les jours sous l'habitude entourés.",
          "Les alertes, les courbatures après chaque séance et la carte des zones sur 7 jours.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-import-fichiers-caches-mac",
    date: "2026-11-13",
    kind: "fix",
    title: "Import d'historique : plus de fausses erreurs sur Mac",
    summary: "En important un dossier d'activités copié depuis un Mac (archive Strava dézippée, disque externe), des centaines d'erreurs « contenu compressé illisible » s'affichaient sur des fichiers commençant par « ._ ». Ce sont des fichiers cachés créés par macOS, pas des activités : ils sont maintenant ignorés sans bruit.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Les fichiers « ._… », « .DS_Store » et le dossier « __MACOSX » ne sont plus lus ni comptés comme erreurs.",
          "Vos vraies activités étaient déjà importées correctement : rien à refaire.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-seance-retour-commentaires-tours",
    date: "2026-11-13",
    kind: "feature",
    title: "Séance de montre : l'athlète corrige son retour et commente ses tours HYROX",
    summary: "Sur l'onglet Séance d'une activité, l'athlète peut modifier sa difficulté ressentie et son commentaire, et laisser un mot sur un tour HYROX ; vous le voyez à une bulle dorée.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "« Modifier mon retour » sous le retour de l'athlète : difficulté de 1 à 10 et commentaire, comme en fin de séance.",
          "Tableau des tours HYROX : une bulle par tour. Dorée, elle contient le commentaire de l'athlète (passez la souris ou cliquez pour le lire).",
          "Les stations s'appellent « Sled push 1 », « Wall balls 2 »… : la distance reste dans la colonne Prévu.",
          "Minuteur EMOM : « Ensuite » annonce le repos jusqu'à la minute suivante au lieu d'une durée fixe.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-planning-semaine",
    date: "2026-11-13",
    kind: "feature",
    title: "Planning : la semaine en pleine largeur",
    summary: "À l'ordinateur, le planning s'ouvre sur la semaine : sept grandes colonnes, la banque de séances en bandeau au-dessus, et la charge de la semaine juste en dessous.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Chaque jour est une colonne haute avec ses séances en cartes : musculation, énergie, spécifique, test, compétition.",
          "La banque passe en bandeau : choisissez Musculation, Énergie, Spécifique ou Tests, faites défiler les cartes et glissez-en une sur un jour.",
          "Sous la semaine : séances, volume de course, zones et charge, avec le rapport aigu / chronique.",
          "Le mois reste disponible dans l'onglet « Mois », et c'est toujours la vue par défaut au téléphone.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-editeur-energie-ordi",
    date: "2026-11-13",
    kind: "feature",
    title: "Éditeur de séance d'énergie remis en page",
    summary: "À l'ordinateur, l'éditeur de séance d'énergie suit maintenant trois temps : le profil de la séance en haut, les blocs au centre, l'enregistrement à droite.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Le sport (course, vélo, natation, rameur…) se choisit d'un clic dans la carte du titre.",
          "En haut, la durée et la distance estimées avec le profil de la séance, mis à jour à chaque bloc.",
          "À droite, la consigne pour l'athlète et les boutons d'enregistrement restent visibles pendant que vous construisez les blocs.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-profil-sportif-ordi",
    date: "2026-11-13",
    kind: "feature",
    title: "Profil sportif : seuils et références en un coup d'œil",
    summary: "Le profil sportif d'un athlète s'ouvre sur ses seuils (fréquences cardiaques, seuils de zones), puis ses zones et un tableau de références avec la date et l'origine de chaque valeur.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "En haut, les seuils clés en grand : FC max, FC seuil, FC de repos et les deux seuils de ses zones.",
          "Les références (VMA, vitesse critique, FTP…) sont rangées en tableau : valeur, date, et si elle vient d'un test, de vous ou de l'athlète.",
          "Un crayon sur chaque ligne pour corriger une valeur sans changer de page.",
          "Biométrie, records et profils par catégorie restent plus bas, comme avant.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-staff-ordi",
    date: "2026-11-13",
    kind: "feature",
    title: "Coachs & staff : nouvelle page à l'ordinateur",
    summary: "La page Coachs & staff d'un athlète est plus claire : coachs, professionnels, droits et invitations sont réunis et se règlent sans quitter la page.",
    sections: [
      {
        title: "Pour vous",
        points: [
          "Chaque professionnel a sa carte : métier, date d'ajout et ce qu'il peut écrire ou seulement consulter.",
          "Régler les droits ouvre une grille sur deux colonnes ; les lignes changées sont signalées avant d'enregistrer.",
          "Retirer un accès demande une confirmation et rappelle que ce qu'il a créé reste dans votre banque.",
          "Les invitations en attente montrent leur date d'expiration et se copient en un clic.",
        ],
      },
      {
        title: "Pour le professionnel invité",
        points: [
          "La page d'invitation affiche ce qu'il pourra faire avant de créer son compte, et jusqu'à quand le lien est valable.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-suppression-photos-seances",
    date: "2026-11-13",
    kind: "fix",
    title: "Suppression de compte : les photos des séances partent aussi",
    summary: "Quand un compte est supprimé, les photos d'exercices qu'il avait ajoutées aux séances d'énergie sont maintenant effacées.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Les photos ajoutées dans l'éditeur de séances d'énergie sont effacées avec le compte de leur auteur.",
          "Une photo encore utilisée par une séance qui reste (bibliothèque, séance d'un autre athlète) est gardée, pour ne pas casser cette séance.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-telephone-energie-corrections",
    date: "2026-11-13",
    kind: "fix",
    title: "Séances d'énergie sur téléphone et charges à virgule",
    summary: "La banque énergétique et l'éditeur de séance d'énergie ne dépassent plus de l'écran du téléphone.",
    sections: [
      {
        title: "Ce qui est corrigé",
        points: [
          "Banque énergétique et création d'une séance d'énergie : les boutons passent à la ligne au lieu de sortir de l'écran.",
          "Les charges s'écrivent avec une virgule (« 27,5 kg ») dans le résumé des séances, côté staff et athlète.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-athlete-emom-minuteur",
    date: "2026-11-13",
    kind: "feature",
    title: "Séance spécifique : le minuteur gère l'EMOM",
    summary: "Quand un bloc a un départ fixe (« départ toutes les 1:00 »), le minuteur de l'athlète affiche « Minute 7 / 12 » et décompte la minute : ses exercices faits, il récupère jusqu'à la minute suivante, qui part toute seule.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "En haut du minuteur : « EMOM · 12 min » et la minute en cours.",
          "L'athlète tape « Fait » quand ses répétitions sont faites : le reste de la minute devient sa récup.",
          "S'il n'a pas fini à temps, la minute suivante démarre quand même, comme en salle.",
          "Départ toutes les 2:00 ou autre : même principe, affiché « Départ 3 / 10 ».",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-athlete-indispo-semaine",
    date: "2026-11-13",
    kind: "feature",
    title: "Semaine de l'athlète : indisponibilités et compétitions sur plusieurs jours",
    summary: "Dans le Programme de l'athlète, ses vacances, stages ou examens apparaissent sur chaque jour concerné, marqués « Indisponible » quand il ne peut pas s'entraîner. Une compétition sur plusieurs jours s'affiche sur chacun d'eux.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Un événement saisi avec « Je ne peux pas m'entraîner » est hachuré « Indisponible » ; sinon il s'affiche simplement.",
          "Sur ordinateur, « Déplacer » ouvre un petit panneau à côté de la séance au lieu d'un volet en bas d'écran.",
          "Premier lancement : chaque bulle d'aide pointe ce qu'elle explique (séance du jour, onglet Programme, onglet Tests).",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-activite-libre-hors-ligne",
    date: "2026-11-13",
    kind: "fix",
    title: "Activités libres gardées sans réseau",
    summary: "Une activité libre (footing, vélo…) ajoutée par un athlète sans réseau n'est plus perdue : elle part toute seule au retour du réseau.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Avant, l'athlète voyait « Sauvegarde échouée » et l'activité disparaissait au prochain chargement.",
          "Maintenant, comme pour le wellness ou la pesée, l'activité est gardée sur le téléphone et vous arrive dès que le réseau revient.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-coach-telephone-fiches-banque",
    date: "2026-11-13",
    kind: "feature",
    title: "Fiches et banque d'exercices sur téléphone",
    summary: "Depuis « Plus » sur votre téléphone : lisez et partagez vos fiches, et retrouvez un exercice de la banque pour montrer sa vidéo à un athlète.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Fiches : rangées par catégorie, avec recherche. Vous voyez à qui chaque fiche est partagée et si elle a été lue.",
          "Partagez une fiche à un ou plusieurs athlètes en une fois, avec un mot facultatif. Ceux qui l'ont déjà sont grisés.",
          "Banque d'exercices en lecture : recherche, type, muscle, équipement, niveau ; chaque exercice montre sa vidéo, ses consignes et ses muscles.",
          "Les reviews de la semaine sont aussi accessibles depuis « Plus » et l'onglet « Review » de chaque athlète.",
          "Importer ou modifier une fiche ou un exercice reste sur ordinateur.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-coach-telephone",
    date: "2026-11-13",
    kind: "feature",
    title: "L'espace coach sur téléphone",
    summary: "Sur téléphone, l'espace coach a maintenant ses propres écrans : l'essentiel de la journée, vos athlètes et leur suivi, à une main. Sur ordinateur, rien ne change.",
    sections: [
      {
        title: "Ce que vous trouvez sur téléphone",
        points: [
          "Accueil : ce qui est à traiter, les séances d'hier faites ou non avec les retours, celles du jour et les prochaines compétitions.",
          "Athlètes : recherche, filtres Alerte et Compétition, ajout d'un athlète et partage de votre code coach.",
          "Fiche d'un athlète : planning de la semaine, programmation, retours, wellness, santé (montre) et tests.",
          "Planning : touchez une séance pour la déplacer, la dupliquer, la passer en repos, la retirer ou la modifier.",
          "Modifier une séance : séries, répétitions, charge, RIR, tempo et repos, pour ce jour seulement ou à partir de cette séance.",
          "Tests : saisissez un résultat ou faites passer un test prévu depuis votre téléphone.",
          "Plus : nouveautés, outils, paramètres et mode athlète.",
        ],
      },
      {
        title: "Restent sur ordinateur",
        points: [
          "Les banques, l'import de texte, la gestion des co-coachs et le détail des retours séance par séance.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-weekly-review",
    date: "2026-11-13",
    kind: "feature",
    title: "Weekly review : le bilan de la semaine de chaque athlète",
    summary: "Chaque dimanche, l'athlète fait le point sur sa semaine depuis son téléphone. Le lundi, tu lis toutes les reviews sur une seule page et tu réponds.",
    sections: [
      {
        title: "Côté athlète",
        points: [
          "Ouverte du dimanche matin au lundi soir, avec un rappel sur l'accueil.",
          "Le bilan se remplit tout seul : séances faites sur prévues, durée, distance, RPE moyen, séance la plus dure et moyenne du wellness.",
          "L'athlète note sa semaine de 1 à 5 (note, énergie, motivation, charge de vie, nutrition), dit s'il a tenu ses engagements, répond à 3 questions et prend 3 engagements pour la semaine suivante.",
          "Si son feu est orange ou rouge, on lui demande aussi sa douleur (zone et niveau de 0 à 10).",
          "Sa review est enregistrée au fur et à mesure : il peut s'arrêter et reprendre plus tard.",
        ],
      },
      {
        title: "Côté coach",
        points: [
          "Menu « Reviews » : une ligne par athlète (reçue, en attente, non faite), avec le feu, la note, les séances et la douleur.",
          "Onglet « Review » de l'athlète : sa review complète et ta réponse, qui reste ton retour de la semaine, visible sur son accueil.",
          "Le co-coach voit la même chose. Un membre du staff avec l'accès « bien-être » la lit, sans pouvoir la modifier.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-retirer-activite-montre",
    date: "2026-11-13",
    kind: "feature",
    title: "Retirer une activité de montre supprimée",
    summary: "Une sortie supprimée dans Garmin Connect ou COROS restait dans Agon. Vous pouvez maintenant la retirer depuis la liste des sorties de l'athlète.",
    sections: [
      {
        title: "Comment faire",
        points: [
          "Ouvrez la sortie dans la liste des activités, puis « Retirer d'Agon » et confirmez. L'athlète peut le faire aussi.",
          "La courbe, les tours et les zones partent avec elle. La séance prévue à laquelle elle était rattachée reste, avec ce que l'athlète y a saisi.",
          "Une séance enregistrée dans Agon ne peut pas être retirée de cette façon.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-coach-retours-sante",
    date: "2026-11-13",
    kind: "feature",
    title: "Retours › Santé : le ressenti face à la montre",
    summary: "Dans Retours, l'onglet Santé met face à face ce que l'athlète déclare le matin (sommeil, énergie, sérénité) et ce que mesure sa montre, puis toutes les mesures de la nuit.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "« Écart » quand l'athlète se dit en forme alors que sa montre mesure nettement moins bien que d'habitude (ou l'inverse) ; « Cohérent » sinon.",
          "En dessous, les mesures de la montre (sommeil, VFC, FC de repos, stress…) sur le jour, 7 ou 28 jours, comparées à sa propre moyenne.",
          "Rien ne s'affiche si l'athlète n'a pas de montre reliée ou n'a pas rempli son wellness.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-coach-parametres-mode-athlete",
    date: "2026-11-13",
    kind: "feature",
    title: "Paramètres : activez ou coupez le mode coach-athlète",
    summary: "Dans Paramètres, l'interrupteur « Je m'entraîne aussi » vous ajoute à votre liste d'athlètes et ouvre votre propre espace athlète. Coupé, vous restez uniquement coach et vos séances passées sont gardées.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Sur ordinateur, la page Paramètres passe sur 2 colonnes : profil, code, point hebdo et mode à gauche ; assistant IA et données à droite.",
          "Couper le mode vous retire aussi de la liste d'un autre coach qui vous suivait.",
          "Pour vos professionnels (kiné, nutri…) : leur accueil liste leurs athlètes avec leurs droits et une colonne « À surveiller » (blessures en cours) ; sur la fiche d'un athlète, leurs accès restent affichés à droite.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-photos-privees",
    date: "2026-11-13",
    kind: "fix",
    title: "Photos de mensurations : accès protégé",
    summary: "Les photos du corps déposées avec les mensurations ne sont plus accessibles par un simple lien : seuls l'athlète et son coach les ouvrent, par un lien temporaire.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Les photos de mensurations s'ouvrent par un lien valable 10 minutes, réservé à l'athlète et à son coach (référent ou co-coach).",
          "Vous pouvez maintenant déposer ou remplacer les photos de mensurations de vos athlètes.",
          "Les images d'illustration des séances énergie sont rangées à part ; celles déjà posées s'affichent comme avant.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-confidentialite-v2026-11-13",
    date: "2026-11-13",
    kind: "feature",
    title: "Politique de confidentialité et CGU mises à jour",
    summary: "La politique de confidentialité liste maintenant toutes les données que l'app garde. Vos athlètes et vous serez invités à accepter à nouveau l'accord sur les données de santé à votre prochaine connexion.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Nouvelles données nommées : envie, douleur et maladie du matin, bilan hebdomadaire, photos du corps, masse grasse, tests et HYROX, habitudes, données détaillées des montres (stress, SpO2, Body Battery…) et copie intégrale des données Garmin.",
          "Ce qui ne part jamais vers une IA est écrit noir sur blanc : montres, photos, douleur, maladie, bilan hebdomadaire, feu du matin, charge.",
          "Durée des sauvegardes (30 jours au plus) et sort de l'historique des accords à la suppression d'un compte.",
          "CGU : co-coach et staff, assistant IA du coach, indicateurs présentés comme des repères et non un diagnostic.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-feu-du-matin",
    date: "2026-11-13",
    kind: "feature",
    title: "Feu du matin : vert, orange ou rouge, calculé",
    summary: "Chaque matin, un feu résume l'état de l'athlète à partir de sa VFC et de sa FC de repos (montre), de ses ressentis et de sa charge des 7 derniers jours, toujours comparés à ses propres habitudes.",
    sections: [
      {
        title: "Comment il se décide",
        points: [
          "Orange dès qu'un signal apparaît : charge des 7 jours plus de 10 % au-dessus du prévu, km +7 %, sortie non prévue au-dessus du plafond, monotonie au-dessus de 2, VFC sous sa zone habituelle, FC de repos au-dessus de l'habitude, 2 ressentis nettement bas, douleur au-dessus de 3/10.",
          "Rouge quand la charge monte et que la VFC est sous la zone, avec au moins 2 signes parmi : FC de repos haute, wellness sous l'habitude, envie à 2/5 ou moins, sommeil en baisse. Rouge aussi si l'athlète se dit malade.",
          "VFC : moyenne des 7 dernières nuits (5 au moins), zone habituelle = moyenne ± 0,5 écart-type des 4 semaines d'avant. L'alerte VFC s'active au 14e jour de mesure.",
          "Une seule marque de montre à la fois : après un changement de montre, l'habitude repart de zéro. Les scores des marques (Body Battery, readiness…) ne comptent jamais, et ces données ne passent par aucune IA.",
          "Sans montre, le feu ne passe au rouge que si l'athlète est malade.",
        ],
      },
      {
        title: "Où le voir",
        points: [
          "Retours d'un athlète : le feu du jour en haut, avec tous les signaux.",
          "L'athlète le voit sur son accueil, sous son score wellness.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-charge-yoxx",
    date: "2026-11-13",
    kind: "feature",
    title: "Charge d'entraînement : points YOXX, prévu face au réalisé",
    summary: "La charge de chaque séance se compte en points (1 point = 1 minute en zone 1), pour la course, les ergos, les séances mixtes et la musculation, prévue et réalisée.",
    sections: [
      {
        title: "Comment c'est compté",
        points: [
          "Course et ergos : minutes en zone 1 × 1, en zone 2 × 2, en zone 3 × 3. Les zones viennent du modèle de zones FC que vous avez fixé à la date de la séance (5 et 7 zones sont ramenées à 3).",
          "En course, un tour plus rapide que le seuil 1 est classé à l'allure : zone 2 jusqu'à la vitesse critique, zone 3 au-delà.",
          "Séances mixtes, spécifiques, HYROX : la FC de toute la séance ; leurs km comptent à part (« compromised »).",
          "Musculation : séries dures selon le RIR (0-1 : 1 · 2-3 : 0,75 · 4-5 : 0,4) et le type d'exercice (bas du corps lourd × 1,5, autre polyarticulaire × 1, isolation × 0,5), × 6.",
          "Sans montre : la séance validée compte comme prévue (au prorata de la durée corrigée).",
        ],
      },
      {
        title: "Où la voir",
        points: [
          "Planning › Mois : sous le calendrier, la semaine en cours : séances, km, zones, charge sur 6 semaines (prévu en pointillé), monotonie, séance la plus coûteuse.",
          "Charge aiguë (7 j) face à la chronique (4 semaines précédentes) et leur ratio, avec la zone 0,8–1,3 : pour le contexte, il ne déclenche aucune alerte.",
          "Planning › Résumé : la charge hebdomadaire de chaque mésocycle passe aux points YOXX, prévus et réalisés.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-vitesse-critique",
    date: "2026-11-13",
    kind: "feature",
    title: "Vitesse critique : une seule, et une proposition tirée des courses",
    summary: "Le profil sportif affiche la vitesse critique retenue (test ou saisie, la plus récente) et en propose une nouvelle à partir des courses de l'athlète.",
    sections: [
      {
        title: "Profil sportif › Vitesse",
        points: [
          "Sous les références : la VC retenue, sa source (test ou saisie) et sa date, avec la vitesse au seuil 1 qui en découle.",
          "Si les meilleurs efforts de 3, 6 et 12 min des courses des 90 derniers jours donnent une VC différente, elle vous est proposée : « Utiliser » l'enregistre, sinon rien ne change.",
          "La même VC sert aux tests HYROX et, bientôt, à la charge d'entraînement (zones 2 et 3).",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-coach-nouveautes-repliees",
    date: "2026-11-13",
    kind: "feature",
    title: "Nouveautés : celles déjà vues se replient",
    summary: "Sur cette page, les nouveautés que vous avez déjà vues n'affichent plus que leur titre. « Voir le détail » les rouvre.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Le titre indique combien de nouveautés restent à voir.",
          "Une nouveauté pas encore vue porte l'étiquette « Non vue » et le bouton « J'ai vu ».",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-athlete-ordi-accueil",
    date: "2026-11-13",
    kind: "feature",
    title: "Athlète sur ordinateur : onglets en haut, accueil sur 3 colonnes",
    summary: "Sur ordinateur, l'app athlète met ses onglets dans la barre du haut et l'accueil range ses rubriques sur 3 colonnes : tout tient sur un écran.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Wellness et retour du coach à gauche, semaine, événements et nutrition au centre, test et compétition à droite.",
          "En dessous : les séances du jour et la tendance de forme.",
          "Programme : la semaine s'affiche en 7 colonnes, une par jour.",
          "Santé : les mesures passent sur 4 colonnes. Profil : les rubriques sur 2 colonnes.",
          "Wellness : tout tient sur une page, les questions et le corps à gauche, la forme du jour, la nuit et la tendance sur 7 ou 28 jours à droite.",
          "Tests : la liste à gauche, le détail du test choisi à droite. Alimentation : objectif, série et poids sur une seule rangée.",
          "Sur téléphone, rien ne change.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-acces-inscription",
    date: "2026-11-13",
    kind: "feature",
    title: "Inscription en 3 étapes, votre nom s'affiche au code",
    summary: "Un athlète qui s'inscrit choisit son rôle, entre votre code coach puis crée son compte. Dès le 6ᵉ caractère du code, il voit « Coach trouvé » avec votre nom avant de confirmer.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Fini les inscriptions chez le mauvais coach : le nom s'affiche avant de valider.",
          "Connexion, mot de passe oublié, nouveau mot de passe, accord sur les données de santé et page introuvable reprennent le style de l'app.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-athlete-seance-en-cours-precedent",
    date: "2026-11-13",
    kind: "feature",
    title: "Athlète : la dernière fois, sous les yeux pendant la séance",
    summary: "Pendant une séance de musculation, la zone de saisie affiche la charge de la dernière fois, l'écart avec aujourd'hui et le RIR que vous avez prescrit.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Au-dessus des boutons charge et reps : « Précédent 115 × 3 · Écart +5 kg · RIR visé 2 ».",
          "Sous le bloc en cours, « À suivre » liste les exercices des blocs suivants ; une tape ouvre le bloc.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-athlete-seance-specifique",
    date: "2026-11-13",
    kind: "feature",
    title: "Athlète : nouveau minuteur des séances spécifiques",
    summary: "Pendant une séance HYROX ou spécifique, l'athlète voit un minuteur plein écran : tour en cours, exercice en cours et le suivant.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Effort en orange, récup en bleu : pendant la récup, le prochain exercice passe au premier plan pour se préparer.",
          "En bas, les exercices du tour : ceux déjà faits sont barrés.",
          "Format classique : l'athlète coche chaque élément, ou tout le bloc d'un coup. Un bloc WOD se lance avec son bouton « Minuteur ».",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-athlete-premier-lancement",
    date: "2026-11-13",
    kind: "feature",
    title: "Athlète : accueil au premier lancement",
    summary: "Un nouvel athlète est accueilli en 3 écrans : à quoi sert Agon, lier sa montre s'il le souhaite, et son premier wellness en 3 tapes.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Montré une seule fois, après l'accord sur les données de santé. « Passer » mène directement à l'accueil.",
          "Ensuite, 3 bulles d'aide sur Aujourd'hui : séance du jour, Programme, Tests.",
          "Vos athlètes déjà inscrits ne voient rien de nouveau.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-athlete-saisie-test",
    date: "2026-11-13",
    kind: "feature",
    title: "Athlète : nouvelle saisie des tests",
    summary: "Votre athlète saisit son résultat sur un écran clair, note son ressenti de 1 à 5, laisse un mot et voit tout de suite s'il bat son record.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Le clavier s'adapte à la valeur : nombre, allure (min ’ s /km), durée (min : s) ou échelle de 1 à 5.",
          "Son record s'affiche sous la case ; s'il le bat, « Nouveau record » en grand avec l'écart.",
          "Il peut corriger la date s'il a fait le test un autre jour : le résultat suit.",
          "Dans le détail du test, chaque résultat montre son ressenti et son commentaire.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-athlete-evenements",
    date: "2026-11-13",
    kind: "feature",
    title: "Athlète : un seul formulaire pour ses événements",
    summary: "Compétition, stage, voyage, examen ou autre : votre athlète ajoute tout au même endroit, et vous le voyez sur son planning.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Compétition : priorité A (tout vise ce jour), B (on allège avant) ou C (rien ne change), lieu et date de fin si elle dure plusieurs jours.",
          "Hors compétition : du / au, lieu, et « Indisponible pour m’entraîner » quand il ne peut pas s’entraîner ces jours-là.",
          "Sur son accueil, « Mes événements » montre aussi ses compétitions, et « Prochaine compétition » annonce la suivante.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-athlete-sante-montre",
    date: "2026-11-13",
    kind: "feature",
    title: "Athlète : page Santé (nuit et récupération de la montre)",
    summary: "Depuis son wellness, votre athlète ouvre « Santé » : sommeil, VFC, FC de repos, stress, Body Battery, SpO2, respiration, chacun comparé à sa propre moyenne.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Une carte par mesure : valeur de la nuit, état Normal / Bas / Haut par rapport à ses 28 derniers jours, courbe sur 7 ou 28 jours.",
          "Toucher une mesure ouvre son détail : plus bas, moyenne, plus haut, nuits de suite hors de la zone habituelle et une explication simple.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-athlete-seuils-montres",
    date: "2026-11-13",
    kind: "feature",
    title: "Athlète : seuils, zones et montres en clair",
    summary: "Dans son Profil, votre athlète voit ses seuils (SV1, SV2, FC max, FC de repos) et une page « Montres et données ».",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "« Mes seuils et mes zones » : qui les a fixés, les 4 seuils, le modèle choisi et une barre de 100 bpm à la FC max.",
          "« Montres et données » : une carte par montre, l'accord de partage et l'import de l'historique (archive Strava ou export Garmin).",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-hyrox-confirmer-seance",
    date: "2026-11-13",
    kind: "feature",
    title: "HYROX : l'athlète confirme sa séance et commente une station",
    summary: "Au téléphone, « Valider » ouvre « C'est bien cette séance » : votre athlète vérifie reps, distances et charges station par station, et peut laisser un mot.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Chaque station montre prévu → fait et la charge ; un écart s'affiche « À corriger ».",
          "Les courses sont résumées en une ligne, les stations conformes au prévu sont repliées quand une autre demande l'attention.",
          "Les commentaires apparaissent sous la station dans le détail des tours, au téléphone comme sur ordinateur.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-wellness-seance-hier",
    date: "2026-11-13",
    kind: "feature",
    title: "Courbatures rattachées à la séance de la veille",
    summary: "Quand votre athlète note des courbatures le matin, l'app lui montre sa séance de la veille et vous dit après quelle séance elles sont apparues.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Dans son wellness, l'athlète voit une carte « Séance d'hier » (nom, exercices, séries, RPE) juste avant son bilan.",
          "Dans le détail d'un jour (Retours), sous les zones du corps : « Après la séance de la veille : … ».",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-seance-hyrox-tours",
    date: "2026-11-13",
    kind: "feature",
    title: "Séance HYROX : tableau des tours allégé, temps saisi à la main sur téléphone",
    summary: "La page d'une séance HYROX va à l'essentiel, et ajuster un tour au téléphone se fait au clavier.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Sous le tableau des tours, seule la ligne Total reste : les sous-totaux Course / Sled push / Wall balls sont retirés.",
          "Au téléphone, « Ajuster les tours » : début, fin et coupe d'un tour se tapent en minutes et secondes.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-seances-sur-la-montre-garmin",
    date: "2026-11-13",
    kind: "feature",
    title: "Les séances partent sur la montre Garmin de l'athlète",
    summary: "Une séance programmée dans Agon arrive dans le calendrier Garmin Connect de l'athlète, puis sur sa montre, avec les allures, zones et charges calculées par Agon.",
    sections: [
      {
        title: "Ce qui part sur la montre",
        points: [
          "Course, vélo, natation, rameur, muscu, HYROX et séances spécifiques des 7 prochains jours, envoyées automatiquement.",
          "Les cibles viennent d'Agon : zones de FC en bpm, % VMA en allure, % FC max en bpm, % FTP en watts, % RM en kg avec le record de l'athlète.",
          "S'il manque une donnée (VMA, 1RM…), la consigne part en texte : aucun chiffre n'est inventé.",
          "HYROX et spécifique : format course, chaque atelier est une étape validée au bouton Tour, avec sa consigne.",
          "Une séance déplacée, modifiée ou supprimée est mise à jour sur la montre. Une séance faite ou commencée n'est jamais retirée.",
        ],
      },
      {
        title: "Côté coach",
        points: [
          "Éditeur de séance énergie : nouveau choix du sport (course par défaut), c'est l'activité lancée sur la montre.",
          "Banque d'exercices › Modifier les caractéristiques : « Équivalent Garmin », proposé depuis le nom de l'exercice, à valider ou corriger. Sans équivalent, la montre affiche le nom Agon.",
        ],
      },
      {
        title: "Côté athlète",
        points: [
          "Profil › Services connectés › Garmin : « Envoyer mes séances sur ma montre », activé par défaut, désactivable à tout moment.",
          "Aujourd'hui : la mention « Sur ta montre » sur chaque séance envoyée.",
          "L'athlète doit avoir autorisé l'import de séances au moment de connecter Garmin ; sinon l'écran lui dit quoi faire.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-athlete-tests-profil-hyrox-look",
    date: "2026-11-13",
    kind: "feature",
    title: "App athlète : Tests, Profil, Alimentation et courses HYROX plus lisibles",
    summary: "Quatre écrans de l'athlète reprennent le nouveau style de l'app, sans rien changer à leurs données.",
    sections: [
      {
        title: "Ce que voit l'athlète",
        points: [
          "Tests : chaque valeur porte le picto de sa dominante, et l'historique se lit comme une frise.",
          "Profil : poids du jour en grand avec les trois dernières pesées ; le tuto Strava s'ouvre d'un toucher.",
          "HYROX › Courses : toutes les courses dans une seule liste, une case à cocher pour en comparer deux.",
          "Alimentation : total du jour en anneau, une barre par macro, et la série en cours à côté du poids.",
        ],
      },
    ],
  },
  {
    id: "2026-11-13-wellness-nouvelle-saisie",
    date: "2026-11-13",
    kind: "feature",
    title: "Wellness du matin : nouvelle saisie",
    summary: "Vos athlètes notent leurs courbatures par zone du corps et indiquent leur envie de s'entraîner, une douleur éventuelle et s'ils sont malades.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Corps : l'athlète touche une zone (ischios, quadriceps, lombaires…) et choisit légère, marquée ou intense. Plus de points à placer à la main.",
          "Nouvelle ligne « Envie de t'entraîner » de 1 à 5. Elle ne change pas le score de forme, qui reste calculé sur les 5 notes habituelles.",
          "Douleur autre que les courbatures de 0 à 10, et « Malade ou fiévreux·se ? ». Une douleur ou une maladie apparaît dans votre rubrique Blessé / malade.",
          "Dans vos Retours, le détail du jour montre les zones notées avec leur intensité, la douleur et l'envie.",
        ],
      },
    ],
  },
  {
    id: "2026-11-12-deplacer-seance-manquee",
    date: "2026-11-12",
    kind: "feature",
    title: "Replacer une séance manquée",
    summary: "Une séance prévue et pas faite peut être replacée à aujourd'hui ou à un jour suivant, par vous ou par l'athlète.",
    sections: [
      {
        title: "Comment",
        points: [
          "Vous : planning → cliquez le jour → « Déplacer » sur la séance manquée, choisissez le nouveau jour. Le glisser-déposer marche aussi.",
          "L'athlète : Programme → menu ⋯ de la séance manquée → choix du jour. Vous voyez le changement dans votre planning.",
          "L'athlète peut aussi « Passer en repos » une séance pas encore commencée : elle est retirée de sa journée.",
          "Une séance réalisée, commencée ou notée ne peut pas être déplacée : rien de ce que l'athlète a saisi n'est perdu.",
          "Le menu de l'athlète ne montre plus la liste « activités importées » : ses sorties de montre et ses fichiers apparaissent dans ses séances et dans votre planning.",
        ],
      },
    ],
  },
  {
    id: "2026-11-12-zones-fc-coach",
    date: "2026-11-12",
    kind: "feature",
    title: "Zones de fréquence cardiaque : 3, 5 ou 7 zones",
    summary: "Vous choisissez le modèle de zones de chaque athlète, il s'applique à toutes ses séances à partir du jour du changement.",
    sections: [
      {
        title: "Où le trouver",
        points: [
          "Fiche de l'athlète → Profil sportif → « Zones de fréquence cardiaque ».",
          "3 zones : vous saisissez SV1 et SV2. 5 zones : les bornes habituelles. 7 zones : bornes proposées depuis la FC max (et la FC repos si connue), ajustables une à une.",
          "Un changement compte à partir d'aujourd'hui : les séances passées gardent leurs zones. « Appliquer aussi aux séances passées » sert à corriger une erreur de saisie.",
          "Les SV1 / SV2 trouvés par un test vous sont proposés : vous les acceptez ou les refusez. L'historique des changements reste consultable.",
          "Vos athlètes voient leurs zones dans Profil → « Mes seuils et zones FC », sans pouvoir les modifier.",
        ],
      },
    ],
  },
  {
    id: "2026-11-12-app-athlete-nouveau-look",
    date: "2026-11-12",
    kind: "feature",
    title: "App athlète : nouveau look sur téléphone",
    summary: "Les pages de vos athlètes prennent le style des nouvelles maquettes : grand titre, date en haut, barre du bas plus nette.",
    sections: [
      {
        title: "Ce qui change pour vos athlètes",
        points: [
          "Chaque page (Aujourd'hui, Programme, Tests, HYROX, Alimentation, Profil) a son propre en-tête avec la date ; le menu reste accessible par la petite icône à côté de la date.",
          "Aujourd'hui : la citation est mise en avant sous « Bonjour », votre retour de la semaine se lit avec quatre réponses en mots (Bien reçu, Motivé, À fond, Merci).",
          "La séance du jour se déplie pour montrer les exercices, puis « Démarrer la séance ». La prochaine compétition affiche le compte à rebours en grand, et la courbe de forme est plus lisible.",
          "Fin de séance : pourcentage réalisé en grand, séries faites / passées, forme de 1 à 5 en couleur, commentaire et kilomètres courus, puis « Terminer ».",
        ],
      },
    ],
  },
  {
    id: "2026-11-12-accueil-coach",
    date: "2026-11-12",
    kind: "feature",
    title: "Accueil plus clair",
    summary: "Votre accueil suit un ordre fixe et numéroté, et une seule nouveauté s'affiche à la fois.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "En haut : la date, « Bonjour », la citation du jour, puis les séances manquées hier et les tests à venir.",
          "Une seule nouveauté à la fois : « J'ai vu » passe à la suivante, et le lien indique combien il en reste.",
          "Les rubriques sont numérotées dans l'ordre (Aujourd'hui, Blessé / malade, À traiter, Alertes wellness…) ; celles qui sont vides disparaissent.",
        ],
      },
    ],
  },
  {
    id: "2026-11-12-fiches-athlete-ordinateur",
    date: "2026-11-12",
    kind: "feature",
    title: "Fiches : lecture à côté de la liste sur ordinateur",
    summary: "Quand un athlète ouvre ses fiches sur ordinateur, la fiche s'affiche à droite de la liste au lieu de prendre tout l'écran.",
    sections: [
      {
        title: "Ce qui change pour l'athlète",
        points: [
          "Programme › Fiches sur ordinateur : la liste à gauche, la fiche ouverte à droite, avec votre note et les commentaires.",
          "Sur téléphone, rien ne change : la fiche s'ouvre en plein écran.",
        ],
      },
    ],
  },
  {
    id: "2026-11-12-hyrox-fiches-athlete",
    date: "2026-11-12",
    kind: "feature",
    title: "HYROX et fiches plus lisibles sur téléphone",
    summary: "Les courses HYROX de vos athlètes s'affichent en cartes sur téléphone, et leurs fiches mettent en avant la dernière que vous avez envoyée.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "HYROX › Courses : sur téléphone, une carte par course avec le chrono, la course, les stations, la Roxzone et le rang. On coche deux cartes pour les comparer. Sur ordinateur, le tableau reste le même.",
          "Programme › Fiches : la fiche nouvelle est en tête avec votre mot et un bouton « Lire la fiche ». La recherche et les filtres par catégorie marchent sur toutes ses fiches.",
          "La bibliothèque en libre accès s'appelle maintenant « Bibliothèque du coach ».",
          "HYROX › Radar : le classement se fait défiler sur le côté au lieu d'être écrasé.",
        ],
      },
    ],
  },
  {
    id: "2026-11-12-tests-athlete-dominante",
    date: "2026-11-12",
    kind: "feature",
    title: "Tests de l'athlète rangés par dominante",
    summary: "Dans l'onglet Tests, vos athlètes retrouvent leurs valeurs rangées par dominante (force, endurance, explosivité, HYROX…), avec l'évolution de chaque test.",
    sections: [
      {
        title: "Ce qui change pour l'athlète",
        points: [
          "Chaque valeur montre le dernier résultat, sa date et l'écart avec le test précédent (vert si c'est mieux).",
          "Toucher une valeur ouvre son détail : dernier résultat, record, progrès depuis le premier test et une courbe où chaque point porte sa valeur et sa date.",
          "Pour la VMA, les allures à 100, 90, 80 et 70 % sont calculées automatiquement.",
        ],
      },
    ],
  },
  {
    id: "2026-11-12-seance-en-cours",
    date: "2026-11-12",
    kind: "feature",
    title: "Séance en cours : un bloc à la fois, saisie au pouce",
    summary: "Pendant la séance, l'athlète voit un seul bloc et saisit chaque série depuis une zone en bas de l'écran, avec la récup qui démarre seule.",
    sections: [
      {
        title: "Ce qui change pour l'athlète",
        points: [
          "Un seul bloc à l'écran ; les flèches passent au bloc précédent ou suivant. « Toute la séance » réaffiche tout, comme avant.",
          "En bas : la série à faire, charge et répétitions déjà remplies avec ce que vous avez prescrit, boutons − / + et un gros bouton « Valider la série ».",
          "Après chaque série validée, il indique combien de répétitions il avait encore en réserve (0 à 4+, au demi près) ; votre consigne est entourée d'or. Il peut passer.",
          "La récup se lance seule, seulement après une série validée, avec un compte à rebours dans la même zone.",
          "En superset, la zone enchaîne exercice 1 puis exercice 2 avant la récup.",
          "La fin de séance montre la part des séries faites, la forme du jour, un mot pour vous et les km courus.",
        ],
      },
    ],
  },
  {
    id: "2026-11-12-programme-athlete-semaine",
    date: "2026-11-12",
    kind: "feature",
    title: "Le Programme de vos athlètes, plus lisible",
    summary: "La semaine se lit jour par jour, chaque séance dans la couleur de son type, et l'athlète peut démarrer la séance du jour en un tap.",
    sections: [
      {
        title: "Ce qui change pour l'athlète",
        points: [
          "En haut, le plan en cours tient sur une carte : son nom, la semaine (S4 / 7) et la part des séances faites.",
          "Sous le titre de la semaine, le compte des séances faites (« 2 / 4 faites »).",
          "Le bouton ⋯ d'une séance ouvre « Déplacer au » avec les deux semaines à venir, puis « Voir le détail ». Vous voyez toujours le changement dans votre planning.",
          "Les cycles terminés sont rangés tout en bas, repliés.",
        ],
      },
    ],
  },
  {
    id: "2026-11-12-wellness-deux-ecrans",
    date: "2026-11-12",
    kind: "feature",
    title: "Le wellness du matin en deux écrans",
    summary: "Vos athlètes remplissent leur wellness plus vite : un écran pour la nuit et les cinq notes, un écran pour le corps, puis le bilan.",
    sections: [
      {
        title: "Ce qui change pour l'athlète",
        points: [
          "Premier écran : heures de coucher et de réveil, puis les cinq notes sur une seule page ; le score de forme s'affiche dès la dernière réponse.",
          "Aucune note n'est cochée d'avance : chaque ligne demande une vraie réponse.",
          "Second écran : courbatures sur la silhouette, blessure ou maladie avec un mot pour vous, poids à jeun.",
          "Les réponses envoyées restent les mêmes : rien ne change de votre côté.",
        ],
      },
    ],
  },
  {
    id: "2026-11-12-accueil-athlete",
    date: "2026-11-12",
    kind: "feature",
    title: "L'accueil de vos athlètes, réorganisé",
    summary: "Sur le téléphone, la journée se lit de haut en bas : wellness, votre retour, la semaine et le thème du jour, ses événements, la nutrition, puis les séances.",
    sections: [
      {
        title: "Ce qui change pour l'athlète",
        points: [
          "Le wellness du matin tient en une carte : le score, le niveau et un conseil ; le détail des cinq notes se déplie d'un tap.",
          "La semaine prend la couleur du thème que vous avez posé chaque jour (dur, moyen, facile, récup, repos) et le thème du jour s'affiche juste dessous.",
          "Chaque séance montre d'abord son nom ; « Aperçu » déplie la liste des exercices avec séries, répétitions et charge, puis le bouton pour démarrer.",
          "Le bloc « Hier » disparaît de l'accueil : la séance faite et le wellness d'hier restent dans le Programme et le Profil.",
        ],
      },
    ],
  },
  {
    id: "2026-11-12-couleurs-par-type",
    date: "2026-11-12",
    kind: "feature",
    title: "Une couleur par type de séance, partout",
    summary: "Musculation en or, énergie en bleu, HYROX en orange, tests en rose, compétitions en rouge : chaque type garde sa couleur dans le planning, les séances et l'app de vos athlètes.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Les types de blocs ont aussi leur couleur fixe : mouvement principal en or, hypertrophie en rose, besoin individuel en bleu, muscles associés en turquoise, gainage en orange. Vos blocs existants prennent la nouvelle teinte la plus proche.",
          "Les boutons sont plus sobres : l'action principale en or plein, les autres en contour.",
          "Les stations HYROX ont chacune leur picto (SkiErg, sled push, rameur, wall balls…), au-dessus du graphique et dans le tableau des tours.",
        ],
      },
    ],
  },
  {
    id: "2026-11-12-onglet-seance-cartes-planning",
    date: "2026-11-12",
    kind: "feature",
    title: "Chaque séance de montre a son onglet Séance",
    summary: "Ouvrez une séance enregistrée par la montre : courbes, temps par zone, tours modifiables. Dans le planning, la séance réalisée remplace la séance prévue.",
    sections: [
      {
        title: "L'onglet Séance",
        points: [
          "Allure (ou vitesse à vélo), fréquence cardiaque colorée selon les zones SV1 / SV2 et altitude sur un même graphique. Cliquez un tour pour zoomer dessus.",
          "Temps passé dans chaque zone, ressenti de l'athlète et tableau des tours avec un total.",
          "« Modifier les tours » : couper un tour, fusionner, déplacer une limite à la seconde près, renommer. Les tours de la montre restent récupérables.",
          "HYROX : Agon découpe la séance d'après celle que vous avez programmée. L'athlète vérifie, corrige les reps et la charge, puis valide.",
          "Sans SV1 / SV2 saisis, les zones ne s'affichent pas : un lien mène au test « Seuils ventilatoires ».",
        ],
      },
      {
        title: "Dans le planning",
        points: [
          "Une activité de montre qui ressemble à la séance prévue du jour s'affiche « À confirmer » : « C'est bien cette séance » la valide, « Ce n'est pas cette séance » la laisse en séance libre.",
          "Une fois confirmée, une seule carte « Réalisée » : distance, durée, allure, barre des zones et montre utilisée.",
          "Une activité sans séance prévue apparaît en « Séance libre » ; on peut l'associer plus tard à une séance du jour.",
          "Dans votre planning du mois, une icône montre marque les séances concernées. Le détail du jour montre les cartes complètes.",
        ],
      },
    ],
  },
  {
    id: "2026-11-12-archive-strava-fusion",
    date: "2026-11-12",
    kind: "feature",
    title: "Tout l'historique Strava d'un athlète, sans doublon",
    summary: "L'archive Strava d'un athlète s'importe en entier, et une même sortie venue de plusieurs sources n'apparaît plus qu'une fois, complétée par chacune.",
    sections: [
      {
        title: "Importer l'archive Strava",
        points: [
          "L'athlète demande son archive à Strava (Paramètres > Mon compte > Télécharger ou supprimer votre compte), puis la dépose dans Agon telle quelle : le fichier .zip complet.",
          "Vous pouvez aussi la déposer pour lui, depuis sa fiche > Données.",
          "Agon reprend le titre, la description, l'effort ressenti, le matériel et les trajets. La note privée Strava n'est jamais importée.",
          "Les sorties saisies à la main dans Strava (sans fichier) arrivent aussi, avec leur durée et leur distance.",
        ],
      },
      {
        title: "Une sortie = une seule ligne",
        points: [
          "Une sortie déjà reçue de la montre n'est plus écartée ni doublée : l'archive la complète (titre, effort ressenti, courbe plus précise).",
          "La courbe la plus précise est gardée (fichier montre avant GPX), et les tours que vous avez modifiés à la main ne sont jamais touchés.",
          "Déposer deux fois la même archive ne change rien : le compte rendu affiche « déjà complètes ».",
        ],
      },
      {
        title: "Effort ressenti et matériel",
        points: [
          "L'effort ressenti noté dans Agon reste prioritaire ; celui de Strava ne sert que s'il n'y en a pas.",
          "Les kilomètres par paire de chaussures et par vélo s'affichent sous la liste des sorties.",
          "L'historique ancien est classé en zones avec les seuils actuels de l'athlète.",
        ],
      },
    ],
  },
  {
    id: "2026-11-09-mise-a-jour-automatique",
    date: "2026-11-09",
    kind: "feature",
    title: "Agon se met à jour tout seul",
    summary: "L'application installée sur le téléphone récupère maintenant la dernière version dès qu'elle est ouverte, sans rien perdre de ce qui est en cours de saisie.",
    sections: [
      {
        title: "Toujours à jour",
        points: [
          "En rouvrant Agon, la nouvelle version se charge automatiquement : plus besoin de fermer l'application ou de vider quoi que ce soit.",
          "Rien n'est rechargé pendant qu'un athlète saisit sa séance ou tant que des saisies attendent le réseau : la mise à jour attend la fin.",
        ],
      },
    ],
  },
  {
    id: "2026-11-09-mobile-pc-et-hors-ligne",
    date: "2026-11-09",
    kind: "feature",
    title: "Agon sur téléphone pour les coachs, sur ordinateur pour les athlètes",
    summary: "L'espace coach s'utilise maintenant sur téléphone, l'espace athlète sur ordinateur, et une séance libre se démarre même sans réseau.",
    sections: [
      {
        title: "Coach sur téléphone",
        points: [
          "Le menu s'ouvre en tiroir sur le côté et se referme dès que vous choisissez une page : l'écran reste en pleine largeur.",
          "Les pages larges (planning, grilles) défilent dans leur zone sans décaler tout l'écran. Certains écrans détaillés seront encore améliorés.",
        ],
      },
      {
        title: "Athlète sur ordinateur",
        points: [
          "Navigation sur le côté et contenu centré : plus de petite colonne de téléphone perdue au milieu de l'écran.",
        ],
      },
      {
        title: "Sans réseau",
        points: [
          "Vos athlètes peuvent démarrer une séance libre sans connexion : elle est créée dès le retour du réseau, avec toute la saisie.",
          "Les records battus pendant une séance validée sans réseau sont calculés à l'envoi.",
        ],
      },
      {
        title: "Inscription",
        points: [
          "La date de naissance est demandée à l'inscription : Agon est réservé aux 15 ans et plus.",
        ],
      },
    ],
  },
  {
    id: "2026-11-08-saisies-sans-reseau",
    date: "2026-11-08",
    kind: "feature",
    title: "Vos athlètes peuvent saisir sans réseau",
    summary: "À la salle sans connexion, la fin de séance, le RPE, la séance énergie, le wellness, la nutrition et la pesée sont gardés sur le téléphone puis envoyés tout seuls au retour du réseau.",
    sections: [
      {
        title: "Côté athlète",
        points: [
          "Sans réseau, la saisie est gardée sur le téléphone : l'écran la montre tout de suite et un bandeau indique combien de saisies attendent d'être envoyées.",
          "Dès que le réseau revient, tout part automatiquement, dans l'ordre, sans rien refaire.",
          "Si vous avez déplacé la séance entre-temps, la saisie s'y enregistre et votre adaptation du jour est gardée. Si vous l'avez supprimée, l'athlète est prévenu que sa saisie n'a pas pu être enregistrée.",
          "Se déconnecter avec des saisies pas encore envoyées demande une confirmation avant de les perdre.",
        ],
      },
      {
        title: "Côté coach",
        points: [
          "Sans réseau, l'espace coach se consulte mais ne se modifie pas : un bandeau « Hors ligne : modifications désactivées » le signale, et rien n'est perdu en silence.",
        ],
      },
    ],
  },
  {
    id: "2026-11-08-plus-de-pertes",
    date: "2026-11-08",
    kind: "fix",
    title: "Plus aucune modification perdue en silence",
    summary: "Quand une sauvegarde échoue, l'app le dit au lieu d'afficher « enregistré ». Et deux personnes qui travaillent en même temps ne s'effacent plus.",
    sections: [
      {
        title: "Programmation et planning",
        points: [
          "Deux coachs (ou un coach et l'assistant) qui modifient le même programme ne s'effacent plus leurs changements.",
          "Créer un cycle ou changer ses dates se fait d'un bloc : plus de cycle sans semaines, plus de « semaine 1 » en double, les semaines allégées restent marquées.",
          "Une séance déjà réalisée n'est plus remise en « prévue » quand tu crées un cycle depuis le bloc.",
        ],
      },
      {
        title: "Séances énergie, tests, poids",
        points: [
          "Si tu supprimes une séance énergie pendant que l'athlète la valide, il voit une erreur au lieu de « Séance validée ! ».",
          "Annuler la validation d'une course la retire bien du volume de course.",
          "Modifier un résultat de test ne peut plus effacer ses valeurs.",
          "La pesée du jour et les paliers de poids ne s'écrasent plus d'un appareil à l'autre.",
        ],
      },
      {
        title: "Ailleurs",
        points: [
          "Accueil : « X a enregistré une séance » s'affiche de nouveau dans l'activité récente.",
          "Banque d'exercices : fusionner deux exercices garde la vidéo et les consignes du doublon ; un exercice créé depuis la recherche t'appartient (tu peux le modifier).",
          "Le compte « J-x » avant une compétition et la séance du jour côté pro ne se trompent plus de jour après minuit.",
          "Activer HYROX sur un athlète affiche l'onglet tout de suite.",
        ],
      },
    ],
  },
  {
    id: "2026-11-08-alerte-blesse-malade",
    date: "2026-11-08",
    kind: "feature",
    title: "Athlète blessé ou malade : alerte sur ton accueil",
    summary: "Quand un athlète répond « blessé / malade » dans son wellness, tu le vois tout de suite, avec son commentaire.",
    sections: [
      {
        title: "Où le voir",
        points: [
          "Accueil : une section « Blessé / malade » liste les athlètes qui l'ont signalé aujourd'hui ou hier, avec leur commentaire.",
          "Retours : un encart rouge reprend les jours signalés de la semaine ou du mois affiché.",
          "Aucune fiche blessure n'est créée automatiquement : c'est toi qui décides.",
        ],
      },
    ],
  },
  {
    id: "2026-11-08-donnees-fiabilisees",
    date: "2026-11-08",
    kind: "fix",
    title: "Wellness, RPE, nutrition et records : des chiffres justes partout",
    summary: "Plusieurs informations ne s'affichaient pas ou étaient fausses. Elles reviennent, calculées de la même façon chez toi et chez l'athlète.",
    sections: [
      {
        title: "Wellness",
        points: [
          "Le wellness du jour s'affiche de nouveau sur ton accueil, et les alertes wellness se déclenchent.",
          "Un seul score et 5 niveaux partout (Optimal, Bon, Modéré, Fatigué, Surmenage) ; un score absent s'affiche « — », plus jamais 0.",
          "Les libellés du calendrier des Retours correspondent enfin aux bonnes notes.",
          "Deux appareils ne s'effacent plus mutuellement la saisie du jour.",
        ],
      },
      {
        title: "Séances",
        points: [
          "Le RPE réapparaît dans la timeline, les cartes de cycle et la charge du mésocycle ; plus d'erreur au 2ᵉ RPE.",
          "Ton adaptation d'une séance n'est plus effacée quand l'athlète enregistre ses séries.",
          "Les déplacements de séance faits par l'athlète réapparaissent dans les Retours.",
          "Une charge prescrite en % RM est convertie en kg pour l'athlète (case vide s'il n'a pas de 1RM), au lieu d'afficher « 75 kg ».",
          "Les nouveaux records sont détectés quand l'athlète valide sa séance.",
        ],
      },
      {
        title: "Références et records",
        points: [
          "La FC max ou la FC repos saisie par l'athlète sert enfin à ses séances d'énergie.",
          "Changer une VMA ou une FC met tout à jour immédiatement, sans recharger.",
          "Une seule formule de 1RM, arrondie à 0,5 kg ; le 1RM est retrouvé même quand l'exercice porte un autre nom que le record.",
          "L'accueil « Records & tests » n'affiche plus les zones FC comme des records.",
        ],
      },
      {
        title: "Nutrition",
        points: [
          "La nutrition s'affiche dans les Retours, avec un respect de la stratégie calculé correctement.",
          "La stratégie que tu enregistres apparaît tout de suite.",
          "Une saisie de l'athlète après minuit n'est plus rangée la veille.",
        ],
      },
    ],
  },
  {
    id: "2026-11-07-cycles-seances-gardees",
    date: "2026-11-07",
    kind: "fix",
    title: "Modifier un cycle ne supprime plus les séances faites par ton athlète",
    summary:
      "Raccourcir, déplacer ou supprimer un cycle pouvait effacer des séances déjà réalisées, avec leurs charges. Elles sont maintenant toujours gardées.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Planning : raccourcir, déplacer ou supprimer un cycle ne retire que les séances encore à faire. Une séance réalisée, commencée ou notée (RPE) reste dans l'historique de l'athlète.",
          "Ouvrir la fiche d'un athlète ne modifie plus jamais ses séances en arrière-plan : une séance qu'il a rouverte ne repasse plus en « réalisée » toute seule.",
        ],
      },
    ],
  },
  {
    id: "2026-11-07-sorties-montre-volume",
    date: "2026-11-07",
    kind: "feature",
    title: "Les sorties de la montre comptent dans le volume de course",
    summary:
      "Une sortie enregistrée par la montre de ton athlète (ou importée depuis un fichier) compte maintenant dans ses km de la semaine et se rattache à la séance prévue du jour.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Volume de course (profil sportif, retours) : les km de la montre sont inclus, avec la part qui vient de la montre.",
          "Retours : une séance prévue faite avec la montre affiche « Réalisée — 10,2 km montre ».",
          "Si ton athlète saisit aussi la sortie à la main, elle ne compte qu'une fois : c'est la mesure de la montre qui est retenue.",
          "Le statut de la séance ne change pas tout seul : ton athlète la valide toujours, avec son RPE.",
        ],
      },
      {
        title: "Montres connectées",
        points: [
          "Synchronisation COROS fiabilisée : plus de sortie oubliée quand elle est faite après la synchro de la nuit.",
          "Quand un athlète déconnecte sa montre, les sorties qu'elle avait envoyées sont supprimées. Celles importées à la main par fichier restent.",
        ],
      },
    ],
  },
  {
    id: "2026-11-07-fiabilite-securite",
    date: "2026-11-07",
    kind: "fix",
    title: "App plus rapide, saisies protégées, données mieux verrouillées",
    summary:
      "Changer de page ne recharge plus toute l'app, les saisies de séance de tes athlètes ne se perdent plus en cas de coupure réseau, et l'accès aux données est resserré.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Navigation : passer d'une page à l'autre ne recharge plus toutes les données. La sidebar et la barre d'onglets restent en place.",
          "Côté athlète : la séance en cours, la séance énergie et le wellness sont gardés sur le téléphone jusqu'à l'envoi. Fermer l'app ou perdre le réseau ne fait plus rien perdre.",
          "Un échec réseau à l'ouverture ne peut plus effacer l'historique wellness ou poids d'un athlète.",
          "Retours hebdo et mensuels : les tests de la période s'affichent de nouveau.",
          "Sécurité : les profils coach ne sont plus visibles sans être connecté, et un coach ne voit plus que les fichiers (tests, captures) de ses propres athlètes.",
          "Rejoindre un coach se fait toujours avec son code, mais la vérification passe maintenant par le serveur.",
          "Supprimer son compte efface aussi les fiches et photos de commentaires.",
        ],
      },
    ],
  },
  {
    id: "2026-11-02-videos-assistant",
    date: "2026-11-02",
    kind: "feature",
    title: "Assistant IA : vidéos de démo sur les exercices",
    summary:
      "Ton assistant peut poser la vidéo YouTube de démo d'un exercice : l'athlète l'ouvre avec le bouton vidéo pendant sa séance.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "L'assistant propose la vidéo d'un exercice de la banque ; elle s'applique et s'annule comme ses autres propositions.",
          "La banque est commune : la vidéo vaut pour tous les athlètes qui ont cet exercice. Réservé aux coachs certifiés, et une vidéo existante n'est remplacée que si tu le demandes.",
          "Les liens écrits dans une consigne d'exercice sont maintenant cliquables côté athlète (ouverture dans un nouvel onglet).",
        ],
      },
    ],
  },
  {
    id: "2026-11-02-double-coach",
    date: "2026-11-02",
    kind: "feature",
    title: "Double coach : coacher un athlète à deux",
    summary:
      "Un athlète peut avoir deux coachs. Les deux ont les mêmes droits : ils voient, créent et modifient tous ses entraînements.",
    sections: [
      {
        title: "Comment ça marche",
        points: [
          "Fiche athlète → onglet « Coachs & staff » : entre le code coach de ton collègue, il a accès tout de suite.",
          "L'athlète peut aussi ajouter son 2e coach : menu ≡ → « Ajouter un 2e coach », ou Profil → « Mes coachs ».",
          "Programmes, planning, séances énergie, fiches, tests, retours : ce que l'un modifie, l'autre le voit aussitôt. Alertes et retours de l'athlète arrivent chez les deux.",
          "Ta banque reste privée : seul ce qui est attribué à l'athlète commun est partagé.",
          "Tu restes le coach référent : toi seul retires le co-coach (il peut aussi partir de lui-même). Dans ta liste, un badge « 2 COACHS » ou « CO-COACH » signale ces athlètes.",
        ],
      },
    ],
  },
  {
    id: "2026-11-01-semaine-tests-calendrier",
    date: "2026-11-01",
    kind: "feature",
    title: "Tests HYROX : la semaine de tests se programme en un clic",
    summary:
      "Depuis l'onglet « Semaine de tests » d'un athlète, un bouton pose les séances 1 à 5 de la batterie dans son calendrier.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "« Programmer la semaine de tests » : tu choisis le lundi, les séances tombent sur lun · mar · jeu · ven · dim, et tu peux changer le jour de chaque séance avant de valider.",
          "L'aperçu liste chaque test à sa date ; un test déjà dans le calendrier ce jour-là n'est pas doublé.",
          "L'athlète voit ses tests à faire dans son calendrier et « Prévu le … » dans son onglet Tests ; un test saisi un autre jour reprend le test prévu au lieu d'en créer un deuxième.",
          "« Annuler la semaine » retire les tests pas encore faits, jamais un résultat saisi. La Semaine 1 (sleds 3 × 50 m) se programme à part, dans le bloc d'entraînement.",
        ],
      },
    ],
  },
  {
    id: "2026-11-01-accueil-athlete-corrections",
    date: "2026-11-01",
    kind: "fix",
    title: "Accueil athlète : quatre corrections avant la vidéo de présentation",
    summary:
      "Le lien « Retour du coach » menait à une page introuvable, les conseils de forme lisaient le wellness à l'envers, la carte « Hier » cochait une séance non faite, et deux suppressions se faisaient sans confirmation.",
    sections: [
      {
        title: "Ce qui ne marchait pas",
        points: [
          "Taper « Retour du coach » (accueil ou menu profil) envoyait l'athlète sur une page introuvable. La carte se déplie maintenant sur place pour lire la note en entier.",
          "Les conseils de « Tendance de forme » avaient été écrits pour une échelle de 1 à 10, alors que le wellness va de 1 à 5 (5 = le mieux). Résultat : « Bonne récupération » s'affichait quand l'athlète était épuisé, et les alertes fatigue, stress et courbatures n'apparaissaient jamais. Les seuils sont alignés sur le bilan du wellness : alerte à 2 ou moins.",
          "La carte « Hier » affichait la première séance prévue avec une coche verte, même quand rien n'avait été fait. Elle ne montre plus qu'une séance réellement clôturée.",
          "Supprimer un événement (« Mes événements ») ou une activité libre se faisait d'un seul tap, sans retour possible. Une confirmation s'affiche maintenant.",
        ],
      },
    ],
  },
  {
    id: "2026-11-01-series-par-muscle",
    date: "2026-11-01",
    kind: "feature",
    title: "Séries par muscle et par semaine : visibles pendant que tu programmes",
    summary:
      "Chaque exercice a maintenant des muscles principaux et secondaires, que tu vois et modifies directement dans ta séance. Sous tes séances, un tableau te donne le volume de chaque muscle semaine par semaine, et la vue Retours utilise le même calcul.",
    sections: [
      {
        title: "Les muscles d'un exercice",
        points: [
          "Dans la Banque, un exercice peut avoir 2 muscles principaux (facultatif pour le 2e) et autant de muscles secondaires que tu veux.",
          "Dans une séance, les muscles de l'exercice s'affichent sous ses paramètres. Ouvre l'exercice pour les changer : un clic = principal, un 2e clic = secondaire, un 3e = retiré.",
          "Ce que tu changes dans la séance ne vaut que pour cet exercice dans ce programme : la Banque n'est pas modifiée. « Revenir à la banque » remet les valeurs d'origine.",
        ],
      },
      {
        title: "Le volume par muscle",
        points: [
          "Un muscle principal compte 1 série, un muscle secondaire 0,5 : il faut 2 séries pour en faire 1.",
          "Sous tes séances (onglet Musculation), un tableau montre les séries de chaque muscle pour chaque semaine du cycle, avec le total de la semaine. Coche « Détail des sous-muscles » pour séparer dos, épaules, mollets et avant-bras.",
          "Le calcul suit la progression de tes séances : si tu passes de 3 à 5 séries d'une semaine à l'autre, le tableau le reflète. Il part des séances placées dans le calendrier.",
          "Dans Retours, la carte « Séries par muscle » reprend ce tableau avec, pour chaque case, les séries des séances terminées sur celles prévues. Elle remplace l'ancienne carte qui affichait des chiffres faux.",
        ],
      },
    ],
  },
  {
    id: "2026-11-02-assistant-ia-claude",
    date: "2026-11-02",
    kind: "feature",
    title: "Branche ton assistant IA sur les données de tes athlètes",
    summary:
      "Ton assistant Claude peut maintenant lire les données des athlètes qui l'acceptent, t'en faire des analyses et des synthèses, et te proposer des axes de travail ou des modifications. Il ne change jamais rien seul : c'est toi qui appliques.",
    sections: [
      {
        title: "Démarrer",
        points: [
          "Paramètres → Assistant IA (Claude) → Générer une clé. Elle ne s'affiche qu'une fois : copie-la et donne-la à ton assistant avec le mode d'emploi ci-dessous.",
          "Une clé se révoque en un clic au même endroit ; l'assistant perd l'accès immédiatement.",
        ],
      },
      {
        title: "Ce que tu verras",
        points: [
          "Tu discutes avec ton assistant : il lit les données (y compris compétitions, tests et événements du calendrier de l'athlète), te montre ses analyses et ses propositions dans la discussion, et n'inscrit rien sans ton accord.",
          "Dis-lui « dépose » : la proposition t'attend dans Agon, tu l'appliques d'un clic. Dis-lui « fais-le » : il l'inscrit lui-même directement.",
          "Un badge « Claude » en haut de la fiche d'un athlète quand une proposition t'attend. Chacune dit ce qu'elle change, en clair, avec le nom des séances et des exercices.",
          "Appliquer ou Écarter : rien ne change pour l'athlète tant que tu n'as pas appliqué. Si le programme a bougé depuis la proposition, tu es prévenu avant.",
          "Les axes de travail sont des textes : tu les retiens ou tu les écartes, et tu construis toi-même.",
        ],
      },
      {
        title: "Revenir en arrière",
        points: [
          "Tout ce que l'assistant inscrit s'annule : badge « Claude » → « Inscrit dans Agon » → Annuler. Tout revient comme avant.",
          "Tu peux aussi lui demander d'annuler. Ce que l'athlète a déjà réalisé (une séance faite) reste toujours en place.",
          "Si tu as retouché le programme depuis, Agon te prévient avant d'annuler : sinon tes retouches seraient effacées aussi.",
        ],
      },
      {
        title: "Construire une semaine ensemble",
        points: [
          "Tu bâtis la semaine d'un athlète en discussion avec ton assistant : thème de chaque jour, séances de muscu et d'énergie, existantes ou nouvelles. Quand elle te va, il la dépose et tu l'appliques d'un clic.",
          "L'aperçu montre la semaine jour par jour et le contenu des séances créées. Elle ajoute sans rien supprimer ; si un jour avait déjà un thème, l'ancien apparaît barré.",
          "La semaine passée, demande-lui le bilan : il compare ce qui était prévu à ce qui a été fait (séances, RPE, charges, durées, bien-être).",
        ],
      },
      {
        title: "Périodiser ensemble",
        points: [
          "Ton assistant planifie aussi la saison : macrocycles, mésocycles, cycles avec leurs semaines de décharge, compétitions et tests. Il part des compétitions, des tests et des événements de l'athlète, et te présente le plan avant de le déposer.",
          "Il peut répartir une séance hebdomadaire sur tout un cycle, déplacer un cycle, ou retirer du planning ce qui ne tient plus (séance, thème du jour).",
          "Tout un plan s'applique en un clic, et s'annule en un clic, suppressions comprises. Ce que l'athlète a réalisé ne part jamais : seul le prévu est retiré, et une séance retirée passe en « sautée ».",
        ],
      },
      {
        title: "Fiches et habitudes",
        points: [
          "Ton assistant donne à l'athlète une fiche de ta banque, avec ton mot, ou la rattache à une séance. Il peut aussi fabriquer une fiche (PDF) : elle arrive dans ta banque avec l'étiquette « claude », et aucun athlète ne la voit tant que tu ne l'as pas donnée.",
          "Il crée des habitudes pour l'athlète (et active le suivi des habitudes si besoin). Celles que l'athlète s'est données restent à lui : ton assistant n'en voit que l'assiduité, jamais le nom.",
          "Comme le reste, tout s'annule en un clic. Une habitude que l'athlète a déjà cochée reste en place.",
        ],
      },
      {
        title: "Qui est concerné",
        points: [
          "Seuls les athlètes qui ont accepté le traitement par l'IA sous le nouveau texte sont visibles par ton assistant. Tes athlètes reverront l'écran de consentement à leur prochaine connexion : c'est normal, le texte nomme désormais ton assistant.",
          "Ton assistant ne reçoit ni le nom de famille, ni ce que l'athlète écrit librement sur ses séances (ressenti, commentaires), ni les données Garmin. Il voit le titre des événements que l'athlète ajoute à son calendrier : le texte de consentement le lui dit.",
        ],
      },
    ],
    resources: [
      {
        label: "Mode d'emploi pour ton assistant IA",
        description: "À donner à Claude Code sur ton ordinateur, avec ta clé. Claude dans le navigateur (claude.ai) ne peut pas appeler l'API.",
        text: COACH_API_PROMPT,
        filename: COACH_API_PROMPT_FILENAME,
      },
    ],
  },
  {
    id: "2026-10-31-athletes-masques-et-pre-creation",
    date: "2026-10-31",
    kind: "feature",
    title: "Masque tes athlètes en pause et prépare un nouvel athlète avant sa première connexion",
    summary:
      "Deux nouveautés dans la page Athlètes : tu peux masquer les athlètes que tu ne suis qu'en pré-saison, et créer un athlète toi-même pour le programmer avant même qu'il ne se connecte.",
    sections: [
      {
        title: "Masquer un athlète",
        points: [
          "Dans Athlètes, le bouton œil barré à droite de chaque ligne masque l'athlète. Il disparaît de ta liste, du sélecteur d'athlète, de l'accueil et des alertes.",
          "Les athlètes masqués restent dans la section repliée « Masqués » en bas de la page, d'où tu peux les rouvrir ou les réafficher d'un clic.",
          "Ton athlète ne voit aucun changement de son côté : le masquage est un simple confort pour toi.",
        ],
      },
      {
        title: "Créer un athlète avant sa première connexion",
        points: [
          "Le bouton + en haut de la page Athlètes demande juste un prénom et un nom, puis crée sa page comme celle des autres : tu peux construire son programme tout de suite.",
          "Tant qu'il ne s'est pas connecté, une petite icône bleue en forme de deux maillons apparaît à côté de son nom (dans sa page et dans la liste). Un clic copie le lien à lui envoyer.",
          "Avec ce lien, il retrouve son prénom, son nom et ton code coach déjà remplis : il n'a plus qu'à choisir son email et son mot de passe, et tout ce que tu as préparé est là.",
          "Le lien ne marche qu'une seule fois. Si tu supprimes un athlète encore en attente, son lien est supprimé avec lui.",
        ],
      },
    ],
  },
  {
    id: "2026-10-31-staff-v1",
    date: "2026-10-31",
    kind: "feature",
    title: "Le staff de tes athlètes : kiné, ostéo, nutritionniste… dans l'app",
    summary:
      "Tu peux maintenant ouvrir l'accès d'un athlète aux professionnels qui le suivent : kiné, ostéo, coach adjoint, nutritionniste, préparateur mental, médecin. Tu choisis ce que chacun voit et ce qu'il peut modifier ; tu restes le coach principal.",
    sections: [
      {
        title: "Ajouter un professionnel",
        points: [
          "Fiche athlète → onglet Staff → « Ajouter un professionnel » : choisis le métier, les droits se pré-cochent (un kiné voit le médical et les séances, un nutritionniste la nutrition…), puis ajuste-les.",
          "Tu obtiens un lien d'invitation à envoyer par SMS ou email. Le pro crée son compte gratuit (ou se connecte) et l'accès s'ouvre aussitôt. Le lien sert une fois et expire après 14 jours.",
          "Case « Peut modifier mes contenus » : sinon le pro ne modifie que ce qu'il a lui-même créé.",
          "« Appliquer à tous » recopie les droits d'un pro sur tous les athlètes qu'il suit chez toi.",
        ],
      },
      {
        title: "Ce que fait le professionnel",
        points: [
          "Il a son propre espace : la liste de ses athlètes avec leur coach, et pour chacun seulement les onglets que tu as ouverts.",
          "Il peut écrire dans le médical (blessures, suivi), déposer des fiches et commenter. Ses fiches arrivent dans ta banque, à son nom.",
          "Le reste (programme, planification, séances réalisées, tests) est en lecture seule pour l'instant.",
          "Tu peux couper son accès à tout moment ; lui aussi peut se retirer.",
        ],
      },
      {
        title: "Le planning de l'athlète, vu par le pro",
        points: [
          "Onglet Programme : la semaine de l'athlète en grand, chaque séance écrite en entier (blocs, exercices, séries × reps, charge, RIR, consignes). Vue Mois pour prendre du recul. Sur ordinateur, 7 colonnes ; sur téléphone, un jour sous l'autre.",
          "Un pro qui a les fiches en écriture pose une fiche sur un ou plusieurs jours, avec une consigne (« 2 séries avant la séance »). L'athlète la voit ces jours-là dans son programme, toi dans ton planning.",
          "Une fiche peut être faite de photos prises au téléphone : elles sont compressées, et plusieurs photos deviennent un seul PDF, une page par photo.",
        ],
      },
      {
        title: "Côté athlète",
        points: [
          "Dans son profil, « Mon staff » liste chaque professionnel avec son métier et ce qu'il voit. Il est prévenu des ajouts et peut retirer un accès.",
          "Il peut aussi inviter lui-même son kiné ou son ostéo : les droits habituels du métier s'appliquent, tu les ajustes ensuite.",
          "Rien n'est partagé sans son accord : à sa prochaine ouverture, l'app lui pose la question une fois (accepter ou refuser). Tant qu'il n'a pas accepté, ses pros ne voient aucune de ses données. Il peut changer d'avis dans son profil.",
        ],
      },
      {
        title: "Tu es toi-même kiné ou préparateur pour un autre coach ?",
        points: [
          "Accepte son invitation avec ton compte actuel : un bouton « Staff » apparaît en haut de ton espace coach pour passer de l'un à l'autre.",
        ],
      },
    ],
  },
  {
    id: "2026-11-01-garmin-hors-ia",
    date: "2026-11-01",
    kind: "feature",
    title: "Les données des montres Garmin ne passeront jamais par l'IA",
    summary:
      "En préparation du dépôt du dossier Garmin, les données venant d'une montre Garmin sont désormais écartées de tout traitement par intelligence artificielle. Rien ne nous y obligeait : c'est une garantie que nous nous donnons pour pouvoir l'annoncer à Garmin de façon vérifiable.",
    sections: [
      {
        title: "Ce que ça change concrètement",
        points: [
          "Le générateur de programme, la barre de chat et les analyses automatiques continuent de fonctionner exactement comme avant.",
          "Ils s'appuient sur ce qui est saisi dans Agon et sur les fichiers que l'athlète importe lui-même — plus sur ce qu'une montre Garmin remonte.",
          "Tu continues de voir toutes les données Garmin dans l'app : l'exclusion porte sur l'IA, pas sur l'affichage.",
        ],
      },
      {
        title: "Pourquoi se restreindre sans y être obligé",
        points: [
          "Le formulaire Garmin demande la liste des tiers qui traitent les données de la montre, l'IA comprise. C'est le champ qui fait refuser les dossiers.",
          "Promettre un usage raisonnable ne vaut rien si rien ne l'empêche. Ici c'est la base de données elle-même qui bloque : une donnée Garmin ne peut pas être marquée comme utilisable par l'IA, même par erreur de programmation.",
          "Un athlète qui a accepté l'IA ne lève pas cette règle non plus. C'est une décision que nous prenons vis-à-vis de Garmin, pas la sienne à porter.",
        ],
      },
    ],
  },
  {
    id: "2026-10-31-refus-ia-respecte-generateur",
    date: "2026-10-31",
    kind: "fix",
    title: "Le refus de l'IA par un athlète bloque vraiment le générateur",
    summary:
      "Un athlète qui avait refusé le traitement de ses données par l'IA pouvait quand même voir un programme généré pour lui. Sa décision est maintenant vérifiée au moment de la génération, et plus seulement affichée dans son profil.",
    sections: [
      {
        title: "Ce qui ne marchait pas",
        points: [
          "Le générateur IA et l'édition par conversation ne regardaient pas si l'athlète concerné avait accepté le traitement par IA. La case décochée dans son profil n'empêchait rien.",
          "Corrigé : chaque demande indique désormais de quel athlète il s'agit, et elle est refusée s'il n'a pas donné son accord.",
        ],
      },
      {
        title: "Ce que tu verras",
        points: [
          "Si l'athlète a refusé, un message te le dit en clair et t'indique où il peut l'activer : son profil, section Confidentialité, sur l'accord qui mentionne l'API Google Gemini. Tu n'as pas à deviner la cause.",
          "Un accord donné puis retiré reprend effet immédiatement sur le générateur — aucune génération ne part entre-temps.",
          "Lance le générateur depuis la fiche de l'athlète concerné : sans athlète sélectionné, la demande est refusée plutôt que traitée au hasard.",
        ],
      },
    ],
  },
  {
    id: "2026-10-30-vue-sorties-enregistrees",
    date: "2026-10-30",
    kind: "feature",
    title: "Les sorties de montre s'affichent, avec la provenance de chaque chiffre",
    summary:
      "Les sorties remontées par une montre ou importées depuis un fichier étaient enregistrées mais invisibles. Elles apparaissent maintenant dans l'onglet Historique de chaque athlète, et dans son profil côté athlète : durée, distance, allure, dénivelé, fréquence cardiaque, calories.",
    sections: [
      {
        title: "Ce que ça change pour toi",
        points: [
          "Onglet Historique d'un athlète : la liste de ses sorties réelles arrive au-dessus de ses séances programmées. Tu vois ce qu'il a fait, pas seulement ce qui était prévu.",
          "Un récapitulatif des quatre dernières semaines par sport — nombre de sorties, temps total, distance totale. Trois chiffres, pas un graphique de plus.",
          "Les sorties réelles et les séances programmées restent deux blocs séparés. Un écart entre les deux n'est pas une erreur : la montre enregistre ce qui a été fait, le programme dit ce qui était demandé.",
        ],
      },
      {
        title: "D'où viennent les chiffres",
        points: [
          "Chaque sortie s'ouvre d'un clic sur l'origine de ses mesures : lue dans le fichier, ou reconstituée — et comment.",
          "Un GPX n'a ni durée de mouvement ni dénivelé mesuré : la ligne dépliée le dit, au lieu de laisser croire qu'Agon se trompe face à l'application du fabricant.",
          "Les sauts de GPS écartés du calcul de distance sont indiqués : c'est souvent ce qui explique quelques centaines de mètres d'écart.",
          "Une mesure absente affiche un tiret, jamais un zéro. Une allure à 0:00 aurait le même poids visuel qu'une vraie mesure, alors qu'elle ne mesure rien.",
        ],
      },
      {
        title: "À savoir",
        points: [
          "Tu peux voir une liste plus courte que ton athlète, sans message d'erreur : une source dont il a retiré le consentement disparaît immédiatement de ton côté. C'est voulu.",
          "Les sports inconnus d'Agon s'affichent quand même, avec le nom que la montre a transmis — rien n'est rangé dans « Autre ».",
        ],
      },
    ],
  },
  {
    id: "2026-10-29-import-fichiers-activite",
    date: "2026-10-29",
    kind: "feature",
    title: "Tes athlètes peuvent importer leur historique de montre",
    summary:
      "Un athlète dépose l'archive de son export Strava ou Garmin — ou simplement des fichiers .fit, .tcx et .gpx — et ses sorties entrent dans Agon : durée, distance, dénivelé, fréquence cardiaque, allure. C'est le seul moyen de récupérer un historique ancien : les montres connectées ne donnent que les dernières semaines.",
    sections: [
      {
        title: "Ce que ça change pour toi",
        points: [
          "Un nouvel athlète arrive avec son passé : plusieurs années de sorties peuvent entrer en une fois, au lieu de repartir d'une page blanche.",
          "Une montre non reliée n'est plus un trou dans le suivi — Polar, Suunto, Apple Watch, Decathlon : tout ce qui sait exporter un fichier d'activité est lisible.",
          "Les chiffres viennent du fichier de la montre, pas d'une saisie à la main : même source, même traitement et mêmes règles que pour la synchronisation COROS.",
        ],
      },
      {
        title: "Ce que l'athlète voit",
        points: [
          "Dans son profil, section « Montres & services connectés » : une zone où glisser son archive ou ses fichiers.",
          "L'avancement fichier par fichier — une archive de plusieurs centaines de sorties prend un moment, et l'écran le dit au lieu de paraître figé.",
          "Un compte rendu complet : les sorties ajoutées, celles déjà connues, et le détail des fichiers qui n'ont pas pu être lus, avec la raison. Pas de « tout va bien » quand il manque quelque chose.",
          "Une sortie déjà remontée par sa montre n'est pas dupliquée, même si le fichier déposé est d'un autre format — c'est l'heure de départ et le sport qui font le rapprochement, pas le nom du fichier.",
        ],
      },
      {
        title: "Les limites, dites franchement",
        points: [
          "Un GPX ne contient ni durée de mouvement ni dénivelé mesuré : la durée inclut alors les pauses et le dénivelé est reconstitué à partir des altitudes. L'écart avec l'application d'origine est normal, et chaque chiffre indique d'où il vient.",
          "Un fichier qui n'a jamais été enregistré pendant une sortie — un parcours préparé à l'avance, sans horodatage — est refusé : le compter comme une séance fausserait la charge d'entraînement.",
          "Les fichiers sont lus sur l'appareil de l'athlète et ne sont pas conservés : seules les valeurs des sorties sont enregistrées.",
        ],
      },
    ],
  },
  {
    id: "2026-10-28-recuperation-automatique-coros",
    date: "2026-10-28",
    kind: "feature",
    title: "Les séances COROS remontent automatiquement",
    summary: "Chaque nuit, Agon récupère les séances des athlètes qui ont relié leur montre COROS : durée, distance, dénivelé, fréquence cardiaque, allure, calories. L'athlète peut aussi déclencher la récupération à la main.",
    sections: [
      {
        title: "Ce que ça change pour toi",
        points: [
          "Les sorties de tes athlètes apparaissent sans qu'ils aient à saisir quoi que ce soit, le lendemain matin au plus tard.",
          "Les chiffres sont lus dans le fichier d'activité de la montre, pas dans un résumé en texte : une durée est une durée, pas une phrase interprétée.",
          "La durée retenue exclut les pauses. Sur du fractionné, c'est ce qui donne une allure juste plutôt qu'une moyenne diluée par les temps d'arrêt.",
          "Le jour d'une séance est son jour local : une sortie à 23 h le lundi reste au lundi, et s'aligne donc sur la séance que tu avais programmée.",
        ],
      },
      {
        title: "Ce que l'athlète voit",
        points: [
          "Dans son profil : la date de dernière synchronisation, et jusqu'où son historique a été récupéré.",
          "Un bouton « Synchroniser maintenant » s'il ne veut pas attendre la nuit.",
          "Un compte rendu honnête après chaque synchronisation : les séances importées, celles déjà connues, et les fichiers qui n'ont pas pu être lus. Pas de « tout va bien » quand il manque quelque chose.",
          "Si COROS cesse d'accepter l'autorisation, il voit « Reconnexion nécessaire » et un bouton pour la rétablir — au lieu d'une synchronisation qui s'arrête en silence.",
        ],
      },
      {
        title: "Les limites, dites franchement",
        points: [
          "COROS n'autorise que 50 fichiers par athlète et par 24 h. Un athlète qui relie sa montre avec un an d'historique le verra se remplir sur plusieurs jours, par tranches, en remontant le temps.",
          "Le sommeil, la VFC et la fréquence cardiaque de repos sont conservés tels que COROS les formule, sans en extraire de chiffre : deviner un nombre dans une phrase donnerait une valeur d'apparence fiable, impossible à distinguer d'une vraie mesure.",
          "Les données COROS ne sont toujours pas transmises à l'IA : leurs conditions d'utilisation doivent encore être relues sur ce point.",
          "Si un athlète retire son accord, la récupération s'arrête dès la nuit suivante — l'accord est revérifié à chaque passage, pas seulement au moment où il relie sa montre.",
        ],
      },
    ],
  },
  {
    id: "2026-10-28-connexion-montre-coros",
    date: "2026-10-28",
    kind: "feature",
    title: "Connexion d'une montre COROS",
    summary: "Tes athlètes peuvent relier leur compte COROS depuis leur profil. La connexion, l'accord et la déconnexion sont en place ; la récupération automatique des séances suit.",
    sections: [
      {
        title: "Ce que l'athlète voit",
        points: [
          "Un panneau « Montres & services connectés » dans son profil, avec un bouton pour relier son compte COROS.",
          "Il choisit la région de son compte COROS (Europe par défaut). Se tromper n'a aucune conséquence : l'autorisation échoue et il recommence.",
          "Il donne son accord au moment de la connexion, avec le texte exact de ce qu'il autorise — pas une case cochée des semaines plus tôt pour une montre qu'il n'avait pas encore reliée.",
          "Il peut se déconnecter au même endroit, en un clic. L'accès est révoqué chez COROS, et ses séances déjà importées restent dans son historique.",
        ],
      },
      {
        title: "Ce qui reste à venir",
        points: [
          "La récupération automatique des séances arrive ensuite : elle lira les fichiers d'activité de la montre, pas les résumés en texte de COROS, pour que les chiffres ne dépendent pas d'une phrase qui peut changer de formulation.",
          "COROS limite les téléchargements à 50 fichiers par athlète et par jour. Un historique d'un an se remplira donc sur plusieurs jours, progressivement.",
          "Les données COROS ne sont pas transmises à l'IA pour l'instant : leurs conditions d'utilisation doivent encore être relues sur ce point précis.",
          "Garmin suit la même mécanique, dès que leur programme développeur valide notre dossier.",
        ],
      },
    ],
  },
  {
    id: "2026-10-28-garde-fou-ia-et-retrait-consentement",
    date: "2026-10-28",
    kind: "fix",
    title: "Un retrait d'accord pouvait rester sans effet",
    summary: "Correction d'un défaut du registre des consentements : dans certains cas, retirer un accord ne changeait rien. Et l'IA ne reçoit plus que des champs décidés par le serveur.",
    sections: [
      {
        title: "Ce qui ne marchait pas",
        points: [
          "Le registre retenait la décision la plus récente d'après son horodatage. Deux décisions enregistrées dans la même opération portaient la même heure à la microseconde près, et la plus récente devenait indéterminable.",
          "Conséquence : un accord retiré juste après avoir été donné pouvait rester considéré comme accordé. Le sens de l'erreur était le plus gênant possible, puisque c'est le refus qui pouvait être ignoré.",
          "Corrigé : le registre est désormais ordonné par ordre d'arrivée et non par l'heure. Un retrait prend effet, toujours.",
        ],
      },
      {
        title: "L'IA ne reçoit plus que ce que le serveur a validé",
        points: [
          "Les phrases de synthèse de « Mon profil » envoyaient à l'IA ce que le navigateur lui transmettait, sans contrôle. Désormais le serveur ne laisse passer qu'une liste fixe de chiffres connus.",
          "Une valeur impossible (un poids de 900 kg, une fatigue de 42 sur 5) est écartée au lieu d'être transmise : une donnée fausse envoyée à l'IA ressort en conseil faux.",
          "Une valeur manquante reste manquante et ne devient pas zéro — plus de « ton sommeil est tombé à 0 h » sur une donnée simplement absente.",
        ],
      },
      {
        title: "Pour la suite des montres",
        points: [
          "Les données de montre ne pourront atteindre l'IA que par une porte unique, qui vérifie à la fois les conditions du fabricant et ton accord. Sans accord, rien ne part — et en cas de doute technique, rien ne part non plus.",
          "Les réponses brutes des fabricants ne sont jamais transmises à l'IA : seuls des champs identifiés un par un le sont, pour ne pas envoyer des données qu'on n'a pas demandées.",
        ],
      },
    ],
  },
  {
    id: "2026-10-28-socle-montres-connectees",
    date: "2026-10-28",
    kind: "feature",
    title: "Le socle technique des montres connectées est posé",
    summary: "Rien de visible encore : c'est la plomberie qui recevra les séances Garmin et COROS. Elle est construite pour que les promesses faites à l'athlète soient tenues par la base de données elle-même, pas par la vigilance du code.",
    sections: [
      {
        title: "Ce que ça prépare",
        points: [
          "Les tables qui accueilleront les activités (durée, distance, fréquence cardiaque, allure, dénivelé) et les données quotidiennes (sommeil, VFC, fréquence cardiaque de repos, pas).",
          "Tu verras l'état de la montre de chaque athlète : connectée, à reconnecter, ou déconnectée. Sans ça, un athlète dont l'autorisation a expiré ressemble à un athlète qui a décroché.",
          "L'historique est prévu dès le départ : à la connexion d'une montre COROS, on peut remonter les semaines passées, pas seulement enregistrer les suivantes.",
        ],
      },
      {
        title: "Ce qui est garanti par construction",
        points: [
          "Un athlète qui retire son accord disparaît du tableau de bord immédiatement, sans aucune manipulation de notre part — la base revérifie son accord à chaque consultation.",
          "Une montre ne peut pas être connectée sans accord : la base refuse l'opération, même si un bout de code oubliait de vérifier.",
          "Retirer son accord coupe la synchronisation tout de suite, même si le fabricant de la montre est injoignable à cet instant.",
          "Les autorisations d'accès aux montres sont stockées chiffrées dans un coffre séparé, illisible depuis l'application.",
        ],
      },
      {
        title: "Et l'IA",
        points: [
          "Chaque donnée importée sait si les conditions de son fabricant permettent de l'envoyer à une IA. Celles de COROS sont marquées « non » en attendant une relecture de leurs conditions.",
          "Une donnée venant d'une source dont les règles ne sont pas encore tranchées est traitée comme interdite, jamais comme autorisée par défaut.",
        ],
      },
      {
        title: "Ce qu'il reste avant la vraie connexion",
        points: [
          "COROS : l'autorisation se code sans dossier à déposer, c'est le prochain chantier.",
          "Garmin : le dossier est prêt, il attend la publication de nos mentions légales complètes.",
          "Strava : abandonné côté API — leurs conditions interdisent de montrer les données d'un athlète à son coach. L'import de fichiers prendra le relais.",
        ],
      },
    ],
  },
  {
    id: "2026-10-27-conformite-donnees-sante",
    date: "2026-10-27",
    kind: "feature",
    title: "Agon se met en règle pour brancher les montres Garmin et COROS",
    summary: "Politique de confidentialité, CGU, consentement explicite au traitement des données de santé : les fondations exigées par Garmin et COROS avant d'accepter notre demande d'accès à leurs API.",
    sections: [
      {
        title: "Pourquoi maintenant",
        points: [
          "Garmin et COROS n'ouvrent leur API qu'aux applications qui publient une politique de confidentialité et recueillent un consentement explicite : sans ça, la demande est refusée d'office.",
          "Les données d'entraînement et de wellness sont des données de santé au sens du RGPD : leur traitement exige un consentement explicite, distinct et révocable. C'est ce qui est mis en place.",
        ],
      },
      {
        title: "Ce que tu verras",
        points: [
          "Trois pages publiques accessibles sans compte : Politique de confidentialité, CGU, Mentions légales.",
          "À l'inscription, une case à cocher pour accepter les CGU et la politique de confidentialité — obligatoire pour créer le compte.",
          "À la première connexion après cette mise à jour, un écran demande ton consentement au traitement des données de santé et, séparément, aux suggestions par IA. Tu peux refuser l'IA et continuer à utiliser Agon normalement.",
          "Si nos conditions évoluent, l'écran revient pour recueillir un consentement à jour : un accord donné sur une ancienne version ne vaut pas pour la nouvelle.",
        ],
      },
      {
        title: "Un panneau « Confidentialité & données »",
        points: [
          "Dans tes paramètres (et dans le profil de l'athlète) : un endroit unique pour gérer tes accords, récupérer tes données et supprimer ton compte.",
          "« Télécharger toutes mes données » produit un fichier JSON contenant tout ce qu'Agon détient à ton sujet, réutilisable ailleurs.",
          "Un accord facultatif se retire d'un seul clic, aussi simplement qu'il a été donné — c'est ce qu'exige le RGPD.",
          "La suppression de compte demande de taper SUPPRIMER : elle efface les données, les fichiers déposés et révoque les accès aux montres connectées.",
        ],
      },
      {
        title: "Ce qui change sous le capot",
        points: [
          "La suppression de compte efface réellement toutes les données associées, y compris les fichiers déposés. Auparavant, le compte était désactivé mais les données restaient en base.",
          "Un coach qui part ne détruit plus les programmes de ses athlètes : les plans sont conservés, seule l'attribution au coach est retirée.",
          "Les fonctions d'IA refusent désormais les appels non authentifiés : notre quota Gemini n'est plus consommable depuis l'extérieur.",
        ],
      },
    ],
  },
  {
    id: "2026-10-26-fiabilite-profil-athlete",
    date: "2026-10-26",
    kind: "fix",
    title: "Le profil de l'athlète ne recharge plus le nom de son coach en boucle",
    summary: "Dans « Mon profil » côté athlète, le bloc « Mon coach » relançait une requête à chaque rafraîchissement de l'écran. Corrigé : le nom est lu une seule fois.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Le bloc « Mon coach » du profil athlète ne déclenche plus de requête répétée : l'app est plus légère sur les connexions mobiles lentes.",
          "Rien à faire de ton côté, et rien ne change à l'écran : seul le comportement interne est corrigé.",
        ],
      },
    ],
  },
  {
    id: "2026-10-26-theme-du-jour-raccourcis",
    date: "2026-10-26",
    kind: "feature",
    title: "Thème du jour : tes thèmes récents en un clic, et ta propre couleur",
    summary: "Repose « Seuil » ou « Jambes lourdes » sans le retaper, choisis une couleur hors palette, et retrouve la couleur du jour dans la barre de semaine de l'athlète.",
    sections: [
      {
        title: "Ce qui change dans l'éditeur",
        points: [
          "« Tes thèmes récents » en haut du formulaire : tes derniers thèmes, tous athlètes confondus, sans doublon. Un clic reprend le libellé, les raccourcis et la couleur.",
          "Une 11e pastille ouvre le sélecteur de couleur du téléphone : tu n'es plus limité aux 10 couleurs proposées.",
          "Une couleur reprise d'un thème récent ne se fait plus écraser si tu cliques ensuite sur une intensité.",
        ],
      },
      {
        title: "Côté athlète",
        points: [
          "Dans sa barre « Cette semaine », chaque jour qui a un thème porte un liseré de ta couleur : il repère ses jours durs d'un coup d'œil.",
          "Le libellé complet reste à un tap, dans la fiche du jour.",
        ],
      },
    ],
  },
  {
    id: "2026-10-26-point-hebdo-reservation",
    date: "2026-10-26",
    kind: "feature",
    title: "Tes athlètes réservent leur point hebdo sans passer par toi",
    summary: "Colle ton lien Calendly une fois dans tes réglages : chaque athlète voit « Réserver mon point hebdo » dans son profil et choisit son créneau dans tes disponibilités.",
    sections: [
      {
        title: "À faire une seule fois",
        points: [
          "Paramètres → « Lien de réservation du point hebdo » : colle l'adresse de ta page Calendly, par exemple https://calendly.com/ton-compte/30min, puis Enregistre.",
          "Tant que le champ est vide, l'entrée reste invisible chez tes athlètes : rien ne s'affiche avant que tu sois prêt.",
          "Pour retirer la réservation, vide le champ et enregistre.",
        ],
      },
      {
        title: "Côté athlète",
        points: [
          "Son profil affiche « Réserver mon point hebdo » ; il choisit son créneau sans quitter l'app.",
          "Son nom et son e-mail sont déjà remplis : deux taps et c'est réservé.",
          "Dès la réservation, il reçoit l'invitation avec le lien Meet par mail — et toi aussi, via Calendly.",
        ],
      },
    ],
  },
  {
    id: "2026-10-26-theme-du-jour",
    date: "2026-10-26",
    kind: "feature",
    title: "Donne un thème à une journée, l'athlète le lit avant sa séance",
    summary: "« Jambes lourdes », « Seuil », « Repos complet » : une intention posée sur une date, visible dans ton calendrier et sur l'accueil de l'athlète.",
    sections: [
      {
        title: "Comment le poser",
        points: [
          "Dans le planning, clique un jour : « Thème du jour » est en tête du détail, avant les séances.",
          "Un libellé libre de 40 caractères max, et deux séries de raccourcis si tu veux aller vite : intensité (Hard, Moyen, Easy, Récup active, Repos) et dominante (Force, Puissance-vitesse, Volume, Aérobie, Seuil, Spécifique HYROX, Technique, Mixte).",
          "Dix couleurs au choix. Cliquer une intensité en propose une, mais ta couleur reste la tienne si tu l'as déjà choisie.",
          "Une note facultative pour ce que l'athlète doit garder en tête ce jour-là.",
        ],
      },
      {
        title: "Où il apparaît",
        points: [
          "Dans ton calendrier mensuel : une pastille colorée à côté du numéro du jour, sans rien chasser de la case.",
          "Chez l'athlète : un bandeau sur son accueil, dans la fiche d'une journée, et une pastille sur chaque jour de sa semaine.",
          "Les jours de repos aussi : « Repos complet » est une consigne, pas une absence de consigne.",
          "La couleur du texte s'adapte au fond choisi, pour que la pastille reste lisible même en jaune.",
        ],
      },
    ],
  },
  {
    id: "2026-10-26-blessures-detaillees",
    date: "2026-10-26",
    kind: "feature",
    title: "Blessures détaillées, déclarables par l'athlète comme par toi",
    summary: "Une gêne se déclare en dix secondes depuis le profil de l'athlète, et tu vois ce qui change la séance de demain : douleur, impact, mécanisme.",
    sections: [
      {
        title: "Ce que l'athlète peut faire",
        points: [
          "« Déclarer une gêne ou une blessure » dans son profil : un nom suffit, tout le reste est facultatif.",
          "Un encart lui explique qu'une petite gêne compte et que la déclarer ne veut pas dire tout changer au programme.",
          "Il peut préciser s'il le souhaite : douleur sur 10, impact sur l'entraînement, type, mécanisme, contexte, jours d'arrêt, avis médical, retour prévu.",
        ],
      },
      {
        title: "Ce que tu vois",
        points: [
          "Les mêmes champs dans les antécédents du profil athlète : tu peux déclarer et compléter toi aussi.",
          "La mention « Déclarée par l'athlète » ou « par le coach » sur chaque ligne, pour savoir d'où vient l'info.",
          "Le détail affiché dans Retours, sous le bloc Blessures, avec le statut en cours ou guéri.",
        ],
      },
      {
        title: "Un seul endroit, une seule vérité",
        points: [
          "Les badges « blessure active » (en-tête athlète, profil, Retours) lisent désormais les mêmes blessures déclarées que la fiche.",
          "Fini le badge qui dit une chose et la fiche une autre : seule une blessure au statut « en cours » l'allume.",
        ],
      },
    ],
  },
  {
    id: "2026-10-25-alertes-wellness",
    date: "2026-10-25",
    kind: "feature",
    title: "Alertes wellness comparées à l'habitude de l'athlète",
    summary: "L'accueil signale les athlètes qui s'écartent de leur propre habitude, au lieu d'un seuil identique pour tout le monde.",
    sections: [
      {
        title: "Ce que tu vois",
        points: [
          "Une carte « Alertes wellness » sur l'accueil, qui n'apparaît que s'il y a quelque chose à signaler.",
          "Un athlète par ligne, les rouges avant les orange, avec l'écart en clair : « Fraîcheur musculaire 2/5 (habitude 4,1) ».",
          "Un clic ouvre directement le détail wellness de l'athlète dans Retours.",
        ],
      },
      {
        title: "Comment c'est calculé",
        points: [
          "Chaque saisie est comparée à la moyenne et à la dispersion des 28 jours précédents de ce même athlète.",
          "Sous 7 saisies dans la fenêtre, rien n'est signalé : l'habitude n'est pas encore fiable.",
          "Orange dès qu'un item ou le score global décroche nettement ; rouge si l'écart est franc ou s'il se répète deux saisies de suite.",
          "Un athlète qui dort mal tous les jours n'est donc plus signalé en continu, et une baisse nette chez un athlète régulier ne passe plus inaperçue.",
        ],
      },
    ],
  },
  {
    id: "2026-10-25-equivalences-allure",
    date: "2026-10-25",
    kind: "feature",
    title: "Équivalences d'allure partout",
    summary: "Sous chaque allure, la même intensité est rappelée dans les autres unités : km/h, min/km, temps sur la répétition, temps au tour, % VMA.",
    sections: [
      {
        title: "Ce que tu vois",
        points: [
          "Sous une cible d'allure, une petite ligne grise : « 23 km/h · 2'37/km · 400 m en 1'03 · tour de piste 1'03 · 105 % VMA ».",
          "Le « % VMA » n'apparaît que si l'athlète a une VMA en performance de référence active.",
          "Présent côté coach (aperçu de séance, détail du déroulé) et côté athlète (déroulé, exécution pas à pas, validation d'étape).",
        ],
      },
      {
        title: "Saisie",
        points: [
          "Dans l'éditeur d'intervalle, le menu d'unité propose en plus « Temps au tour (400 m) » et, si l'étape est sur une distance, « Temps sur X m ».",
          "Tu saisis le temps que tu as en tête, l'app convertit : les équivalences s'affichent en direct sous les champs.",
          "À l'import, « chrono 1:37-1:40 » sur une étape de 400 m devient une vraie cible d'allure au lieu d'un texte libre.",
        ],
      },
    ],
  },
  {
    id: "2026-10-24-iso-secondes-runs-hyrox",
    date: "2026-10-24",
    kind: "fix",
    title: "Isométrie en secondes, runs HYROX en « /run »",
    summary: "Un exercice en iso s'affiche partout « 4 × 30 s » avec un badge Iso, et les runs HYROX sont exprimés par run (1 km).",
    sections: [
      {
        title: "Isométrie",
        points: [
          "Synthèse, détail du jour, aperçus et Retours affichent « 4 × 30 s » et un badge « Iso » au lieu de « 4 × 30 ».",
          "Côté athlète, la saisie d'une série iso se fait en secondes (« s ») et non plus en reps.",
          "Dans l'éditeur, le choix EC / ISO est aussi disponible quand les répétitions sont réglées série par série.",
        ],
      },
      {
        title: "HYROX",
        points: [
          "Chaque run fait 1 km : temps affichés « 4:32 /run », moyenne « moy. … /run » et axes des graphiques en « min/run ».",
        ],
      },
    ],
  },
  {
    id: "2026-10-24-planning-synchro-athlete",
    date: "2026-10-24",
    kind: "fix",
    title: "Le planning montre exactement ce que voit l'athlète",
    summary: "Fini les séances fantômes : quand l'athlète déplace ou démarre une séance un autre jour, ton planning suit, avec la mention « Choix de l'athlète ».",
    sections: [
      {
        title: "Planning coach",
        points: [
          "Une séance déplacée par l'athlète n'apparaît plus en double à son ancienne date.",
          "Elle porte le badge « Déplacé par l'athlète · prévu lun. 19 oct. » dans la case du jour et dans le détail.",
          "Dans le détail d'une séance, un encart « Choix de l'athlète » regroupe les exercices ajoutés, séries en plus, séries sautées et commentaires.",
          "« Changer de jour » sur une séance garde les séances que l'athlète a déjà déplacées et t'indique combien ont été conservées.",
        ],
      },
      {
        title: "Côté athlète",
        points: [
          "Faire aujourd'hui une séance prévue un autre jour de la semaine la déplace au lieu d'en créer une deuxième.",
          "Sur l'accueil, l'aperçu d'un jour liste les vrais exercices de la séance, et « Démarrer » ouvre directement l'écran de séance.",
        ],
      },
    ],
  },
  {
    id: "2026-10-20-competitions-defilement",
    date: "2026-10-20",
    kind: "feature",
    title: "Toutes les compétitions d'un coup d'œil + défilement libre",
    summary: "Liste complète des compétitions depuis l'accueil athlète, niveaux renommés « Importance A/B/C », et colonnes de la vue évolutive détachables.",
    sections: [
      {
        title: "Compétitions",
        points: [
          "Sur l'accueil athlète, « Toutes → » (ou un clic sur la prochaine compétition) ouvre la liste complète : à venir avec le compte à rebours, puis passées avec leur bilan.",
          "Les niveaux A, B, C s'affichent désormais « Importance A », « Importance B », « Importance C » partout dans l'app.",
        ],
      },
      {
        title: "Vue Prévu / Réalisé / Séance +1",
        points: [
          "Les trois colonnes défilent toujours ensemble par défaut.",
          "Clique sur l'icône 🔗 en haut d'une colonne pour la faire défiler seule ; reclique pour la relier à nouveau.",
        ],
      },
    ],
  },
  {
    id: "2026-10-20-retour-video",
    date: "2026-10-20",
    kind: "feature",
    title: "Demander un retour vidéo sur un exercice",
    summary: "Coche « Retour vidéo demandé » sur un exercice : l'athlète voit un bandeau dans sa séance et te confirme l'envoi.",
    sections: [
      {
        title: "Côté coach",
        points: [
          "Dans le réglage d'un exercice (Programmation ou Séance +1 dans Retours), coche « Retour vidéo demandé » et ajoute si besoin une consigne (ex. dernière série, vue de profil).",
          "La demande vaut à partir de la séance où tu la coches et pour les suivantes, jusqu'à ce que tu la décoches.",
          "Dans Retours, tu vois pour chaque séance si la vidéo a été envoyée ou non.",
        ],
      },
      {
        title: "Côté athlète",
        points: [
          "Un bandeau « Retour vidéo demandé » s'affiche en haut de la séance, avec la consigne sous l'exercice concerné.",
          "L'athlète t'envoie la vidéo comme d'habitude (WhatsApp, Instagram…) puis coche « Vidéo envoyée », même après avoir validé la séance.",
        ],
      },
    ],
  },
  {
    id: "2026-10-20-retours-evolutif",
    date: "2026-10-20",
    kind: "feature",
    title: "Adapter la séance suivante depuis Retours",
    summary: "Clique sur une séance dans Retours pour voir le prévu, le réalisé et préparer la séance d'après, sans aller dans Programmation.",
    sections: [
      {
        title: "Dans Retours",
        points: [
          "Clique sur une séance muscu (vue semaine) ou sur « Évolution » (vue mois, détail des séances) : tu vois Prévu, Réalisé et Séance +1 côte à côte.",
          "Ce que tu modifies dans « Séance +1 » s'applique à la prochaine fois que l'athlète fait cette séance, et aux suivantes tant que tu ne les changes pas.",
          "Si la séance suivante a déjà une adaptation ponctuelle faite depuis le Planning, un bandeau te le signale : tu peux la garder ou l'écraser.",
        ],
      },
      {
        title: "Progression séance par séance",
        points: [
          "Chaque séance est numérotée selon le nombre de fois où elle est planifiée (n°1, n°2, n°3…), même si le mode multi-semaines n'est pas activé.",
          "Une séance programmée deux fois dans la même semaine progresse donc à chaque fois, et la numérotation continue d'un cycle à l'autre.",
        ],
      },
      {
        title: "Dans Programmation",
        points: [
          "Le bouton « évolutif » est retiré : la vue est désormais dans Retours.",
          "Le bouton « Placer dans le planning » a maintenant son icône calendrier (il était invisible).",
        ],
      },
    ],
  },
  {
    id: "2026-10-18-deconnexion-appareil",
    date: "2026-10-18",
    kind: "fix",
    title: "Déconnexion limitée à l'appareil utilisé",
    summary: "Se déconnecter sur un appareil ne te déconnecte plus de tous les autres (téléphone, ordinateur…).",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Le bouton Déconnexion (coach et athlète) ne ferme que la session de l'appareil sur lequel tu cliques.",
          "Après un changement de mot de passe, toutes les sessions restent fermées par sécurité.",
        ],
      },
    ],
  },
  {
    id: "2026-10-18-accueil-assiduite-evenements",
    date: "2026-10-18",
    kind: "feature",
    title: "Accueil personnalisable, assiduité juste, événements visibles",
    summary: "Choisis ce que chaque athlète voit sur son accueil, l'assiduité compte enfin toutes les séances prescrites, et les événements de l'athlète s'affichent quand tu ouvres un jour du planning.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Profil athlète → Général → « Accueil de l'athlète » : coche les sections visibles sur sa page Aujourd'hui. Masquer ne supprime rien. Par défaut tout est affiché sauf l'Alimentation.",
          "Séance du jour, Message du coach et Jour de compétition restent toujours visibles.",
          "Assiduité (7 j / 30 j / 3 mois) = séances réalisées / séances prescrites, muscu ET énergie / spécifique. Les séances retirées ou déplacées ne comptent plus comme manquées, et la séance du jour ne compte qu'une fois faite.",
          "Planification → Mois : en cliquant sur un jour, les événements de l'athlète (déplacement, vacances, horaires…) apparaissent en haut du détail.",
        ],
      },
    ],
  },
  {
    id: "2026-10-18-profil-athlete-volume-course",
    date: "2026-10-18",
    kind: "feature",
    title: "Profil athlète refait + volume de course à pied",
    summary: "Antécédents médicaux détaillés avec photos et PDF, km de course calculés chaque semaine, et un tuto pour récupérer les données Strava de tes athlètes.",
    sections: [
      {
        title: "Antécédents médicaux",
        points: [
          "Chaque antécédent a sa fiche : type, zone, date, diagnostic du médecin, traitement, statut (guéri / en cours) et notes.",
          "Photos (radio, IRM, ordonnance) compressées automatiquement et comptes rendus PDF, 10 Mo max par fichier.",
          "Tu peux aussi les ajouter ou les corriger : Profil athlète → Général.",
        ],
      },
      {
        title: "Volume de course à pied",
        points: [
          "En fin de séance énergie ou spécifique, l'athlète indique l'activité faite et les km courus (pré-remplis avec la distance prévue).",
          "En fin de séance de muscu, un champ facultatif « J'ai couru pendant la séance » ; les activités libres « Course » comptent aussi.",
          "Km de la semaine, des 7 derniers jours et graphique des 8 dernières semaines : dans le profil de l'athlète, dans Profil athlète → Général, et une tuile « Course à pied » dans Retours.",
        ],
      },
      {
        title: "Profil côté athlète",
        points: [
          "Identité modifiable, poids avec les 3 dernières pesées et ton poids cible en repère.",
          "Vidéo + étapes pour télécharger ses données Strava et te transférer l'e-mail reçu (ton adresse est affichée avec un bouton copier).",
          "Les cartes Volume programme, Wellness, Poids 30 jours et Records ont été retirées du profil.",
        ],
      },
    ],
  },
  {
    id: "2026-10-18-competition-dans-le-planning",
    date: "2026-10-18",
    kind: "feature",
    title: "La compétition devient un jour du planning",
    summary: "Ajoute une compétition directement sur un jour : elle s'affiche comme un jour de compétition, chez toi comme chez l'athlète, et il y laisse son bilan.",
    sections: [
      {
        title: "Côté coach",
        points: [
          "Planification → Mois : clique sur un jour → « Ajouter une compétition ce jour » (date déjà remplie).",
          "Le jour de compétition ressort en rouge dans le calendrier, avec le nom de la compétition en tête du jour.",
          "En ouvrant le jour, tu vois la compétition en haut, les séances éventuelles dessous, et le bilan de l'athlète dès qu'il l'a rempli (lecture seule).",
        ],
      },
      {
        title: "Côté athlète",
        points: [
          "« Cette semaine » et Programme : le jour est marqué « Jour de compétition », avec la compétition en tête du jour.",
          "L'athlète peut aussi poser lui-même une compétition depuis Programme (bouton « Compétition » sur chaque jour).",
          "Le bilan se remplit dès le jour J. Tant qu'il n'est pas rempli, la compétition reste affichée « Compétition à commenter » sur Aujourd'hui.",
        ],
      },
    ],
  },
  {
    id: "2026-10-18-bilan-competition",
    date: "2026-10-18",
    kind: "fix",
    title: "Bilans de compétition : enregistrés et lisibles",
    summary: "Tes athlètes peuvent de nouveau enregistrer leur retour après une compétition, et tu le retrouves directement dans leur planification.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Côté athlète : le retour sur une compétition passée s'enregistre sans « Erreur lors de l'enregistrement ».",
          "Planification de l'athlète → Compétitions : le retour de l'athlète s'affiche sous chaque compétition passée (ou « Pas encore de retour »).",
          "Dans la timeline, cliquer sur une compétition affiche aussi le retour de l'athlète.",
        ],
      },
    ],
  },
  {
    id: "2026-10-15-coach-athlete-se-retirer",
    date: "2026-10-15",
    kind: "fix",
    title: "Coach-athlète : changer de coach librement",
    summary: "Tu te coaches toi-même ? Tu peux maintenant rejoindre un autre coach, ou te retirer de tes propres athlètes.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Mode athlète, Profil → « Mon coach » : nouveaux boutons « Rejoindre un autre coach » (avec son code) et « Ne plus me coacher ».",
          "Page Athlètes : une croix sur ta ligne « Mon programme personnel » te retire de tes athlètes ; « + M'ajouter comme athlète » te remet quand tu veux.",
          "Ton historique et ta programmation sont conservés : un nouveau coach les retrouve tels quels.",
          "Tu n'apparais plus en double dans ta liste d'athlètes.",
          "Dès que tu n'es plus ton propre athlète (autre coach ou aucun), ta programmation perso disparaît de ton espace coach : c'est ton coach qui la gère.",
        ],
      },
    ],
  },
  {
    id: "2026-10-14-suppression-seances",
    date: "2026-10-14",
    kind: "feature",
    title: "Supprimer une séance de tes banques",
    summary: "Musculation, énergétique ou spécifique : tu peux maintenant retirer n'importe quelle séance de tes banques, même déjà programmée.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "Icône corbeille sur chaque séance : Programmation de l'athlète (Énergie et Spécifique), fenêtres « Depuis la banque » et « Importer une séance », et menu ⋯ de la Bibliothèque.",
          "Une séance déjà programmée chez un athlète pouvait être impossible à supprimer (message d'erreur) : c'est corrigé.",
          "Rien n'est perdu côté athlète : une séance déjà programmée reste dans son calendrier, avec ses retours (RPE, ressentis). Elle disparaît seulement de tes banques.",
          "Une confirmation est toujours demandée avant de supprimer.",
        ],
      },
    ],
  },
  {
    id: "2026-10-14-import-mode-emploi",
    date: "2026-10-14",
    kind: "feature",
    title: "Mode d'emploi : importer une séance écrite",
    summary: "Tu écris tes séances dans tes notes, sur Word ou sur papier ? Une IA les met au bon format et Agon les crée pour toi, en 5 minutes.",
    sections: [
      {
        title: "Ce dont tu as besoin",
        points: [
          "Un compte gratuit sur Claude (claude.ai) ou ChatGPT (chatgpt.com), sur ordinateur ou téléphone.",
          "Ta séance, sous n'importe quelle forme : texte copié de tes notes, tableau Excel, ou simple photo d'une feuille.",
          "Le prompt Agon ci-dessous : c'est le « mode d'emploi » qui explique à l'IA comment écrire la séance pour l'app.",
        ],
      },
      {
        title: "Pas à pas (la première fois)",
        points: [
          "1. Clique sur « Copier » sous « Prompt Agon » en bas de cette carte.",
          "2. Ouvre Claude ou ChatGPT, démarre une nouvelle conversation et colle le prompt (Cmd+V sur Mac, Ctrl+V sur PC).",
          "3. Juste après, colle ta séance (ou ajoute la photo avec le trombone 📎), puis envoie.",
          "4. L'IA répond avec un bloc de texte qui commence par « SÉANCE … : ». Copie-le en entier (bouton « Copier » en haut du bloc).",
          "5. Dans Agon, va à l'endroit où créer la séance : Programmation de l'athlète (Muscu, Énergie ou Spécifique), Banque de séances, Banque énergétique ou catalogue Spécifique. Clique « Importer un texte ».",
          "6. Colle le texte à gauche. À droite, l'aperçu montre ce qui va être créé et le rapport liste ce qui manque (« À SAISIR »). Pour les exercices proposés au choix, vérifie celui de ta bibliothèque.",
          "7. Clique « Importer », vérifie la séance dans l'éditeur, complète les zones « À SAISIR » si besoin, puis enregistre.",
        ],
      },
      {
        title: "Pour aller plus vite ensuite",
        points: [
          "Sur Claude : crée un Projet « Agon » et colle le prompt dans les instructions du projet (ou ajoute le fichier .md téléchargé ci-dessous). Ensuite, dans ce projet, tu n'as plus qu'à coller tes séances, sans recopier le prompt.",
          "Sur ChatGPT : même principe avec un « GPT » personnalisé ou un Projet, en y collant le prompt.",
          "Tu peux envoyer plusieurs séances d'un coup : l'IA renvoie un bloc par séance, à importer une par une.",
          "Si l'IA ne connaît pas une valeur (allure, charge…), elle l'écrit entre guillemets : tu la complètes ensuite dans l'éditeur. Rien n'est jamais bloquant.",
        ],
      },
    ],
    resources: [
      {
        label: "Prompt Agon (format d'import des séances)",
        description: "À coller dans Claude ou ChatGPT avant ta séance, ou à ajouter une fois pour toutes dans un Projet.",
        text: IMPORT_PROMPT,
        filename: IMPORT_PROMPT_FILENAME,
      },
    ],
  },
  {
    id: "2026-10-14-import-specifique",
    date: "2026-10-14",
    kind: "feature",
    title: "Import des séances spécifiques (HYROX, CrossFit…)",
    summary: "Les séances spécifiques s'importent aussi par texte : blocs classiques et WOD, stations en distance.",
    sections: [
      {
        title: "Ce qui change",
        points: [
          "« Importer un texte » est disponible sur les séances spécifiques (éditeur, catalogue Spécifique, Programmation de l'athlète) : blocs CLASSIQUE (exercices, prescriptions, repos) et WOD (course, groupes, EMOM avec départ fixe).",
          "Dans un WOD, une étape exercice peut désormais se donner en distance ou en calories : « Sled Push 50 m », « Row 500 m », « SkiErg 20 cal ».",
          "Charges reconnues : 24 kg, deux kettlebells (2x24kg), % du 1RM, poids du corps.",
          "Le sport et la qualité physique écrits dans le texte sont reliés à ta liste (ou créés), et les exercices reliés à ta bibliothèque.",
          "Les longues consignes et prescriptions s'affichent en entier dans l'éditeur et l'aperçu.",
        ],
      },
    ],
  },
  {
    id: "2026-10-14-import-texte",
    date: "2026-10-14",
    kind: "feature",
    title: "Nouveau : importer une séance écrite",
    summary: "Colle une séance rédigée au format texte YOXX : elle est créée automatiquement, en musculation comme en énergétique.",
    sections: [
      {
        title: "Comment ça marche",
        points: [
          "Bouton « Importer un texte » dans la Programmation de l'athlète (Muscu et Énergie), la Banque de séances, la Bibliothèque et la Banque énergétique.",
          "Musculation : blocs, supersets, séries × reps, charges (kg, %1RM, PDC), RIR, tempo, méthodes et une ligne par semaine sont reconnus.",
          "Énergétique : intervalles, durées, cibles (zones, % FCmax, allure, % VMA, watts…), groupes répétés et consigne de séance.",
          "Rien n'est bloquant : un rapport liste ce qui reste à compléter (« À SAISIR ») avec un lien direct vers l'endroit concerné.",
          "Un exercice au nom identique est relié à ta bibliothèque ; un nom proche te propose un choix ; sinon il est créé.",
        ],
      },
      {
        title: "Pour tes athlètes",
        points: [
          "La consigne d'une séance énergétique s'affiche désormais dans leur programme.",
        ],
      },
    ],
  },
  {
    id: "2026-10-14-ameliorations",
    date: "2026-10-14",
    kind: "fix",
    title: "Séances plus claires et corrections",
    summary: "Supersets visibles partout, commentaires sur tous les exercices, annulation de validation fiable.",
    sections: [
      {
        title: "Pour tes athlètes",
        points: [
          "Les supersets apparaissent dans l'aperçu de la séance (Programme) : l'athlète voit avant de commencer quels exercices s'enchaînent sans repos.",
          "L'athlète peut commenter chaque exercice, y compris dans un superset et les exercices libres : tu reçois ses retours sur tous les blocs.",
          "Annuler la validation d'une séance (bouton « Rouvrir » en musculation, « Annuler » en énergie) remet la séance à faire partout : accueil, programme, calendrier.",
          "Le « J'aime » de la citation du jour fonctionne : le compteur est commun à tous les athlètes.",
          "Un œil permet d'afficher le mot de passe à la connexion et à l'inscription.",
          "L'icône Agon s'affiche quand l'app est ajoutée à l'écran d'accueil d'un iPhone (supprimer puis réajouter le raccourci).",
        ],
      },
      {
        title: "Pour toi",
        points: [
          "Cette carte « Nouveautés » : chaque mise à jour de l'app est résumée ici. Clique « J'ai vu » pour la ranger ; l'historique reste dans le menu Nouveautés.",
        ],
      },
    ],
  },
  {
    id: "2026-10-14-fiches",
    date: "2026-10-14",
    kind: "feature",
    title: "Nouveau : les Fiches",
    summary: "Une banque de PDF et d'images (mobilité, pacing, nutrition…) à rattacher aux séances et à partager avec tes athlètes.",
    sections: [
      {
        title: "Ta banque de fiches",
        points: [
          "Menu « Fiches » : importe tes PDF ou images par glisser-déposer, classe-les par catégorie et retrouve-les avec la recherche.",
          "Crée des variantes d'une même fiche (V1, V2, « Prog S5 »…) pour faire évoluer un document sans le dupliquer.",
          "Coche « Libre-service » pour qu'une fiche soit consultable par tous tes athlètes ; archive-la pour la retirer sans casser les séances où elle est rattachée.",
        ],
      },
      {
        title: "Dans la programmation",
        points: [
          "Bouton « + Fiche » sur une séance ou un bloc : l'athlète voit un lien 📄 au bon moment, pendant sa séance.",
          "« Varier selon la semaine » : une variante différente en S1-S2 puis en S3-S4, sans rien refaire chaque semaine.",
          "Les fiches suivent quand tu enregistres une séance dans la banque ou la duplique vers un autre athlète (les fiches personnelles ne sont pas copiées).",
        ],
      },
      {
        title: "Pour chaque athlète",
        points: [
          "Onglet « Fiches » de l'athlète : ce qu'il a reçu, ce qu'il a ouvert (vu / non vu) et ses commentaires.",
          "Importe une fiche personnelle (ex. pacing individualisé) visible uniquement par lui, ou attribue une fiche de la banque avec une note.",
          "L'athlète peut t'envoyer captures d'écran, photos ou PDF depuis Programme → Fiches → Mes ajouts (images compressées automatiquement).",
        ],
      },
    ],
  },
];
