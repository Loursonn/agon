# Notifications athlète (Web Push)

Livré le 2026-12-21 (décisions d'Hugo, `docs/DECISIONS.md`). Destinataires : `athlete` et `coach_athlete`.

## Ce qui part, et quand (heure de Paris)

| Créneau | Contenu | Réglage |
|---|---|---|
| 8 h | un seul message : wellness pas rempli + séance d'hier non saisie | `wellness`, `missed_workout` |
| 11 h | 2ᵉ rappel wellness, s'il n'est toujours pas rempli | `wellness` |
| 19 h | un seul message : programme modifié + test / compétition demain | `program`, `upcoming` |
| aussitôt | retour du coach (commentaire d'exercice, de fiche, retour hebdo), au plus 1 par heure, jamais 21 h - 7 h | `coach_feedback` |
| aussitôt | montre déconnectée, une fois | `watch` |

Plafond : 3 notifications par jour (hors essai), 0 si rien à dire. Un envoi qui n'atteint aucun appareil ne compte pas.
Textes : `supabase/functions/_shared/notificationText.ts`, jamais de valeur de santé.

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
- Athlète : bandeau sur Aujourd'hui (`NotificationsPromptBanner`, « Plus tard » = 3 jours), réglages dans Profil (`NotificationsSetting`).
- Coach : cloche barrée dans la liste, ligne d'état sur la fiche (RPC `notification_status_for_athletes`, nombre d'appareils seulement).

## Secrets et mise en place

- Edge Function : `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`https://agon-training.com`). Sans eux, la fonction répond 503 et n'envoie rien.
- Front : `VITE_VAPID_PUBLIC_KEY` (même clé publique), dans `.env*` et sur Vercel. Sans elle, le réglage s'affiche « pas encore disponible ».
- Cron : appelle la fonction avec la clé `service_role` du Vault (comme les autres crons).
- **Une paire de clés par base** (agon-test et prod différentes). Changer la paire invalide tous les abonnements : les athlètes devront réactiver.
- État au 2026-12-21 : agon-test complet ; prod = migration appliquée et inscrite, fonction déployée, secrets VAPID posés, `VITE_VAPID_PUBLIC_KEY` sur Vercel (Production + Preview). Le front arrive en prod avec la PR dev → main.

## Limites connues

- iPhone : seulement depuis l'app ajoutée à l'écran d'accueil (iOS 16.4+).
- App native Capacitor (2027) : il faudra APNs / FCM natifs, non couverts ici (le réglage se masque sous Capacitor).
