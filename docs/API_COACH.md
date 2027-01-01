# API coach — assistant IA

Cette API permet à ton assistant IA (Claude, sur ton ordinateur) de lire les
données de tes athlètes pour t'en faire des analyses, synthèses et
visualisations, et de planifier avec toi. Il n'inscrit rien sans ton accord :
- par défaut, il **dépose** une proposition qui t'attend dans Agon (badge
  « Claude » en haut de la fiche de l'athlète) ; rien ne change pour
  l'athlète tant que tu ne l'as pas appliquée ;
- quand tu lui dis de l'inscrire directement, il **l'applique** lui-même.

Dans les deux cas, tout ce qui a été inscrit **s'annule** : Agon garde l'état
d'avant, et « Annuler » (dans le panneau Claude, ou en le demandant à
l'assistant) remet tout comme avant. Ce que l'athlète a réalisé entre-temps
(une séance faite) n'est jamais effacé.

## Démarrer

1. Dans Agon : **Paramètres → Assistant IA (Claude) → Générer une clé**.
   La clé (`agon_…`) n'est affichée qu'une fois : copie-la.
2. Donne à ton assistant la clé, l'adresse de base et le mode d'emploi
   téléchargeable dans les Nouveautés. Il faut un Claude qui peut lancer des
   commandes sur ton ordinateur (Claude Code) : Claude dans le navigateur
   (claude.ai) ne peut pas envoyer l'en-tête d'authentification.

   Adresse de base :

```
https://mxbfnkkbtmbrauvqplrt.supabase.co/functions/v1/coach-api
```

Chaque requête porte l'en-tête :

```
Authorization: Bearer agon_xxxxxxxx
```

Une clé perdue ne se récupère pas : révoque-la et génère-en une autre.

## Qui est visible

Seuls apparaissent les athlètes **rattachés à toi** qui ont **accepté le
traitement de leurs données par l'IA** sous le texte qui nomme ton assistant
(en vigueur depuis le 30 octobre 2026). Un athlète absent de la liste n'a pas
donné cet accord, ou l'a donné sous l'ancien texte qui ne nommait que Google
Gemini : il peut l'activer dans son profil, section Confidentialité.

Ce que l'assistant reçoit : prénom, séances et charges réalisées, séances
énergétiques (durée, distance, RPE), thèmes du jour que tu as posés,
compétitions, tests (valeurs mesurées), événements du calendrier de l'athlète
(dates et titre), bien-être, poids, blessures (zones, dates, statut et étape de résolution), records,
objectifs, données de montre autorisées. Jamais le texte libre écrit par
l'athlète sur ses séances, ses tests, ses compétitions ou ses blessures.
Deux exceptions, nommées dans le texte de consentement : le titre de ses
événements de calendrier, et les notes qu'il tape sur les blocs d'une séance
d'énergie (`notes_blocs`, accord du 28/12/2026).
Tes prochains rendez-vous avec lui, sous l'accord du 31/12/2026 (voir
« Rendez-vous »). Ton agenda Google ne part jamais.
Les données Garmin ne sont jamais transmises à une IA (COROS non plus, par
précaution). `/summary` le dit à l'assistant : `montre.sources_exclues`
(`["coros", "garmin"]`) et `montre.sources_exclues_note`, pour qu'une liste
`montre.activites` vide ne soit pas lue comme « aucune sortie ». Seuls les
noms des sources sont transmis : ni nombre, ni date d'activité.

Les records (`records`) sont datés du jour de la séance où ils ont été battus,
même si l'athlète la valide le lendemain (avant le 10/12/2026, ils prenaient
le jour de la validation).

**Jamais de valeur issue d'une montre** (22/12/2026), même recopiée ailleurs :
- `bien_etre[].sommeil_h` : heures déclarées par l'athlète seulement, sinon
  `null`. Pour les saisies d'avant, dont l'origine n'était pas notée, `null`
  dès que l'athlète a (ou a eu) une montre reliée. `sommeil` (note de 1 à 5)
  reste une déclaration.
- `allures` et `cibles_allure` : une VC calculée avec un effort relevé dans une
  sortie n'est pas utilisée ; elle est estimée depuis la VMA (`estimee`), ou
  absente.
- Le feu du bilan hebdo (calculé avec la VFC et la FC de repos) ne sort plus.

**Détails santé** (bloc `details_sante` de `/summary`) : seulement pour un
athlète qui a accepté le texte IA du 15 novembre 2026. Sans cet accord, le bloc
est absent et le reste du résumé est inchangé ; l'athlète peut le donner dans
son profil, section Confidentialité.

| Champ | Contenu |
|---|---|
| `matin[]` | `date`, `envie` (1-5), `douleur` (0-10, la zone la plus forte), `douleur_zones` (zone → 1-10), `courbatures_zones` (zone → 1 légère, 2 marquée, 3 intense), `malade` (oui/non). Jours sans aucune de ces réponses omis. |
| `suivi_blessures[]` | Douleur notée pour une blessure déclarée : `date`, `zone` de la blessure, `douleur` (0-10), `apres_seance` (notée en fin de séance). |
| `bilans_hebdo[]` | Bilans envoyés dont la semaine touche la période : `semaine_du`, `envoye_le`, `notes` (`semaine`, `energie`, `motivation`, `charge_de_vie` — 5 = légère —, `nutrition`, de 1 à 5), `engagements` (tenu / en_partie / pas_tenu, sans leur texte), `blocage` (moi / programme / vie), `douleur` (`zone`, `type`, `niveau`), `retour_coach` (tu as répondu), `reaction_au_retour`. |

Zones de courbatures : `epaules`, `pectoraux`, `abdos`, `biceps`,
`avant_bras`, `quadriceps`, `tibias`, `trapezes`, `epaules_arr`, `dorsaux`,
`lombaires`, `triceps`, `avant_bras_arr`, `fessiers`, `ischios`, `mollets`.
Zones de douleur : `cou`, `nuque`, `epaule`, `coude`, `poignet_main`, `thorax`,
`haut_dos`, `abdomen`, `lombaires`, `hanche`, `fessier`, `cuisse`, `ischios`,
`genou`, `tibia`, `mollet`, `achille`, `cheville_pied`.
Jamais transmis : la note de blessure du matin, la note de suivi, les phrases du
bilan (engagements, « ce qui a marché », « ce qui a bloqué », mot au coach) et
ton commentaire de retour.

