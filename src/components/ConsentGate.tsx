import { useState } from "react";
import { C } from "@/lib/theme";
import { DISPLAY } from "@/features/shared/components/seance/seanceUi";
import { AuthLogo } from "@/pages/auth/AuthUi";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { errorMessage } from "@/lib/errors";
import { LEGAL_ROUTES } from "@/lib/legal";
import { canOfferAiConsent } from "@/lib/age";
import {
  CONSENT_COPY,
  hasAnsweredAi,
  hasDecided,
  hasValidCoreConsent,
  useConsents,
  useSetConsent,
  type ConsentPurpose,
} from "@/features/shared/hooks/useConsent";

/**
 * Barrière de consentement.
 *
 * Interposée entre l'authentification et l'application : tant que le
 * consentement socle (`health_data`) n'est pas accordé dans sa version
 * courante, aucune donnée de santé n'est affichée ni saisie.
 *
 * Pourquoi une barrière et non une simple bannière : les données
 * d'entraînement relèvent de l'article 9 du RGPD. Leur traitement est interdit
 * *par défaut*. Une bannière qu'on peut ignorer laisserait l'application
 * fonctionner sans base légale.
 *
 * Les comptes créés avant la mise en place du mécanisme passent ici au premier
 * accès : le RGPD interdit de présumer leur consentement, donc aucun backfill
 * n'a été fait en base.
 *
 * Accord staff (`staff_sharing`, facultatif) : demandé aux athlètes seulement
 * (rôles athlete et coach_athlete), avec les autres cases à l'inscription. Un
 * athlète déjà inscrit qui n'a jamais répondu voit un écran court qui ne pose
 * que cette question : ses autres accords restent valables. Oui ou non, la
 * réponse est enregistrée et la question n'est plus posée ; elle reste
 * modifiable dans le profil.
 *
 * Accord IA (`ai_programming`, facultatif) : même mécanisme, pour les mêmes
 * rôles. Un accord donné sous un texte plus ancien que `AI_CONSENT_SINCE` ne
 * couvre pas tout ce que l'assistant du coach peut lire aujourd'hui : la question
 * est reposée. Un refus récent (`AI_REFUSAL_SINCE`) reste un refus. L'athlète voit
 * alors un écran court
 * qui ne pose que cette question, avant celui du staff s'il manque aussi. Oui et
 * non ont le même poids, les deux sont enregistrés, et un refus ne ferme rien.
 */

// Couleurs du thème (planche AccesConnexion, écran 07).
const S = {
  bg: C.bg, s1: C.s1, s2: C.s2, brd: C.brd, brdL: C.brdL,
  tx: C.tx, tx2: C.tx2, tx3: C.tx3, ac: C.ac, r: C.r,
};

/** Finalités proposées à l'inscription. Les montres sont demandées au moment
 *  de la connexion du service, pas avant : demander un accord pour un service
 *  que l'utilisateur n'a pas encore choisi n'est pas un consentement éclairé. */
const GATE_PURPOSES: ConsentPurpose[] = ["health_data", "ai_programming"];

/** Seuls les athlètes ont des données à partager avec un staff ou à confier à l'IA. */
const isAthleteRole = (role: string | undefined) => role === "athlete" || role === "coach_athlete";

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        minHeight: "100vh",
        background: S.bg,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px 16px",
      }}
    >
      <div style={{ width: "100%", maxWidth: 520 }}>{children}</div>
    </div>
  );
}

