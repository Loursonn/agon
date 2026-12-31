import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  accountKeys, getConsents, invalidateAccount, recordConsents,
  type ConsentPurpose, type ConsentState,
} from "@/api/account";
import { useAuth } from "@/hooks/useAuth";
import { AI_CONSENT_SINCE, AI_REFUSAL_SINCE, CORE_CONSENT_SINCE, LEGAL_VERSION } from "@/lib/legal";

/**
 * Lecture et écriture du consentement RGPD.
 *
 * Le journal `user_consents` est append-only : donner et retirer son
 * consentement sont deux INSERT, jamais un UPDATE. On lit donc l'état courant
 * via la vue `current_consents`, qui ne garde que la dernière décision par
 * finalité.
 */

export type { ConsentPurpose, ConsentState };

/**
 * Libellés affichés à l'utilisateur.
 *
 * `label` est archivé tel quel dans `user_consents.statement` au moment du
 * clic : si on reformule plus tard, on sait toujours à quoi l'utilisateur a dit
 * oui. `summary` est la phrase visible dans les réglages, au-dessus du
 * `detail` complet replié sous « Lire le détail » (audit C10, validé par Hugo
 * le 07/12/2026) ; l'écran d'accord initial montre toujours le détail entier.
 */
export const CONSENT_COPY: Record<
  ConsentPurpose,
  { label: string; detail: string; summary: string; required: boolean }
> = {
  health_data: {
    label:
      "J'accepte que mes données d'entraînement, de bien-être et de santé soient traitées par Agon et partagées avec le coach auquel je suis rattaché : séances et charges, bien-être du matin (sommeil, fatigue, douleur, maladie), bilans hebdomadaires, poids, composition corporelle, mensurations et photos du corps, blessures déclarées, suivi du cycle si mon coach l'active (règles, symptômes, contraception hormonale oui ou non, fuites urinaires), et les données de ma montre si je la connecte.",
    detail:
      "C'est la raison d'être du service : sans cet accord, l'application ne peut pas fonctionner. Ton coach et ton co-coach voient ces données, tes photos du corps comprises ; ton staff ne voit que ce que tu acceptes à part, et jamais ton suivi du cycle. Tu peux retirer cet accord ou supprimer ton compte à tout moment.",
    summary: "Indispensable au service. Retirable à tout moment, ou supprime ton compte.",
    required: true,
  },
  ai_programming: {
    label:
      "J'accepte que mes données d'entraînement soient traitées par l'intelligence artificielle Claude (Anthropic), utilisée par Agon et par l'assistant de mon coach, pour en produire des analyses, des synthèses et des visualisations, et proposer à mon coach des axes de travail et de développement.",
    detail:
      "Facultatif, et révocable à tout moment. Ton coach reste seul à décider de tes programmes : l'IA l'aide à t'analyser et à préparer son travail, et n'inscrit rien dans Agon sans son accord. L'assistant de ton coach voit aussi les titres des événements que tu ajoutes à ton calendrier (examens, voyages…) : n'y écris rien que tu ne veux pas partager. Il voit également ta douleur et ta maladie déclarées le matin, tes courbatures et douleurs par zone, la douleur notée pour une blessure et ton bilan de la semaine (tes notes, tes choix), jamais les phrases que tu y écris. Quand tu annules une séance, il voit aussi la raison que tu choisis : temps, fatigue, douleur, blessure, maladie, matériel, motivation, imprévu ou autre. Sur une séance d'énergie, il lit aussi la note que tu tapes sur un bloc (chrono, allure), telle que tu l'écris, y compris les notes déjà saisies : n'y mets rien que tu ne veux pas partager. Il lit enfin tes prochains rendez-vous avec ton coach (date, titre, état, lien de l'appel), jamais le mot que tu y laisses. Les données Garmin et COROS ne lui sont jamais transmises. Pour les analyses d'Agon, tes données ne servent pas à entraîner les modèles d'Anthropic. Pour l'assistant de ton coach, elles passent par son compte personnel : leur usage dépend des réglages de ce compte, qu'Agon ne contrôle pas. Si tu refuses, tu gardes tes statistiques et tes graphiques, sans analyse rédigée par l'IA. Réservé aux 18 ans et plus.",
    summary: "Facultatif, révocable à tout moment. L'IA aide ton coach à t'analyser ; il reste seul à décider de ton programme.",
    required: false,
  },
  garmin_sync: {
    label:
      "J'accepte qu'Agon récupère les données enregistrées par ma montre Garmin et les partage avec mon coach.",
    detail:
      "Facultatif, et révocable à tout moment. Activités, fréquence cardiaque, sommeil, pas, indicateurs de récupération.",
    summary: "Facultatif, et révocable à tout moment.",
    required: false,
  },
  coros_sync: {
    label:
      "J'accepte qu'Agon récupère les données enregistrées par ma montre COROS et les partage avec mon coach.",
    detail: "Facultatif, et révocable à tout moment.",
    summary: "Facultatif, et révocable à tout moment.",
    required: false,
  },
  staff_sharing: {
    label:
      "J'accepte que les professionnels ajoutés par mon coach ou par moi (kiné, ostéo, nutritionniste…) accèdent à mes données selon les droits définis par mon coach.",
    detail:
      "Facultatif, et révocable à tout moment. Chaque professionnel ne voit que les domaines que ton coach lui ouvre (programme, séances, bien-être, blessures, nutrition…), et tu retrouves la liste de tes pros et de leurs droits dans « Mon staff ». Tant que tu n'as pas accepté, ton staff ne voit aucune de tes données. Ce qu'un professionnel écrit dans ton suivi (blessures, fiches, commentaires) est visible de ton coach et de ton co-coach.",
    summary: "Facultatif, révocable. Chaque pro ne voit que ce que ton coach lui ouvre.",
    required: false,
  },
};

