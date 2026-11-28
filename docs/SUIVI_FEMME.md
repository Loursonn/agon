# Suivi de la femme

Livré le 2026-11-28. Décisions d'Hugo : `docs/DECISIONS.md`, entrée du 2026-11-28.

## En bref

- **Activation** : le coach l'active par athlète (Profil → Général → « Suivi de la femme »). Désactivé par défaut,
  masqué si le genre est « homme ». L'accord socle couvre ces données (texte du 2026-11-28).
- **Qui voit** : l'athlète, son coach référent et son co-coach (`is_coach_of`). **Jamais le staff, jamais l'IA.**
- **Aucune phase du cycle** n'est calculée ni affichée, aucun programme par phase. On montre seulement « J{n} depuis
  le début des règles » comme repère.

## Ce que l'athlète saisit

| Où | Quoi | Fréquence |
|---|---|---|
| Wellness du matin, carte « Cycle » | Règles (non / traces / léger / moyen / abondant), symptômes du cycle 1-5 (5 = aucun), symptômes cochés (crampes, ballonnements, dos, seins, maux de tête, digestion, humeur) et « fuite urinaire » | Chaque matin, facultatif |
| Bilan d'entrée (`/athlete/cycle-bilan`, lien sur l'accueil) | Contraception hormonale oui / non, régularité, 1ᵉʳ jour des dernières règles, cycle habituel, règles qui empêchent de s'entraîner, protection changée en moins de 2 h, saignements entre les règles, fuites urinaires (jamais / parfois / souvent), pesanteur | À l'activation, puis tous les 3 mois |

## Ce que le coach voit

- **Sous le feu** (Retours, wellness) : « Point d'attention » quand la gêne du cycle est inhabituelle pour elle, ou des
  règles plus abondantes que d'habitude. Le feu et le score /100 ne changent pas.
- **Retours → Wellness** : frise des 90 derniers jours (règles, symptômes gênants), longueurs des 3 derniers cycles,
  durée moyenne des règles, symptômes fréquents sur 28 jours.
- **Alertes « à orienter »** avec « C'est fait » :

| Clé | Déclencheur | Orientation |
|---|---|---|
| `no_period` | Pas de règles depuis ≥ 90 jours, sans contraception hormonale | Médecin |
| `cycle_length` | 2 cycles de suite < 24 ou > 38 jours | Médecin |
| `long_period` | Règles > 8 jours | Médecin |
| `energy_drop` | Énergie et envie sous son habitude sur 3 semaines (muette 28 jours après « C'est fait ») | Vigilance |
| `leak` | Fuite urinaire notée dans les 30 derniers jours, ou fuites au bilan | Kiné du périnée |
| `intake_signs` | Un des 3 signes du bilan | Médecin |

Repères : FIGO 2018 (cycle 24-38 j, règles ≤ 8 j), Gordon 2017 (aménorrhée ≥ 3 mois), consensus du CIO 2023.

## Code

- Base : `supabase/migrations/20261128170000_suivi_femme.sql` (tables `female_tracking`, `cycle_days`,
  `female_intakes`, `female_alert_acks`, RPC `set_female_tracking`, `cycle_set_day`, `female_intake_save`,
  `female_alert_ack`). Test RLS : `supabase/tests/suivi_femme.sql`.
- Calculs : `supabase/functions/_shared/domain/cycle.ts` (`CYCLE_PARAMS` regroupe les seuils).
- API : `src/api/femaleHealth.ts` ; hooks : `src/features/shared/hooks/useFemaleHealth.ts` ; écriture hors ligne
  `cycle.day` (`src/lib/offline/writes.ts`).
- Écrans : `CycleWellnessCard`, `CycleBilanPage`, `CycleIntakePrompt`, `CycleAttentionNote`, `FemaleTrackingBody`,
  `CoachCyclePanel`.
- Export RGPD : `src/lib/dataExport.ts`. Suppression : cascade depuis `profiles`.

## Pas fait (décisions d'Hugo)

Questionnaire RED-S / LEAF-Q, grossesse et post-partum, accès du staff, type de contraception.