export default function ConsentGate({ children }: { children: React.ReactNode }) {
  const { logout, profile } = useAuth();
  const { data: consents, isLoading, isError, error, refetch } = useConsents();
  const setConsent = useSetConsent();

  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [submitError, setSubmitError] = useState("");

  // Pendant le chargement, on n'affiche rien de l'application : afficher le
  // contenu puis le masquer reviendrait à traiter la donnée sans base légale,
  // même brièvement.
  if (isLoading) {
    return (
      <Centered>
        <div style={{ display: "flex", justifyContent: "center" }}>
          <div
            style={{
              width: 28,
              height: 28,
              border: "2.5px solid rgba(231,211,168,0.2)",
              borderTopColor: S.ac,
              borderRadius: "50%",
              animation: "spin 0.7s linear infinite",
            }}
          />
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      </Centered>
    );
  }

  /*
    Échec de lecture : on refuse l'accès plutôt que de présumer le
    consentement. Mais on offre une reprise explicite, pour qu'une coupure
    réseau ne devienne pas un verrouillage définitif.
  */
  if (isError) {
    return (
      <Centered>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: S.tx, marginBottom: 8 }}>
            Impossible de vérifier tes préférences
          </div>
          <div style={{ fontSize: 13, color: S.tx2, lineHeight: 1.6, marginBottom: 20 }}>
            {errorMessage(error, "Erreur réseau")}
          </div>
          <button
            onClick={() => refetch()}
            style={{
              padding: "12px 24px",
              borderRadius: 4,
              border: "none",
              background: S.ac,
              color: S.bg,
              fontSize: 14,
              fontWeight: 700,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            Réessayer
          </button>
        </div>
      </Centered>
    );
  }

  const athlete = isAthleteRole(profile?.role);
  const askStaff = athlete && !hasDecided(consents, "staff_sharing");
  // Accord IA réservé aux 18 ans et plus (conditions de Claude) : un
  // athlète de 15 à 17 ans ne le voit ni à l'inscription ni en écran court.
  const aiOffered = canOfferAiConsent(profile?.birth_date);
  const askAi = athlete && aiOffered && !hasAnsweredAi(consents);

  if (hasValidCoreConsent(consents)) {
    // Une question à la fois : l'accord IA d'abord, puis le staff s'il manque.
    if (askAi) {
      return <AiProgrammingStep isUpdate={hasDecided(consents, "ai_programming")} />;
    }
    return askStaff ? <StaffSharingStep /> : <>{children}</>;
  }

  // Une réponse staff déjà donnée n'est pas reposée (ni écrasée par une case vide).
  const gatePurposes = aiOffered ? GATE_PURPOSES : GATE_PURPOSES.filter((p) => p !== "ai_programming");
  const purposes: ConsentPurpose[] = askStaff ? [...gatePurposes, "staff_sharing"] : gatePurposes;
  const coreChecked = !!checked.health_data;
  // Un compte déjà consentant mais sur une version antérieure du document :
  // le message doit dire que le texte a changé, pas accueillir l'utilisateur
  // comme un nouveau venu.
  const isUpdate = !!consents?.some((c) => c.purpose === "health_data" && c.granted);

  async function submit() {
    setSubmitError("");
    try {
      await setConsent.mutateAsync(
        purposes.map((p) => ({ purpose: p, granted: !!checked[p] })),
      );
    } catch (err) {
      setSubmitError(errorMessage(err));
    }
  }

  return (
    <Centered>
      <div style={{ marginBottom: 24 }}>
        <AuthLogo size="small" />
      </div>

      <div>
        <div style={{ ...DISPLAY, fontWeight: 300, fontSize: 26, lineHeight: 1.12, letterSpacing: "0.06em", color: S.tx, marginBottom: 10 }}>
          {isUpdate ? "Nos conditions ont évolué" : "Avant de commencer"}
        </div>
        <div style={{ fontSize: 13, color: S.tx2, lineHeight: 1.7, marginBottom: 20 }}>
          {isUpdate ? (
            <>
              Nous avons mis à jour notre politique de confidentialité. Comme elle porte sur des
              données de santé, la loi nous impose de recueillir à nouveau ton accord.
            </>
          ) : (
            <>
              Agon traite des données de santé : entraînement, fatigue, sommeil, poids, blessures, cycle menstruel si ton coach l'active.
              La loi nous impose de recueillir ton accord explicite avant de les traiter, et de te
              laisser le retirer à tout moment.
            </>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 20 }}>
          {purposes.map((p) => {
            const copy = CONSENT_COPY[p];
            const on = !!checked[p];
            return (
              <label
                key={p}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  cursor: "pointer",
                  padding: "12px 14px",
                  borderRadius: 14,
                  background: S.s1,
                  border: on ? "1.5px solid " + S.ac : "1px solid " + S.brdL,
                }}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={(e) => setChecked((c) => ({ ...c, [p]: e.target.checked }))}
                  style={{ width: 16, height: 16, accentColor: S.ac, cursor: "pointer", marginTop: 2, flexShrink: 0 }}
                />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: S.tx, lineHeight: 1.5 }}>
                    {copy.label}
                    {copy.required && <span style={{ color: S.r }}> *</span>}
                    {!copy.required && (
                      <span style={{ marginLeft: 8, padding: "2px 8px", borderRadius: 999, fontSize: 10.5, fontWeight: 500, color: S.tx2, border: "1px solid " + S.brdL, whiteSpace: "nowrap" }}>Facultatif</span>
                    )}
                  </div>
                  <div style={{ fontSize: 11, color: S.tx3, marginTop: 4, lineHeight: 1.5 }}>
                    {copy.detail}
                  </div>
                </div>
              </label>
            );
          })}
        </div>

        <div style={{ fontSize: 11, color: S.tx3, lineHeight: 1.6, marginBottom: 16 }}>
          * Obligatoire pour utiliser l'application. Détail des traitements, des destinataires et
          de tes droits dans la{" "}
          <Link to={LEGAL_ROUTES.privacy} style={{ color: S.ac }}>
            politique de confidentialité
          </Link>{" "}
          et les{" "}
          <Link to={LEGAL_ROUTES.terms} style={{ color: S.ac }}>
            CGU
          </Link>
          . Tu peux modifier ou retirer ces accords à tout moment depuis ton profil.
        </div>

        {submitError && (
          <div
            style={{
              fontSize: 13,
              color: S.r,
              padding: "8px 10px",
              borderRadius: 4,
              background: S.r + "15",
              marginBottom: 12,
            }}
          >
            {submitError}
          </div>
        )}

        <button
          onClick={submit}
          disabled={!coreChecked || setConsent.isPending}
          style={{
            width: "100%",
            height: 52,
            borderRadius: 12,
            border: "none",
            background: coreChecked ? S.ac : S.s2,
            color: coreChecked ? S.bg : S.tx3,
            fontSize: 15,
            fontWeight: 600,
            cursor: coreChecked && !setConsent.isPending ? "pointer" : "not-allowed",
            fontFamily: "inherit",
            opacity: setConsent.isPending ? 0.7 : 1,
          }}
        >
          {setConsent.isPending ? "Enregistrement…" : "Continuer"}
        </button>

        {/*
          Refuser doit être aussi accessible qu'accepter (art. 7.3 RGPD). On ne
          supprime pas le compte ici : l'utilisateur pourrait changer d'avis, et
          une suppression déclenchée par un refus serait disproportionnée.
        */}
        <button
          onClick={() => logout()}
          style={{
            width: "100%",
            marginTop: 10,
            padding: "10px 0",
            borderRadius: 4,
            border: "1px solid " + S.brdL,
            background: "transparent",
            color: S.tx2,
            fontSize: 13,
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          Refuser et me déconnecter
        </button>
      </div>
    </Centered>
  );
}

