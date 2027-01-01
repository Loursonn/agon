# Rendez-vous coach / athlète

Décidé par Hugo le 31/12/2026. Lot 1 : tout ce qui marche sans Google. Lot 2 : Google Agenda, facultatif. Lots 3 et 4 : hebdo automatique, API coach.

## Ce que fait le lot 1

- **Coach** : « + » d'un jour › « Rendez-vous » (ou « Proposer » à côté d'un prénom). Date, heure, durée, visio ou téléphone, mot, répétition chaque semaine. Un conflit s'affiche avant l'envoi, sans bloquer.
- **Athlète** : la proposition s'ouvre à l'ouverture de l'app. « Je serai là », « Je ne peux pas » (créneaux libres, ou un mot si rien ne va), « Plus tard » (revient à la prochaine ouverture). Il peut aussi réserver seul depuis le « + » si le coach a ouvert ses créneaux.
- **États** : `propose` En attente, `confirme` Confirmé, `refuse` À recaler, `annule` (caché), `passe` Passé.
- **Créneaux** : Paramètres › Rendez-vous. Ouverts, ils passent avant Calendly ; fermés, Calendly reste.

## Base (`20261231120000_appointments.sql`)

| Table | Contenu |
|---|---|
| `coach_booking_settings` | plages de la semaine, durée, pause, délai, horizon, fuseau, visio par défaut |
| `appointment_series` | répétition : heure **locale** + fuseau (10 h reste 10 h au changement d'heure) |
| `appointments` | un rendez-vous daté |
| `appointment_history` | qui a fait quoi, quand ; sert aussi de file de notifications |

Règles :
- Lecture : l'athlète, son référent, ses co-coachs. Aucune écriture directe : tout passe par les RPC `appointment_*`.
- L'athlète ne choisit qu'une heure rendue par `_free_slots`. Deux rendez-vous confirmés d'un même coach ne peuvent pas se chevaucher (contrainte `appointments_no_overlap`).
- Une proposition ne réserve pas le créneau : le premier qui répond l'a, l'autre reçoit `RDV01`.
- Codes : `RDV01` créneau pris, `RDV02` rendez-vous changé entre-temps, `RDV03` trop de rendez-vous à venir, `RDV04` heure passée, `42501` droits.
- Suivi arrêté : les rendez-vous à venir sont annulés (déclencheurs `tg_appointments_unfollow`).
- `_coach_busy(coach, de, à)` est le seul endroit qui dit quand le coach est pris. Les heures prises dans l'agenda Google y sont ajoutées (lot 2).
- Cron `appointments-tick` (minute 12 de chaque heure) : date suivante des répétitions, passage à « Passé ».

## Notifications

`notifications-dispatch` prend aussi les rendez-vous (`notification_claim_due_appointments`), hors du plafond de 3 par jour, entre 7 h et 21 h. Athlète : proposition, déplacement, annulation, relance après 24 h, rappel dans l'heure. Coach : réponse, réservation, déplacement, annulation, sans réponse à moins de 48 h. Clic : `?rdv=<id>`.

## Code

- `src/api/appointments.ts`, `src/lib/appointments.ts` (calculs), `src/lib/appointmentWindow.ts` (fenêtre ouverte), `src/features/shared/hooks/useAppointments.ts`.
- Athlète : `AppointmentGate` (une seule fenêtre à la fois : « Active tes notifications » attend). Coach : `CoachAppointmentHost`.
- Tests : `supabase/tests/appointments.sql`, `src/lib/__tests__/appointments.test.ts`, `src/api/__tests__/appointments.test.ts`, `_shared/__tests__/appointmentText.test.ts`, `AppointmentGate.test.tsx`, `NextAppointment.test.tsx`.

## Mise en production (accord d'Hugo)

1. Migration `20261231120000_appointments.sql`.
2. Fonction `notifications-dispatch`.
3. Client (PR dev → main).

## Lot 2 : Google Agenda (facultatif)

Paramètres › Rendez-vous › Google Agenda. Sans agenda relié, tout marche comme au lot 1.

### Ce qui se passe

| Dans Agon | Dans l'agenda |
|---|---|
| Proposé | « Prénom : PH (ATTENTE) », jaune |
| Confirmé | « Prénom : PH ✅ », vert |
| Autre créneau | le même événement bouge |
| Pas disponible, sans créneau | « Prénom : PH (À RECALER) », gris, plage libre |
| Annulé | événement d'Agon supprimé ; événement créé par le coach : « (ANNULÉ) », plage libre |

« PH » remplace le titre « Point hebdo » ; tout autre titre est écrit en entier.

| Le coach, dans l'agenda | Dans Agon |
|---|---|
| Déplace l'événement | nouvelle heure, de nouveau en attente, athlète prévenu |
| Change seulement la durée | durée suivie, la réponse reste |
| Supprime l'événement | rendez-vous annulé, athlète prévenu |
| Arrête la série | Agon cesse de proposer ses dates |

- **Heures prises** : tout événement qui bloque l'heure (pas « disponible », pas refusé), en attente compris. Agon garde les heures, jamais les titres.
- **Agenda pas relu depuis 12 h** : plus aucun créneau n'est ouvert aux athlètes. Mieux vaut aucun créneau qu'une heure déjà prise.
- **Pas de boucle** : `synced_from/to` est la dernière heure commune. Celui qui s'en écarte a bougé. Les deux à la fois : Agon gagne.
- **Panne** : la réponse est enregistrée dans Agon, l'écriture réessayée (2, 4, 8… 60 min), « Agenda pas à jour » sur l'accueil et dans les réglages.
- **Meet** : créé par Google à la première écriture, relu et rangé dans `appointments.video_url`.

### Rendez-vous déjà dans l'agenda

« Relier mes rendez-vous existants » : une ligne par série ou événement isolé, le coach choisit l'athlète. Un prénom reconnu est affiché comme piste, jamais choisi à sa place. L'événement du coach est gardé ; une série n'est jamais modifiée, chaque réponse s'écrit sur sa date. Seules les répétitions d'un jour par semaine sont suivies ; les autres se relient date par date. Une série déjà posée dans Agon à la même heure est reliée, pas doublée.

Limite : une série décalée en entier vers un autre JOUR est vue comme terminée ; la relier de nouveau.

### Base (`20261231180000_google_agenda.sql`)

`calendar_connections` (état), `calendar_tokens` (références Vault, service_role seul), `calendar_oauth_states` (10 min, une fois), `calendar_busy` (heures prises), `appointment_calendar` (lien et file d'écriture : `rev > done_rev` = à écrire), `appointment_series.calendar_event_id`. Le déclencheur `tg_appointment_calendar` marque chaque changement ; une panne n'y bloque jamais une réponse. Cron `google-calendar`, toutes les 5 minutes, sans appel si personne n'a d'agenda.

### Code

- `_shared/calendar/port.ts` : ce qu'est un agenda pour Agon. `google.ts` : tout ce qui est propre à Google. `sync.ts` : la synchro. `handler.ts` : les actions de la fonction `google-calendar`.
- `src/api/calendar.ts`, `GoogleCalendarCard`, `ExistingEventsDialog`, `CalendarLateNotice`, `GoogleCalendarReturn` (`/oauth/google-agenda`).
- Tests : `supabase/tests/google_agenda.sql` ; `_shared/__tests__/googleCalendar.test.ts` avec un faux Google (`fakeGoogle.ts`). **Jamais essayé avec le vrai Google** : à faire à la première connexion, surtout la création du lien Meet, dont la doc ne dit pas noir sur blanc quel droit elle demande.

### Réglages chez Google (Hugo)

1. Google Cloud : projet, API « Google Calendar » activée.
2. Écran de consentement : externe, domaine `agon-training.com`, liens confidentialité et CGU. Droits : `calendar.events.owned` et `calendar.calendarlist.readonly`, rien d'autre.
3. Identifiant OAuth « application Web », retour : `https://www.agon-training.com/oauth/google-agenda`, **avec `www`** : le site redirige vers cette adresse, et Google refuse la moindre différence.
4. Supabase › Edge Functions › Secrets : `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET`. `APP_URL` vaut déjà `https://www.agon-training.com` : ne pas y toucher.
5. En mode « test », Google coupe l'accès au bout de 7 jours : passer en « production ». Tant que Google n'a pas vérifié l'app, un écran d'avertissement s'affiche.

### Mise en production (accord d'Hugo), après le lot 1

1. Migration `20261231180000_google_agenda.sql`.
2. Secrets ci-dessus, puis fonctions `google-calendar`, `delete-account` et `account-retention`.
3. Client.

## Lot 3 : point hebdo automatique

« Point hebdo » en haut de la fiche athlète, ou Paramètres › Rendez-vous › Points hebdo (tous les athlètes). Un point hebdo est une ligne d'`appointment_series` : jour, heure, durée, fréquence (1 à 8 semaines), envoi 1 à 28 jours avant (7 par défaut), pause.

- La proposition part seule (`appointments-tick`, chaque heure). Sans réponse, elle reste en attente, puis passe à « Passé ». Jamais acceptée d'office.
- Une date déplacée ne décale pas les suivantes : elles partent du rythme (`first_day` + n × fréquence), pas de l'heure de la dernière.
- Régler le rythme ne touche pas les dates déjà proposées. La suite repart de la prochaine date choisie.
- **Pause** (`paused_until`) : jusqu'à une date, ou `infinity` jusqu'à nouvel ordre. Les dates sans accord d'ici là sont annulées, les confirmées restent. Reprendre plus tôt ne ranime pas une date annulée : la reproposer à la main.
- **Heure habituelle réservée** : même pas encore proposée, elle n'est pas offerte à un autre athlète (`_coach_busy`, état `habituel`). En pause, elle se libère.
- **Série reprise de Google** : jour, heure, durée et fréquence se changent dans l'agenda (`RDV06`) ; délai, visio, titre et pause dans Agon. En pause, l'événement de la semaine reste dans l'agenda et bloque l'heure tant que le coach ne le retire pas.

Base : `20261231200000_point_hebdo.sql` (`appointment_series_save`, `_pause`, `_resume`). Code : `src/lib/weeklySeries.ts`, `WeeklyDialog`, `WeeklyForm`, `WeeklyListCard`. Tests : `supabase/tests/point_hebdo.sql`, `weeklySeries.test.ts`, `WeeklyDialog.test.tsx`.

Mise en production, après le lot 2 : la migration, puis le client.

## Lot 4 : assistant du coach

`GET /rendez-vous` et `kind: "rendez_vous"` dans l'API coach : `docs/API_COACH.md`. Code : `supabase/functions/_shared/coachApiAppointments.ts`, `AppointmentDraftPreview`. Base : `20261231220000_coach_api_rendez_vous.sql` (service_role seulement). Tests : `supabase/tests/coach_api_rendez_vous.sql`, `coachApiAppointments.test.ts`.

## Mise en production des quatre lots

Une seule mise en ligne, après l'accord d'Hugo.

1. Migrations, dans l'ordre, chacune contrôlée puis inscrite : `20261231120000`, `20261231180000`, `20261231200000`, `20261231220000`.
2. Secrets Google saisis par Hugo dans Supabase (lot 2). Sans eux, tout marche sauf la connexion de l'agenda.
3. Fonctions : `google-calendar`, `notifications-dispatch`, `delete-account`, `account-retention`, `coach-api`.
4. Client : fusion des PR dans l'ordre des lots, puis `dev` vers `main`.

Les étapes 1 et 3 sont sans effet sur le client en ligne : il n'appelle rien de nouveau.