/** État courant des consentements de l'utilisateur connecté. */
export function useConsents() {
  const { user } = useAuth();

  return useQuery({
    queryKey: accountKeys.consents(user?.id ?? "none"),
    enabled: !!user,
    // Le consentement change rarement, mais une lecture périmée bloquerait
    // l'accès à l'app après acceptation : on garde un staleTime court.
    staleTime: 30 * 1000,
    queryFn: () => getConsents(user!.id),
  });
}

/**
 * Enregistre une décision de consentement.
 *
 * Toujours un INSERT, y compris pour un retrait : l'historique constitue la
 * preuve exigée par l'article 7.1 du RGPD.
 */
export function useSetConsent() {
  const { user } = useAuth();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (decisions: Array<{ purpose: ConsentPurpose; granted: boolean }>) => {
      if (!user) throw new Error("Non connecté");
      await recordConsents(user.id, decisions.map((d) => ({
        purpose: d.purpose,
        granted: d.granted,
        docVersion: LEGAL_VERSION,
        statement: CONSENT_COPY[d.purpose].label,
      })));
    },
    // Consentements et bandeau « accord staff » de Mon staff (staff_sharing_consented).
    onSuccess: () => {
      if (user) void invalidateAccount(qc, user.id);
    },
  });
}

/**
 * Vrai si le consentement socle est accordé sous une version qui le couvre
 * encore (`CORE_CONSENT_SINCE` ou plus récente).
 *
 * Une version trop ancienne vaut absence de consentement : si le traitement
 * couvert a changé, l'utilisateur n'y a pas consenti. Il est alors
 * re-sollicité par `ConsentGate`. Les versions sont des dates `AAAA-MM-JJ` :
 * l'ordre alphabétique est l'ordre chronologique.
 */
export function hasValidCoreConsent(consents: ConsentState[] | undefined): boolean {
  if (!consents) return false;
  const core = consents.find((c) => c.purpose === "health_data");
  return !!core && core.granted && core.docVersion >= CORE_CONSENT_SINCE;
}

/** Vrai si l'utilisateur a déjà répondu (oui ou non) pour cette finalité. */
export function hasDecided(consents: ConsentState[] | undefined, purpose: ConsentPurpose): boolean {
  return !!consents?.some((c) => c.purpose === purpose);
}

/**
 * Vrai si l'utilisateur a répondu (oui ou non) pour cette finalité sous une
 * version du texte au moins égale à `since`. Une réponse plus ancienne portait
 * sur un autre texte : elle vaut absence de réponse.
 */
export function hasDecidedSince(
  consents: ConsentState[] | undefined,
  purpose: ConsentPurpose,
  since: string,
): boolean {
  return !!consents?.some((c) => c.purpose === purpose && c.docVersion >= since);
}

/**
 * Vrai si l'accord IA n'a pas à être (re)demandé : « oui » donné sous le texte
 * en vigueur, ou « non » donné depuis `AI_REFUSAL_SINCE` (on n'insiste pas).
 */
export function hasAnsweredAi(consents: ConsentState[] | undefined): boolean {
  const since = isGranted(consents, "ai_programming") ? AI_CONSENT_SINCE : AI_REFUSAL_SINCE;
  return hasDecidedSince(consents, "ai_programming", since);
}

/** État d'une finalité facultative, en traitant l'absence comme un refus. */
export function isGranted(
  consents: ConsentState[] | undefined,
  purpose: ConsentPurpose,
): boolean {
  return !!consents?.find((c) => c.purpose === purpose)?.granted;
}