/** Écran court pour un athlète déjà inscrit : seul l'accord staff est demandé. */
function StaffSharingStep() {
  return (
    <OptionalConsentStep
      purpose="staff_sharing"
      kicker="NOUVEAU"
      title="Ton staff dans Agon"
      intro={
        <>
          Ton coach peut maintenant ouvrir l'accès à tes données à des professionnels qui
          t'accompagnent : kiné, ostéo, nutritionniste, préparateur mental… Tu peux aussi en ajouter
          toi-même. Comme il s'agit de données de santé, ils ne voient rien sans ton accord.
        </>
      }
      footer="Ta réponse ne change rien à tes autres accords. Tu peux la modifier à tout moment depuis ton profil."
      emphasizeAccept
    />
  );
}

/**
 * Écran court pour un athlète déjà inscrit : seul l'accord IA est demandé,
 * parce qu'il n'a jamais répondu ou qu'il a accepté sous un ancien texte.
 * Accepter et refuser ont exactement le même style : rien ne pousse vers le oui.
 */
function AiProgrammingStep({ isUpdate }: { isUpdate: boolean }) {
  return (
    <OptionalConsentStep
      purpose="ai_programming"
      kicker={isUpdate ? "TEXTE MIS À JOUR" : "ACCORD FACULTATIF"}
      title="L'IA dans ton suivi"
      intro={
        isUpdate ? (
          <>
            Le texte de l'accord sur l'intelligence artificielle a changé : l'assistant Claude de
            ton coach peut maintenant lire tes prochains rendez-vous avec lui (date, titre, état,
            lien de l'appel) et la note que tu tapes sur un bloc d'une séance d'énergie (chrono,
            allure), telle que tu l'écris. Le mot que tu laisses sur un rendez-vous, jamais. Les données Garmin et COROS, jamais. Ta réponse
            précédente portait sur l'ancien texte, la question t'est donc reposée. Le texte complet
            est juste en dessous.
          </>
        ) : (
          <>
            Agon et ton coach peuvent s'appuyer sur l'intelligence artificielle Claude
            (Anthropic) pour analyser tes données d'entraînement et préparer son travail. Rien ne
            lui est transmis sans ton accord.
          </>
        )
      }
      footer="Si tu refuses, aucune IA ne lit tes données et tu continues d'utiliser Agon normalement. Ta réponse ne change rien à tes autres accords et reste modifiable à tout moment depuis ton profil, rubrique Confidentialité."
    />
  );
}

