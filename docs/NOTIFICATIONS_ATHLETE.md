# Notifications (Web Push) : athlètes et coachs

Athlètes : livré le 2026-12-21. Coachs et fenêtre d'activation : 2026-12-24 (décisions d'Hugo, `docs/DECISIONS.md`).

## Ce qui part vers l'athlète, et quand (heure de Paris)

| Créneau | Contenu | Réglage |
|---|---|---|
| 8 h | un seul message : wellness pas rempli + séance d'hier non saisie | `wellness`, `missed_workout` |
| 11 h | 2ᵉ rappel wellness, s'il n'est toujours pas rempli | `wellness` |
| 19 h | un seul message : programme modifié + test / compétition demain | `program`, `upcoming` |
| aussitôt | retour du coach (commentaire d'exercice, de fiche, retour hebdo), au plus 1 par heure, jamais 21 h - 7 h | `coach_feedback` |
| aussitôt | montre déconnectée, une fois | `watch` |

Plafond : 3 notifications par jour (hors essai et hors rendez-vous), 0 si rien à dire. Un envoi qui n'atteint aucun appareil ne compte pas.
Textes : `supabase/functions/_shared/notificationText.ts`, jamais de valeur de santé.

## Ce qui part vers le coach (référent et co-coachs)

| Quand | Contenu | Réglage |
|---|---|---|
| passage suivant du cron (15 min) | un athlète a signalé une douleur ou une blessure ; le message dit « quelque chose d'important », jamais quoi | `athlete_alert` |
| passage suivant du cron (15 min) | un athlète a activé ses notifications (son premier appareil) ; attend si le coach n'a pas encore activé les siennes | `athlete_activated` |
| 1 message par heure au plus | mot laissé sur une séance terminée, weekly review envoyée ; partent aussi avec un des deux premiers | `athlete_comment`, `athlete_review` |
| 8 h | un seul message : les athlètes sans réponse sur leur séance d'hier (ni commencée, ni notée, ni rattachée à la montre, ni jour d'indisponibilité) | `athlete_missed` |

Rien entre 21 h et 7 h. Pas de plafond par jour ; ces envois ne comptent pas dans les 3 de l'athlète pour un coach-athlète. Un athlète masqué de la liste n'annonce rien. `notification_log` ne garde que des nombres, jamais un prénom.
Migration : `supabase/migrations/20261224160000_coach_notifications.sql` (`_notify_coaches`, `notification_claim_due_team`) ; tests : `supabase/tests/coach_notifications.sql`.
**Ordre de mise en prod : migration, puis `notifications-dispatch`, puis le client.**

## Où mène le clic

`_notification_target(ref)` (migration `20261230200000_notification_targets.sql`) traduit la référence de l'annonce en cible `{ type, id, day }`, que `notificationText.ts` transforme en adresse. Sans cible (élément supprimé, plusieurs sujets), le message ouvre la page générale.

| Annonce | Adresse |
|---|---|
| douleur ou blessure | `suivi?view=sante&blessure=<id>` : blessure mise en évidence |
| mot sur une séance | `planning?week=<jour>&mot=workout:<id>` (ou `energy:`) : `AthleteWordDialog` |
| weekly review | `suivi?view=bilan&week=<lundi>` |
| séance d'hier (coach) | `planning?week=<jour>` |
| commentaire d'exercice (athlète) | `/athlete/program/workout/<id>` : `CoachExerciseComments` |
| commentaire de fiche | `/athlete/program?vue=fiches&fiche=<id>` |
| retour de la semaine | `/athlete` |