`evenements.vie[]` (`/summary`) : événements de vie de l'athlète sur la
période, `id`, `du`, `au`, `titre`, `type`, `indisponible`. L'`id` sert à
`update_life_event` et `delete_life_event`.

Chaque lecture est journalisée.

## Routes

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/athletes` | Athlètes visibles (id, prénom) |
| GET | `/athletes/:id/summary?from=AAAA-MM-JJ&to=AAAA-MM-JJ` | Données d'une période (28 jours par défaut, 90 max) |
| GET | `/athletes/:id/bilan?from=AAAA-MM-JJ&to=AAAA-MM-JJ` | Bilan chiffré d'une période (par défaut les 4 semaines qui suivent le « Début du coaching », 90 jours max) |
| GET | `/athletes/:id/program` | Programme en cours, avec les ids à citer dans les propositions, et les séances énergétiques des 4 prochaines semaines (`seances_energie`) |
| GET | `/athletes/:id/periodisation` | Macrocycles, mésocycles, cycles et semaines, compétitions et tests, avec leurs ids |
| GET | `/athletes/:id/fiches` | Fiches de ta banque et fiches perso de l'athlète, celles qu'il a déjà (et vues ou non), celles rattachées à ses séances |
| GET | `/athletes/:id/habitudes` | Suivi activé ou non, habitudes et assiduité (jours cochés sur 7 et 28 jours) |
| GET | `/rendez-vous?athlete_id=…` | Tes prochains rendez-vous : date, titre, état, lien (sans `athlete_id` : tous tes athlètes) |
| POST | `/fiches` | Déposer dans ta banque une fiche fabriquée par l'assistant (PDF ou image) |
| DELETE | `/fiches/:id` | Retirer une fiche déposée par l'assistant, tant que personne ne l'a reçue |
| POST | `/athletes/:id/drafts` | Déposer une proposition |
| GET | `/drafts?status=pending\|applied\|rejected\|undone&athlete_id=…` | Propositions et leur sort (`&details=1` : avec leurs opérations `ops`) |
| GET | `/drafts/:id` | Une proposition entière : `{ draft: { id, athlete_id, kind, title, body, status, ops, … } }` |
| POST | `/drafts/:id/appliquer` | Appliquer une proposition déposée |
| POST | `/drafts/:id/annuler` | Annuler une proposition appliquée (`{ "forcer": true }` si besoin, voir plus bas) |
| GET | `/exercices?q=squat` | Chercher un exercice dans ta bibliothèque : `[{ name, video }]` (`video` : il a déjà sa vidéo de démo ; `&details=1` : avec `youtube_id`) |
| GET | `/seances-energie?q=vma` | Chercher une séance énergétique dans ta banque (sans `q` : les 50 dernières) |
| GET | `/tests?q=squat` | Chercher un test dans ta banque de tests (nom exact à reprendre dans `create_test`) |

Les écritures passent toutes par une proposition, appliquée par toi ou à ta
demande, et annulable.

### Exemples

```bash
BASE=https://mxbfnkkbtmbrauvqplrt.supabase.co/functions/v1/coach-api
KEY=agon_xxxxxxxx

curl -s -H "Authorization: Bearer $KEY" $BASE/athletes
curl -s -H "Authorization: Bearer $KEY" "$BASE/athletes/<id>/summary?from=2026-10-01&to=2026-10-28"
curl -s -H "Authorization: Bearer $KEY" $BASE/athletes/<id>/bilan
curl -s -H "Authorization: Bearer $KEY" $BASE/athletes/<id>/program
```

## Propositions

Le mode d'emploi demande à l'assistant de **présenter chaque proposition dans
la discussion d'abord**, et de ne la déposer dans Agon que lorsque tu le lui
demandes. Tu valides donc deux fois : en discussion, puis « Appliquer » dans
Agon.

Une proposition a un `kind`, un `title` (120 caractères max) et un `body`
(4 000 max), plus des `ops` sauf pour un axe de travail. 50 opérations maximum.

### Appliquer directement, annuler

Ajoute `"appliquer": true` à la proposition pour qu'elle soit appliquée tout
de suite. Le mode d'emploi demande à l'assistant de ne le faire que quand tu
le lui dis explicitement. Si elle ne s'applique pas (une séance citée a
disparu), rien n'est modifié et elle reste en attente dans Agon.

`POST /drafts/:id/annuler` défait une proposition appliquée. Si le programme
ou les objectifs ont été modifiés depuis, la réponse est `409
modifie_depuis` : annuler effacerait aussi ces modifications. L'assistant te
demande alors confirmation avant de renvoyer `{ "forcer": true }`.

### Axe de travail — texte seul

```bash
curl -s -X POST -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  $BASE/athletes/<id>/drafts -d '{
    "kind": "axe",
    "title": "Sommeil avant les séances de force",
    "body": "Couchée après minuit 4 soirs sur 7 ce mois-ci, et RPE moyen +1,5 le lendemain. Piste : avancer le coucher les veilles de séance lourde."
  }'
