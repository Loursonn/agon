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
- `_coach_busy(coach, de, à)` est le seul endroit qui dit quand le coach est pris. Google s'y branche au lot 2.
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
