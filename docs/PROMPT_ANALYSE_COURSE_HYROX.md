# Prompt — Analyse de course HYROX (résultat officiel × montre) pour Agon

> À coller tel quel dans Claude Code ouvert sur le repo `myprepapro` (branche `dev`).
> Il contient : la mission, l'existant exact, le backend à faire **d'abord**, le calcul (formules), le front écran par
> écran (copie des maquettes validées), les tests, la doc et la recette.
> Maquettes de référence (validées par Hugo le 13 nov. 2026, canvas v56) : `docs/maquettes/hyrox-analyse/`
> (`.dc.html` = source exacte à ouvrir dans le navigateur, `.png` = capture). Canvas complet :
> https://claude.ai/artifact/NGPdJXa1TCp7N2hGTVoQhN (planches `HyroxAnaTel`, `HyroxAnaCoachOrdi`, `HyroxAnaCoachEvolution`).
> Tâche roadmap : `T-analyse-de-course-hyrox-croiser-resultat` (dépend de P41).

---

## 0. Ta mission

Tu es développeur senior React / TypeScript / Supabase sur **Agon**. Tu ajoutes une **analyse de course HYROX** qui
croise le **résultat** d'une course (17 segments : 8 runs de 1 km, 8 stations, Roxzone) avec la **séance de la montre**
(FC, allure, cadence à la seconde et par tour), côté athlète (téléphone) et côté coach (ordinateur), plus une **carte
image à partager** (format story). L'objectif est double : utile pour décider quoi travailler, et valorisant pour que
l'athlète ait envie de partager (marketing Agon et du coach).

Ordre imposé : **phase A backend + calcul pur testé**, puis **phase B front**, puis **phase C doc / recette**. Tu ne
touches pas au front tant que la phase A n'est pas finie, testée et (pour la migration) appliquée avec l'accord d'Hugo.

Règle du repo (`CLAUDE.md`) : **aucune modification avant 95 % de confiance**. Lis d'abord les fichiers du §1. Les
questions ouvertes sont listées au §9 avec une réponse par défaut : pose-les à Hugo **avant de coder** (outil de
question), en une seule fois.

Contraintes non négociables :
- **Aucune IA.** Toutes les phrases (constats, synthèses, leviers) sont des **règles calculées**, comme `alerts()`.
  Les données Garmin ne passent jamais par une IA. Aucun libellé « IA » à l'écran.