```

### Programme

`GET /program` donne les ids de séance, de bloc et d'exercice, et pour chaque
séance `prochaine_occurrence` : le numéro de la prochaine fois qu'elle aura
lieu.

| op | Champs |
|---|---|
| `add_exercice` | `session_id`, `bloc_id`, `position?`, `exercice: { exercise_name (ou exercise_ref), mode?: "classique"\|"libre", libre_text?, comment?, params }` |
| `update_exercice` | `session_id`, `exercice_id`, `a_partir_de` (obligatoire avec `params`), `params?`, `comment?`, `libre_text?` |
| `remove_exercice` | `session_id`, `exercice_id` |
| `set_bloc_instructions` | `session_id`, `bloc_id`, `instructions` |
| `set_exercise_video` | `exercise_name`, `youtube`, `remplacer?` |
| `create_exercise` | `name`, `youtube`, `ref?`, `ex_type?`, `category?`, `equipment?`, `instructions?` |

`a_partir_de` : numéro de l'occurrence de la séance à partir de laquelle la
modification vaut — en général `prochaine_occurrence`. Elle vaut jusqu'à la
prochaine occurrence qui a ses propres valeurs ; les séances déjà faites ne
changent pas.

`params` : `nb_series` (1–20) obligatoire ; `reps`, `reps_max`, `charge`,
`rir`, `tempo`, `reps_mode` (`"EC"` ou `"iso"`) acceptent une valeur seule
(identique pour toutes les séries) ou un tableau (une valeur par série) ;
`charge_unit` : `"kg"` (défaut), `"%RM"` ou `"PDC"`.

`reps_mode` : `"EC"` (défaut) = des **répétitions** comptées, affichées
« 4 × 8 » ; `"iso"` = `reps` en **secondes** de maintien, affichées
« 4 × 30 s ». Il n'y a pas de mode « contacts » : pour la pliométrie, compte
les contacts en répétitions (`reps_mode` `"EC"` ou absent, `reps` = nombre de
contacts) et précise-le dans la consigne (`comment`, ex. « 8 contacts, sol
court »). Ne mets jamais `"iso"` pour des sauts : l'athlète verrait des
secondes.

`set_exercise_video` pose la vidéo de démo d'un exercice de la banque : c'est
elle qu'ouvre le bouton vidéo de l'athlète pendant sa séance. Ne mets pas le
lien dans la consigne (`comment`).

- `exercise_name` : nom exact d'un exercice de la banque (casse ignorée),
  public ou à toi. Aucun ou plusieurs exercices de ce nom → refus.
- `youtube` : ID de 11 caractères ou URL (`watch?v=`, `youtu.be/`, `shorts/`,
  `embed/`). Seul l'ID est gardé.
- Réservé aux coachs certifiés et aux admins Agon : la banque est commune, la
  vidéo vaut **pour tous les athlètes qui ont cet exercice**.
- Une vidéo déjà en place n'est remplacée qu'avec `"remplacer": true` (le refus
  donne l'ID actuel). Même vidéo : rien ne change.
- `POST /drafts/:id/annuler` remet la vidéo d'avant, sauf si elle a été changée
  depuis.
- `GET /exercices?q=…` renvoie `[{ name, video }]` : `video: false` →
  `set_exercise_video` ; exercice absent → `create_exercise`. Avec
  `&details=1` : `[{ name, youtube_id, video }]`.

```bash
curl -s -X POST -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  $BASE/athletes/<id>/drafts -d '{
    "kind": "programme",
    "title": "Vidéos de démo",
    "ops": [{ "op": "set_exercise_video", "exercise_name": "Squat", "youtube": "https://youtu.be/<id>" }]
  }'
```

`create_exercise` ajoute à la banque un exercice qui n'y est pas, **avec sa
vidéo de démo** : l'athlète a le bouton vidéo dès sa séance. Accepté dans les
propositions `programme`, `semaine` et `plan`.

- `name` : 80 caractères. Si un exercice de ta bibliothèque (public ou à toi)
  a déjà ce nom — casse, accents et ponctuation ignorés — refus : utilise
  `set_exercise_video` sur l'existant.
- `youtube` : obligatoire, ID ou URL comme pour `set_exercise_video`.
- `ex_type` : `muscu` (défaut), `halterophilie`, `mobilite`, `plio`, `vitesse`.
  `category`, `equipment` : texte libre (40 car.), `instructions` : 1000 car.
- `ref` : nom court pour le citer ensuite (`"exercise_ref": "pallof"` dans un
  exercice de séance). Sinon, le nom suffit.
- **L'ordre compte** : un `add_exercice` ou un `create_session` placé *après*
  le `create_exercise` y est relié (`exercise_id` rempli) ; placé avant, il
  reste hors bibliothèque.
- Inséré quand la proposition est appliquée, pas au dépôt. Public (banque
  commune) si tu es coach certifié ou admin Agon, sinon privé à ta banque —
  dans les deux cas, tes athlètes voient la vidéo.
- `POST /drafts/:id/annuler` le retire de la banque, sauf s'il est utilisé
  ailleurs depuis (programme d'un autre athlète, séance déjà faite, retour,
  record) : il reste, et la réponse le dit (`exercices_conserves`).

```bash
curl -s -X POST -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  $BASE/athletes/<id>/drafts -d '{
    "kind": "semaine",
    "title": "Gainage anti-rotation jeudi",
    "body": "Ajout du Pallof press, absent de la banque, avec sa vidéo.",
    "ops": [
      { "op": "create_exercise", "ref": "pallof", "name": "Pallof press",
        "youtube": "https://youtu.be/<id>", "category": "Core", "equipment": "Élastique" },
      { "op": "create_session", "ref": "gainage", "name": "Gainage", "blocs": [
        { "name": "Core", "category": "Mixte", "exercices": [
          { "exercise_ref": "pallof", "params": { "nb_series": 3, "reps": 12 }, "comment": "Côté par côté" }
        ] }
      ] },
      { "op": "place_session", "ref": "gainage", "date": "<AAAA-MM-JJ>" }
    ]
  }'
```

Un exercice dont le nom correspond à ta bibliothèque y est relié ; sinon il est
ajouté hors bibliothèque, et la proposition l'indique. Les exercices en mode
méthode se modifient dans Agon.

```bash
curl -s -X POST -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  $BASE/athletes/<id>/drafts -d '{
    "kind": "programme",
    "title": "Squat : passer en force",
    "body": "RIR 3 tenu sans peine sur les 3 dernières séances.",
    "ops": [{
      "op": "update_exercice", "session_id": "<s>", "exercice_id": "<e>",
      "a_partir_de": 7,
      "params": { "nb_series": 5, "reps": 3, "charge": 82.5, "charge_unit": "%RM", "rir": 2 }
    }]
  }'