/**
 * Une seule question facultative, posée après l'inscription. Les deux boutons
 * enregistrent la réponse (art. 7.3 RGPD : refuser aussi simple qu'accepter) ;
 * une fois enregistrée, `ConsentGate` ne repose plus la question.
 */
function OptionalConsentStep({
  purpose,
  kicker,
  title,
  intro,
  footer,
  emphasizeAccept = false,
}: {
  purpose: ConsentPurpose;
  kicker: string;
  title: string;
  intro: React.ReactNode;
  footer: string;
  /** Faux : « J'accepte » et « Je refuse » ont le même style. */
  emphasizeAccept?: boolean;
}) {
  const setConsent = useSetConsent();
  const [submitError, setSubmitError] = useState("");
  const copy = CONSENT_COPY[purpose];

  async function answer(granted: boolean) {
    setSubmitError("");
    try {
      await setConsent.mutateAsync([{ purpose, granted }]);
    } catch (err) {
      setSubmitError(errorMessage(err));
    }
  }

  const btn = (primary: boolean): React.CSSProperties => ({
    flex: 1,
    minWidth: 140,
    padding: "12px 0",
    borderRadius: 4,
    border: primary ? "none" : "1px solid " + S.brdL,
    background: primary ? S.ac : "transparent",
    color: primary ? "#000" : S.tx,
    fontSize: 14,
    fontWeight: 700,
    cursor: setConsent.isPending ? "wait" : "pointer",
    fontFamily: "inherit",
    opacity: setConsent.isPending ? 0.7 : 1,
  });

  return (
    <Centered>
      <div style={{ textAlign: "center", marginBottom: 24 }}>
        <div style={{ fontSize: 28, fontWeight: 900, color: S.tx, letterSpacing: "-1px" }}>Agon</div>
      </div>

      <div style={{ background: S.s1, borderRadius: 6, padding: 24, border: "1px solid " + S.brd }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: S.ac, letterSpacing: "0.5px", marginBottom: 6 }}>{kicker}</div>
        <div style={{ fontSize: 17, fontWeight: 800, color: S.tx, marginBottom: 8 }}>{title}</div>
        <div style={{ fontSize: 13, color: S.tx2, lineHeight: 1.7, marginBottom: 16 }}>{intro}</div>

        <div style={{ padding: "12px 14px", borderRadius: 4, background: S.s2, border: "1px solid " + S.brd, marginBottom: 16 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: S.tx, lineHeight: 1.5 }}>{copy.label}</div>
          <div style={{ fontSize: 11, color: S.tx3, marginTop: 4, lineHeight: 1.5 }}>{copy.detail}</div>
        </div>

        <div style={{ fontSize: 11, color: S.tx3, lineHeight: 1.6, marginBottom: 16 }}>
          {footer} Détail dans la{" "}
          <Link to={LEGAL_ROUTES.privacy} style={{ color: S.ac }}>
            politique de confidentialité
          </Link>
          .
        </div>

        {submitError && (
          <div style={{ fontSize: 13, color: S.r, padding: "8px 10px", borderRadius: 4, background: S.r + "15", marginBottom: 12 }}>
            {submitError}
          </div>
        )}

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button onClick={() => answer(false)} disabled={setConsent.isPending} style={btn(false)}>
            Je refuse
          </button>
          <button onClick={() => answer(true)} disabled={setConsent.isPending} style={btn(emphasizeAccept)}>
            J'accepte
          </button>
        </div>
      </div>
    </Centered>
  );
}