- Données de démo uniquement pour captures / tests : Léa Démo, coach Agon Démo (`scripts/seed-demo.mjs`).
- Accès Supabase uniquement via `src/api/*` (`db()`, `unwrap`, `unwrapRows`, `check` de `src/api/client.ts`).
- Calculs partagés dans `supabase/functions/_shared/domain/` (purs, importés via `@shared/domain/...`), testés.
- Mesure absente = « — », jamais 0. Durées « 6 min 17 s » dans les phrases, chronos `1:18:42` / `4:50` dans les chiffres.
- Toute donnée montre porte « Garmin [appareil] » / « COROS [appareil] » (nom réel de l'appareil, pas « Forerunner 265 » en dur).
- Style « peps » du canvas, boutons sans dégradé, **un seul bouton principal par écran**.

---

## 1. Lis d'abord

Docs : `CLAUDE.md`, `docs/HYROX_FEATURE.md` (attention : §7 Seeds et §8 « références Pro absentes » sont périmés, voir
§2), `docs/PROMPT_MODULE_HYROX.md` §7.4 (règles d'affichage), `docs/COUCHE_API.md`, `docs/DECISIONS.md` (fin).

Code :
- Types / calcul HYROX : `src/features/shared/types/hyrox.ts` (`HyroxResult`, `StationKey`, `RACE_ORDER`,
  `STATION_KEYS`, `STATION_META` poids, `ROXZONE_WEIGHT`, `REFERENCE_DIVISION`, `SEGMENT_LABEL`),
  `src/lib/hyrox/calc.ts` (`runSplits`, `stationSplits`, `roxzoneTotal`, `shares`, `runStats`, `percentile`,
  `alerts`, `stationPriorities`, `typology`, `bracketOf`, `planVsActual`), `src/lib/hyrox/tests/chrono.ts`
  (`predictChrono`, `segmentsAt`), `src/lib/hyrox/tests/calibration.ts`.
- API / hooks HYROX : `src/api/hyrox.ts` (`pickRef`, `listHyroxResults`, `getHyroxResult`, `updateHyroxResult`,
  `getHyroxCalibration`, `hyroxKeys`, `invalidateHyrox`), `src/features/*/hooks/useHyroxResults.ts`,
  `useHyroxReferences`.
- Montre : `supabase/functions/_shared/activityFiles/stream.ts` (`NormalizedActivity`, `isStepSport`),
  `fitDetail.ts`, `src/api/activityDetail.ts` (`getActivityDetail`, `activityDetailKeys`),
  `src/features/shared/hooks/useActivityDetail.ts`, `src/lib/activityDetail.ts` (`buildActivityDetail`,
  `lapsWithMetrics`, `DetailLap`, `LapMetrics`), `supabase/functions/_shared/domain/lapMetrics.ts`,
  `supabase/functions/_shared/domain/hyroxLaps.ts` (`lapsForActivity`, `proposeLaps`), `src/lib/seanceHyrox.ts`.
- Zones : `src/api/zoneModels.ts` (`getBoundsAt`), `useZoneBoundsAt`, `src/api/references.ts` (FCmax).
- UI existante : `src/features/coach/components/hyrox/` (`RacesView`, `RaceSheet`, `RaceCompare`, `RaceFormDrawer`,
  `RunsView`), page coach `CoachHyroxPage` (`?view=`), onglets `ContextBar.tsx:53`, page athlète `/athlete/hyrox`,
  graphique `src/features/shared/components/seance/SeanceChart.tsx` (SVG maison, FC par zone, pictos via
  `StationIcon`), pictos `src/features/shared/components/HyroxPicto.tsx` (`HyroxPicto`, `hyroxStationOf`,
  `hyroxPictoColor`). Derniers portages de maquettes (P43, ex. commit `54084e8`) : même façon de faire.

---

## 2. L'existant, exactement (vérifié le 13 nov. 2026)

- `hyrox_results` : 8 runs `run_1_s…run_8_s`, stations `ski_s, sled_push_s, sled_pull_s, bbj_s, row_s, farmers_s,
  lunges_s, wall_balls_s`, `roxzone_total_s`, `roxzone_splits jsonb` (toujours null), `total_s`, `format`
  (`solo|doubles|relay|sim_full|sim_34|sim_half`), `division` (13 valeurs), `is_official`, `status`,
  `rank_overall`, `participants_overall`, `rank_age_group`, `participants_age_group`, `top_pct_overall`,
  `roxzone_rank`, `roxzone_top_pct`, `roxzone_cause`, `penalties_s`, `activity_url` (texte libre, non affiché),
  `athlete_comment`, `coach_comment`, `source` (`manual|import`). RLS `hr_*` : `athlete_id = auth.uid() OR
  is_coach_of(athlete_id) OR admin`. Tables HYROX hors staff.
  → **Aucun lien vers une activité montre.** Les colonnes ajoutées le 01/11 (`top_pct_overall`, `roxzone_*`) manquent
  dans le type TS `HyroxResult` (seulement dans `AxesEditor.tsx` `HyroxResultExt`) : à remettre dans le type.
- `hyrox_reference_segments` : **complète** (source « pyrox S7-S9 ») : 12 divisions × 5 brackets (`all`, `sub70`,
  `70_80`, `80_90`, `90_plus`) × 19 segments (`run_1…run_8`, 8 stations, `roxzone_total`, `run_total`, `total`),
  p1/p5/p10/p25/p50/p75/p90 tous remplis. `percentile()` marche donc partout. Brackets = tranches de **10 min**.
- `hyrox_race_plans` : table présente (`result_id`, `target_total_s`, `targets jsonb`), **aucune API ni UI**.
- Montre : `provider_activities` (résumé, `device_name`, `sport`), `activity_streams` (une ligne par activité :
  `t[]`, `hr smallint[]`, `speed[]`, `dist[]`, `cadence real[]`, `watch_laps jsonb`, `device`…),
  `activity_laps` (tours Agon : `position, start_s, end_s, name, exercise_id, origin watch|agon_proposal|manual,
  status proposed|validated, needs_review`). Écriture uniquement par RPC (`activity_detail_upsert`,
  `save_activity_laps`). Lecture via `activity_detail_visible(athlete, source)` : si le partage montre → coach est
  refusé, le coach ne voit pas le détail.
- **Cadence** : `toStepsPerMinute` ne double la cadence que si `isStepSport(sport)`. Une séance HYROX enregistrée en
  `training`/`hiit`/`sport_N` garde la cadence d'un seul pied → **× 2 pour les runs** dans le calcul (§4).
- Aucune génération d'image ni `navigator.share` dans le front aujourd'hui.

---

## 3. Phase A — Backend

### A1. Migration `supabase/migrations/20261114xxxxxx_hyrox_result_activity.sql` (additive, sûre pour `main`)

```sql
ALTER TABLE public.hyrox_results
  ADD COLUMN activity_id uuid REFERENCES public.provider_activities(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX hyrox_results_activity_uniq ON public.hyrox_results(activity_id) WHERE activity_id IS NOT NULL;
ALTER TABLE public.hyrox_results DROP CONSTRAINT IF EXISTS hyrox_results_source_check;  -- vérifie le nom réel
ALTER TABLE public.hyrox_results ADD CONSTRAINT hyrox_results_source_check CHECK (source IN ('manual','import','watch'));
```

Plus une RPC `link_hyrox_result_activity(p_result uuid, p_activity uuid)` (`SECURITY INVOKER`, `p_activity` null =
délier) qui refuse si l'activité n'appartient pas au même `athlete_id` que le résultat, et passe par la RLS existante
(`hr_update`). Pas de nouvelle policy.

Procédure (`.claude/skills/migration-bdd`) : test à blanc `BEGIN; … ROLLBACK;` avec `SET LOCAL ROLE authenticated` +
`set_config('request.jwt.claims', …)` (athlète, coach référent, co-coach, autre coach → refus, staff → refus) dans
`supabase/tests/hyrox_result_activity.sql`. **Demande à Hugo avant d'appliquer** (`supabase db query --linked -f`,
jamais `db push`), vérifie par une requête en lecture, régénère `src/integrations/supabase/types.ts`.

### A2. API `src/api/hyrox.ts` (seul endroit qui parle à Supabase pour ça)

- `linkHyroxResultActivity(resultId, activityId | null)` → RPC ; invalide `hyroxKeys.result(id)` + `invalidateHyrox`.
- `suggestActivitiesForResult(result)` : activités de l'athlète avec `local_date` = date de la course ±1 jour,
  triées par |durée − total_s| (lecture `provider_activities`, colonnes `id, started_at, local_date, sport,
  duration_s, device_name, source`).
- `createHyroxResultFromActivity(activityId, { division, format: 'sim_full', date, event_name })` : construit le
  `HyroxResultInsert` depuis les tours **validés** (§4.1) avec `is_official=false`, `source='watch'`,
  `activity_id` rempli. Refuse si les tours ne donnent pas 8 runs + 8 stations dans l'ordre.
- `getRacePlanForResult(resultId)` (lecture `hyrox_race_plans` par `result_id`, sinon `null`).
- Remettre `top_pct_overall`, `roxzone_rank`, `roxzone_top_pct`, `roxzone_cause`, `activity_id` dans `HyroxResult`.
- Clés : réutilise `hyroxKeys` ; ajoute `hyroxKeys.analysis(resultId) = ['hyrox', '_analysis', resultId]` si besoin
  d'un cache combiné, invalidé par `invalidateHyrox`.

Pas de table de cache pour l'analyse : elle se calcule à l'affichage (données petites, calcul pur, rapide).

### A3. Calcul pur `supabase/functions/_shared/domain/hyroxRaceAnalysis.ts` (+ `__tests__/hyroxRaceAnalysis.test.ts`)

Entrée :
```ts
analyzeHyroxRace(input: {
  result: HyroxResult;                       // temps = vérité (officiel ou tours validés)
  refs: RefLookup;                           // pickRef
  watch: null | { t: number[]; hr: (number|null)[]; cadence: (number|null)[]; sport: string|null;
                  laps: { start_s: number; end_s: number; name: string|null; status: string }[];
                  device: string|null; source: 'garmin'|'coros'|string };
  zones: null | { sv1: number; sv2: number; fcMax: number|null };   // bornes du modèle 3 zones à la date
  plan: null | HyroxPlanTargets;
  previous: HyroxResult | null;              // course précédente de la même division
}): HyroxRaceAnalysis
```
Sortie (tout `null` si la donnée manque, jamais 0) : `segments` (17 lignes + passages Roxzone de la frise),
`watchStats`, `constats` (≤ 3), `costTopTwo`, `levers` (cascade athlète), `possibleTotal_s`, `priorities` (coach),
`indicators` (5 cartes coach), `bracket`, `bracketLabel`, `typology`. Détail des règles au §4. Exporte aussi
`compareEvolution(results[], analyses[])` pour la planche Évolution (§6.3).

Tests (fakes, pas de base) : une course « Lyon » complète, une sans montre, une montre sans tours validés, une
cadence en pied unique (× 2), une simulation, des refs manquantes → « — ». Vérifie les nombres de la maquette au §8.

---

## 4. Règles de calcul (sans IA)

### 4.1 Aligner la montre sur la course
- Les **temps** viennent toujours du résultat (`run_i_s`, stations, `roxzone_total_s`). La montre ne fournit que FC
  et cadence.
- Fenêtres : tours `activity_laps` **validés**, classés avec `hyroxStationOf(name)` : `course` → run, une station →
  station, `roxzone`/repos → transition. Il faut 8 runs et 8 stations dans `RACE_ORDER`. Sinon : pas de stats
  montre, bandeau « Tours de la montre à vérifier » + lien vers la séance (`/athlete/program/activity/:id` ou
  `/coach/athletes/:id/seance/:activityId`).
- Les écarts entre tours (ou tours transition) = passages Roxzone de la frise (15 passages). Si absents, répartir
  `roxzone_total_s` en 15 parts égales pour le **dessin** seulement.
- Cadence des runs : si `!isStepSport(sport)` → × 2. Ignorer les cadences < 100 pas/min après correction.

### 4.2 Par segment (montre)
FC moyenne, FC max, `% Z3` = part des secondes avec `hr ≥ sv2`, cadence moyenne (runs seulement), zone de la FC
moyenne (Z1 < sv1 ≤ Z2 < sv2 ≤ Z3).

### 4.3 Course compromise
- Allure fraîche = **run 1 de la course** (décision validée 13 nov.). `gap_i = run_i − run_1` (s/km, un run = 1 km).
- Coût de la station *k* (k = 1..7) = `run_{k+1} − run_1`. Moyenne des 7 = « Course compromise ». Pire = max.
- `costTopTwo` (athlète, écran Runs) = les 2 runs (2..8) au plus grand `gap` → stations qui les précèdent → phrase
  « Ce qui te coûte le plus : {art. station A} et {art. station B}. » (articles : le SkiErg, le sled push, le sled
  pull, les burpees, le rameur, les farmers carry, les fentes, les wall balls). Sous-texte : « Les runs qui suivent
  sont les plus lents (+a et +b s/km), ta cadence descend à {cadence run 8} pas/min et ton cœur monte plus pour la
  même allure. » (les 2 dernières propositions seulement si la montre est là et que la règle est vraie : cadence
  run 8 < run 1 − 4 ; efficacité run 8 < run 1).

### 4.4 Indicateurs coach (5 cartes)
1. **Course compromise** : `+moyenne s/km`, « Pire après {station} : +x s/km », mini-barres des 7 coûts, rappel
   course précédente.
2. **Dérive cardiaque** : efficacité d'un run = `(1000 / run_s × 60) / FC_moy_run` (mètres par battement) ;
   `(eff8 / eff1 − 1) × 100` en %. Ligne des 8 valeurs.
3. **Récupération en Roxzone** : pour les stations 1..7, `max(FC des 5 dernières s de la station) − FC à +60 s
   après la fin`. Moyenne ; « Le moins bien après {station} : −x bpm ».
4. **Au-dessus de SV2** : secondes avec `hr ≥ sv2` sur toute la course, en `35 min 10 s` + % du chrono.
5. **Chute de cadence** : par run 2..8, cadence des 60 premières s vs cadence moyenne du run 1 ; pire station ;
   « Retour en … » = temps jusqu'à ce que la moyenne glissante 30 s revienne à ≥ cadence run 1 − 2 (sinon « — »).
Sans montre ou sans zones : la carte affiche « — » et « Associe la séance de ta montre » (ou « Zones à régler »).

### 4.5 Références, position, profil
- Bracket = `bracketOf(total_s)` de **cette** course ; libellé `Women · 1:10–1:20` (sub70 « moins de 1:10 »,
  70_80 « 1:10–1:20 », 80_90 « 1:20–1:30 », 90_plus « plus de 1:30 »), division via `REFERENCE_DIVISION`.
  ⚠ Les maquettes écrivent « Women Open 1:15–1:20 » : **remplace par le vrai libellé du bracket**.
- Position d'un segment = `percentile(value, ref)` affichée « top x % » (0 = meilleur). Couleur : ≥ 75 rouge
  `#FF3B1F`, sinon texte normal. Position globale = `top_pct_overall` ou `rank/participants`.
- Simulations (`is_official=false`) : exclues des records (règle §7.4) ; la position est affichée avec la mention
  « repère » (voir §9 Q1). Source des références = colonne `source` (« pyrox S7-S9 »), pas « RoxHype » en dur.
- Profil = `typology()` → « Profil hybride · course et stations au même niveau » / « coureur » / « puissant ».

### 4.6 Constats athlète (écran 1, 3 au plus)
Candidats, dans cet ordre de priorité, gardés si vrais :
1. pire `gap` ≥ 15 s/km → grand chiffre `+31 s/km` rouge : « Après {les fentes}, ton {dernier km | run n} a ralenti
   de 31 s/km par rapport au premier. »
2. `% Z3 des stations` ≥ 50 → `82 %` rouge Z3 : « Part des stations passée en Zone 3 Haute intensité, au-dessus de
   {sv2} bpm. » (montre requise)
3. Roxzone − p50 ≥ 30 s → `+46 s` orange : « Roxzone : 6 min 17 s, soit 46 s de plus que la médiane de ton niveau. »
4. puis les codes de `alerts()` (pacing, early_drop, late_fade, too_safe, penalties) avec leurs textes existants.

### 4.7 Où gagner du temps (athlète, cascade)
Leviers : Roxzone si `> p50` ; chaque station avec `temps − p50 ≥ 10 s` ; runs : `Σ max(0, run_i − p50 run_i)` si
≥ 10 s, libellé « Runs a à b » (premier → dernier run au-dessus de la médiane). Tri décroissant. `possible = total −
Σ gains`. Texte : « 1 min 47 s à gagner sur 4 points, en revenant à la médiane de ton niveau. » + note « {stations
au niveau} : déjà au niveau ou devant. »

### 4.8 Leviers coach (priorités)
Réutilise `stationPriorities(result, pickRef)` (ne recode pas la formule). Affiche : rang, picto, nom, raison
calculée (FC moy de la station si la plus haute ; « x % du chrono · récupération −y bpm » pour la Roxzone ; « Cadence
du run suivant −z pas/min » ; etc.), `+gain s · poids w` et barre = score relatif, proposition de travail (table
statique `HYROX_WORK_PROPOSALS` par clé dans `src/lib/hyrox/workProposals.ts`, textes du §6.2, les autres à rédiger
dans le même style et à faire relire à Hugo). Levier montre en plus : « Course après {station} » si coût ≥ 20 s/km
et station pas déjà dans la liste, badge `INDICE MONTRE`, poids `RUN_AFTER_STATION_WEIGHT = 0.6` (§9 Q4).

---

## 5. Phase B — Navigation

- Athlète : nouvelle route `/athlete/hyrox/courses/:resultId` (`?tab=course|runs|gains`, défaut `course`) et
  `/athlete/hyrox/courses/:resultId/partager`. Toucher une course dans l'onglet Courses ouvre l'analyse. Retour =
  « HYROX · Courses ». Sur ordinateur athlète, même contenu centré, largeur max 480 px (pas de maquette dédiée).
- Coach : `CoachHyroxPage` `?view=courses&race=<id>` = **Analyse** (remplace le contenu de `RaceSheet` ; garde la
  section Commentaires de `RaceSheet` sous le tableau, elle n'est pas dessinée mais ne doit pas disparaître) ;
  `?view=courses&evolution=1` = **Évolution** (bouton « Évolution » dans `RacesView` dès 2 courses). Fil d'Ariane
  `HYROX › Courses › {course} · Analyse` / `HYROX › Courses › Évolution`, onglet « Courses » actif.
- Associer la montre : sur l'analyse (les deux côtés), si `activity_id` est vide : carte « Associer la séance de ta
  montre » → liste `suggestActivitiesForResult` (date, durée, appareil) → `linkHyroxResultActivity`. Depuis une
  séance HYROX réalisée coach (écran existant `HyroxCoachOrdi`), bouton secondaire « Créer la course (simulation) »
  → `createHyroxResultFromActivity`.

Hook unique `useHyroxRaceAnalysis(resultId)` (dans `src/features/shared/hooks/`) qui combine `useHyroxResult`,
`useHyroxReferences`, `useActivityDetail(result.activity_id)`, `useZoneBoundsAt(athleteId, result.date)`, FCmax,
plan, course précédente, et appelle `analyzeHyroxRace`. Les composants ne font aucun calcul.

---

## 6. Phase B — Écrans (copie des maquettes)

Ouvre chaque `.dc.html` de `docs/maquettes/hyrox-analyse/` dans le navigateur et reproduis-le **au pixel près**
(mêmes tailles de texte, espacements, couleurs, rayons). Les chiffres viennent du calcul. Tokens : fond `#0E0C0A`,
surfaces `#1E1A16` / `#27221D`, bordures `rgba(231,211,168,0.10)` / `0.18`, texte `#FFF` / `#B9AE9C` / `#8E8780`,
or `#FFC933`, OK `#66F03C`, alerte `#FF9500`, erreur `#FF3B1F`. HYROX : run `#FFB54D` (barre run à 42 %
d'opacité), station `#FF9500`, wall balls `#FF7A45`, Roxzone `#8E8780`. Zones Z1 `#66F03C` Z2 `#FF9500` Z3 `#FF3B1F`.
Cadence `#2EE6C5` (cyan), allure bleu `#33B5FF`. Polices : Archivo (titres, 125 %, majuscules,
graisse 300), Geist (texte), Geist Mono (chiffres, libellés en capitales espacées). Pictos : `HyroxPicto`.

### 6.1 Athlète téléphone (`HyroxAnaTel`)
En-tête commun : retour « HYROX · Courses », bouton carré 36 px « partager » (ouvre l'écran 4), onglets internes
`COURSE · RUNS · GAINS` (segmenté, actif fond or 16 %). Barre du bas athlète, onglet HYROX actif.
1. **Le film de ta course** : puces `Compétition` (rouge plein) / `Simulation` (orange) + `Women Open` ; titre
   (Archivo 24) ; date ; chrono Geist Mono 50 px ; puce `Record` + « 1 min 18 s sous ton objectif » (objectif = plan
   lié, sinon ligne masquée) ; à droite `RANG 142 / 611 · Top 23 %` ; puce profil. Carte « FC » : courbe FC (115 →
   FC max) colorée par zone + pointillés SV1/SV2, frise des segments à l'échelle du temps (runs numérotés, stations
   pleines, Roxzone trait gris 4 px), pictos sous les stations, axe 0:00 → total. Toucher un segment = surbrillance
   or + bulle (« RUN 8 · APRÈS LES FENTES », temps, allure `5'02 /km`, FC + puce zone, cadence, « +31 s/km par
   rapport à ton run 1 »). Légende Run / Station / Roxzone / Z1 Z2 Z3. « Touche un segment pour voir son détail. »
   Puis « 02 — 3 constats » (§4.6) en cartes : grand chiffre coloré 24 px à gauche (84 px), texte 13 px.
   Sans montre : pas de courbe, frise seule + carte « Associer la séance de ta montre ».
2. **Tes runs** : segmenté `Cette course / Évolution` (Évolution = mêmes barres moyennes par course, à faire
   simple). Carte « ALLURE PAR KM » : 8 barres (plus haut = plus lent), échelle 4:00 → 5:12, pointillé blanc
   « Allure fraîche 4'31 (run 1) », écart au-dessus de chaque barre (`réf.` pour le run 1), les 2 pires en couleur
   pleine + écart rouge ; sous chaque barre le picto de la station d'avant (drapeau pour le run 1) + numéro.
   « Sous chaque barre : la station juste avant. » Puis mini-lignes alignées CADENCE (pas/min) et FC MOYENNE (points
   colorés par zone), valeurs du run 1 et du run 8. Carte de synthèse orange 12 % (§4.3) avec les 2 pictos.
   Sources : « Allures : résultat officiel · Garmin [appareil] ».
3. **Gains** : « TON CHRONO 1:18:42 › POSSIBLE 1:16:55 » (vert 40 px) + phrase §4.7 ; carte cascade
   (barre grise du chrono, marches par levier avec `−46 s`, barre verte du possible, échelle coupée indiquée) ;
   liste des leviers (picto, nom, `6:17 · médiane 5:31`, `−46 s` vert) ; note références ; bouton principal
   « En parler à {prénom coach} » (ouvre une feuille pour écrire `athlete_comment`, visible par le coach) ; lien
   « Ajouter à mon plan de course » **masqué** tant que l'UI des plans n'existe pas (§9 Q3).
4. **Carte à partager** (`/partager`) : aperçu 300 × 533 (rendu final **1080 × 1920 PNG**) : logo Agon (cercle fin
   or + AGON), puce HYROX, nom de la course, `14.09.2026 · WOMEN OPEN`, chrono 54 px, puce `Record perso` + rang,
   mini-frise (+ courbe FC si activée), `FC moy. 177 bpm · Garmin [appareil]`, grille 2 colonnes des 8 stations
   (picto + nom + temps), `Course 38:55 · Stations 33:30 · Roxzone 6:17`, pied « Coaché par {coach} · Allure moy.
   4'52 /km ». Options : Fond `Sombre / Clair` (clair : fond `#F4EFE6`, textes `#0E0C0A / #4A4238 / #7A7166`),
   interrupteur « Afficher la FC » (masque courbe + ligne FC). Boutons : **Partager** (principal) =
   `navigator.share({ files: [png] })` si `navigator.canShare`, sinon téléchargement ; **Enregistrer l'image**
   (secondaire) = téléchargement. Génération dans `src/lib/hyrox/shareCard.ts` : rendu d'un composant dédié hors
   écran à 1080 × 1920 puis export PNG (voir §9 Q2 pour la librairie), polices embarquées. Aucun envoi serveur.
   « Record perso » seulement si meilleure course officielle de la division.

### 6.2 Coach ordinateur — Analyse (`HyroxAnaCoachOrdi`, cadre coach existant)
- Sous-onglets `COURSES · STATIONS · RUNS · RADAR · TESTS` à droite du fil d'Ariane.
- **Bandeau** teinté HYROX 10 % avec liseré gauche 3 px : puces type + division + date ; titre ; source (« Garmin
  [appareil] · pas de classement » pour une simulation, « Résultat officiel » sinon) ; 4 KPI séparés par filets :
  `CHRONO 1:21:05` (+écart au record), `POSITION Top 17 %` (+ « Women · réf. {source} »), `VS PLAN DE COURSE +1:35`
  orange (masqué sans plan), `PROFIL Hybride` (course top x % · stations top y %).
- Ligne « COMPARER À » segmentée `Course précédente · {nom} | Plan de course | Médiane {bracketLabel}` (change la
  colonne Écart et le pointillé de l'allure) + à droite les alertes `alerts()` (« 1 alerte · Roxzone 7,6 % du chrono
  (seuil 7 %) »).
- **01 — Frise de course** (pleine largeur) : rangée de pictos des stations, bande des 17 segments (R1…R8, stations,
  Roxzone grise), puis 3 courbes alignées sur le même axe temps : FC (par zone, lignes SV1/SV2/FC max à droite),
  allure des runs (bleu, plan en pointillés), cadence (cyan). Survol d'un segment = colonne or + bulle (Temps, Écart
  médiane, Écart plan, FC moy / max, Cadence, Coût vs allure fraîche). Base : étendre `SeanceChart` plutôt que
  réécrire.
- **02 — Ce que dit la montre** : 5 cartes en grille (§4.4), titre 13 px, grand chiffre 26 px coloré, phrase,
  mini-graphe 56 px, ligne de comparaison grise. Note « Garmin [appareil] + Règles de calcul Agon · constats
  calculés, sans IA ».
- **03 — Leviers · quoi travailler** : lignes (rang, picto 40 px, nom + raison, `+29 s × 1 = 29,0` + barre, proposition,
  bouton). Bouton **principal** « Ajouter au programme » sur la 1re ligne seulement, secondaires sur les autres
  (action : §9 Q5). Propositions de la maquette : Wall balls « 2 séances / semaine : 3 × 30 wall balls juste après
  1 km au seuil » ; Roxzone « Répéter les transitions : 6 × (entrée de station + sortie en courant) en fin de
  séance » ; Sled push « 1 séance / semaine : sled lourd 4 × 25 m + force jambes (squat, fentes) » ; Course après
  fentes « Compromised running 2 × / semaine : 50 m de fentes + 1 km à allure course ».
- **04 — Les 17 segments** (repliable « Replier ») : en-têtes groupés par source (COURSE · RÉSULTAT OFFICIEL ou TOURS
  GARMIN VALIDÉS | RÉFÉRENCE · CALCUL AGON | MONTRE · GARMIN [APPAREIL] | CALCUL AGON) ; colonnes N°, Segment (picto +
  « après {station} » pour les runs), Temps, Plan, Écart (vert −, rouge +), Médiane, Position (jauge + « top x % »),
  FC moy., FC max, % Z3, Cadence (runs), Coût run suiv. (stations, orange ≥ 25, rouge ≥ 35) ; ligne Total ; segment
  survolé surligné. Sources en pied.

### 6.3 Coach ordinateur — Évolution (`HyroxAnaCoachEvolution`)
- Titre « ÉVOLUTION HYROX », sous-titre des courses, filtre `Toutes (n) | Officielles (n)`.
- **01** : graphique du chrono par course (axe inversé, plus haut = plus rapide, points rouges officiels / orange
  simulations, valeurs) + point estimé pointillé pour la prochaine compétition. Carte « CHRONO ESTIMÉ · {compétition}
  {date} » + puce `J-x` : fourchette `predictChrono` (or 30 px), valeur centrale, fiabilité depuis
  `getHyroxCalibration` (« 4 courses sur 5 dans la fourchette »), détail Course / Stations / Roxzone avec la méthode,
  encart « Si {2 premiers leviers} rejoignent la médiane : −1:11 », source « Calcul Agon · tests du … au … ».
- **02** : parts Course / Stations / Roxzone par course (barres empilées, Roxzone élargie ×1,6 et mention) ; coût de
  la course compromise par course (barres) ; efficacité des runs (mètres par battement run 1 → 8, une ligne par
  course, « — » sans montre).
- **03 — Position par station** : 10 petits graphes (8 stations, Runs, Roxzone) : position par course, médiane en
  pointillé, bande verte = top 35 %, « top x % » dernière course, variation en points, temps successifs.

---

## 7. Phase C — Doc, nouveautés, roadmap

- `docs/HYROX_FEATURE.md` : nouvelle section « Analyse de course » (règles §4), corrige §7/§8 périmés (références
  complètes pyrox), lien montre ↔ résultat.
- `docs/DECISIONS.md` (en bas) : allure fraîche = run 1 ; comparaison au bracket de la course ; analyse calculée à
  l'affichage, sans IA ; image générée sur l'appareil, rien côté serveur.
- `src/data/releaseNotes.ts` : une entrée `kind: "feature"` (« Analyse de course HYROX : la montre et le résultat
  côte à côte, où gagner du temps, carte à partager »).
- Roadmap : `node ~/agon-roadmap/bin/roadmap.mjs start T-analyse-de-course-hyrox-croiser-resultat` au début, `done …
  --note "commit …"` à la fin.
- `rgpd-check` : `activity_id` ne crée pas de nouvelle donnée ; la carte est générée localement, FC masquable.

---

## 8. Recette (avec Léa Démo)

Données de la maquette (à mettre dans le test du calcul, et dans `scripts/seed-demo.mjs` si tu ajoutes une démo) :
- **HYROX Lyon** 14/09/2026, Women, officielle, 1:18:42, rang 142 / 611. Runs `271, 284, 290, 293, 295, 297, 303,
  302` ; stations `290, 220, 295, 270, 295, 110, 245, 285` ; Roxzone `377`. Attendus : écarts au run 1
  `0, 13, 19, 22, 24, 26, 32, 31` ; 2 pires runs = 7 et 8 → « les farmers carry et les fentes ».
- **Simulation** 07/11/2026, 1:21:05 : runs `278, 303, 302, 290, 306, 301, 314, 318`, stations `284, 238, 306, 276,
  292, 114, 256, 315`, Roxzone `372`. Attendus : coûts `25, 24, 12, 28, 23, 36, 40`, moyenne `+27 s/km`, pire =
  Lunges `+40`.
- **Paris** 23/03/2026 : runs `285, 312, 318, 310, 322, 316, 320, 325` (coût moyen `+33`).
- Les médianes/FC de la maquette sont inventées : avec les vraies références pyrox, les gains et le « possible »
  changeront, c'est normal. Ce qui doit tenir : règles, mise en page, textes.

Checklist : `npm run check` vert ; tests du calcul ; script SQL de la RPC ; captures téléphone 390 px et ordi
1440 px comparées aux `.png` ; cas sans montre, sans zones, coach sans accès au détail montre, cadence pied unique,
simulation ; partage testé sur Safari iOS (fichier) et Chrome ordi (téléchargement) ; aucune erreur console.

---

## 9. Questions à poser à Hugo avant de coder (avec réponse par défaut)

1. **Simulation et position** : afficher « top x % » sur une simulation avec la mention « repère » (défaut), ou « — »
   comme le veut la règle §7.4 ?
2. **Image** : ajouter la dépendance `html-to-image` (défaut, ~10 ko) ou dessiner la carte à la main sur un
   `<canvas>` (aucune dépendance, plus long) ?
3. **« Ajouter à mon plan de course »** (athlète) : masqué tant que les plans n'ont pas d'UI (défaut) ?
4. **Levier « Course après {station} »** (montre) : poids 0,6 (défaut) ?
5. **« Ajouter au programme »** (coach) : ouvrir l'onglet Programmation avec la banque filtrée sur l'exercice de la
   station et la proposition copiée en note (défaut), ou créer directement un bloc dans la semaine en cours ?
6. **Athlète sur ordinateur** : contenu téléphone centré 480 px (défaut) en attendant une maquette ?