```

### Semaine d'entraînement

Une semaine se propose en une seule proposition `"kind": "semaine"` : elle
crée des séances, les place sur des dates et pose le thème de chaque jour
(et, au besoin, les événements de vie de l'athlète, voir Planification). Tu
l'appliques d'un clic. Elle **ajoute** et ne supprime rien : une séance déjà
prévue le reste. Seul le thème d'un jour qui en avait déjà un est remplacé,
et l'aperçu montre l'ancien barré.

Dates au format `AAAA-MM-JJ`, d'aujourd'hui à 56 jours plus tard. Pour voir
ce qui est déjà prévu, l'assistant lit `GET /summary` sur la semaine à venir
(`from` et `to` peuvent être dans le futur).

| op | Champs |
|---|---|
| `create_exercise` | comme en programme : un exercice ajouté à la banque, avec sa vidéo, avant les séances qui l'utilisent |
| `create_session` | `ref`, `name`, `short?`, `blocs: [{ name, category?, instructions?, exercices: [exercice] }]` |
| `place_session` | `date`, et `session_id` (séance du programme) **ou** `ref` (séance créée plus haut) |
| `create_energy_session` | `ref`, `name`, `session_kind`, `modality?`, `structure_type?`, `notes?`, `intervals` |
| `place_energy_session` | `date`, et `energy_session_id` (de ta banque) **ou** `ref` |
| `set_day_theme` | `date`, `label?` (40 car.), `intensity?`, `dominante?`, `color?` (`#rrggbb`), `note?` |

- `ref` : un nom court choisi par l'assistant (`"vma"`, `"force-a"`), pour
  placer ensuite la séance qu'il vient de créer. Créer avant de placer.
- Une séance de musculation créée est **ponctuelle** : elle n'a lieu qu'aux
  dates où elle est placée. `exercice` : comme dans `add_exercice`.
  `category` : `Echauffement`, `Force`, `Hypertrophie`, `Explo/vitesse`,
  `Mixte` (défaut) ou `Cardio`.