**Ordre de mise en prod : migration, client, puis `notifications-dispatch`** (l'ancien client ignore les nouveaux paramètres).

## Fenêtre d'activation

- `NotificationsGate` (`src/features/shared/components/notifications/`), montée dans `AthleteLayout` et `CoachShell`. Logique pure : `src/lib/notificationsGate.ts`.
- Revient à chaque ouverture (chargement, ou retour après 30 min) tant que l'appareil n'est pas activé. « Plus tard » la ferme jusqu'à la suivante. Jamais pendant une séance, le wellness, l'accueil des nouveaux, ni dans l'aperçu du coach.
- iPhone hors écran d'accueil : guide en images (`src/lib/installGuide.ts`, `InstallArt.tsx`), selon la version de Safari, l'iPad, un autre navigateur, ou la fenêtre d'Instagram / Facebook. L'app installée a son propre stockage : l'athlète s'y reconnecte une fois.
- Android : bouton « Installer Agon » quand Chrome le permet (`src/lib/installPrompt.ts`), sinon les étapes.
- iPhone avant iOS 16.4 : rien ne s'affiche, les notifications y sont impossibles.

## Chaîne

1. **Faits** : déclencheurs SQL (`tg_notify_*`) sur `weekly_retours`, `workout_exercise_comments`, `doc_comments`, `app_data` (wellness), `workout_logs`, `energy_session_assignments`, `provider_connections` → `notification_events`. Un fait écrit par l'athlète lui-même est ignoré.
2. **Réservation** : pg_cron `notifications-dispatch` toutes les 15 min → Edge Function → `notification_claim_due(p_now)` insère dans `notification_log` (unique `(user_id, slot)`) et renvoie ce qui est dû. Deux appels simultanés ne réservent jamais deux fois.
3. **Envoi** : `_shared/webPush.ts` (RFC 8291 aes128gcm + VAPID ES256, WebCrypto), sur chaque appareil de `push_subscriptions` ; `notification_report` note le résultat (appareil 404/410 supprimé, échecs comptés).
4. **Essai** : l'athlète appelle la fonction avec son JWT et `{ test: true }` (`notification_claim_test`, limité).

Migration : `supabase/migrations/20261221100000_athlete_notifications.sql` ; tests SQL `supabase/tests/athlete_notifications.sql` ; tests vitest `_shared/__tests__/{webPush,notificationText,notificationDispatch}.test.ts`, `src/api/__tests__/notifications.test.ts`, `src/lib/__tests__/push.test.ts`.

## Front

- `src/lib/push.ts` : disponibilité (iPhone hors écran d'accueil → « ios-install »), abonnement, ping du service worker.
- `public/push-sw.js`, importé par le service worker Workbox (`vite.config.ts`, `importScripts`). Un ancien service worker sans ce code ne répond pas au ping : l'app propose « Mettre à jour et activer » (recharge sur la nouvelle version).
- Le service worker n'est enregistré qu'en build de prod (`UpdatePrompt`) : en `npm run dev`, les notifications sont « indisponibles ». Tester avec `vite build --mode staging && vite preview`.
- Réglages : `NotificationsSetting` (`audience`), dans Profil côté athlète, dans Paramètres › Notifications côté coach.
- Coach : cloche barrée dans la liste, ligne d'état sur la fiche (RPC `notification_status_for_athletes`, nombre d'appareils seulement).

## Secrets et mise en place

- Edge Function : `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`https://agon-training.com`). Sans eux, la fonction répond 503 et n'envoie rien.
- Front : `VITE_VAPID_PUBLIC_KEY` (même clé publique), dans `.env*` et sur Vercel. Sans elle, le réglage s'affiche « pas encore disponible ».
- Cron : appelle la fonction avec la clé `service_role` du Vault (comme les autres crons).
- **Une paire de clés par base** (agon-test et prod différentes). Changer la paire invalide tous les abonnements : les athlètes devront réactiver.
- État au 2026-12-21 : agon-test complet ; prod = migration appliquée et inscrite, fonction déployée, secrets VAPID posés, `VITE_VAPID_PUBLIC_KEY` sur Vercel (Production + Preview). Le front arrive en prod avec la PR dev → main.

## Rendez-vous (31/12/2026)

Type `rdv`, pour l'athlète et pour le coach, réglage `notification_settings.appointments`. **Hors du plafond de 3 par jour** : une proposition ou une annulation doit arriver. Rien entre 21 h et 7 h : l'envoi attend 7 h. Lignes prises par `notification_claim_due_appointments` (une seule fois chacune), textes dans `_shared/appointmentText.ts`, clic : `?rdv=<id>`. Voir `docs/RENDEZ_VOUS.md`.

## Limites connues

- iPhone : seulement depuis l'app ajoutée à l'écran d'accueil (iOS 16.4+).
- App native Capacitor (2027) : il faudra APNs / FCM natifs, non couverts ici (le réglage se masque sous Capacitor).