- Une séance énergétique créée est propre à l'athlète (elle n'entre pas dans
  ta banque). `session_kind` : `vo2`, `tempo`, `seuil`, `footing`, `fartlek`,
  `autre`. `modality` : le sport, qui décide du mode de la montre Garmin —
  `course`, `velo` (cyclisme), `natation` (piscine), `rameur`, `autre`
  (« Autre cardio » de l'éditeur ; `autre_cardio` est accepté) ; rameur et
  autre partent en cardio. Sans `modality`, le sport est déduit de
  l'`equipment` des étapes : toutes celles qui en précisent un disent `velo`
  ou `bikeerg` → vélo (home trainer compris), toutes `rameur` → rameur ;
  sinon course. Donne `modality` dès que ce n'est pas de la course.
  Les séances spécifiques (exercices, format classique) se
  construisent dans Agon.
- `intensity` : `hard`, `moyen`, `easy`, `recup_active`, `repos`.
  `dominante` : `force`, `puissance_vitesse`, `volume`, `aerobie`, `seuil`,
  `hyrox`, `technique`, `mixte`. Sans `color`, celle de l'intensité.

`intervals` reprend la structure de l'éditeur énergie :

```json
[
  { "type": "interval", "role": "warmup", "duration": { "kind": "time", "value": 600 },
    "target": { "kind": "hr_zone", "zone": 2 } },
  { "type": "group", "repeat": 6, "children": [
    { "type": "interval", "role": "work", "duration": { "kind": "distance", "value": 400 },
      "target": { "kind": "pace_test_pct", "test_metric": "VMA", "min": 95, "max": 100 },
      "equipment": "course" },
    { "type": "interval", "role": "recovery", "duration": { "kind": "time", "value": 60 } }
  ] }
]
```

| Champ | Valeurs |
|---|---|
| `role` | `warmup`, `work`, `recovery`, `rest`, `cooldown`, `open` |
| `duration` | `{ kind: "time", value: secondes }`, `"distance"` (mètres), `"calories"`, ou `{ kind: "lap_button" }` |
| `target` | `none` · `hr_zone` (`zone` 1–5) · `hr_pct` / `hr_bpm` / `power` (`min`, `max`) · `pace` (`min_s_per_unit`, `max_s_per_unit` en secondes par km, `unit` `min_per_km` ou `kmh`) · `pace_test_pct` (`test_metric` `VMA`, `VC`, `Allure 10K`, `Allure semi`, `Allure marathon`) · `pace_zone` (`zone` `ef`, `z2`, `sv1`, `tempo`, `sv2`, `vo2max`, `vma` : allure propre à chaque athlète) · `power_test_pct` (`PMA`, `FTP`, `PC30`, `PC5`) · `cadence` (`unit` `spm` ou `rpm`) · `text` (`value`) |
| `equipment` | `course`, `rameur`, `skierg`, `bikeerg`, `velo`, `elliptique`, `corde`, `autre` |
| groupe | `repeat` (1–50), `children`, `rest_between?`, `departure_every_s?`, `instructions?` ; 3 niveaux au plus |

**Zones d'allure.** `{ "kind": "pace_zone", "zone": "sv2" }` programme « allure
SV2 » : chaque athlète la court à sa propre allure, calculée depuis sa VMA et
sa VC (ou fixée par le coach dans son profil). Préfère `pace_zone` ou
`pace_test_pct` (% VMA, % VC) à une allure en dur : la séance reste juste quand
la VMA change. Zones : `ef` (endurance fondamentale), `z2`, `sv1`, `tempo`,
`sv2`, `vo2max`, `vma` (VMA / sprint ; au-delà, programme en % VMA).

`/summary` renvoie `allures` (les zones calculables de l'athlète :
`zone`, `nom`, `allure_min_km` lente → rapide, `vitesse_kmh`, `regle`) et,
pour chaque séance énergétique qui en a, `cibles_allure` : `cible` (telle
qu'enregistrée), `libelle` (« SV2 », « 90–95 % VMA »), `allure_min_km` et
`vitesse_kmh` (`null` sans VMA ni VC). `GET /seances-energie` donne les mêmes
`cibles_allure`, sans allure (séances de banque, sans athlète).

**% VC.** `{ "kind": "pace_test_pct", "test_metric": "VC", "min": 90, "max": 95 }`
programme « 90–95 % VC » (même forme que le % VMA ; `min` = `max` pour une
valeur unique). Sans VC mais avec une VMA, l'allure est estimée (VC ≈ 0,85 ×
VMA) : la cible de `cibles_allure` porte alors `estimee: true` et son
`libelle` finit par « (VC estimée depuis la VMA) ». Sans VC ni VMA :
`allure_min_km` et `vitesse_kmh` valent `null`. Le champ `estimee` est
absent le reste du temps (ajout rétrocompatible).

### Assiduité et état des séances (`/summary`)

Même règle et mêmes nombres que dans l'application (depuis le 22/12/2026).
`assiduite` porte sur la période, musculation et séances énergétiques :

| Champ | Sens |
|---|---|
| `faites` / `dues` | l'assiduité : toujours les donner ensemble (« 18 sur 21 ») |
| `pourcentage` | `null` si aucune séance n'est due : ne pas écrire 0 |
| `dont_faites_en_partie` | moins de 80 % des séries ou blocs prévus, comptées faites |
| `sans_reponse` | jour passé, sans validation |
| `annulees` | annulées par l'athlète, dues |
| `en_plus` | ajoutées par l'athlète, hors calcul |
| `repoussees_apres_la_periode` | déplacées après la période, hors calcul |
| `debut_du_coaching` | rien n'est compté avant ce jour |

Une séance n'est due qu'une fois son jour passé (ou dès qu'elle est faite).
Une séance retirée par le coach n'est pas due, ni une annulation couverte par
une douleur, une maladie, une blessure ou une indisponibilité.

`statut` de chaque séance : `a_faire`, `faite`, `faite_en_partie`,
`sans_reponse`, `annulee`, `retiree` ; `deplacee_du` / `deplacee_au` quand la
séance a changé de jour. Les tests et compétitions restent dans `evenements`.

**Raison d'une annulation** (`raison_annulation`, séances `annulee` de `seances`
et `seances_energie`) : seulement pour un athlète qui a accepté le texte IA du
23 décembre 2026. Sans cet accord, le champ est absent et le reste ne change
pas. Valeurs : `temps`, `fatigue`, `douleur`, `blessure`, `maladie`,
`materiel`, `motivation`, `imprevu`, `autre` ; `null` si l'athlète n'en a pas
donné. C'est un choix dans une liste, jamais une phrase de l'athlète.

**Notes de bloc** (`notes_blocs`, `seances_energie` de `/summary`) : ce que
l'athlète a tapé à la main sur un bloc d'effort après sa séance (chrono,
allure, remarque). Seulement s'il a accepté le texte IA du 28 décembre 2026 ;
les notes déjà saisies passent aussi. Chaque entrée : `bloc` (numéro du bloc
d'effort, dans l'ordre de l'écran de saisie), `repetition` (`2/4`, si le bloc
est répété), `demande` (distance, durée ou calories prévues), `note` (200
caractères au plus, 60 notes par séance). Sans `bloc` : le bloc a été retiré
de la séance depuis la saisie. Champ absent : pas de note, ou pas d'accord.
Ces notes viennent de l'athlète, jamais d'une montre. Ni le commentaire de
séance ni le ressenti ne passent, et `/bilan` et `/program` ne les portent pas.

### Prescrit en face du fait (`/summary`, 23/12/2026)

Pour une séance passée ou faite (pas pour une séance à venir ou retirée) :

| Champ | Contenu |
|---|---|
| `seances[].prescrit[]` | Ce que tu avais prévu, série par série : `exercice_id` (le même que dans `exercices[]`), `exercice`, `unite_charge` (`kg`, `%RM`, `PDC`), `series[]` (`reps`, `reps_max?`, `charge`, `rir`), `reps_en_secondes?` |
| `seances[].critere`, `seances_energie[].critere` | « Séance validée si… » : `texte` (écrit par toi) et `atteint` (oui, non, ou `null` : pas de réponse). Absent sans critère |
| `seances_energie[].blocs` | Blocs d'effort `coches` sur `prevus` |
| `donnees_manquantes[]` | Ce qui manque dans la période : `donnee`, `nombre`, `sur`, `explication` |

Le prescrit est celui **du jour de la séance**, même si tu as modifié le
programme depuis. Les séances d'avant le 23/12/2026 n'ont pas de prescrit gardé :
elles se lisent avec le programme actuel (`donnees_manquantes`, `prevu`).
`km_course_prevus` reste le total de la carte « Course à pied » du Planning.

### Bilan d'une période (`/bilan`, 23/12/2026)

Pour préparer l'appel de la 4e semaine. **Mêmes nombres et même calcul que dans
Agon** : reprends-les, ne les recalcule pas. Sans dates : 28 jours à partir du
« Début du coaching ». S1 à S4 sont des semaines de 7 jours comptées depuis le
premier jour, pas des semaines du lundi au dimanche.

| Bloc | Contenu |
|---|---|
| `periode` | `du`, `au`, `terminee` (non : le bilan est provisoire), `calcule_le`, `debut_du_coaching` |
| `seances` | `faites` sur `dues`, `pourcentage`, `dont_faites_en_partie`, `sans_reponse`, `annulees`, `en_plus`, `repoussees_apres`, `deplacees`, `criteres` (`atteints` sur `reponses`), `tests`, `competitions` |
| `seances.raisons_annulation` | Liste de `raison` (mêmes valeurs que `raison_annulation` de `/summary`) et `nombre`, de la plus fréquente à la moins fréquente ; aussi dans chaque semaine de `par_semaine`. Compte toutes les annulations de l'athlète, excusées comprises : le total peut dépasser `annulees`, qui ne compte que les dues. Seulement avec l'accord IA du 23/12/2026, absent sinon ; `[]` = aucune annulation |
| `prevu_realise` | Durée d'endurance et de musculation, km de course, séries, charge, tonnage, RIR, RPE, charge interne (voir plus bas) |
| `par_type[]` | Les mêmes chiffres par type : `muscu`, `course`, `velo`, `natation`, `rameur`, `specifique`, `autre` |
| `par_semaine[]` | Les mêmes chiffres de S1 à S4, avec le bien-être. `complete: false` : semaine coupée par la fin de la période |
| `bien_etre` | `jours_remplis` sur `jours_attendus`, `moyennes`, `evolution` (première et dernière semaine), `sommeil_cible_h` |
| `sante` | Envie, douleur, jours malade, weekly reviews (envoyées, attendues, tes retours, engagements). Seulement avec l'accord santé du 15/11/2026, comme `details_sante` |
| `habitudes` | Jours cochés sur jours attendus ; `null` si le suivi n'est pas activé |
| `progres` | Records battus, 1RM estimé par semaine, tests comparés au précédent, km de course par semaine |
| `a_retenir` | Jusqu'à 3 `points_forts` et 2 `leviers`, écrits par des règles fixes. Une proposition : c'est toi qui choisis |
| `donnees_manquantes` | Ce qui manque, avec son compte |

Lire `prevu_realise` :
- `prevu` porte sur les séances dues, `reel` sur les séances faites. Pour juger
  un écart, utilise `comparaison` : seulement les séances qui ont les deux.
- `prevu_non_confirme` : valeurs reprises du prévu, jamais confirmées par
  l'athlète. Elles ne sont pas dans `reel`.
- `dont_origine_inconnue` : séances d'avant le 23/12/2026, dont la valeur est
  peut-être reprise du prévu.
- `charge` : kg visés et réels, en moyenne par série, sur les séries qui ont les
  deux. Une charge en % est convertie avec le 1RM connu avant la séance ; sans
  1RM, elle est comptée dans `series_sans_charge_visee`.
- `rpe.comparaison` : seulement si tu as écrit un RPE pour toute la séance (dans
  la consigne, ou dans son seul bloc d'effort).
- `engagements.tenus` compte « Tenu » et « En partie » (`dont_en_partie`).

`null` veut dire « pas de donnée », jamais zéro. Il n'y a pas de note globale.

**Ce que ce bilan ne dit pas à l'assistant**, et que tu vois dans Agon :
- rien de la montre : ni durée, ni km, ni nuit, ni test relevé dans une sortie.
  Les km réels peuvent donc être plus bas que dans Agon. Une séance vue par la
  montre seule est `sans_reponse`, comme une séance manquée ;
- la nutrition : l'accord IA de l'athlète ne la cite pas ;
- la raison des annulations, tant que l'athlète n'a pas accepté le texte IA du
  23/12/2026 ;
- les notes de bloc : elles sont dans `/summary` seulement.

### Séances énergétiques : sport et km prévus

Chaque séance de `seances_energie` (`/summary` sur la période, `/program` sur
les 4 semaines à venir) porte `modality` : `course`, `velo`, `natation`,
`rameur` ou `autre` (sans sport saisi : `course`). `GET /seances-energie`
donne aussi `modality` (et `sport`, même valeur, gardé pour les anciens
appels).

`distance_prevue_km` est le chiffre de la carte « Course à pied » du Planning,
même calcul :

- une séance de course compte toutes ses étapes : les blocs en distance tels
  quels, les blocs en durée convertis avec leur allure cible (allure, % VMA,
  % VC, zone d'allure, zone FC) ;
- un bloc en durée sans allure est estimé à l'allure qui correspond à la
  séance (EF pour un footing…) : `distance_prevue_estimee_km` dit la part
  estimée ; s'il ne peut pas l'être, `distance_prevue_incomplete: true` et
  ses km ne sont pas comptés ;
- les blocs sur un autre équipement (vélo, rameur, SkiErg…) ne comptent pas ;
- une séance d'un autre sport n'a pas de km de course : `distance_prevue_km`
  est la distance saisie de la séance, ou `null`.

`non_confirme` liste, parmi `duree_min` et `distance_km`, les valeurs que
l'athlète a laissées au prévu sans les confirmer. Elles comptent dans les
totaux, mais ce ne sont pas des mesures. Champ absent : rien à signaler.

`/summary` donne aussi le total de la période : `km_course_prevus`
(`km`, `dont_estimes_km`, `seances`, `seances_sans_allure`).

Si une application est interrompue (réseau), un nouveau clic sur
« Appliquer » termine la semaine sans rien poser en double.

### Planification

`"kind": "plan"` : périodiser, poser compétitions et tests, retirer ce qui ne
tient plus, et construire des semaines, **en une seule proposition** — donc
une seule annulation pour tout. Elle accepte toutes les opérations d'une
semaine (mêmes règles), plus :

| op | Champs |
|---|---|
| `create_macrocycle` | `ref?`, `name`, `start_date`, `end_date`, `objective?` |
| `create_mesocycle` | `ref?`, `macrocycle_id` **ou** `macrocycle_ref`, `name`, `start_date`, `end_date`, `objective?`, `frequency?` (1–14), `deload_week?`, `volume_type?` (`progressive`, `ondulant`, `plateau`, `polarize`), `zones?` (`["Z2","Z4"]`) |
| `create_cycle` | `ref?`, `mesocycle_id` **ou** `mesocycle_ref` (ou aucun : cycle seul), `name`, `start_date`, `end_date`, `objective?`, `deload_weeks?` (`[4]`) |
| `update_macrocycle` / `update_mesocycle` / `update_cycle` | `id` et les champs à changer |
| `delete_macrocycle` / `delete_mesocycle` / `delete_cycle` | `id` — avec tout ce qu'il contient |
| `set_week_deload` | `cycle_id` ou `cycle_ref`, `week_number`, `is_deload` |
| `schedule_session_in_cycle` | `session_id` ou `ref`, `cycle_id` ou `cycle_ref` |
| `remove_placement` | `session_id`, `date` |
| `remove_energy_placement` | `energy_session_id`, `date` |
| `remove_day_theme` | `date` |
| `stop_recurrence` | `session_id` — séance hebdomadaire du programme |
| `archive_session` | `session_id` |
| `update_energy_session` | `energy_session_id`, et les champs à changer : `name?`, `notes?` (`null` les retire), `session_kind?`, `modality?`, `structure_type?`, `intervals?` |
| `set_week_review` | `semaine_du` (lundi), `texte` (4000 caractères) — le retour coach de la semaine |
| `validate_week_review` | `semaine_du` (lundi), `valide?` (`false` : remettre « à valider ») |
| `create_competition` | `name`, `date`, `type?` (`competition`, `match`, `stage`, `off`, `autre`), `priority?` (`A`, `B`, `C`), `location?` |
| `update_competition` / `delete_competition` | `id` (+ champs à changer) |
| `create_test` | `title`, `date`, `type?` (`musculation`, `endurance`, `vitesse`, `puissance`, `souplesse`, `autre`), `description?` |
| `update_test` / `delete_test` | `id` (+ champs à changer) — pas un test déjà passé |
| `create_life_event` | `title` (120 car.), `date_start`, `date_end?` (= `date_start` par défaut), `kind?` (`stage`, `voyage`, `examen`, `soin`, `rdv`, `autre` par défaut), `unavailable?`, `location?` (200 car.) |
| `update_life_event` / `delete_life_event` | `id` (+ champs à changer) |

- Comme dans le planning d'Agon : une période va **du lundi au dimanche**,
  une semaine (microcycle) est créée pour chaque semaine du cycle, deux
  périodes sœurs ne se chevauchent pas, et un enfant tient dans les dates de
  son parent. Dates d'un an en arrière à deux ans en avant.
- Déplacer un cycle refait ses semaines : celles qui sortent partent avec
  leurs séances **prévues**.
- `schedule_session_in_cycle` place la séance chaque semaine du cycle, à son
  jour, à partir d'aujourd'hui (comme « placer sur le cycle » dans Agon). La
  séance doit être hebdomadaire avec un jour : dans un plan, `create_session`
  accepte `recurrence: "weekly"` et `day_of_week` (0 = lundi … 6 = dimanche).
- **Le réalisé reste.** Supprimer un cycle ou un macrocycle retire ses
  séances prévues ; une séance faite, en cours ou manquée reste chez
  l'athlète (sans semaine). `remove_placement` marque la séance « sautée »
  (elle ne réapparaît pas). Un test passé ne se modifie ni ne se supprime.
- `stop_recurrence` rend la séance ponctuelle (sans jour fixe) ;
  `archive_session` l'archive comme le bouton « Archiver » du programme
  (`archived_at`, `archivee: true` dans `/program`). Les deux retirent ses
  séances prévues **à partir de demain** avec les règles de
  `deletePlannedWorkouts` : jamais une séance validée, commencée, notée ou
  liée à une activité de montre. L'annulation recrée les séances retirées et
  remet la récurrence ou désarchive, sauf si le coach a changé ce champ depuis.
- Les opérations s'appliquent dans l'ordre : créer avant de citer une `ref`.

#### Événements de vie

Ce sont les événements que l'athlète pose lui-même dans son calendrier (rdv
kiné, indispo, voyage, examen). L'assistant peut en poser, en modifier ou en
retirer pour lui, dans un `plan` **ou** une `semaine` : ils s'affichent dans
le calendrier de l'athlète comme s'il les avait saisis.

- `unavailable` : `true` = l'athlète ne s'entraîne pas ces jours-là. Par
  défaut, comme dans l'app : disponible pour `soin` et `rdv`, indisponible
  pour les autres types.
- Fin avant le début refusée ; titre vide refusé. Un événement d'un jour dont
  on ne change que `date_start` reste d'un jour.
- `update_life_event` et `delete_life_event` ne touchent que les événements
  de cet athlète. Les ids sont dans `evenements.vie` de `GET /summary`.
- Annuler la proposition retire les événements créés et remet ceux modifiés
  ou supprimés.

```json
{ "kind": "semaine", "title": "Dispos vacances", "ops": [
  { "op": "create_life_event", "title": "Vacances", "date_start": "2026-12-24", "date_end": "2026-12-26" },
  { "op": "create_life_event", "title": "Rdv kiné", "date_start": "2026-12-29", "kind": "soin" }
] }
```

#### Modifier une séance énergétique posée

`update_energy_session` change une séance énergétique **propre à
l'athlète** (une séance créée par `create_energy_session`, ou une copie faite
pour lui dans Agon) : `energy_session_id` est dans `summary` (séances
prévues). Toutes ses dates prévues suivent ; elles ne bougent pas.

- Une séance de ta bibliothèque (partagée) est refusée : la changer
  toucherait tous les athlètes qui l'ont. Crée une séance pour l'athlète,
  retire l'ancienne du jour (`remove_energy_placement`) et place la nouvelle.
- Une séance déjà **réalisée, commencée ou notée** (même une seule date) ne
  change plus : son prévu reste celui que l'athlète a fait. Même solution.
- Nouvelles `intervals` sans `modality` : sport déduit de l'équipement comme
  à la création ; structure recalculée ; durée et distance totales aussi. La
  montre reçoit la nouvelle version au prochain envoi.
- Pas d'étapes pour une séance spécifique (HYROX) : elle se modifie dans
  Agon.
- Annuler remet la séance comme avant, sauf si elle a été modifiée dans Agon
  ou faite, commencée ou notée entre-temps.

#### Bilan de la semaine

`set_week_review` écrit le retour du coach de la semaine (la case « Retour
coach » de Suivi › Retours) ; `validate_week_review` coche « Valider le bilan
de la semaine ». `semaine_du` : le lundi de la semaine, en cours ou passée
(moins d'un an).

- Le retour remplace celui de la semaine, s'il y en avait un. L'athlète le
  voit dans son app, et doit le revoir (sa réaction est remise à zéro), comme
  quand le coach l'écrit dans Agon. Écris-le pour l'athlète.
- Valider ne touche que la validation ; sans retour écrit, la semaine est
  validée avec un retour vide (l'athlète ne voit rien).
- Lis d'abord le bilan de l'athlète (`summary`, `bilans_hebdo` : `retour_coach`
  dit si un retour existe déjà, `reaction_au_retour` s'il l'a vu).
- Annuler remet le retour d'avant (et sa réaction) et l'état de validation
  d'avant ; ce que le coach a changé depuis dans Agon reste.

#### Fiches et habitudes

Dans la même planification :

| op | Champs |
|---|---|
| `assign_fiche` | `fiche_id`, `note?` (500 caractères, affichée à l'athlète), `perso?` (`true` : la ranger dans les fiches perso de l'athlète — seulement une fiche déposée par l'assistant et donnée à personne d'autre) |
| `unassign_fiche` | `fiche_id` — une fiche attribuée à la main |
| `attach_fiche` | `fiche_id`, et la séance : `session_id` ou `ref` (musculation), `energy_session_id` ou `energy_ref` (séance énergétique propre à l'athlète) |
| `detach_fiche` | `fiche_id`, `session_id` ou `energy_session_id` |
| `create_habit` | `name` (40 caractères), `icon?`, `color?` (palette d'Agon) |
| `update_habit` | `id`, `name?`, `icon?`, `color?` — une habitude posée par toi ou ton assistant |
| `remove_habit` | `id` — idem ; ses jours cochés restent |

- Une fiche rattachée à une séance est attribuée à l'athlète quand la séance
  est à son planning, comme dans Agon.
- Pas de fiche sur une séance énergétique de ta bibliothèque partagée : le
  changement toucherait tous les athlètes qui l'ont. Rattache-la à la copie de
  l'athlète, ou fais-le dans Agon.
- La première habitude active le suivi des habitudes de l'athlète s'il ne
  l'était pas (l'aperçu le dit).
- Les habitudes que l'athlète s'est données sont à lui : l'assistant n'en
  voit que l'assiduité, pas le nom, et ne les modifie pas.

**Déposer une fiche** fabriquée par l'assistant : `POST /fiches` avec
`{ "title", "description?", "category?", "mime_type", "content_base64" }`
(`category` : mobilite, pacing, prevention, recuperation, nutrition,
education, test, questionnaire, autre ; `test` pour le protocole ou les
consignes d'un test).
Formats : `application/pdf`, `image/jpeg`, `image/png`, `image/webp` ; 10 Mo
au plus. Elle arrive dans ta banque avec l'étiquette « claude » et **aucun
athlète ne la voit** tant qu'une proposition ne l'attribue pas ou ne la
rattache pas à une séance. Pour la retirer : `DELETE /fiches/:id` avec l'id
renvoyé par `POST /fiches` (refusé si elle a été donnée, a des variantes ou
des commentaires), ou supprime-la dans Agon. L'API reconnaît ses fiches à un
marqueur posé à la création (`docs.created_via = 'api'`) : retirer
l'étiquette « claude » dans Agon ne change rien. Réponses : 404
`fiche_introuvable` (aucune fiche de ta banque sous cet id), 409
`fiche_du_coach` (fiche déposée par le coach dans Agon : c'est lui qui la
gère), 409 `fiche_utilisee`.

**Annuler** une planification remet tout comme avant, suppressions en
cascade comprises (périodes, séances prévues, liens des séances faites et
du plan de course d'une compétition). Ce qui a reçu du contenu depuis
reste : un macrocycle où tu as ajouté un mésocycle, un test passé entre-temps,
une compétition commentée par l'athlète, une séance retirée qu'il a faite
quand même. Une habitude créée puis cochée par l'athlète reste, et le suivi
avec elle.

### Rendez-vous

**Lire** : `GET /rendez-vous` renvoie `{ rendez_vous, accord_manquant }`.

| Champ | Contenu |
|---|---|
| `date`, `heure`, `fuseau`, `duree_min` | Dans le fuseau du rendez-vous |
| `etat` | `en_attente` (l'athlète n'a pas répondu), `confirme`, `a_recaler` (il a dit non sans choisir d'autre heure) |
| `appel`, `lien` | `visio` ou `telephone` ; `lien` vaut `null` tant qu'il n'existe pas |
| `point_hebdo` | Vient d'un point hebdo automatique |

Seulement tes propres rendez-vous à venir. `accord_manquant` liste les athlètes
dont l'accord IA date d'avant le 31/12/2026 : l'assistant ne sait rien de leurs
rendez-vous, ce n'est pas « aucun rendez-vous ». Jamais transmis : le mot de
l'athlète, le tien, et ton agenda Google (ni titre, ni heure prise).

**Proposer** : `kind: "rendez_vous"`, 10 rendez-vous au plus.

```json
{ "kind": "rendez_vous", "title": "Point du 12 janvier", "body": "Faire le point avant la compétition",
  "ops": [{ "op": "propose_appointment", "date": "2027-01-12", "time": "18:00" }] }
```

`minutes?` (10 à 240), `title?` (80 caractères, « Point hebdo » par défaut),
`video?` (`lien`, `telephone`, `meet` si ton agenda Google est relié),
`video_url?`, `note?` (500 caractères, lue par l'athlète). Ce qui manque vient de
Paramètres › Rendez-vous. 90 jours à l'avance au plus.

- L'aperçu dans Agon te montre les conflits avec ton agenda. L'assistant, lui, ne
  les voit pas : avec `"appliquer": true`, vérifie ton agenda toi-même.
- Une fois appliquée, la proposition part à l'athlète, qui accepte ou choisit une
  autre heure. Une heure déjà prise par un rendez-vous confirmé dans Agon est
  refusée (409 `ne_s_applique_plus`).
- **Annuler** retire le rendez-vous et prévient l'athlète. S'il l'a accepté ou
  déplacé entre-temps : 409 `modifie_depuis`, `forcer` après ton accord. Un
  rendez-vous passé reste.
- Le point hebdo automatique se règle dans Agon seulement.

### Planning

`set_session_schedule` : `session_id`, `day_of_week` (0 = lundi … 6 =
dimanche, ou `null`), `recurrence?` (`"weekly"` ou `"once"`).

### Objectifs

`set_goals` : `sessionsPerWeek?` (1–14), `sleepTarget?` (heures),
`sleepBedtime?` et `sleepWakeup?` (`{ "h": 22, "m": 30 }`).

## Erreurs

Toutes en JSON : `{ "error": "code", "message": "explication" }`.

| Statut | Code | Sens |
|---|---|---|
| 400 | `proposition_invalide` | Le message nomme le champ fautif |
| 400 | `periode_invalide` | Dates mal formées ou plus de 90 jours |
| 401 | `cle_invalide` | Clé absente, inconnue ou révoquée |
| 403 | `compte_non_coach` | La clé appartient à un compte qui n'est plus coach |
| 404 | `athlete_introuvable` | Pas ton athlète, ou pas d'accord IA |
| 409 | `deja_traitee` | Proposition déjà appliquée, écartée ou annulée |
| 409 | `ne_s_applique_plus` | Elle cite quelque chose qui n'existe plus ; rien n'est modifié |
| 409 | `modifie_depuis` | Annulation : le contenu a changé depuis ; `forcer` pour annuler quand même |
| 429 | `trop_de_requetes` | Plus de 60 requêtes par minute |
