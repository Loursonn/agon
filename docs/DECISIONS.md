# Journal des décisions techniques

Chaque décision importante est documentée ici avec son contexte et sa justification.
Format : `[DATE] Titre — Décision — Pourquoi`

---

## 2025-04 — Fichier monolithique conservé temporairement

**Décision** : garder `WeightliftingTracker.jsx` en un seul fichier pour l'instant.

**Pourquoi** : c'est un prototype issu de Lovable. La priorité était de valider les fonctionnalités rapidement. La refactorisation est prévue en Phase 2 une fois le MVP stabilisé.

**Impact** : un seul contributeur à la fois sur ce fichier pour éviter les conflits Git.

---

## 2025-04 — Persistance JSONB (app_data) au lieu d'un schéma relationnel

**Décision** : utiliser une table clé-valeur JSONB `app_data` pour stocker toutes les données.

**Pourquoi** : rapidité de développement sur le prototype. Le schéma des données évolue encore (nouvelles features). Un schéma relationnel rigide ralentirait les itérations.

**Plan de migration** : Phase 2 — migration vers schéma relationnel complet (voir `DATABASE.md`).

---

## 2025-04 — Clé Supabase nommée VITE_SUPABASE_PUBLISHABLE_KEY

**Décision** : utiliser `VITE_SUPABASE_PUBLISHABLE_KEY` (et non `VITE_SUPABASE_ANON_KEY`).

**Pourquoi** : nom généré automatiquement par Lovable. C'est la même clé anonyme Supabase, juste nommée différemment.

**À noter** : dans Vercel, configurer `VITE_SUPABASE_PUBLISHABLE_KEY` (pas `VITE_SUPABASE_ANON_KEY`).

---

## 2025-04 — Ajout type Haltérophilie (4ème type d'exercice)

**Décision** : ajouter `halterophilie` comme type distinct de `muscu`.

**Pourquoi** : les exercices d'haltérophilie (arraché, épaulé-jeté, etc.) ont une logique de charge identique à muscu (kg, sets, RIR, méthodes) mais méritent une catégorie visuelle distincte (couleur violet `#8b5cf6`).

**Impact code** : partout où `isFlex = eType !== "muscu"`, remplacé par `eType !== "muscu" && eType !== "halterophilie"`.

---

## 2025-04 — Surcharge progressive automatique à la complétion de séance

**Décision** : quand une séance est marquée terminée, recalculer automatiquement toutes les semaines futures.

**Pourquoi** : le coach programme la semaine 1, les semaines suivantes s'adaptent aux vraies performances (pas aux valeurs théoriques prévues). Gain de temps, meilleure précision.

**Logique** : fonction `autoProgressOnComplete()` dans `WeightliftingTracker.jsx`. Utilise le `tierConfig` pour calculer la progression selon le tier (1=RIR, 2=reps, 3=charge).

---

## 2025-04 — Workflow Git : main / dev / feat

**Décision** : 3 niveaux de branches.

**Pourquoi** : deux développeurs sur le projet. `main` = production stable (Vercel). `dev` = intégration continue. `feat/xxx` = développement isolé par feature.

**Règle** : ne jamais pusher directement sur `main`. Toujours passer par une PR.

---

## 2026-10 — Pas d'API Strava : import de fichiers à la place

**Décision** : ne pas déposer de demande d'accès à l'API Strava. Les données
Strava entrent dans Agon par import de fichiers (export d'archive, FIT, TCX,
GPX).

**Pourquoi** : la clause **2.3** du Strava API Agreement dispose que les
données Strava d'un utilisateur ne peuvent être affichées ou divulguées, dans
une application tierce, **qu'à cet utilisateur lui-même**. Un tableau de bord
coach est donc exclu — et aucun consentement de l'athlète n'y change quoi que
ce soit, puisque l'interdiction est contractuelle entre Strava et nous, pas
entre nous et l'athlète. La clause 5.3 interdit par ailleurs tout traitement
par IA ou ML, mais elle est secondaire : même sans la moindre IA, 2.3 suffit à
rendre l'intégration inutile pour Agon.

Précédent : intervals.icu, coupé par Strava en décembre 2024.

**Ce que l'API « athlète seul » aurait apporté** : presque rien. L'athlète
aurait vu ses propres sorties dans Agon au lieu de les voir dans Strava, le
coach n'y aurait pas eu accès. Contre une demande d'approbation, un abonnement
mensuel à partir de juin 2026, un quota de départ d'un seul athlète, et un
tunnel OAuth à maintenir.

**Conséquence** : l'import de fichiers n'est pas un pis-aller mais la brique
centrale. Il règle aussi le trou d'historique de Garmin Starter, qui ne livre
aucune donnée antérieure à la connexion.

---

## 2026-10 — Consentement RGPD : journal append-only et versionné

**Décision** : `user_consents` est un journal en écriture seule. Donner et
retirer son consentement sont deux INSERT. L'état courant est lu via la vue
`current_consents`, qui ne garde que la dernière décision par finalité. Chaque
ligne archive le **libellé exact** affiché et la **version** des documents.

**Pourquoi** : l'article 7.1 du RGPD exige de pouvoir *prouver* le
consentement. Une ligne qu'on peut modifier par UPDATE ne prouve rien — on ne
peut pas distinguer un historique authentique d'un historique réécrit. Archiver
le libellé répond à la question qui vient après : à quoi exactement la personne
a-t-elle dit oui, sachant que le texte a pu être reformulé depuis.

Une version périmée vaut **absence** de consentement et déclenche une nouvelle
sollicitation : si le texte a changé de façon substantielle, la personne n'a
pas consenti au nouveau traitement.

**Tension avec l'article 17** (effacement) : la preuve du consentement
identifie nécessairement une personne, ce qui contredit le droit à l'oubli.
Tranché en faveur de l'effacement — `user_consents` disparaît avec le compte,
et seule une ligne **sans aucun identifiant** subsiste dans
`account_deletions`. Elle prouve qu'un mécanisme de consentement existait à une
date donnée, sans conserver de donnée personnelle.

---

## 2026-10 — Suppression de compte : CASCADE vers l'athlète, SET NULL vers le coach

**Décision** : `profiles.id` référence `auth.users(id)` en `ON DELETE CASCADE`.
Les références au coach (`macrocycles.coach_id`, `cycles.coach_id`,
`roadmap_items.created_by`, `roadmap_phases.created_by`) passent en
`ON DELETE SET NULL`.

**Pourquoi** : `public.profiles` n'avait **aucune** clé étrangère vers
`auth.users`. Supprimer un compte laissait donc la ligne de profil et les
~45 tables dépendantes intactes : la personne ne pouvait plus se connecter,
mais ses données de santé restaient en base et restaient visibles de son coach.
Le droit à l'effacement était inopérant, pas seulement incomplet.

Quatre contraintes en `RESTRICT` / `NO ACTION` rendaient par ailleurs tout
coach ayant déjà programmé **littéralement non supprimable** par Postgres.

SET NULL et non CASCADE pour le coach, parce que les deux propagations ne
détruisent pas la même chose : un coach qui part ne doit pas emporter les plans
d'entraînement de ses athlètes, qui sont *leurs* données.

---

## 2026-10 — Export des données construit côté client, pas en service_role

**Décision** : l'export RGPD (art. 15 et 20) est construit dans le navigateur
avec le jeton de session de l'utilisateur, via `src/lib/dataExport.ts`, et non
par une Edge Function à clé `service_role`.

**Pourquoi** : les politiques RLS s'appliquent, donc l'export ne peut
structurellement contenir que les lignes que ce compte a le droit de lire. Une
Edge Function en `service_role` devrait filtrer elle-même sur l'identifiant,
table par table — 37 tables — et un seul oubli dans ce filtre livrerait
l'historique d'entraînement d'un autre athlète. Ici, l'erreur est impossible
par construction plutôt qu'évitée par vigilance.

---

## 2026-10 — Jetons OAuth dans Supabase Vault, jamais dans une table lisible

**Décision** : `provider_tokens` ne contient aucun jeton, seulement les UUID de
secrets Vault. La table a RLS activée et **aucune politique** — donc
inaccessible à `authenticated` quelle que soit la requête. L'accès passe par
deux fonctions `SECURITY DEFINER` (`provider_token_write`, `provider_token_read`)
dont le droit d'exécution est révoqué de `PUBLIC`, `anon` et `authenticated`, et
accordé à `service_role` seul.

**Pourquoi une table séparée** : `provider_connections` est lisible par
l'athlète *et* par son coach, parce que le coach doit voir qu'un jeton a expiré
— sans quoi il prend un athlète déconnecté pour un athlète qui a décroché. Si
les jetons vivaient sur cette table, un `select *` depuis le client — le
réflexe le plus courant — les renverrait. On peut restreindre les colonnes par
`GRANT`, mais c'est une protection qu'une migration distraite défait sans
bruit. Une table sans politique, non.

**Pourquoi le Vault par-dessus** : une fuite du contenu de `provider_tokens` ne
donne alors que des UUID. Un trigger `AFTER DELETE` supprime les secrets, sinon
le `ON DELETE CASCADE` effacerait la ligne et laisserait des jetons d'accès
vivants dans le Vault après que l'athlète a demandé la déconnexion — exactement
ce qu'on s'engage à ne pas faire.

---

## 2026-10 — `ai_allowed` posé par trigger, et une source inconnue est interdite

**Décision** : la règle « cette donnée peut-elle partir chez Gemini ? » vit dans
`data_source_policies`, une ligne par source. Un trigger `BEFORE INSERT` lit la
politique et **écrase** ce que l'appelant a mis dans `ai_allowed`. Une source
absente de la table fait **échouer** l'insertion.

**Pourquoi** : la réponse dépend des conditions contractuelles du fournisseur,
donc de la provenance de la donnée — pas du soin apporté par la fonction
d'import qui l'écrit. Mettre la décision dans chaque chemin d'import, c'est
garantir qu'un chemin futur l'oubliera. Et l'échec sur source inconnue est le
point important : par défaut une source nouvelle est **interdite**, pas
permise. Le défaut silencieux est le seul qui se trahit en production.

`coros` est à `ai_allowed = false` en attendant une relecture de ses conditions.

---

## 2026-10 — Visibilité coach : trois conditions cumulatives, relues à chaque requête

**Décision** : les politiques `provider_*_coach_read` exigent simultanément
`is_coach_of()`, `data_source_policies.coach_visible`, et
`source_consent_granted(athlete_id, source)`.

**Pourquoi relire le consentement à chaque requête** plutôt que le figer à
l'import : un athlète qui retire son accord ce matin doit disparaître du
tableau de bord ce matin, sans qu'il faille se souvenir d'effacer ou de
re-marquer quoi que ce soit. Aucune tâche de nettoyage à oublier.

**`source_consent_granted` est `SECURITY DEFINER`, et c'est indispensable.**
`current_consents` est une vue en `security_invoker=true` au-dessus de
`user_consents`, dont la seule politique de lecture est `user_id = auth.uid()` :
un coach n'a pas le droit de lire le journal de consentement de son athlète.
Évaluée avec les droits de l'appelant, la fonction renvoie donc toujours faux
pour un coach, les politiques sont toujours fausses, et la fonctionnalité est
morte — pas restreinte, morte. Contrepartie assumée : la fonction contournant
RLS deviendrait un oracle (« cet UUID a-t-il connecté une montre ? »), donc son
corps vérifie explicitement que l'appelant est l'athlète, son coach, ou un
appel serveur.

Ce test serveur porte sur `auth.uid() IS NULL`, pas sur
`auth.role() = 'service_role'` : `auth.role()` est nul sous pg_cron, sous psql
et pendant une migration, ce qui aurait fait échouer le trigger
`require_sync_consent` dans ces contextes — un piège qui ne se serait montré
qu'au premier passage du cron.

---

## 2026-10 — Le retrait de consentement arrête la synchronisation, mais ne révoque pas en SQL

**Décision** : un trigger `AFTER INSERT ON user_consents` passe la connexion
correspondante en `consent_withdrawn`. Il ne supprime pas les jetons et
n'appelle pas le fournisseur. La révocation distante est faite ensuite par
l'Edge Function `provider-disconnect`.

**Pourquoi** : révoquer exige un appel HTTP, qui n'a rien à faire dans une
transaction SQL. Si Garmin répond en trois secondes, l'écriture du retrait
attend trois secondes ; si Garmin ne répond pas, **le retrait échoue**. C'est
inacceptable : le retrait doit toujours aboutir, et une panne chez le
fournisseur ne doit pas pouvoir retenir quelqu'un dans un traitement qu'il
refuse. Séparer les deux rend l'arrêt de la synchronisation immédiat et
inconditionnel, et la révocation distante simplement *réessayable*.

Symétriquement, un trigger `BEFORE INSERT OR UPDATE` interdit à une connexion
de devenir `active` sans consentement : l'engagement pris auprès de Garmin
reste vrai même si un futur chemin de code oublie de le vérifier.

---

## 2026-10 — Le chemin IA ne lit que des vues filtrées, et jamais `raw`

**Décision** : les constructeurs de prompt lisent `ai_provider_activities` et
`ai_provider_dailies` (vues en `security_invoker`, filtrées sur `ai_allowed`),
jamais `provider_activities` / `provider_dailies` directement. Les colonnes
`raw` et `details` sont **absentes** de ces vues.

**Pourquoi des vues plutôt qu'un `WHERE ai_allowed`** : parce qu'un `WHERE`
s'oublie. On ne cherche pas à ce que le filtre soit écrit correctement à chaque
fois, on retire la possibilité de l'omettre — la surface de lecture du chemin
IA ne contient pas les lignes interdites.

**Pourquoi exclure `raw`** : ce ne sont pas des colonnes de confort mais des
charges utiles de fournisseur, dont on ne contrôle ni le contenu ni son
évolution. Les transmettre à un modèle, c'est envoyer des champs qu'on n'a
jamais inventoriés — y compris des données de cycle menstruel si COROS décidait
d'en inclure dans une réponse qu'on ne lui a pas demandée. On expose des
colonnes nommées, pas un sac.

**`ai_eligible_sources(athlete)`** combine les deux conditions nécessaires :
la règle contractuelle du fournisseur (`data_source_policies.ai_allowed`) et le
consentement personnel (`ai_programming`). Aucune ne rachète l'autre — le
consentement de l'athlète ne nous autorise pas à violer les conditions de
Garmin, et les conditions de Garmin ne consentent pas à sa place. Sans
consentement, le résultat est un tableau vide, et c'est aussi le résultat en
cas d'erreur : si on ne peut pas établir qu'une transmission est permise, elle
ne l'est pas.

---

## 2026-10 — Le serveur décide de ce qui part chez Gemini, pas le client

**Décision** : `athlete-insights` filtre le corps de requête par liste blanche
(`sanitizeTrendStats`) avant de construire son prompt. Seuls des champs connus,
retypés et bornés franchissent la frontière.

**Pourquoi** : le prompt interpolait `JSON.stringify(await req.json())` sur
4 000 caractères. Le serveur ne décidait donc pas de ce qu'il envoyait — le
client pouvait y placer n'importe quel champ et n'importe quel texte, payé par
notre quota et inséré dans les instructions du modèle. Un consentement au
traitement par IA ne porte que sur des données d'entraînement : il ne couvre
pas du texte arbitraire.

**Les bornes ne sont pas de la méfiance** mais les plages où une valeur a un
sens physiologique. Hors de là on renvoie `null` et non `0` : un zéro inventé
est une donnée fausse, que le modèle commenterait comme vraie (« ton sommeil
est tombé à 0 h »).

**Effet de cliquet voulu** : quand les données de montre arriveront, elles ne
pourront entrer dans ce prompt qu'en ajoutant explicitement un champ à
`SafeTrendStats` — l'occasion forcée de vérifier `ai_eligible_sources`.

**Suite, sur `ai-program`** : la fonction recevait du coach un prompt en texte
libre et aucun identifiant d'athlète. Elle ne pouvait donc vérifier aucun
consentement — un coach générait un programme par IA pour un athlète qui avait
refusé, et la case décochée ne protégeait de rien. Le contrat d'appel a été
changé : `athleteId` est désormais obligatoire dans le corps de requête, et un
identifiant absent vaut refus (400). Laisser passer en son absence aurait rendu
la protection silencieusement caduque le jour où un appelant oublie le champ.

**Pourquoi la vérification est en deux temps** : `canActForAthlete()` d'abord,
`hasConsent()` ensuite. Un identifiant transmis par le client n'est qu'une
déclaration ; sans contrôle, il suffirait d'envoyer celui d'un athlète
consentant pour contourner le refus d'un autre. L'appelant doit donc être
l'athlète lui-même ou son coach.

**Pourquoi `canActForAthlete()` lit `profiles` au lieu d'appeler
`is_coach_of()`**, qui exprime pourtant déjà cette relation : la fonction SQL
est en `SECURITY INVOKER` et repose sur `auth.uid()`. L'appeler depuis une Edge
Function suppose un client portant le jeton de l'appelant, donc une clé
publiable disponible côté serveur. Or le projet est passé aux clés
`sb_publishable_…`, et la présence de l'ancienne `SUPABASE_ANON_KEY` dans
l'environnement des fonctions n'est pas vérifiable sans session réelle. Une
règle d'autorisation adossée à une variable incertaine ne tombe pas en panne
franchement : elle refuse tout le monde, et le message ment — « tu n'es pas le
coach de cet athlète » pour une clé absente. On préfère ici une comparaison de
colonne en `service_role`, déterministe, comme le fait déjà `unlink-athlete`.
Le prix est une duplication de la règle ; il est payé consciemment contre un
mode de panne trompeur sur un chemin d'autorisation.

**Ce que ça ne couvre pas** : le prompt reste du texte libre saisi par le
coach. On vérifie *qui* peut déclencher un traitement et *pour qui*, pas ce que
le coach choisit d'y écrire. Le filtrage par liste blanche d'`athlete-insights`
n'a pas d'équivalent ici, parce que la consigne de programmation est, par
nature, rédigée.

---

## 2026-10 — Le journal de consentement est ordonné par séquence, pas par horodatage

**Décision** : `user_consents` reçoit une colonne `seq` (identité, `NOT NULL`,
`UNIQUE`), et `current_consents` ordonne par `seq DESC` au lieu de
`created_at DESC`.

**Pourquoi** : `created_at` vaut `now()`, qui est l'heure de *début de
transaction*. Deux décisions écrites dans la même transaction partagent donc
le même horodatage, et le `DISTINCT ON` n'avait aucun départageur : laquelle
est « la courante » devenait l'ordre physique des lignes, c'est-à-dire
indéterminé.

Découvert en testant le retrait du consentement IA — un retrait écrit juste
après un accord restait sans effet une fois sur deux.

**Ce n'est pas un détail de test.** L'article 7.1 demande de pouvoir *prouver*
le consentement. Un journal dont on ne peut pas dire avec certitude quelle est
la dernière décision ne prouve rien, et le sens de l'erreur est le pire
possible : c'est le **retrait** qui peut rester sans effet. Un `bigserial` est
exactement ce dont un journal en écriture seule a besoin — un ordre d'arrivée,
indépendant de l'horloge et du découpage en transactions. `created_at` reste la
donnée métier (quand la personne a décidé), `seq` devient la clé d'ordre (dans
quel ordre elle a décidé).

---

## 2026-10 — Le code d'autorisation COROS revient sur une Edge Function, pas sur une page React

**Décision** : le `redirect_uri` déclaré à COROS est
`{SUPABASE_URL}/functions/v1/provider-coros-callback`, une fonction déployée en
`verify_jwt = false`. Ce qui l'authentifie est le paramètre `state` : 256 bits
d'aléatoire que nous seuls avons émis, stockés côté serveur, consommés une
seule fois par `consume_oauth_state()` (un `DELETE ... RETURNING`), valables
dix minutes.

**Pourquoi** : COROS enregistre les clients en
`token_endpoint_auth_method: "none"`. Il n'y a donc aucun `client_secret`, et
toute la sécurité de l'échange tient au `code_verifier` PKCE. Si le retour se
faisait sur une page de l'application, il faudrait soit envoyer le `verifier`
au navigateur — ce qui annule PKCE, dont le principe est précisément que
personne d'autre que l'initiateur ne le connaisse — soit renvoyer le `code`
vers le serveur depuis le JavaScript, en le faisant au passage transiter par
l'URL d'une page, l'historique du navigateur et tout outil de mesure
d'audience présent.

En faisant atterrir le `code` directement sur la fonction, ni le `code` ni le
`verifier` ne touchent jamais notre code client. Le navigateur ne repart
qu'avec une redirection et un mot sur le résultat.

**Le prix à payer, et pourquoi il est acceptable** : la fonction est publique.
D'où le `state` consommé en une seule opération SQL plutôt qu'un `select` suivi
d'un `delete` — les Edge Functions sont sans état et concurrentes, et la
version en deux temps laisse une fenêtre où deux callbacks simultanés
réussissent tous les deux. Un appel sans `state` valide ne fait rien d'autre
que rediriger vers l'interface, et les trois cas « inconnu », « déjà
consommé » et « expiré » reçoivent volontairement la même réponse : les
distinguer renseignerait quelqu'un qui tâtonne.

---

## 2026-10 — `provider-disconnect` ne croit le `userId` du corps que sur présentation de la clé service_role

**Décision** : la fonction accepte deux appelants. L'athlète avec son jeton de
session, et `delete-account` avec la clé `service_role`. Le `userId` transmis
dans le corps n'est retenu que si le porteur est exactement
`SUPABASE_SERVICE_ROLE_KEY` ; sinon l'identité déconnectée est celle du JWT et
le corps est ignoré.

**Pourquoi** : `delete-account` appelait déjà `provider-disconnect` avec
`{ userId, provider, internal: true }`. Lire `userId` sans condition aurait
donné à n'importe qui le pouvoir de déconnecter la montre de n'importe qui, la
clé publiable suffisant à atteindre une Edge Function — exactement le trou
qu'avaient `ai-program` et `athlete-insights` avant d'être bouchés. Et le
drapeau `internal: true` n'entre pas dans la décision : une requête qui se
déclare interne ne l'est pas pour autant.

**Vérifié après déploiement** : un POST portant la clé publiable et
`userId: "00000000-…"` répond 401.

**Au passage** : `delete-account` lisait `provider_connections.user_id`, colonne
qui n'existe pas — elle s'appelle `athlete_id`. La requête échouait en 42703,
donc aucune révocation n'avait jamais lieu et un jeton fournisseur survivait à
la suppression du compte. Corrigé. Une erreur tolérée « au cas où la table
n'existe pas encore » masquait une erreur de nom : la tolérance au cas attendu
avalait le cas anormal.

---

## 2026-10 — Les métadonnées OAuth de COROS sont vérifiées, pas seulement lues

**Décision** : `fetchMetadata()` refuse de rendre un document dont l'`issuer`
diffère de l'hôte appelé, dont un endpoint sort de cette origine, ou qui
n'annonce pas `S256`.

**Pourquoi** : `mcp.coros.com` est un routeur. Interrogé depuis l'Europe il
renvoie des métadonnées dont l'`issuer` vaut `https://mcpeu.coros.com`, et
plusieurs clients MCP rejettent la connexion pour « origin mismatch ». Le
contrôle d'`issuer` transforme ce piège en message explicite au lieu d'un 401
inexplicable. Le contrôle d'origine des endpoints empêche un document altéré de
nous faire envoyer le `code` ailleurs. Et l'exigence de `S256` doit échouer
bruyamment : se rabattre sur `plain` reviendrait à désactiver la seule
protection d'un client sans secret.

La région est celle **du compte de l'athlète**, pas la nôtre, et rien ne permet
de la deviner avant qu'il se soit authentifié. Elle est donc demandée dans
l'interface (Europe par défaut) et conservée dans `provider_connections.api_host`.
Se tromper ne casse rien de définitif — l'autorisation échoue, on recommence.

---

## 2026-10 — Le `client_id` COROS vit en base, pas en variable d'environnement

**Décision** : un client enregistré par hôte régional via l'enregistrement
dynamique (RFC 7591), conservé dans `provider_oauth_clients`, créé à la volée
au premier athlète qui se connecte sur cette région. `COROS_CLIENT_ID` a été
retiré de `.env.example`.

**Pourquoi** : il n'y a pas *un* `client_id`. Il y en a un par hôte (`mcpeu`,
`mcpus`, `mcpcn`), et en faire des variables d'environnement obligerait à en
gérer trois et à redéployer pour ajouter une région. À l'inverse,
réenregistrer à chaque autorisation — ce que COROS accepte — créerait un client
par connexion, sans moyen de savoir lequel appartient à qui le jour où il faut
en révoquer un.

Pas de colonne pour un secret dans cette table, et c'est volontaire : COROS
n'en délivre pas. Prévoir la colonne laisserait croire le contraire.

---

## 2026-10 — Le consentement montre est demandé au moment de la connexion, pas à l'inscription

**Décision** : le panneau « Montres & services connectés » demande l'accord
`coros_sync` juste avant la redirection, avec le libellé exact archivé dans
`user_consents.statement`, et l'enregistre **avant** de partir — la redirection
n'a lieu qu'en cas de succès. `PrivacySection` n'affiche l'interrupteur
`coros_sync` que si une décision existe déjà.

**Pourquoi** : une case « synchroniser ma montre COROS » cochée à
l'inscription, alors que l'athlète n'a aucun compte COROS relié, n'est pas un
consentement éclairé — il ne sait ni ce qu'il autorise ni quand. Et dans
l'ordre inverse (autoriser chez COROS puis enregistrer l'accord), le
déclencheur `require_sync_consent` refuserait l'insertion au retour, laissant
l'athlète avec une autorisation accordée chez COROS et un échec incompréhensible
chez nous.

**Ce que la déconnexion n'efface pas** : les activités déjà importées. Ce sont
les données d'entraînement de l'athlète, pas celles du fournisseur. Les
supprimer parce qu'il débranche sa montre lui ferait perdre son historique sans
qu'il l'ait demandé — pour tout effacer, il y a la suppression de compte.
L'interface le dit explicitement plutôt que de laisser deviner.

Et quand COROS ne confirme pas la révocation, l'interface le dit aussi :
« déconnecté côté Agon » n'est pas « l'accès est coupé », et masquer la
différence donnerait à l'athlète une certitude qu'on n'a pas.

---

## 2026-10 — Les chiffres COROS viendront des fichiers FIT, pas des réponses MCP

**Décision** : la synchronisation COROS lira les binaires FIT obtenus par
`queryActivityFitFileDownloadUrls`. Les réponses des autres outils MCP sont
stockées telles quelles dans `raw` et ne servent pas de source de vérité
chiffrée. Conséquence sur l'ordre des chantiers : le parseur FIT devient une
dépendance de la synchronisation, pas un chantier parallèle.

**Pourquoi** : les outils MCP de COROS répondent **en prose**, pas en JSON.
`querySportRecords` rend des lignes du genre
`1. Sport(9807) — 2026-10-03 / Duration: 2:12:38 | Distance: 12.03 km`, et
`getActivityDetail` rend ses métriques en texte sans identifiant ni date. Ce
sont des réponses conçues pour être lues par un modèle de langage dans une
conversation. Parser « 12.03 km » marche aujourd'hui et casse silencieusement
le jour où un séparateur, une unité ou une traduction change. Un FIT est un
format binaire versionné : il casse franchement ou pas du tout.

`queryActivityFitFileDownloadUrls` accepte une plage de dates sans exiger
d'identifiant d'activité, donc l'ingestion peut être pilotée par des URL — des
jetons non ambigus — au lieu d'extraire des identifiants d'une phrase.

**Contrainte à intégrer dans la conception, pas à découvrir après** : 50
fichiers par utilisateur et par 24 h, 10 par appel. Un an d'historique
représente plusieurs jours de rattrapage par lots. Le rattrapage doit donc être
une tâche de fond reprenable qui retient où elle s'est arrêtée
(`synced_through`), et l'athlète doit voir son historique se remplir
progressivement plutôt que conclure que l'intégration ne marche pas.

Les données quotidiennes (sommeil, VFC, FC de repos, stress) n'ont pas
d'équivalent FIT et resteront en prose : raison supplémentaire de laisser
`data_source_policies.ai_allowed = false` pour `coros`. On ne veut pas qu'un
chiffre extrait d'une phrase par heuristique serve de base à un conseil.

*Réserve* : ces formats viennent de la documentation (`coroslab/COROS-MCP`),
pas d'une réponse observée — `/mcp` exige un jeton et aucun athlète n'est
encore connecté. À confronter au réel dès la première connexion.

---

## 2026-10 — `provider-coros-connect` refuse de démarrer sans `APP_URL`

**Décision** : si `APP_URL` n'est pas configuré, la fonction répond 503 avec un
message lisible au lieu de construire l'URL d'autorisation.

**Pourquoi** : `APP_URL` est l'adresse vers laquelle la fonction de retour
renvoie l'athlète, et elle vient de la configuration du serveur — jamais d'un
paramètre de requête, sous peine de faire de la fonction de retour une
redirection ouverte. Sans elle, l'athlète s'authentifierait chez COROS,
accorderait l'accès, puis atterrirait sur une adresse morte : autorisation bien
accordée côté COROS, aucune trace visible côté Agon, aucune idée de ce qui a
échoué. Refuser de partir est le seul comportement honnête — un bouton qui
explique qu'il ne marche pas vaut mieux qu'un aller sans retour.

---

## 2026-10 — Le décodeur FIT est écrit à la main, et partagé entre navigateur et Deno

**Décision** : un décodeur FIT sans dépendance dans
`supabase/functions/_shared/activityFiles/`, atteignable depuis `src/` par
l'alias `@shared`. Pas de bibliothèque npm, pas de copie côté client.

**Pourquoi** : le même format doit être lu à deux endroits — l'import manuel
d'un dossier d'activités par l'athlète, dans le navigateur, et la
synchronisation COROS, dans une Edge Function. Deux parseurs du même format
divergent toujours, et c'est alors l'écart entre un import manuel et une
synchronisation automatique du *même fichier* qui devient impossible à
expliquer. Les bibliothèques npm existantes ciblent Node et embarquent les
tables de profil Garmin, soit plusieurs mégaoctets pour lire quatre types de
messages.

Le dossier vit sous `supabase/functions/` et non dans `src/` parce que
`supabase functions deploy` ne met en paquet que ce répertoire : l'inverse
aurait obligé à dupliquer le fichier au déploiement. Seul `activityFiles/` est
portable et typé par `tsconfig.app.json` ; `auth.ts` importe depuis esm.sh et
resterait cassé au build.

**Pièges du format, pour ne pas les réapprendre** : le numéro de type de base
tient sur les bits 0-4, donc `& 0x1f` et non `& 0x0f` — sinon `uint64z` (0x10)
se lit comme `enum`. Les sentinelles d'invalidité (0xFF, 0xFFFF, 0x7FFF…)
deviennent `null` et jamais `0` : une fréquence cardiaque absente affichée à
zéro est un chiffre faux, pas une donnée manquante. `total_timer_time` est
préféré à `total_elapsed_time`, parce que les pauses faussent l'allure sur du
fractionné. Et le décalage UTC vient de l'écart entre `timestamp` et
`local_timestamp` du message `activity` — donc avec le bon changement d'heure,
ce qu'aucun calcul depuis le fuseau actuel de l'athlète ne donnerait.

**Tests** : un encodeur FIT conforme à la spec construit les octets attendus,
plutôt qu'un fichier binaire déposé en fixture. Un fixture opaque ne prouve que
l'absence de régression ; un encodeur prouve la conformité au format.

---

## 2026-10 — Les URL de fichiers FIT sont cherchées dans de la prose, les chiffres jamais

**Décision** : `extractFitUrls` cherche des URL par expression régulière dans
la réponse textuelle des outils MCP. Aucune autre valeur n'est extraite d'un
texte COROS : les métriques viennent du binaire FIT, et les données
quotidiennes sont stockées telles quelles dans `provider_dailies.raw`, colonnes
typées laissées vides.

**Pourquoi** : les outils MCP de COROS répondent en prose, conçue pour être lue
par un modèle de langage. Chercher dans du texte est donc inévitable quelque
part ; la question est de savoir quoi. Une URL est un jeton non ambigu : elle
est présente ou absente, et un lien mal découpé donne un 404 immédiat, pas un
chiffre faux. « 12.03 km » dépend d'un séparateur décimal, d'une unité et d'une
traduction — remplir `distance_m` à partir de là marcherait aujourd'hui et
casserait silencieusement le jour où COROS change une virgule.

Même raisonnement pour la santé : sommeil, VFC et FC de repos n'ont pas
d'équivalent FIT. Plutôt que de deviner `hrv_ms` depuis une phrase, le texte est
conservé brut. Un nombre extrait par heuristique aurait l'apparence d'une mesure
et serait affiché à côté de vraies mesures, indistinguable d'elles. C'est aussi
une raison de plus de laisser `data_source_policies.ai_allowed = false` pour
`coros` : on ne veut pas qu'un conseil s'appuie sur un chiffre deviné.

---

## 2026-10 — Le rattrapage d'historique avance par fenêtres de dates, jamais par sous-ensemble d'URL

**Décision** : la synchronisation demande les URL FIT sur une fenêtre de dates
(30 jours au départ), resserre la fenêtre — en divisant sa largeur — jusqu'à ce
que le nombre d'URL tienne dans le budget restant, et n'avance
`synced_through` que si la fenêtre a été traitée en entier.

**Pourquoi** : COROS limite à 50 téléchargements par athlète et par 24 h, 10 par
appel. Une plage d'un an renverrait des centaines d'URL dont on ne pourrait
traiter que quelques dizaines — et il faudrait alors choisir lesquelles. Comme
les URL ne portent pas de date (la date n'apparaît qu'après décodage du
fichier), tout choix arbitraire créerait des trous dans l'historique dont
personne ne saurait plus la cause. Avancer par fenêtres datées garantit qu'il
n'y a jamais de trou, seulement un bord qui progresse.

Lister est gratuit, télécharger est compté : relister une fenêtre plus étroite
coûte un appel et ne consomme aucun quota. C'est pour cela que la boucle
resserre au lieu de tronquer.

Conséquence assumée : un historique long se remplit sur plusieurs jours, et
l'interface le dit explicitement — sinon l'athlète conclut que l'intégration ne
marche pas.

---

## 2026-10 — Le budget de fichiers est plus étroit pour l'athlète que pour le cron

**Décision** : le cron (clé `service_role`) dispose des 50 fichiers quotidiens ;
un appel authentifié par un jeton de session en obtient 10. La distinction est
appliquée par le serveur, pas par l'interface.

**Pourquoi** : le quota est par athlète et par 24 h, et il est partagé entre le
bouton « synchroniser maintenant » et le rattrapage automatique. Laisser le
quota entier au bouton permettrait de l'épuiser en trois clics, puis de bloquer
le cron de la nuit suivante — l'athlète impatient se punirait lui-même, sans
rien voir. Le bouton est un complément, le cron est le rattrapage.

Côté interface, le même raisonnement se lit dans le compte rendu affiché : les
refus y figurent à côté des réussites. « 12 activités importées » sans mention
des 3 fichiers illisibles laisse croire à un succès complet, et l'athlète
cherche ensuite pourquoi une sortie manque.

---

## 2026-10 — Les noms d'outils MCP sont résolus contre la liste publiée par le serveur

**Décision** : à chaque exécution, la synchronisation appelle `tools/list`,
journalise les noms obtenus, et résout chaque outil dont elle a besoin par nom
exact, puis par casse, puis par motif. `resolveTool` renvoie `null` plutôt que
de deviner, et l'absence est remontée comme un refus explicite.

**Pourquoi** : nos noms d'outils viennent de la documentation, pas d'une réponse
observée — `/mcp` exige un jeton, et il a fallu écrire la synchronisation avant
qu'un athlète soit connecté. Le premier essai avait déjà noté `getActivityList`
là où l'outil s'appelle `querySportRecords` : la documentation s'était révélée
fausse une fois avant même la première requête. Un nom erroné produit une erreur
MCP opaque, qu'on passe une nuit à chercher du côté du serveur.

Le motif n'est pas là pour masquer un problème mais pour survivre à un
renommage tout en le rendant visible dans les journaux. Et la liste
journalisée est ce qui permettra enfin de remplacer, dans
`COROS_INTEGRATION.md`, une réserve documentaire par une observation.

---

## 2026-10 — Le doublon inter-sources est refusé à l'insertion, pas toléré

**Décision** : avant d'insérer une activité, la synchronisation vérifie
l'absence d'`external_id` identique pour cet athlète **toutes sources
confondues**, et non seulement pour `coros`.

**Pourquoi** : `external_id` est l'empreinte SHA-256 du contenu du fichier, et
la contrainte d'unicité porte sur `(athlete_id, source, external_id)`. Un
athlète qui importe son archive Strava *puis* connecte sa montre fournit donc
deux fois les mêmes octets sous deux sources : même empreinte, deux lignes, une
sortie affichée en double. La contrainte ne peut pas l'empêcher sans perdre la
capacité de distinguer les provenances, qui sert au contrôle `ai_allowed`. Le
contrôle explicite coûte une requête et évite un doublon visible que personne ne
saurait expliquer.

L'erreur 23505 reste traitée comme un doublon et non comme un échec : deux
exécutions concurrentes atteignent le résultat voulu.

---

## 2026-10 — Le cron appelle l'Edge Function avec la clé service_role lue dans le Vault

**Décision** : `trigger_coros_sync()` lit `project_url` et `service_role_key`
dans Supabase Vault et appelle la fonction par `net.http_post`. Les secrets ne
sont pas écrits dans la migration, et la fonction avertit puis ne fait rien s'ils
sont absents.

**Pourquoi** : une migration est versionnée, donc un secret écrit dedans est un
secret public. Le Vault est déjà en place pour les jetons fournisseurs ; l'y
ajouter n'élargit pas la surface — quiconque peut lire le Vault détient déjà les
jetons OAuth des athlètes.

**Alternative écartée** : un `CRON_SECRET` dédié, dont la fuite coûterait moins
cher que celle de la clé `service_role`. Il aurait fallu passer la fonction en
`verify_jwt = false`, un secret quelconque n'étant pas un JWT et la passerelle
Supabase le rejetant avant d'atteindre notre code. Pour une fonction capable
d'agir sur n'importe quel athlète, garder la vérification de jeton de la
passerelle vaut mieux qu'un secret plus étroit mais sans rempart devant.

Le choix de ne rien envoyer quand les secrets manquent est volontaire : un appel
vers `null/functions/v1/...` échouerait de façon illisible, alors qu'un
avertissement nommé se retrouve dans les journaux de pg_cron.

L'appel est asynchrone. Plusieurs athlètes, chacun avec des téléchargements de
fichiers, dépassent largement le temps qu'un travail cron doit passer à tenir
une transaction ouverte. Le vrai journal de ce qui s'est passé est
`provider_connections.last_sync_at` / `last_error`, pas le code de retour HTTP.

---

## 2026-10 — Le consentement montre est revérifié à chaque synchronisation

**Décision** : `syncConnection` appelle `hasConsent(..., "coros_sync")` avant de
parler à COROS. S'il est absent, la connexion passe en `consent_withdrawn` et la
synchronisation s'arrête.

**Pourquoi** : le jeton d'accès reste techniquement valide après un retrait de
consentement — c'est le choix documenté en 2026-10 de ne pas révoquer en SQL. Si
le cron continuait à puiser chez COROS avec ce jeton, la case décochée ne serait
qu'un affichage. Le contrôle à la connexion ne suffit pas : il protège le
premier accès, pas les trois cents suivants.

Au passage, l'énumération `provider_status` de l'interface avait été écrite de
mémoire, avec un `expired` et un `error` qui n'existent pas, et sans
`needs_reauth` qui existe — donc le seul état demandant une action de l'athlète
s'affichait comme `undefined`. Les quatre valeurs sont désormais reprises à
l'identique de la base, et distinctes exprès : `needs_reauth` est un refus du
fournisseur, `consent_withdrawn` une décision de l'athlète, et les confondre
ferait afficher « reconnecte ta montre » à quelqu'un qui vient justement de
retirer son accord.

---

## 2026-10 — Les décodeurs de fichiers d'activité sont partagés navigateur / Deno, et écrits à la main

**Décision** : FIT, TCX, GPX et la lecture d'archive vivent dans
`supabase/functions/_shared/activityFiles/`, sans aucune dépendance, et sont
importés par le navigateur via l'alias `@shared`. Le XML est analysé par un
scanner en flux écrit pour l'occasion, pas par `DOMParser` ni par une librairie.

**Pourquoi une seule implémentation** : `supabase functions deploy` ne met en
paquet que `supabase/functions/`, donc le code partagé doit y vivre ; le
navigateur le lit depuis là plutôt que d'en garder une copie. Deux parseurs du
même format divergent toujours, et l'écart apparaîtrait comme une différence
inexplicable entre l'import manuel et la synchronisation automatique du *même*
fichier.

**Pourquoi pas `DOMParser`** : il n'existe pas dans Deno, dont la bibliothèque
par défaut n'a aucun type DOM — `deno check` échouerait. Un parseur DOM coûte
par ailleurs des dizaines de mégaoctets de mémoire de pointe pour un GPX de
50 000 points, sur un téléphone, afin d'en extraire huit nombres. Le scanner
calcule les agrégats point par point.

**Pourquoi réduire les noms qualifiés au nom local** : Garmin écrit `ns3:TPX`,
d'autres `tpx:TPX`, Strava `gpxtpx:hr`. Le préfixe n'a aucune valeur
sémantique ; s'y fier ferait perdre la fréquence cardiaque selon l'exportateur,
sans erreur visible.

---

## 2026-10 — Chaque agrégat reconstitué nomme sa source dans `details`

**Décision** : `details` porte `distanceSource`, `durationSource`,
`avgHrSource`, `elevationSource` et `localDateSource`. Les agrégats sont pris
dans le fichier quand il les donne, et calculés sinon.

**Pourquoi** : les trois formats ne disent pas la même chose. Un FIT porte
`total_distance`, `total_ascent` et `total_timer_time` ; un TCX n'a que la
distance ; un GPX n'a rien. La durée d'un GPX est donc du temps écoulé, pauses
comprises, et son dénivelé est reconstruit. L'écart avec l'application du
fabricant est inévitable — ce qui est évitable, c'est qu'il soit inexplicable.

**Alternative écartée** : détecter les pauses d'un GPX par les trous entre
points. L'enregistrement intelligent laisse légitimement trente secondes entre
deux points en mouvement : la « correction » retirerait du temps réellement
couru.

**`Z` n'est pas le fuseau 0** : `Z` dit que l'instant est en UTC, pas que
l'athlète était à Greenwich. Le jour local retombe alors sur UTC, et
`localDateSource` le dit. Utiliser le fuseau de l'appareil qui importe a été
écarté : il est faux en voyage et, pire, il diffère entre le navigateur et une
Edge Function — soit deux jours locaux pour un seul fichier.

---

## 2026-10 — Garde-fous contre les nombres plausibles mais faux

**Décision** : position exactement (0, 0) ignorée, segments jamais pontés,
vitesse implicite au-delà de 40 m/s traitée comme un saut GPS, dénivelé calculé
avec une hystérésis de 3 m.

**Pourquoi** : chacun de ces cas produit un nombre d'apparence normale. (0, 0)
est la sentinelle d'absence de fix, dans le golfe de Guinée : la prendre pour
une position fait afficher un 10 km à 420 km. Sommer naïvement les écarts
d'altitude positifs fait du bruit barométrique le dénivelé lui-même sur 50 000
points. Et une frontière de `<trkseg>` ou de `<Track>` est une interruption
d'enregistrement : la corde droite qui la franchit n'a jamais été parcourue.

---

## 2026-10 — L'index du zip est lu depuis le répertoire central, par tranches

**Décision** : `listZipEntries` cherche l'EOCD en fin de fichier (ZIP64
compris) et lit l'index central ; les membres sont extraits par
`ByteSource.slice()`. La décompression est bornée pendant la lecture.

**Pourquoi le répertoire central** : les en-têtes locaux portent des zéros
quand le membre a été écrit en flux (descripteur de données différé). L'index
en fin de fichier est la seule source fiable — et c'est aussi ce qui autorise
la lecture ciblée.

**Pourquoi par tranches** : `Blob.slice()` ne lit que la plage demandée, donc
une archive plus grosse que la mémoire disponible reste traitable. Sur un
téléphone, avec un export de plusieurs centaines de mégaoctets, ce n'est pas un
cas théorique.

**Pourquoi la borne est vérifiée pendant la décompression** : un flux piégé ne
déclare pas sa taille. Attendre la fin pour s'apercevoir qu'elle dépasse la
mémoire disponible revient à ne pas la vérifier.

**Aucune dépendance** : `DecompressionStream` est dans la plateforme
(navigateur, Deno, Node 18+). Ajouter JSZip ou fflate aurait aussi signifié le
faire fonctionner sous Deno, pour un service déjà rendu.

---

## 2026-10 — L'aiguillage se fait sur le contenu, et les métadonnées sont comptées, pas refusées

**Décision** : `parseActivityFile` déplie `.gz` par suffixe *ou* par octets
magiques, puis reconnaît FIT, TCX et GPX à leur signature. Les membres
d'archive non exploitables (profil, flux, médias, `__MACOSX`) sont comptés dans
`ignored`, pas listés dans `rejected`.

**Pourquoi le contenu** : un athlète renomme, le système ajoute « (1) », un
exportateur écrit `.gpx` dans un fichier qui est un TCX. Décider sur
l'extension donne alors une erreur de décodage incompréhensible, là où une
signature donne une réponse juste ou un refus clair — « racine `<gpx>` : ce
fichier est un GPX, pas un TCX ».

**Pourquoi compter sans refuser** : un export Strava contient une vingtaine de
fichiers de métadonnées. Les lister comme « refusés » noierait les vrais refus,
ceux dont l'athlète doit s'inquiéter. Pour la même raison, un membre illisible
n'interrompt pas l'archive : sur quatre cents sorties, une seule abîmée
annulerait tout l'import sans que personne sache laquelle retirer.

---

## 2026-10 — L'import de fichiers se fait entièrement dans le navigateur

**Décision** : l'athlète dépose ses fichiers, le navigateur les décode et
n'envoie que les lignes `provider_activities` (`source = 'file_import'`). Les
octets ne quittent pas l'appareil et ne sont pas conservés. Les décodeurs sont
chargés en `import()` dynamique.

**Pourquoi** : une archive d'export pèse couramment plusieurs centaines de
mégaoctets. La téléverser pour en extraire huit nombres par sortie coûterait à
l'athlète son forfait mobile pour un résultat identique — et se heurterait aux
limites de taille de requête et de durée d'une Edge Function. Accessoirement,
ne rien stocker est la position la plus simple à tenir vis-à-vis du RGPD : il
n'y a pas de fichier à effacer.

**Pourquoi le chargement différé** : les quatre formats réunis pèsent plus que
l'écran de séance (26 ko de paquet), et la quasi-totalité des ouvertures de
l'application n'importe aucun fichier. L'import est déjà un geste long,
quelques centaines de millisecondes y sont invisibles ; un démarrage alourdi,
non.

---

## 2026-10 — Deux enregistrements d'une même sortie sont rapprochés sur l'heure de départ et le sport

**Décision** : au-delà du contrôle d'empreinte, une activité dont le départ
tombe à moins de deux minutes d'une activité déjà en base est comptée comme
déjà connue — sauf si les deux sports sont connus et différents.

**Pourquoi** : `external_id` est l'empreinte du *contenu*. Le FIT et le GPX
d'une même sortie ont des octets différents, donc des empreintes différentes, et
la contrainte d'unicité ne peut rien y voir. Strava exporte parfois les deux : un
athlète qui dépose « tout » aurait chaque sortie en double sans qu'aucun chiffre
ne l'explique.

**Pourquoi deux minutes et pas dix** : un export GPX perd les secondes
antérieures à la première position GPS, donc son début arrive après celui du
FIT, mais jamais de beaucoup. **Pourquoi le contrôle du sport** : sans lui, la
transition d'un triathlon — natation puis vélo démarrés à une minute
d'intervalle — ferait disparaître une discipline entière. L'erreur à éviter en
priorité est celle-là : un doublon affiché se voit et s'efface, une sortie
avalée disparaît du suivi sans message.

Le rapprochement s'applique aussi à l'intérieur d'un même dépôt : les deux
fichiers sont alors nouveaux vis-à-vis de la base, et c'est l'un par rapport à
l'autre qu'ils font doublon.

---

## 2026-10 — Un seul composant et un seul hook de sorties pour l'athlète et pour son coach

**Décision** : `ProviderActivityList` et `useProviderActivities` sont montés tels
quels des deux côtés. Aucun filtre de visibilité n'est écrit en TypeScript ; la
requête est identique et c'est RLS qui tranche.

**Pourquoi** : côté coach, trois conditions doivent être réunies — être le coach
de cet athlète, que les conditions du fournisseur autorisent l'affichage à un
tiers (`coach_visible`), et que l'athlète ait consenti à la synchronisation de
cette source. Les réécrire dans le client donnerait deux règles à maintenir dont
une seule protège vraiment, et celle du client serait contournable. Deux
composants divergeraient aussi avec le temps, et l'athlète finirait par ne plus
savoir ce que son coach voit.

**Conséquence assumée** : un coach peut voir une liste plus courte que son
athlète, sans message d'erreur. C'est le comportement voulu — un retrait de
consentement doit agir tout de suite, pas après un nettoyage qu'on penserait à
faire.

**Exception au masquage en `viewOnly`** : dans le profil athlète, les blocs
« Montres & services connectés » et « Confidentialité » sont cachés au coach
parce qu'ils engagent l'athlète auprès d'un tiers. La liste des sorties, elle,
reste visible : elle ne fait que lire, et la base limite déjà ce qu'elle rend.

---

## 2026-10 — La provenance des chiffres est affichée, pas seulement stockée

**Décision** : chaque ligne de sortie se déplie sur les mentions de provenance
écrites par les décodeurs (`distanceSource`, `durationSource`,
`elevationSource`, `avgHrSource`, `localDateSource`, `skippedLegs`), rendues
telles quelles. Un FIT, dont les valeurs sont lues et non calculées, affiche à la
place une phrase unique disant exactement cela.

**Pourquoi** : un GPX n'a ni durée de mouvement ni dénivelé mesuré. L'écart avec
l'application du fabricant est donc inévitable, et sans explication la seule
conclusion possible pour l'athlète est « Agon se trompe ». C'est la partie de
l'interface qui paraît superflue et qui ne l'est pas.

**Pourquoi ne pas retraduire les mentions côté affichage** : les décodeurs les
écrivent déjà en français lisible. Les reformuler ici créerait une deuxième
version du même texte, qui cesserait de correspondre à la première dès la
prochaine modification d'un décodeur.

---

## 2026-10 — Une mesure absente affiche un tiret, jamais zéro, et seules les mesures présentes sont affichées

**Décision** : les formateurs de `activityDisplay.ts` rendent « — » pour `null`,
`undefined`, `NaN` et — pour une durée ou une allure — pour zéro. La liste ne
construit la rangée de mesures qu'avec les champs qui ont une valeur.

**Pourquoi** : une allure à 0:00 posée à côté de vraies mesures a le même poids
visuel qu'elles alors qu'elle ne mesure rien, et `distance_m / 1000` rendrait
`NaN` sans la conversion des `numeric` que PostgREST sérialise en texte — le
symptôme serait une colonne vide, pas une erreur. Inversement, afficher
systématiquement les six mesures donnerait des rangées de tirets : une case vide
en dit plus qu'un zéro, mais quatre cases vides ne disent rien. Les mesures
disponibles dépendent de ce que le fichier contient, pas du sport — une
« natation » sans distance et un renforcement avec cardio existent tous les deux.

**Cas voisin** : `+0 m` de dénivelé est conservé, parce que c'est une vraie
mesure sur du plat.

---

## 2026-10 — Les sorties réelles et les séances programmées restent deux blocs séparés

**Décision** : dans l'onglet Historique, la liste des sorties de montre est
placée au-dessus de l'historique des séances, dans son propre cadre. Le
récapitulatif par sport se limite à trois chiffres et ne produit aucun graphique.

**Pourquoi** : ce que la montre a enregistré n'est pas ce que le coach avait
programmé. Un graphique de plus à côté de ceux du suivi inviterait à comparer
deux séries qui ne mesurent pas la même chose, et un écart serait lu comme une
erreur de l'application. L'ordre reflète la question que le coach se pose en
ouvrant l'onglet : ce que l'athlète a réellement fait.

---

## 2026-10 — Les données Garmin sont exclues de tout traitement par IA, sans y être obligées

**Décision** : `data_source_policies.ai_allowed` passe à `false` pour `garmin`
(migration `20261029100000_garmin_ai_opt_out.sql`). Gemini reste déclaré comme
sous-traitant dans le dossier Garmin et dans la politique de confidentialité —
il est toujours utilisé pour la rédaction assistée de programmes, la barre de
chat du coach et les insights d'athlète — mais aucune donnée issue de l'API
Garmin ne l'atteint.

**Pourquoi, alors que rien ne l'impose** : la clause 4.1(b) du Connect
Developer Program Agreement autorise l'affichage à un tiers avec le
consentement de l'utilisateur et ne dit rien de l'IA. Le champ « tiers qui
traitent les données de l'appareil » du formulaire est celui qui fait refuser
les dossiers, et il appelle une réponse qu'un relecteur puisse contrôler.
Déclarer « Gemini est utilisé, mais pas sur vos données » n'a de valeur que si
c'est le schéma qui l'empêche, et pas la discipline du code applicatif. Le
trigger `apply_source_ai_policy` écrase ce que l'appelant a posé : un client
compromis ne peut pas marquer une donnée Garmin comme transmissible.

**Ce qui a motivé la vérification** : la fonctionnalité IA était crue
abandonnée. Elle ne l'est pas — trois surfaces sont montées et actives
(`CoachProgramEditor`, `AIChatBar` dans `CoachLayout`, `athlete-insights` via
`useAthleteTrends`). Déclarer à Garmin l'absence de traitement IA aurait été
une fausse déclaration, et une fausse déclaration découverte après approbation
coûte l'accès. D'où la règle : on vérifie dans le code avant de déclarer, même
quand on est à peu près sûr.

**Conséquence assumée** : le consentement `ai_programming` de l'athlète ne
lève pas cette exclusion. Un athlète qui accepte le traitement par IA verra
quand même ses données Garmin en être écartées. L'inverse lui ferait porter une
décision qui est la nôtre, prise vis-à-vis d'un fournisseur.

**Pour revenir en arrière** : il ne suffit pas de repasser la ligne à `true`.
L'exclusion est déclarée dans le dossier, donc le changement doit être annoncé
à Garmin. `coros` reste à `false` pour une raison différente — ses conditions
n'ont pas été relues sur ce point.

---

## 2026-10 — La Training API est demandée à Garmin avant d'être codée, et le dossier le dit

**Décision** : le dossier Garmin demande trois APIs — Activity, Health et
**Training** — au lieu des deux initialement prévues. Courses et Women's Health
restent écartées.

**Pourquoi Training** : elle publie une séance vers le calendrier Garmin
Connect de l'athlète, qui la synchronise sur sa montre. C'est le seul sens
Agon → appareil qu'offre le palier Starter, et il correspond au cœur du
produit : mettre la prescription du coach sous les yeux de l'athlète au moment
où il s'entraîne. Aujourd'hui cela veut dire lire son téléphone entre deux
séries.

**Pourquoi la demander maintenant alors qu'elle n'est pas codée** : trois voies
existaient, deux étaient mauvaises. L'ajouter après coup suppose de redéposer
une demande et de repasser une revue. La demander en laissant croire qu'elle
est implémentée est une fausse déclaration. Reste la troisième : la demander en
écrivant qu'elle est à construire, ce que fait le §4. Un périmètre annoncé
comme futur et décrit précisément se défend ; un périmètre non décrit se lit
comme une prise de scope.

**Ce que ça ajoute au travail d'après approbation** : traduire une séance Agon
en *workout* Garmin, et tenir la mise à jour et la suppression. Une séance
modifiée par le coach doit l'être aussi dans le calendrier de l'athlète, sinon
il s'entraîne sur une version périmée — c'est le bogue qui ferait perdre
confiance le plus vite. Le rendu dépend du modèle de montre : une séance de
course structurée passe bien, une séance de force détaillée moins.

**Pourquoi pas Courses ni Women's Health** : Agon ne planifie pas d'itinéraire.
Les données de cycle menstruel relèvent de l'article 9 du RGPD — consentement
explicite distinct, analyse d'impact, conservation propre. C'est un chantier de
conformité entier, pas une case à cocher.


## 2026-10 — L'assistant IA du coach lit par une API et propose, il n'écrit pas

**Contexte** : un coach veut que son assistant IA personnel (Claude, sur son
ordinateur) lise les données de ses athlètes pour en faire des analyses et des
synthèses, et lui propose des axes de travail ou des modifications. Modèle
repris d'une autre app (Polaris), adapté à ce qui diffère ici : des données de
santé, et plusieurs personnes autour d'un même athlète.

**Décision** : Edge Function `coach-api`, clé `agon_…` réservée aux coachs
(hash SHA-256 seul en base), lecture des athlètes consentants, et dépôt de
propositions dans `coach_api_drafts` que le coach applique ou écarte dans Agon.

**Pourquoi des propositions et pas des écritures** : deux raisons, chacune
suffisante.
- Le front charge chaque clé `app_data` entière et la réécrit entière à la
  sauvegarde suivante. Une écriture serveur faite pendant qu'un onglet est
  ouvert serait écrasée sans bruit. Polaris règle ce problème par une file
  d'opérations rejouée automatiquement ; ici le rejeu est un clic du coach, et
  il passe par la même mutation que l'éditeur.
- Le texte de consentement dit à l'athlète que son coach « relit tout ». Une
  écriture directe le rendrait faux.

**Pourquoi un module d'opérations partagé** (`_shared/coachApiOps.ts`) : le
serveur valide la proposition, l'app l'applique. Avec deux définitions, une
proposition acceptée par l'un pourrait être appliquée autrement par l'autre.
L'id d'un exercice ajouté est fixé à la validation, donc l'application est
déterministe. Une modification de paramètres exige `a_partir_de` (numéro
d'occurrence de la séance) : sans lui, elle réécrirait aussi les séances déjà
faites, comme le rappelle `toMultiWeekSession`.

**Pourquoi une empreinte de contenu et pas `updated_at`** : pour prévenir le
coach qu'un programme a changé depuis la proposition. `app_data.updated_at`
n'est écrit que par `sSave`, pas par `useUpdateProgrammation`, et aucun trigger
ne le tient à jour. Le faire bouger à chaque édition aurait changé les fils
d'activité qui le lisent. La proposition garde le SHA-256 du JSON visé ; l'app
le recalcule avant d'appliquer.

**Consentement** : une seule case IA (`ai_programming`), élargie pour nommer
Google Gemini (via Agon) et l'assistant Claude du coach. Choix du propriétaire,
contre une case séparée par destinataire comme pour Garmin et COROS. Le texte
reste exact sur ce qui diffère : Agon peut garantir que Gemini n'entraîne pas
ses modèles avec ces données (API payante), pas Claude, qui passe par le compte
personnel du coach. Un accord donné sous l'ancien texte ne vaut pas pour
Claude : le serveur exige `doc_version >= AI_ASSISTANT_SINCE`, et
`LEGAL_VERSION` passe au 30 octobre pour re-solliciter tout le monde.

**Ce qui ne sort pas** : le texte libre écrit par l'athlète (ressenti,
commentaires de séance, notes de sommeil ou de blessure) — c'est là qu'un
diagnostic ou un traitement peut se glisser. Le nom de famille. Les données
Garmin (les vues `ai_provider_*` les excluent déjà). Un athlète qui n'a pas
consenti n'apparaît pas du tout, et « pas ton athlète » et « pas d'accord »
renvoient la même 404 : la différence révélerait sa décision.

**Traçabilité** : chaque lecture est écrite dans `coach_api_access_log` avant
d'être servie ; si l'écriture échoue, rien n'est servi. C'est ce qui permet de
répondre à l'art. 15.1.c (à qui ses données ont été communiquées) avec des
faits.

**Semaine d'entraînement** (`kind: "semaine"`) : l'assistant propose en un
bloc des séances créées (musculation dans `asp:prog`, énergie en copie propre
à l'athlète), leurs placements sur des dates et le thème de chaque jour. Elle
ajoute sans rien supprimer ; seul le thème d'un jour déjà posé est remplacé,
et l'aperçu le montre barré (choix du propriétaire). Les séances de muscu
créées sont `once`, sans jour fixe : elles n'ont lieu qu'aux dates placées.
Les séances énergétiques arrivent en JSON structuré, validé côté serveur
comme le reste, plutôt qu'en texte YOXX : les parseurs YOXX dépendent de
`src/` et ne tournent pas dans Deno, donc l'assistant n'aurait reçu aucune
erreur à corriger. Les écritures d'une semaine (programme, séances,
placements, thèmes) ne sont pas atomiques : une panne en route est défaite
par le journal d'annulation (voir plus bas).

**Écriture directe et annulation** (31/10/2026) : le coach veut que
l'assistant inscrive lui-même ce qu'ils ont validé ensemble, sans clic de
plus. `"appliquer": true` sur une proposition l'applique tout de suite ; le
mode d'emploi réserve ce cas à une demande explicite du coach. Pas
d'interrupteur par clé (choix du propriétaire, contre ma recommandation : une
clé volée peut donc écrire). Contrepartie demandée par le propriétaire : tout
doit pouvoir être défait. L'application se fait désormais **côté serveur**,
pour le clic dans Agon comme pour l'assistant (l'app appelle `coach-api` avec
la session du coach) : un seul code, et un journal d'annulation (`undo`) que
seul le serveur écrit — il est rejoué avec la clé de service, il ne doit pas
venir du navigateur. Le journal sert aussi de rollback : une application qui
échoue en route est défaite avant de répondre. L'annulation ne supprime
jamais ce que l'athlète a réalisé (séance faite, séance énergie faite), ni la
définition d'une séance qu'il a faite ; elle refuse d'écraser un programme ou
des objectifs modifiés depuis sans confirmation (`forcer`). La politique RLS
ne laisse plus au coach que « écarter » depuis le navigateur.

**Événements** : compétitions, tests (valeurs mesurées), et événements du
calendrier de l'athlète **avec leur titre**, texte libre de l'athlète —
exception assumée à la règle ci-dessus, choisie par le propriétaire et
annoncée dans le texte de consentement.

**Planification** (`kind: "plan"`, 01/11/2026) : périodisation, compétitions,
tests et retraits du planning, plus toutes les opérations d'une semaine, dans
**une seule proposition** — donc une seule annulation pour un plan entier.
Les règles du planning de l'app (lundi → dimanche, une semaine par semaine
ISO, pas de chevauchement entre sœurs, un enfant dans son parent) sont
vérifiées à la validation sur une copie de l'état, opération après
opération : l'assistant reçoit une erreur qui nomme le champ. C'est la seule
garde : la base ne les vérifie pas. La copie suit aussi les séances prévues
qui partent avec leur semaine, pour refuser dès la validation ce qui
échouerait à l'application. Testé contre la structure réelle des tables
(contraintes, cascades, triggers) chargée dans PGlite : saison complète,
suppressions en cascade, déplacement de cycle, panne en route, annulation
exacte. Choix du propriétaire : suppression
autorisée, mais **le réalisé reste** — supprimer un cycle retire ses séances
prévues, les séances faites restent sans semaine (alors que l'écran de l'app
les supprime) ; un test passé ne se modifie pas ; une séance retirée passe
« sautée » (comme le calendrier du coach, pour ne pas réapparaître).
Journal : lignes supprimées (colonnes listées, `ROW_COLUMNS`), modifiées, et
liens remis à zéro par une suppression (`relink` : semaine d'une séance faite,
compétition d'un plan de course) ; les enfants sont inscrits avant les
parents, pour que l'annulation recrée les parents d'abord. Mésocycles et
semaines n'ont pas d'`athlete_id` : l'annulation vérifie que leur parent est
à l'athlète, et force `athlete_id` sur toute ligne recréée.

**Fiches et habitudes** (01/11/2026, même `kind: "plan"`) : l'assistant
attribue une fiche du coach (`doc_assignments` source `manuel`, avec note),
la rattache à une séance (JSON de `asp:prog` ou `energy_sessions.fiches`),
crée des habitudes, et dépose une fiche qu'il a fabriquée (`POST /fiches`).
- Une fiche fabriquée arrive **en banque**, étiquetée `claude`, jamais
  directement en fiche perso : la RLS `can_read_doc` rend une fiche perso
  visible à l'athlète dès qu'elle existe, ce qui contournerait la
  proposition. `assign_fiche` avec `perso: true` la range chez l'athlète
  (l'annulation la remet en banque), seulement si elle vient de l'assistant
  et n'est donnée à personne d'autre. Le dépôt n'écrit rien chez un athlète :
  il est direct (choix du propriétaire), et se défait par `DELETE /fiches/:id`
  ou depuis la banque.
- Pas de rattachement sur une séance énergétique de la bibliothèque : elle est
  partagée, le changement toucherait d'autres athlètes.
- Rattachements journalisés à l'unité (`fiche_link` / `fiche_unlink`), pas par
  copie de tout `asp:prog` : annuler ne refuse pas pour un programme modifié
  depuis, et n'efface pas les retouches du coach.
- Le serveur resynchronise lui-même les attributions `programme` / `energie`
  après chaque application et annulation (`syncFicheAssignments`, même calcul
  que la RPC `sync_doc_assignments`, qui exige une session) : une écriture
  directe est vue tout de suite par l'athlète. Une attribution recréée ainsi
  repart « non vue ».
- `habits.created_by` (migration 20261101120000) : NULL = posée par l'athlète.
  Le nom de ces habitudes est un texte libre de l'athlète, il ne sort pas
  (assiduité seulement) et l'assistant ne les modifie pas. La première
  habitude active `habit_tracker_enabled` ; l'annulation le désactive, sauf
  si une habitude créée avec lui a été cochée (elle reste, le suivi aussi).
- Testé contre la structure réelle des tables (PGlite) : contraintes
  d'unicité, cascades, panne en route, annulation exacte.

**Limites connues** :
- Si l'athlète renomme une habitude posée par le coach, son nouveau nom part
  chez l'assistant.
- La base ne vérifie ni les chevauchements ni l'inclusion dans le parent
  (aucun trigger, vérifié le 01/11/2026 ; seul `end_date > start_date`) : le
  validateur est la seule garde. Une proposition appliquée longtemps après sa
  validation n'est pas recontrôlée.
- L'athlète ne voit pas lui-même ce journal : il faut le lui fournir sur
  demande.
- Si l'éditeur de programmation est ouvert pendant une écriture directe, sa
  sauvegarde différée peut l'écraser.

- Si le coach applique une proposition pendant que l'éditeur de programmation
  a une sauvegarde différée en cours (800 ms), cette sauvegarde peut l'écraser.
  Fenêtre étroite, non traitée.

---

## 2026-10 — Tests HYROX : moteur pur, paramètres versionnés injectés

**Décision** : le moteur des Tests HYROX (`src/lib/hyrox/tests/`) ne lit aucune constante de grille. Il reçoit un `GridSet` (grilles 1-5, poids, paramètres course, paramètres d'axes, règles), stampe chaque sortie `algo_version` + `grid_version`, et ne modifie jamais les entrées brutes. `GRID_SET_V1` est la seule copie des valeurs v1 : il servira de seed SQL.

**Pourquoi** : Hugo veut perfectionner la batterie et les calculs en continu, sans redéployer, et pouvoir recalculer une ancienne analyse avec une nouvelle version sans perdre l'ancienne (comparaison aux vrais chronos de course).

**Détails** :
- Port fidèle du radar bilan YOXX du 31/10/2026, vérifié par les golden tests 1 à 3 (le radar exécuté dans node a servi d'oracle).
- Les prédictions 5 et 10 km tronquent les secondes à l'affichage (`fmtTime(s, { floor: true })`), comme l'outil de référence (10 km = 55:22,8 → 55:22).
- Le moteur propose les axes de travail ; seule la version validée par le coach sera montrée à l'athlète (PR 2 et 4).
- Règles d'axes sous forme de données (`condition` jsonb : métrique, opérateur, seuil, `all` / `any`), pour vivre dans `hyrox_work_axes_rules`.

---

## 2026-11 — Tests HYROX en base : snapshot figé, brouillon d'axes séparé, courses dans hyrox_results

**Décision** :
- Une analyse (`hyrox_test_analyses`) est un snapshot figé par trigger : entrées brutes, profil, sorties et versions. Recalculer avec une autre version crée une nouvelle ligne (`recalculated_from`), l'ancienne reste.
- La proposition d'axes du moteur et le contexte de l'athlète (douleur, blessure, envie) vivent dans `hyrox_test_axes_drafts`, lisible par le coach et l'admin seulement. L'athlète lit une analyse seulement après validation (`validated_at`, qui exige `axes_validated`). La RLS n'est donc pas calquée à l'identique sur `hyrox_results` : l'athlète n'écrit pas d'analyse.
- Pas de table `hyrox_race_results` : les courses vivent déjà dans `hyrox_results` (runs, stations, Roxzone, rang, participants) ; on y ajoute top % final, rang et top % Roxzone, cause.
- Grilles, paramètres et règles dans 5 tables versionnées, une seule version active.
- Seed généré depuis `GRID_SET_V1` et vérifié par un test : une seule source pour les valeurs v1.

**Pourquoi** : « l'athlète ne voit que ce que le coach a validé, jamais un brouillon » ne tient pas avec une RLS par ligne si brouillon et version validée partagent la ligne. Une table de courses parallèle aurait dédoublé la saisie du coach.

**Testé** : PGlite (`supabase/tests/hyrox_tests_pglite.mjs`), 29 contrôles : idempotence, seed, presets, RLS coach / athlète / autre coach / admin, gel, une seule version active, synchro des saisies.


## 2026-11 — Tests HYROX : calcul côté client, saisie par le circuit des tests programmés

**Contexte** : il fallait brancher la saisie de la semaine de bilan, la fiche résultat, la validation des axes, le recalcul et la calibration.

**Décisions** :
- **Saisie** : athlète et coach écrivent une ligne `test_sessions` complétée ; le trigger existant `sync_test_session_to_results` alimente `athlete_test_results`. Pas de deuxième chemin d'écriture, et la saisie apparaît dans le calendrier comme les autres tests.
- **Noms des presets** : le trigger retrouve un test par son nom. Le preset v3 du BBJ s'appelle « Burpee broad jump 80 m · bilan » parce que l'ancien preset « Burpee broad jump 80 m » existe toujours (aucun preset existant renommé ni supprimé). Un test bloque toute future collision.
- **Calcul** : dans le navigateur, avec le moteur pur et la version de grilles lue en base ; le résultat est enregistré figé (`storedOutputs`, sans la proposition d'axes qui vit dans le brouillon). Pas d'Edge Function : mêmes résultats que les tests, rien à déployer.
- **Analyse = une période** : pour chaque test, le résultat le plus récent entre deux dates (21 jours par défaut jusqu'au dernier résultat). Les ids des résultats retenus sont gardés (`source_result_ids`).
- **Axes validés** : type `ValidatedAxes` (textes réécrits par le coach), distinct de la proposition `AxesPlan`. L'athlète ne lit que lui.
- **Ce que voit l'athlète** : la base lui donne l'analyse validée entière (`outputs` compris) ; c'est l'interface qui retire E, les 6 zones, D′, le tableau % VC et les règles. Acceptable : ce sont ses propres données, pas celles d'un autre ; à revoir si on veut cacher ces valeurs au niveau de la base (vue ou colonne séparée).
- **Recalcul** réservé à l'admin, seulement quand la version active des grilles ou du calcul diffère.

**Testé** : `hyroxTestsMapping.test.ts` (golden 1 saisi dans les presets v3 = mêmes notes, fenêtre, profil, calibration, CSV), `AnalysisSheet.test.tsx` (vue athlète), PGlite 30 contrôles (dont la synchro du BBJ vers le preset v3).

---

## 2026-11 — Les sorties de montre comptent dans le volume de course, une seule fois

**Décision** : le volume de course (profil athlète, fiche coach, km des retours)
additionne les sorties de course de `provider_activities` (montre ou fichier
importé) et la saisie manuelle, après dédoublonnage. Le calcul est pur et vit
dans `src/lib/watchRunMatching.ts` (`buildRunLedger`) ; `useRunningVolume` est le
seul hook qui le lit. Calcul côté client, aucun changement de schéma.

**Ce qui est de la course** : `running` et ses variantes (trail, tapis, piste,
virtuel, et les types Garmin à venir), comparés sans casse ni séparateur. La
marche, la randonnée, `wheelchair_push_run` et un sport inconnu ne comptent pas.

**Rattachement** : une sortie se rattache à une séance énergie / spécifique
prévue **le même jour local** (`local_date` = `scheduled_date`), une pour une. Une
séance est « de la course » si elle a été validée en « Course », ou, tant qu'elle
ne l'est pas, si son type est VMA, tempo, seuil, footing ou fartlek ; jamais si
elle est `skipped`. S'il y a plusieurs candidats, le couple le plus proche en
distance et en durée passe d'abord (saisie si elle existe, sinon prévu). Les
sorties restantes se rapprochent ensuite des activités libres « course » du jour.

**Dédoublonnage** : un couple rapproché ne produit qu'une ligne de km, celle de
la montre ; la saisie ne sert que si la sortie n'a pas de distance. Pourquoi la
montre : le champ km de fin de séance est pré-rempli avec la distance *prévue*,
donc valider sans corriger enregistre le plan ; la montre a mesuré. Deux copies
d'une même sortie (FIT importé + synchro, départs à moins de 2 min) ne comptent
qu'une fois. Les km courus en séance de muscu s'ajoutent toujours, sans
rapprochement.

**Comment évolue « deux blocs séparés »** : les blocs restent séparés et aucun
graphique ne compare prévu et réalisé. Ils se *citent* : la séance prévue porte
« Réalisée — 10,2 km montre » (retours coach, aperçu du jour athlète), la sortie
porte « Séance prévue : Footing » (liste des sorties, des deux côtés). Le statut
de la séance n'est pas modifié en base — c'est l'athlète qui valide, avec son
RPE. Le graphique de volume mélange les deux sources parce qu'il mesure une seule
chose, des km réellement courus ; la part montre est écrite sous le graphique et
sur la tuile des retours (décision « la provenance des chiffres est affichée »).

**Testé** : `src/lib/__tests__/watchRunMatching.test.ts`.

---

## 2026-11 — Synchro COROS : le curseur ne couvre que des journées terminées, et chaque passage relit les derniers jours

**Décision** : `synced_through` ne dépasse jamais le dernier jour *terminé*
(`lastSettledDay`) : la veille du jour local de l'athlète si son fuseau est
connu (décalage UTC lu dans son dernier FIT), sinon le jour de `now − 36 h`,
terminé partout sur Terre. Chaque passage relit d'abord une fenêtre récente —
les 2 derniers jours terminés, la veille et aujourd'hui (`COROS_RESCAN_DAYS`) —
puis rattrape l'écart éventuel entre le curseur et cette fenêtre. Le curseur
n'avance que sur une couverture contiguë de fenêtres traitées en entier
(`nextSyncedThrough`), et ne recule jamais.

**Pourquoi** : le curseur avançait jusqu'à aujourd'hui à 3 h 40, donc une sortie
faite à 18 h n'était jamais redemandée (audit C1). La relecture couvre aussi une
montre qui remonte une sortie chez COROS avec plusieurs jours de retard, et
l'incertitude sur la date utilisée par COROS pour filtrer (locale ou UTC, non
documentée). Les fichiers relus sont reconnus comme doublons ; ils coûtent du
quota (~4 à 8 fichiers par nuit en régime établi), c'est le prix de ne pas
perdre de sortie. La fenêtre récente passe avant le rattrapage parce que c'est
ce que le coach regarde le matin, même pendant un rattrapage d'un an.

**Corollaire (C2)** : une erreur n'est jamais « 0 fichier ». Panne réseau,
réponse illisible, `isError`, texte d'erreur ou de quota en prose sans
`isError`, téléchargement non 2xx, base indisponible : le parcours s'arrête au
bord de la dernière fenêtre complète et `last_error` reçoit un message lisible.
Seuls un contenu qui n'est pas un FIT, un décodage impossible ou un refus de
contrainte en base (22xxx / 23xxx) sont des refus définitifs, nommés, qui
laissent la fenêtre avancer — sinon un fichier corrompu bloquerait l'historique
pour toujours. Dans le doute (`classifyFitListing`), c'est une erreur : le pire
cas devient un curseur qui stagne avec un message, pas une sortie perdue.

**Corollaire (troncature)** : COROS rend au plus 10 URL par appel. Une liste de
10 URL est donc peut-être tronquée : la fenêtre est resserrée jusqu'à recevoir
moins de 10 URL ; à un seul jour, elle est acceptée avec un avertissement.

---

## 2026-11 — Quota COROS suivi en base, par connexion et par jour UTC, réservé avant téléchargement

**Décision** : table `provider_fit_quota (connection_id, day, used)`, service_role
seulement. `provider_fit_quota_reserve` réserve tous les fichiers d'une fenêtre
d'un coup (tout ou rien, UPDATE conditionnel atomique) avant de les télécharger,
et ne rend jamais : un téléchargement raté a peut-être été compté par COROS.
Le cron dispose du reste de la journée (50 − consommé), le bouton manuel de
min(10, reste). Un refus de quota venu de COROS (texte ou 429) marque la journée
épuisée (`provider_fit_quota_exhaust`). Atteindre le quota n'est pas une erreur :
`last_error` reste vide, le compte rendu porte `pending`, et le passage suivant
reprend au même bord.

**Pourquoi** : le quota (50 / 24 h) n'était pas suivi (C3). Un compteur en
mémoire ne voyait pas le bouton manuel de la veille au soir. Jour UTC plutôt que
fenêtre glissante parce que COROS ne précise pas ; si sa fenêtre glisse, un
refus peut arriver avant nos 50, et il est traité comme une erreur — sans trou.

**Limite connue** : le décompte est par connexion. Un athlète qui se déconnecte
puis se reconnecte le même jour repart à 50 chez nous alors que COROS compte
peut-être toujours : il tombera alors sur un refus de quota, géré.

---

## 2026-11 — Verrou de synchronisation par bail en colonne, pas par verrou consultatif

**Décision** : `provider_connections.sync_locked_until` + `sync_lock_token`, pris
par `provider_sync_try_lock(connection_id, ttl)` (UPDATE conditionnel, renvoie un
jeton ou NULL) et rendu par `provider_sync_unlock(connection_id, jeton)`. Toute la
synchronisation d'une connexion — rafraîchissement du jeton compris — se fait
sous ce bail de 10 min (plafonné à 1 h). Une synchro manuelle qui tombe pendant
le cron reçoit « Une synchronisation est déjà en cours ».

**Pourquoi** : le cron et le bouton manuel pouvaient présenter le même refresh
token ; COROS le fait tourner, donc le second se faisait refuser et la connexion
passait en « reconnexion requise » (C5). `pg_try_advisory_xact_lock` ne marche
pas avec supabase-js : chaque RPC est sa propre transaction, le verrou serait
rendu à la fin de l'appel qui le prend ; un verrou de session resterait accroché
à une connexion du pool PostgREST. Le bail en colonne survit entre les appels et
expire seul si la fonction est tuée. Le jeton empêche une exécution dont le bail
a expiré de libérer celui qu'une autre a pris entre-temps.

**Avec (C5)** : seul un refus explicite du point de jetons (`invalid_grant`,
`invalid_client`, `unauthorized_client` — `CorosTokenError.oauthError`) passe la
connexion en `needs_reauth`. Réseau, 5xx, 429, réponse illisible : la connexion
reste active, `last_error` dit « nouvel essai à la prochaine synchronisation ».
Un 401 du serveur MCP avec un jeton qu'on croyait valide déclenche un seul
rafraîchissement forcé.

---

## 2026-11 — Le cron appelle la synchronisation COROS une fois par connexion

**Décision** : `trigger_coros_sync()` émet un `net.http_post` par connexion
COROS active, corps `{ "connection_id": … }`, les moins récemment synchronisées
d'abord. `provider-coros-sync` ne lit `connection_id` que sous la clé
`service_role` ; appelé sans, en `service_role`, il garde l'ancien comportement
(toutes les connexions à la suite) pour la transition. Chaque connexion s'arrête
d'elle-même après `COROS_SYNC_DEADLINE_MS` (110 s) en enregistrant son curseur.

**Pourquoi** : un seul appel pour tous les athlètes dépassait le temps
d'exécution d'une Edge Function dès une quinzaine d'athlètes (C6), et un
athlète lent retardait tous les suivants. pg_net met les appels en file et rend
la main : la transaction du cron reste courte quel que soit le nombre
d'athlètes.

**Ordre de déploiement** : migration `20261107130000_coros_sync_reliability.sql`
d'abord (la nouvelle fonction appelle ses RPC), puis `provider-coros-sync`
aussitôt après. Entre les deux, l'ancienne fonction ignore `connection_id` et
traite toutes les connexions à chaque appel : sans effet tant qu'il y a au plus
une connexion active (zéro au 07/11/2026).

---

## 2026-11 — Doublons inter-sources : une fonction serveur commune, même règle que l'import navigateur

**Décision** : `_shared/activityDedup.ts` exporte `findCrossSourceDuplicate(db,
candidat, toleranceSec = 120)` — même `external_id`, OU départ à ±2 min avec
sports compatibles (inconnu = compatible ; deux sports connus doivent être
égaux, sans casse), toutes sources confondues — et la règle pure
`isSameOuting(a, b, toleranceSec)`. La synchronisation COROS l'appelle avant
chaque insertion ; la synchronisation Garmin l'importera avec la même
signature. Un index `(athlete_id, started_at)` sert la recherche.

**Pourquoi** : COROS ne refusait que l'empreinte identique (octets identiques),
alors que l'import de fichiers rapprochait déjà à ±2 min (C7) : un GPX Strava
puis le FIT de la montre donnaient deux lignes. La fonction **lève** si la base
ne répond pas — « pas pu vérifier » n'est pas « pas de doublon » ; l'appelant
traite l'exception comme un échec passager.

**Reste à faire** : `src/lib/activityImport.ts` garde sa propre copie de la
règle (même tolérance, même condition de sport). Pour qu'elle pointe vers la
version serveur, sortir `isSameOuting` dans un module sans import distant
(`activityDedup.ts` importe le type `SupabaseClient` depuis esm.sh, que `tsc`
côté navigateur ne résout pas), puis l'importer par `@shared`.

---

## 2026-11 — Déconnecter une montre supprime ce que le fournisseur a apporté

**Décision (Hugo, 07/11/2026)** : `provider-disconnect` révoque d'abord chez le
fournisseur (COROS : `/oauth2/revoke` ; Garmin : `DELETE
/wellness-api/rest/user/registration`), puis supprime en une transaction
(`provider_forget`) les activités et données quotidiennes de **cette source**,
ses notifications en attente, la connexion et les jetons (Vault compris). Les
activités `file_import` restent. L'interface demande une confirmation qui le
dit.

**Remplace** le paragraphe « Ce que la déconnexion n'efface pas » de l'entrée
2026-10 sur le consentement montre. **Pourquoi** : le dossier Garmin (§3) et la
politique de confidentialité (« suppression immédiate à la déconnexion »)
promettaient déjà la suppression ; le code faisait l'inverse. Un relecteur
Garmin qui teste la déconnexion doit voir disparaître les données. L'historique
de l'athlète n'est pas perdu sans recours : l'import de fichiers le restitue.

Même effet pour une **désinscription côté Garmin** (webhook `deregistrations`)
et pour un **retrait de l'accord `garmin_sync`** (le cron `garmin-maintenance`
déconnecte la connexion passée en `consent_withdrawn`) : la spec Garmin impose
l'appel à `DELETE /user/registration` dès que l'utilisateur pense retirer son
consentement. COROS garde l'ancien comportement sur ce dernier point (connexion
`consent_withdrawn`, données masquées au coach) — à aligner si on le veut.

---

## 2026-11 — Base OAuth commune et adaptateur par fournisseur ; COROS garde son code

**Décision** : `_shared/oauth.ts` porte ce qui est commun (PKCE S256, `state`
écrit puis consommé en une requête et refusé s'il a été émis pour un autre
fournisseur, échange, rafraîchissement sous bail, écriture Vault, révocation
puis oubli). Chaque fournisseur fournit un adaptateur (`_shared/providers/
garmin.ts` : URLs, `client_secret`, `fetchUserId`, `revoke`). Module pur,
testé par Vitest.

**Pourquoi COROS n'y est pas basculé** : son client est enregistré
dynamiquement par hôte régional et ses métadonnées sont revérifiées à chaque
appel — deux mécanismes que la base n'a pas à connaître —, `coros.ts` est en
cours de modification par le chantier fiabilité COROS, et
`provider-coros-connect` / `-callback` n'ont pas de tests qui prouveraient
qu'une bascule ne change rien. Le gain (quelques dizaines de lignes) ne vaut pas
le risque d'une régression sur la seule intégration qui tourne. À refaire quand
un troisième fournisseur arrivera, avec des tests de ces deux fonctions d'abord.

**Bail de rafraîchissement** (`provider_token_claim_refresh`) : Garmin délivre
un nouveau refresh token à chaque usage et l'ancien meurt. Deux
rafraîchissements simultanés (cron et déconnexion) en brûleraient un et le
second passerait la connexion en `needs_reauth` à tort. Celui qui n'a pas le
bail relit le jeton écrit par l'autre.

---

## 2026-11 — La finalité de consentement est une colonne de `data_source_policies`

**Décision** : `data_source_policies.consent_purpose` (NULL seulement pour
`file_import` et `manual`, imposé par contrainte). `source_consent_granted` et
le trigger de retrait la lisent ; une source sans ligne de politique est
refusée.

**Pourquoi** : la fonction faisait `CASE … WHEN 'garmin' THEN 'garmin_sync'
ELSE 'coros_sync'` — toute nouvelle source (Whoop, Polar…) aurait hérité du
consentement COROS, donc été visible du coach sur un accord donné pour une
autre montre. Même logique que `ai_allowed` : la règle par source vit dans une
table, et l'inconnu est interdit.

---

## 2026-11 — Webhook Garmin : écrire le brut, répondre 200, traiter ensuite

**Décision** : `provider-garmin-webhook` n'écrit que dans
`provider_webhook_inbox` (une ligne par entrée, empreinte SHA-256 unique) puis
répond 200. Le traitement suit dans la même invocation
(`EdgeRuntime.waitUntil`), et le cron `garmin-maintenance` reprend ce qui n'a
pas abouti (bail de 5 min, 5 tentatives, `FOR UPDATE SKIP LOCKED`).

**Pourquoi** : Garmin exige un 200 « en quelques secondes » et rejoue les
échecs ; un traitement synchrone (dédoublonnage, plusieurs écritures) ferait
dépasser le délai sur un gros lot, Garmin rejouerait, et on traiterait deux
fois. Une ligne par entrée plutôt que par requête : une entrée fautive se
rejoue seule sans bloquer les autres, et l'empreinte rend un doublon de Garmin
inoffensif.

**Données d'un inconnu** (userId Garmin lié à aucune connexion), d'une
connexion sans accord ou d'un type non autorisé : la ligne est **supprimée**,
pas gardée « au cas où ». Le reste de l'inbox est purgé 7 jours après
traitement (30 jours s'il reste en échec).

**Origine** : Garmin ne signe pas ses notifications. Le secret
`GARMIN_WEBHOOK_TOKEN` (≥ 32 caractères, comparé en temps constant) est mis
dans l'URL déclarée au portail ; sans lui la fonction répond 503 — l'endpoint
n'est jamais ouvert « en attendant ». L'en-tête `garmin-client-id`, s'il est
présent, doit valoir notre client_id (présence supposée, non documentée
publiquement).

---

## 2026-11 — Cron d'entretien Garmin : jetons rafraîchis tous les ~30 jours, silence tant qu'il n'y a rien

**Décision** : `garmin-maintenance` toutes les 15 minutes appelle
`trigger_garmin_maintenance()`, qui purge l'inbox en SQL et n'émet l'appel HTTP
vers `provider-garmin-maintenance` que s'il y a un message en retard, un refresh
token qui expire dans moins de 60 jours, ou une connexion à fermer après
retrait d'accord.

**Pourquoi** : en push on n'appelle presque jamais Garmin, donc le refresh
token (~90 j) expirerait, et avec lui la possibilité d'appeler `DELETE
/user/registration` — c'est-à-dire de tenir la promesse de déconnexion. Le
renouveler à 60 jours de l'échéance laisse deux mois de reprises si Garmin est
indisponible. Un refus explicite (invalid_grant, 400/401) passe la connexion en
`needs_reauth` ; une panne réseau ou un 5xx, non. Sans connexion Garmin (état
normal jusqu'à l'approbation), le cron ne fait rien et n'écrit rien.

---

## 2026-11 — Permission Garmin retirée = import arrêté et données de ce type supprimées

**Décision** : sur `userPermissionsChange`, `granted_scopes` est remplacé par la
liste reçue. Sans `ACTIVITY_EXPORT`, les activités Garmin de l'athlète sont
supprimées ; sans `HEALTH_EXPORT`, ses données quotidiennes Garmin. Chaque
import revérifie la permission.

**Pourquoi** : c'est une déconnexion partielle, décidée par l'athlète chez
Garmin. Garder ce qui a été obtenu grâce à une permission retirée
contredirait la règle de la déconnexion complète. Liste vide (lecture échouée
au callback) = inconnue, on n'en déduit rien.

---

## 2026-11 — Garmin ouvert par `VITE_GARMIN_ENABLED`, le serveur refuse en 503 sans secrets

**Décision** : la ligne Garmin du panneau « Montres » est « bientôt
disponible » (désactivée) tant que `VITE_GARMIN_ENABLED` ≠ `true`. Côté serveur,
chaque fonction Garmin répond 503 tant que `GARMIN_CLIENT_ID` /
`GARMIN_CLIENT_SECRET` (et `GARMIN_WEBHOOK_TOKEN` pour le webhook) manquent ; le
bouton traduit `garmin_indisponible` en « bientôt disponible ».

**Pourquoi deux niveaux** : le drapeau évite de montrer un bouton qui échoue ;
le 503 protège réellement, quel que soit le drapeau. Un appel à la fonction
pour savoir s'il faut afficher le bouton coûterait une requête à chaque
ouverture de profil, pour une information qui change une fois.

---

## 2026-11 — Attribution « Garmin [modèle] » : colonne `device_name`, à l'écran et dans l'export

**Décision** : `provider_activities.device_name` reçoit le `deviceName` du
résumé Garmin. `providerAttribution(source, device)` (`src/lib/activityDisplay.ts`)
rend « Garmin Forerunner 265 », ou « Garmin » seul si l'appareil est inconnu ;
elle est affichée sur chaque sortie, dans le récapitulatif par sport (ligne
« Sources : … ») et ajoutée (`attribution`) à chaque ligne d'activité et de
journée dans l'export RGPD.

**Pourquoi** : les API Brand Guidelines Garmin exigent cette mention partout où
une donnée Garmin est montrée ou exportée, sous peine de suspension. En
colonne et non dans `raw`, que le client ne lit pas. Tout nouvel écran qui
affiche des données de montre (volume de course…) doit passer par
`providerAttribution`.

---

## 2026-11 — `provider_dailies` en lecture seule pour l'athlète ; fusion par type de résumé

**Décision** : la politique `provider_dailies_own` (FOR ALL) devient
`provider_dailies_own_read` (SELECT). Les écritures passent par
`provider_daily_merge` (service_role), qui range `raw` par type
(`{"dailies": …, "sleeps": …, "hrv": …}`) et ne met à jour que les colonnes que
ce type renseigne.

**Pourquoi** : un athlète pouvait écrire une fausse FC de repos estampillée
« Garmin » — c'est le pendant de S10 pour les activités. Le client n'a jamais
écrit dans cette table (ni sur `main` ni sur `dev`), donc rien ne casse en
production. La fusion par type parce que Garmin envoie la même journée en
plusieurs résumés séparés : un upsert simple aurait effacé le sommeil en
recevant les pas.

---

*Ajouter une entrée ici à chaque décision technique importante : changement d'architecture, choix de librairie, refactorisation majeure, changement de workflow.*

## 2026-11 — Une clé `service_role` se prouve, elle ne se compare pas

**Décision** : les fonctions appelées par un cron (`provider-coros-sync`,
`provider-garmin-maintenance`) reconnaissent l'appel serveur avec
`isServiceRoleBearer` (`_shared/auth.ts`) : égalité avec
`SUPABASE_SERVICE_ROLE_KEY`, sinon jeton qui se dit `service_role` **et** réussit
un appel réservé à l'administration.

**Pourquoi** : le cron lit sa clé dans le Vault. Le projet a plusieurs clés
`service_role` valides qui ne sont pas la même chaîne ; celle du Vault était
refusée par la comparaison stricte. Le cron COROS n'aurait donc jamais rien
synchronisé, sans autre trace qu'un 401 dans `net._http_response`. Constaté au
premier appel réel, le 2026-11-07.

## 2026-11 — L'app mobile sera faite avec Capacitor

**Décision** : l'app App Store / Play Store (janvier-février 2027) empaquette
l'app web existante avec Capacitor. Pas de réécriture React Native / Expo.

**Pourquoi** : Capacitor réutilise tout le code (≈ 13 000 lignes d'UI athlète),
le travail hors ligne de la phase 3 et la future couche `src/api/`. Les plugins
nécessaires (notifications, santé, fichiers) existent. Expo imposait de
réécrire chaque écran, donc deux applications à maintenir à deux développeurs.

## 2026-11 — Une couche `src/api/` typée, pas une API REST

**Décision** : toute lecture et écriture de données passe par
`src/api/<entité>.ts` (fonctions typées au-dessus de supabase-js, clés de cache
et invalidations de l'entité, tests). RPC Postgres seulement pour les
opérations multi-tables. Les hooks React Query appellent `src/api/` et rien
d'autre. Migration entité par entité, en commençant par les sources de
régressions connues (audit §5.1).

**Pourquoi** : c'est le « contrat unique, testé, partagé par toutes les
interfaces » recommandé par Benjamin, sans serveur REST en plus : la RLS reste
la barrière de sécurité (une API en Edge Functions la contournerait avec la clé
service et obligerait à réécrire chaque règle d'accès), pas de latence
supplémentaire, et le même module sert le web, Capacitor et `coach-api`.

## 2026-11 — Saisies athlète sans réseau : file d'attente sur le téléphone

**Décision** : fin de séance muscu, RPE, saisie des séries, séance énergie,
wellness, nutrition et pesée passent par `submitWrite` (`src/lib/offline/writes.ts`).
Sans réseau, la saisie est gardée dans IndexedDB (par utilisateur), affichée
tout de suite, puis rejouée dans l'ordre au retour du réseau. Une saisie de
même cible (même séance, même jour) remplace la précédente. Chaque écriture
est une RPC idempotente, donc la rejouer ne double rien.
- Séance déplacée par le coach : même id, la saisie s'y enregistre (fusion
  serveur qui garde l'adaptation du coach). Séance supprimée (`P0002`) :
  saisie abandonnée, l'athlète est prévenu.
- Déconnexion avec des saisies en attente : confirmation, puis effacement.
- Coach hors ligne : pas de file. Mutations en `networkMode: "always"`, elles
  échouent tout de suite avec leur message ; bandeau « Hors ligne :
  modifications désactivées ».

**Pourquoi** : les athlètes saisissent à la salle, souvent sans réseau ; avant,
la saisie restait en pause dans l'onglet et disparaissait à sa fermeture. Les
écritures coach (programmation, planning) touchent beaucoup de lignes et se
font au bureau : les rejouer plus tard ouvrirait des conflits pour peu de gain.

## 2026-11 — Âge minimum 15 ans vérifié à l'inscription

**Décision** : date de naissance obligatoire à toute création de compte (coach,
coach-athlète, athlète par code ou par lien, staff, activation d'un compte
pré-créé par le coach). Moins de 15 ans : refus, message « Tu dois avoir au
moins 15 ans pour utiliser Agon. ». Les comptes existants ne sont pas touchés.
- Règle pure : `@shared/domain/age` (front via `src/lib/age.ts`, Edge Function
  `claim-athlete`). Né un 29 février : 15 ans le 1er mars.
- Le client vérifie AVANT `auth.signUp` (sinon un refus laisserait un compte
  d'authentification sans profil). La date va dans `profiles.birth_date`.
- Serveur : trigger `enforce_min_age_on_signup` sur `profiles` (INSERT, et
  `is_pending` true → false). « Aujourd'hui » = UTC+14 (personne n'est refusé
  à cause du fuseau). Autres mises à jour non contrôlées.
- **Date absente** : acceptée tant que `main` ne l'envoie pas (phase 1,
  migration 20261109160000, applicable tout de suite). Phase 2
  (20261109170000 + `BIRTH_DATE_REQUIRED = true` dans `claim-athlete`) après
  déploiement du nouveau client sur `main` : date absente refusée, sauf profils
  créés côté serveur (athlète pré-créé, seed démo).

**Pourquoi** : CGU et politique annoncent 15 ans (majorité numérique, art. 8
RGPD / loi Informatique et libertés art. 45) sans aucun contrôle. Le
contrôle serveur seul évite qu'on le contourne en appelant l'API directement ;
la phase 1 évite de casser les inscriptions du client en production.

## 2026-11-08 — Écritures en prod du lot refonte

**Fait** (accord d'Hugo) : `claim-athlete` déployé (date de naissance
facultative), migration âge minimum phase 1 (20261109160000), hygiène base
(20261109180000), tables santé (20261110100000), types régénérés,
`pending-athlete` et `delete-account` déployés. Phase 2 de l'âge (date
obligatoire) : après déploiement de `main`.

**Incident** : le test `supabase/tests/db_hygiene.sql` a été lancé seul alors
qu'il n'avait pas sa propre transaction annulée : ses écritures de test sont
restées en prod (une séance énergie + assignation et une séance « Test hygiène
BDD » à J+400 chez un athlète, un coach-athlète inactif remis sans coach
référent, la date de modification d'un test de la banque). Tout a été
retiré ou remis le jour même, avec l'accord d'Hugo ; aucun co-coach ni lien
coach perdu (vérifié).

**Règle** : chaque fichier de `supabase/tests/` contient son propre
`BEGIN; … ROLLBACK;` (corrigé pour `db_hygiene.sql`, déjà le cas des autres).
Avant de lancer un test, vérifier `grep -n "^ROLLBACK;" <fichier>`.


## 2026-11-09 — Âge minimum, phase 2 appliquée

**Fait** (accord de Titouan) : `main` envoie bien `birthDate` / `birth_date`
(Login, InviteAccept, ClaimAthlete, StaffInviteAccept, useAuth). Test à blanc
phase 1 + 2 : 22 lignes ok. `claim-athlete` déployé avec
`BIRTH_DATE_REQUIRED = true`, migration 20261109170000 appliquée, puis
`supabase/tests/min_age_signup.sql` relancé en phase 2 : tout ok.
Date de naissance désormais obligatoire côté serveur, sauf profils créés côté
serveur (athlète pré-créé, seed démo). Pas de « Nouveautés » : aucun coach ne
remarque le changement.

## 2026-11-10 — Derniers écrivains santé par RPC (P6)

**Fait (code)** : la pesée de la fiche profil (`ProfilPage`) passe par `saveWeighIn`
→ file hors ligne → RPC `weight_set_day`, plus aucune réécriture de `asp:wlog`.
L'objectif de poids a sa RPC `weight_set_goal(p_athlete, p_target_kg)`
(`20261110110100_weight_set_goal.sql`, test `supabase/tests/weight_set_goal.sql`),
exposée par `saveWeightGoal` (`src/api/profile.ts`) ; les setters blob
`setWeightLog` / `setBodyWeight` (sans autre appelant) sont supprimés.
`seed-demo.mjs` écrit wellness, pesées, palier et objectif par les RPC avec la
session de l'athlète démo (mot de passe : `DEMO_PASSWORD` ou aléatoire).

**`archiveAndNewBlock`** : le trigger `app_data → wellness_entries` passe en
`archived = true` les saisies présentes dans `asp:blockHistory[].wellnessHistory`
et SUPPRIME celles qui ne sont plus nulle part. Cas perdant trouvé : un bloc sans
programme saisi mais avec du wellness n'était pas archivé, puis `asp:wh` était
vidé. Corrigé : on archive aussi quand il reste du wellness.

**Appliquée en prod le 2026-11-10 (accord de Titouan)** : test à blanc vert, migration, types
régénérés, test relancé (0 KO). Migration purement additive (le client de `main` ne l'appelle pas).
Pas de « Nouveautés » : invisible pour un coach.

## 2026-11-09 — Garmin : tout ce qui est reçu est stocké brut

- **Choix (Hugo)** : stocker intégralement chaque résumé Garmin, exploité ou non, pour pouvoir tout analyser plus tard. Détail des séances gardé **deux fois** : échantillons seconde par seconde (FC, vitesse/allure, puissance, cadence, altitude, GPS) en `.json.gz`, et fichier `.FIT` d'origine.
- **Où** : table `provider_raw_records` (une ligne par résumé, JSON complet, upsert sur `summary_id`) + bucket privé `provider-raw` (`<athlete>/garmin/<type>/<summaryId>.json.gz|.fit`). Migration `20261110120000_provider_raw_records.sql`, tests `supabase/tests/provider_raw_records.sql`.
- **Garanties** : `ai_allowed=false` imposé ; écriture service_role seulement ; l'athlète lit ses lignes (export RGPD) ; retrait de permission, désinscription, déconnexion et suppression de compte effacent lignes et fichiers.
- **Fichiers .FIT** : URL de rappel valable 24 h, un seul téléchargement (410 ensuite) ; jamais stockée (porte un jeton).
- **Capacité** : plan Supabase gratuit (500 Mo base, 1 Go Storage). Storage saturera en premier (~4 mois à 50 athlètes). Alerte hebdomadaire locale (tâche `alerte-capacite-supabase`) ; passage Pro à décider quand elle sonne.

## 2026-11-12 — Séances de montre et santé rangées en tables (P41)

**Choix validés par Hugo (Q1-Q8, 2026-11-11)** :
- Séries seconde par seconde : **une ligne par activité** avec des tableaux
  (`activity_streams`), pas une ligne par seconde. Tours (`activity_laps`) et
  séries de muscu (`activity_sets`) en lignes.
- Zones FC : table dédiée `hr_zone_models` (modèle `five` lu dans les
  références `FCzone_*`, `three` = SV1 / SV2, `custom`), bornes **datées** : une
  séance utilise les bornes valides à sa date. Temps par zone calculé en TS
  (`domain/hrZones.ts`), résumé stocké (`activity_zone_summaries`) pour le
  planning.
- Toutes les séries de la journée sont gardées (`provider_intraday`).
- Export de compte Garmin (lot H, à venir) : source `garmin_export`, exclue de
  l'IA, gardée à la déconnexion ; le push l'emporte sur l'export.
- Poids Garmin (`bodyComps`) : reste à part, n'alimente pas le suivi de poids.
- HYROX : WOD et Classique ; stations dans la banque `exercises`.

**Calculs** :
- D+ / D− : altitude lissée ±2 s puis hystérésis 1 m. Calibré sur un FIT de
  course d'Hugo (6 tours) : 0,17 m d'écart moyen par tour avec la montre ;
  séance D+ 4 / D− 3 contre 5 / 4. Variante pic à pic écartée (1,25 m).
- Allure max : vitesses plausibles seulement (12,5 m/s à pied, 40 m/s sinon,
  sauts > 4 m/s écartés) ; = la montre sur le fichier de calibration.
- Tour identique à un tour de la montre (±1 s) : valeurs de la montre ;
  sinon calculées par Agon. Station HYROX : pas d'allure.
- Écart de plus de 10 s entre deux points : compté « sans FC », pas dans une
  zone.
- Séries de la journée : décalages en secondes **depuis minuit local** du jour
  (négatifs pour le coucher de la veille). Nuit datée au jour du réveil.
- Affichage : série allégée à ≤ 3 000 points, min / max par seau (pics
  conservés) ; la série complète reste chargée pour recalculer les tours.

**Rapprochement planning** : calculé en base (`auto_link_day`, triggers
protégés qui n'écrivent que dans `activity_plan_links`). Familles : muscu =
`strength` ; HYROX accepte HYROX, course, renfo, rameur ; séance « Autre » ou
sans sport jamais rapprochée automatiquement. Une séance rapprochée n'est
jamais supprimée par une opération de planification.

### Choix pris de nuit, à relire (11 → 12/11)

1. **Test global « Seuils ventilatoires (FC) »** (id `…00f1`, variables
   `sv1_hr` / `sv2_hr`) créé : les préréglages SV1/SV2 évoqués en 2026-04
   n'existaient pas en prod. Il apparaît dans la banque de **tous** les coachs.
2. Série stockée uniquement pour les fichiers isolés (une activité = une
   série) ; activité multisport : première séance seulement.
3. Message FIT `user_profile` ignoré (données personnelles inutiles).
4. Staff : lecture des séances via le droit `seances`.
5. Fin de tour FIT = début + durée quand l'horodatage du tour vaut son début
   (bug de certaines montres) — 9 tours corrigés au rattrapage.
6. Exercices publics ajoutés : SkiErg, Sled Pull, Course (stations HYROX
   manquantes).
7. Brut rangé dans `provider_dailies.raw` allégé (sans les grandes séries,
   déjà dans `provider_raw_records` et `provider_intraday`).
8. `provider_daily_merge` : liste blanche de colonnes (`provider_daily_columns()`),
   clé inconnue ignorée.
9. Démo : `scripts/seed-demo-montre.mjs` (additif) ajoute à Léa Démo une
   course, une séance HYROX, des zones FC et 7 jours de santé fictifs.

**Écritures en prod de la nuit** (toutes additives, test à blanc puis lecture) :
migrations 20261112090000 (détail des activités), 20261112100000 (zones),
20261112110000 (édition des tours), 20261112120000 (rapprochement planning),
20261112130000 (exercices HYROX), 20261112140000 (santé Garmin) ; rattrapage
du détail des activités (8 activités) ; Edge Functions provider-garmin-webhook,
provider-garmin-maintenance, provider-coros-sync redéployées ; démo Léa Démo.

**Rattrapage santé appliqué le 2026-11-12 avec l'accord d'Hugo** :
`node scripts/backfill-garmin-health.mjs --apply` — 1 957 enregistrements
rejoués, 6 283 séries fusionnées, 6 activités Move IQ, 0 erreur. Lecture
après : 205 lignes `provider_intraday` (119 204 points, contre 84 / 37 342
avant), 19 résumés Garmin sur 20 avec les champs étendus, 6 lignes
`provider_moveiq`.

**En attente d'Hugo** : lot H (export Garmin).

## 2026-11-12 — Archive Strava et fusion des sources d'une sortie (P42)

Décisions d'Hugo (brief P42) et choix pris en route. Pas d'API Strava : seule
l'archive RGPD déposée par l'athlète (ou par son coach, `is_coach_of`).

**Fusion, plus d'écartement.** Une sortie = une ligne de `provider_activities`,
quelle que soit la source et l'ordre d'arrivée (Garmin puis Strava = Strava puis
Garmin, testé dans `supabase/tests/activity_merge.sql`). Toute écriture passe
par `merge_provider_activity` (Garmin, COROS, fichiers, archive ; lot de 100
max via `merge_provider_activities`), verrou par athlète. Même sortie : départ
à ±2 min et sports compatibles (`activity_sport_family` ; HYROX ↔ renfo
compatibles) ; deux identifiants différents d'une même API ne fusionnent
jamais. Chaque source complète les champs vides, n'écrase jamais une valeur ;
même source + même identifiant = correction du fournisseur, qui l'emporte.

**Qualité de la courbe** : FIT > TCX / JSON Garmin > GPX > résumé
(`origin_quality`, `stream_quality_rank`). `activity_detail_upsert` refuse une
courbe moins bonne ; à égalité, seule la synchro serveur remplace. Tours
modifiés à la main jamais touchés.

**Source de la ligne** : la meilleure (garmin / coros > fichier) ; les sources
présentes sont listées dans `sources` (`garmin`, `coros`, `file`,
`strava_archive`, `garmin_export`, `manual`). Conséquence assumée : une sortie
Garmin complétée par l'archive suit les règles Garmin — exclue de l'IA, et
**supprimée si l'athlète retire Agon chez Garmin** (`provider_forget` efface
`source = 'garmin'`). Redéposer l'archive la recrée (sans la courbe Garmin).

**RPE** : celui saisi dans Agon gagne toujours ; celui de Strava est rangé
sur la sortie (`provider_activities.rpe`) et ne sert qu'à défaut, **calculé à
la lecture** (`effectiveRpe`, `src/lib/plannedVsDone.ts`). Écart au brief :
pas de recopie dans `workout_logs.rpe_score` (écriture miroir interdite ; un
lien refusé laisserait une valeur orpheline). Aucun écran ne l'affiche encore
côté séance prévue.

**Note privée Strava** jamais lue (colonne ignorée par le décodeur) ; la
description publique est importée.

**IA** (réponse d'Hugo) : une sortie enregistrée par une montre Garmin n'est
jamais envoyée à l'IA, quelle que soit sa source (fabricant FIT = 1, créateur
TCX/GPX, appareil, source Garmin fusionnée). Déclencheur
`provider_activities_ai_zz_garmin_device`, qui ne peut que retirer l'accord.

**Matériel** : km cumulés par paire / vélo (`gear`, `src/lib/gearTotals.ts`).
**Trajets** (`commute`) gardés, marqués « Trajet ». **Planning** : rapprochement
de l'historique en `auto` (« à confirmer ») seulement. **Zones** : une sortie
antérieure à tout modèle de zones est classée avec le modèle actuel.

**À vérifier sur une vraie archive** (celle d'Hugo, pas encore reçue) : en-têtes
CSV français (alias écrits sans exemple réel) ; « Activity Date » supposée en
UTC ; date locale d'une sortie sans fichier = fuseau de l'appareil qui dépose
(le CSV n'a pas de décalage horaire).

**Écritures en prod** (accord d'Hugo à chaque fois, test à blanc avant) :
migrations 20261112150000 (fusion) et 20261112160000 (zones de l'historique,
IA Garmin) ; Edge Functions provider-garmin-webhook / -maintenance et
provider-coros-sync redéployées ; démo : `scripts/demo-strava-archive.mjs
--import` sur Léa Démo (30 sorties fictives, 2ᵉ import 100 % « déjà
complètes », 9 contrôles OK).

---

## 2026-11-12 — Style « peps » et choix de la planche « À valider » (P43, lot 0)

Hugo : « les maquettes sont prêtes ». Les choix de la planche « À valider »
du canvas sont **pris tels que maquettés, 12/11** :

- **Boutons** : aplat or `#FFC933` (texte noir, Geist demi-gras, casse
  normale, un seul par écran), secondaire en contour fin, lien en texte or,
  « Valider » en vert Fait `#66F03C` (séance en cours uniquement), danger en
  contour rouge jamais plein. 52 px au pouce pour l'action principale, 48 px
  pour les autres. **Plus aucun dégradé doré** : l'or poli est réservé au
  logo. Les filets et halos dorés partent aussi. Titres d'écran en Archivo
  gardés. Composant : `src/ui/Button.tsx`.
- **Pictos HYROX** : 8 stations + course + transition (Roxzone) + « autre
  exercice », dessinés sur la planche. Composant
  `src/features/shared/components/HyroxPicto.tsx`.
- **Superset** : la récup s'affiche sur l'exercice 1.
- **Dominantes de tests** : HYROX rose `#F060C0`, Biométrie bleu `#33B5FF`.

**Couleur fixe par type** (note « peps » du canvas) : Musculation `#FFC933`,
Énergie `#33B5FF`, HYROX `#FF9500`, Test `#F060C0`, Compétition `#FF3B1F`,
Fait `#66F03C`. Blocs : Mvt principal `#FFC933`, Hypertrophie `#F060C0`,
Besoin indiv. `#33B5FF`, Muscles assoc. `#2EE6C5`, Core `#FF7A45`. Macros :
G `#33B5FF`, L `#FFC933`, P `#FF5A33`. Un seul endroit : `src/styles/tokens.css`
(`--agon-type-*`, `--agon-bloc-*`, `--agon-macro-*`), lu par `src/lib/peps.ts`.
Ces valeurs priment sur `tokens.json` du design system (bloc-perf terracotta,
bloc-core pierre), plus ancien. Les blocs déjà enregistrés avec l'ancienne
palette (`#F97316`, `#22C55E`…) s'affichent dans leur équivalent peps
(`blocColor`), sans réécrire la base.

## 2026-11-12 — Zones FC fixées par le coach (3 / 5 / 7 zones)

- **Qui** : seul le coach (référent ou co-coach, `is_coach_of`) enregistre un
  modèle (`save_hr_zone_model`) ou accepte une proposition de test
  (`decide_hr_zone_model`). L'athlète lit seulement (`/athlete/zones`).
- **7 zones = `custom` à 6 bornes**, pas de nouveau kind. Bornes proposées
  (`sevenZoneBounds`) : 55 / 65 / 75 / 82 / 89 / 95 % de la FC max, en
  Karvonen si la FC repos est connue ; chaque borne reste modifiable.
  5 zones = références `FCzone_*` (éditeur historique), défaut 60/70/80/90 %.
- **Dater** : un modèle vaut à partir du jour où il est enregistré ; une
  proposition acceptée prend la date du jour (pas celle du test). Les séances
  passées gardent leurs zones.
- **« Appliquer aussi aux séances passées »** (`apply_hr_zone_model_to_past`) :
  le modèle actif devient valable depuis le 2000-01-01, les modèles plus
  anciens passent à `replaced` (gardés dans l'historique). Un modèle 5 zones
  fige alors les références `FCzone_*` du jour (`refs_day`). Usage : corriger
  une erreur de saisie.
- **Couleurs** (`zoneColor`) — 3 zones : vert, orange, rouge (inchangé).
  5 zones : `#33B5FF` `#66F03C` `#FFC933` `#FF9500` `#FF3B1F`.
  7 zones : `#33B5FF` `#2EE6C5` `#66F03C` `#FFC933` `#FF9500` `#FF3B1F` `#F060C0`.
  À valider par Hugo.

## 2026-11-13 — Wellness copié de la planche retenue

- Planche `AthleteWellness` (complète, retenue le 12/11) copiée telle quelle.
- **Corps par zones** (`src/lib/bodyZones.ts`, rectangles de la planche) notées
  1 légère `#FFC933` / 2 marquée `#FF9500` / 3 intense `#FF3B1F`, stockées dans
  `domsLevels` (colonne `wellness_entries.doms_levels`). Les points libres ne
  sont plus saisis ; les anciens restent lus. `domsZones` = les zones notées.
- **Envie de t'entraîner** 1-5 (`envie`) : hors score, le score reste les 5 notes.
- **Douleur** 0-10 (`pain`) et **malade** (`sick`). La note « blessé / malade »
  lue par le coach est déduite (« Malade… · Douleur n/10 (zones) »).
- Retirés (absents de la planche) : « Réveillé·e cette nuit ? » + sa note,
  commentaire libre de blessure, boutons −/+ du poids.
- Migration `20261113090000_wellness_planche.sql` (additive) appliquée le 2026-11-13.

## 2026-11-13 — Séances envoyées sur la montre (Garmin Training API)

- **Garmin d'abord**, COROS ensuite. Tous les types de séance, en un lot.
- **Automatique, coupable par l'athlète** (`provider_connections.push_workouts`,
  vrai par défaut, RPC `set_workout_push`). Couper retire les séances à venir.
- **Tout part d'Agon** : zones FC d'Agon (`hr_zone_bounds_at`) en bpm, %VMA en
  allure, %FCmax en bpm, %FTP en watts, %RM en kg (record, sinon 1RM du coach).
  Donnée absente → consigne en texte, jamais un chiffre inventé.
- **Sport** : champ `energy_sessions.modality` (course par défaut). HYROX et
  spécifique = séance de course, ateliers au bouton Tour avec leur consigne.
- **Exercices** : `exercises.garmin_category` / `garmin_exercise` choisis par le
  coach ; sinon proposition depuis le nom (`_shared/garminTraining/exercises.ts`),
  sinon l'étape part sous le nom Agon. Pas d'écriture en masse dans la banque.
- **Fenêtre** : 7 jours. Cron toutes les 10 min, empreinte par séance : une
  séance inchangée ne coûte aucun appel ; modifiée = supprimée puis recréée.
  Une séance faite ou commencée n'est jamais retirée.
- Détail technique : `docs/integrations/GARMIN_TRAINING.md`.

## 2026-11-12 — Séance libre démarrée sans réseau : id choisi sur le téléphone

**Décision** : l'id de la séance (uuid) est tiré sur le téléphone au démarrage
(`useStartUnplannedSession`) et sert à toutes les saisies en file. La création
(`workout.plan` → `planWorkout` avec id) passe en tête, avant les séries, la
fin et la note de cette séance. Rejouer = ne rien créer de plus :
`INSERT … ON CONFLICT (athlete_id, session_id, scheduled_date) DO NOTHING`
puis relecture par id.
- Réponse perdue, onglet fermé, double appui : même id, une seule séance.
- Séance déjà créée puis déplacée par le coach : le rejeu lève 23505 sur la
  clé primaire, la séance est relue par son id et reçoit les saisies.
- Place déjà prise ce jour-là (séance du coach, prévue ou annulée) : rien n'est
  créé, les saisies vont sur la séance existante (id local → id serveur gardé
  dans `localStorage`, brouillon laissé sous l'id local). Une séance annulée
  par le coach peut donc être validée si l'athlète l'a faite sans réseau :
  on garde la saisie plutôt que de la perdre.
- Création refusée par le serveur : ses saisies sont retirées avec elle (un seul
  message), le brouillon local reste.
- Pas de migration : index unique et RLS `workout_logs_self` déjà en prod,
  vérifiés par `supabase/tests/free_session_offline.sql` (à blanc, 13/13).
- Limite connue : déplacer à aujourd'hui une séance prévue un autre jour reste
  à faire en ligne (elle change la séance du coach).

**Pourquoi** : un id attribué par la base obligeait à attendre le réseau pour
écrire la première série. Un id client rend chaque écriture autonome et
rejouable, sans table de correspondance à tenir (sauf le cas « place prise »).

## 2026-11-12 — Identifiant des apps : `com.agontraining.app`

**Décision** : bundle id iOS et package Android `com.agontraining.app`, nom affiché
« Agon ». Capacitor 8, projets `ios/` et `android/` suivis dans git. Les liens
`https://agon-training.com/...` ouvriront l'app (liens universels / App Links).

**Pourquoi** : l'identifiant ne peut plus changer après publication ; il dérive du
domaine possédé `agon-training.com` (Android refuse le tiret). Mode d'emploi et
reste à faire : `docs/MOBILE_CAPACITOR.md`.

## 2026-11-12 — Tests SQL en CI sur le schéma de la prod, pas sur les migrations

- Les scripts `supabase/tests/*.sql` tournent maintenant à chaque push sur `dev` / `main`
  et chaque PR (job « Tests SQL », `.github/workflows/sql-tests.yml`), contre un Supabase
  **local** démarré dans le runner. Jamais la prod.
- La base de test part d'un **dump de schéma** de la prod (`supabase/tests/ci/schema.sql`),
  pas de `supabase/migrations/` : l'historique ne se rejoue pas (doublons de versions,
  `exercises` créée à la main, `20260404_nutrition` enregistrée mais jamais appliquée).
  Le jour où `migration repair` est fait et le diff migrations ↔ prod vide
  (`docs/PLAN_LEGACY.md` §3), la CI pourra repartir des migrations.
- Données : bibliothèques exportées de la prod (aucune donnée d'athlète ni de coach) +
  utilisateurs **fictifs** (`seed.sql`, `@example.invalid`).
- Contrepartie : `schema.sql` est à rafraîchir après chaque migration appliquée
  (`supabase/tests/ci/README.md`).

## 2026-11-13 — Vitesse critique : un calcul, trois sources, la plus récente

- **Formule** (Monod-Scherrer / Jones, méthode Rivet) : distance (m) = VC (m/s) × durée (s) + D′ (m).
  VC = pente de la régression linéaire distance / durée d'au moins deux efforts maximaux de durées
  différentes ; D′ = ordonnée à l'origine. Un seul code : `_shared/domain/criticalSpeed.ts`
  (`fitCriticalSpeed`), utilisé aussi par l'analyse des tests HYROX (`src/lib/hyrox/tests/running.ts`,
  dont le `linreg` vient désormais du même fichier).
- **Sources** : analyse de tests HYROX (1200 m / 6 min / 12 min, VC + seuil 1 du moteur), VC active du
  profil sportif (`performance_logs` « VC »), courses des 90 derniers jours (meilleurs efforts de 3, 6 et
  12 min d'affilée dans les séries seconde par seconde, fenêtre cassée par un trou > 10 s ou une vitesse
  > 10 m/s ; ajustement retenu si R² ≥ 0,95).
- **Choix (Hugo, 13/11)** : VC retenue = la plus récente entre test et saisie (même jour : la saisie).
  La VC des courses est seulement **proposée** au coach (écart ≥ 0,3 km/h), jamais appliquée seule.
- **Seuil 1** : celui du test ; pour une VC saisie, VC × 0,84 (facteur médian de la méthode Rivet,
  `GridSet.running.s1_factor`).
- Lecture seule, aucune migration. Sert à la charge YOXX : Zone 2 jusqu'à la VC, Zone 3 au-delà.

## 2026-11-13 — Charge d'entraînement YOXX (P28) et D13

- **D13 tranchée (Hugo, 13/11)** : ratio aigu / chronique **affiché** sous la semaine (zone 0,8–1,3, comme la
  maquette), **jamais** dans un feu ni une alerte. Aigu = charge de la semaine ; chronique = moyenne des 4 semaines
  précédentes, semaine en cours exclue (ratio découplé, même chiffre que la « charge chronique » du modèle YOXX).
- **Calcul** : `_shared/domain/trainingLoad.ts` (points, SDP, prévu, tableau de semaine) et
  `src/lib/trainingLoadWeek.ts` (assemblage des lectures). Calculé à la volée (`src/api/load.ts`), **aucune table** :
  pas de cache tant que c'est rapide. Formules de `regles.md` (coach-chef, 7/11) sans changement.
- **Zones** (Hugo, 13/11) : minutes classées avec le modèle de zones FC de la date de la séance ; 3 zones telles
  quelles ; 5 zones Z1-Z2 → 1, Z3-Z4 → 2, Z5 → 3 ; 7 zones Z1-Z3 → 1, Z4-Z5 → 2, Z6-Z7 → 3. Course avec série :
  tour plus rapide que le seuil 1 → Z2 jusqu'à la VC, Z3 au-delà ; sinon chaque seconde à la FC. Tours = ceux
  d'Agon (`activity_laps`), sinon ceux de la montre ; sans tours, toute la sortie est un tour.
- **Musculation** (Hugo, 13/11) : pas de migration ; f(exercice) déduit de la fiche (`is_compound`, cible, nom) :
  bas du corps polyarticulaire → 1,5 ; autre polyarticulaire → 1 ; isolation, mollets, gainage → 0,5. k = 6 pour
  tous. Bloc « Échauffement » et exercices en mode libre exclus. RIR saisi, sinon prévu, sinon 0,75 (signalé).
- **Prévu** (étapes de la séance énergie) : échauffement, récup, repos, retour au calme → Z1 ; effort classé par sa
  cible (zone FC 1-5 de l'éditeur ramenée à 3, bpm et % FC max avec le modèle de la date, allure et % VMA / VC
  avec seuil 1 et VC) ; sans cible : Z2. Séance spécifique (= mixte) : station → Z3, **60 s par station sans
  durée** (hypothèse à revoir). Distance convertie en temps à la vitesse visée, sinon à celle de la zone.
- **Réalisé sans montre** : séance énergie validée = prévu × durée réelle ÷ durée prévue (« fait comme prévu »).
  Activité libre de muscu ignorée (la séance saisie compte déjà). Limites : la VC et les bornes « 5 zones » sont
  celles d'aujourd'hui pour toute la plage (les modèles 3 / 7 zones sont bien datés) ; km d'une séance mixte =
  tous en compromised.
- **Affichage** : `WeekLoadPanel` sous le calendrier du planning (vue Mois, semaine en cours) en attendant la
  vue semaine large (P24, P9) ; `useMesoLoad` (résumé des mésocycles) passe aux points prévus / réalisés.

## 2026-11-13 — Liens d'invitation coach et ancien fil « retours » supprimés (décision 6)

- Les liens `/invite/…` ne s'utilisaient plus et n'expiraient jamais : désactivés puis supprimés avec les
  tables `invitations`, `retours`, `retours_votes` et les fonctions `invitation_is_valid`,
  `redeem_invitation`, `invitation_coach_name`. Rejoindre un coach = son code (ou un lien staff).
- Archive CSV faite avant (sans les jetons), hors repo. Un vieux lien `/invite/…` mène à la connexion.
- Choix d'Hugo : supprimer sans attendre la mise en prod de dev ; l'export RGPD de `main` signale ces
  3 tables en échec jusque-là.
- Décision 7 en cours : R0-R2 faits (`docs/PLAN_LEGACY.md` §3), `migration repair` seulement si le
  rejeu des migrations donne le même schéma que la prod.

## 2026-11-13 — Feu du matin calculé (T-feux-wellness)

- **Règles** : `regles.md` coach-chef (arbitrage Hugo du 07/11), appliquées telles quelles dans
  `_shared/domain/wellnessLight.ts` (pur, paramètres versionnés `feux-2026-11-13`). Lecture : `src/api/wellnessLight.ts`,
  calcul à la volée, aucune table, aucune migration. Les mesures de montre (Garmin compris) n'entrent dans aucun appel IA.
- **VFC** : ln RMSSD de nuit (`provider_dailies.hrv_ms`), moyenne 7 j si ≥ 5 nuits ; zone = moyenne ± 0,5 écart-type (n − 1)
  des 28 jours avant la fenêtre, depuis J1 (fenêtre comprise) tant qu'il y a moins de 5 nuits avant elle ; alerte active à J14.
  « Depuis N jours » = jours de suite où la moyenne 7 j est sous la zone.
- **FC de repos** : moyenne 7 j (≥ 5 jours) contre les 28 jours d'avant (≥ 5 jours, jamais la fenêtre), plancher d'écart-type 1 bpm.
- **Une marque** : celle de la mesure la plus récente ; un export Garmin = Garmin. Changement de montre → habitude depuis J1 de la nouvelle.
- **Charge** : les 7 jours glissants finissant aujourd'hui (`getLoadWeeks(today − 6, 2)`) contre les 7 d'avant. « Monte » =
  réalisé > 7 jours d'avant ou > prévu. Le prévu inclut les séances du jour pas encore faites (prudent : sous-estime l'écart).
- **Wellness** : saisie d'aujourd'hui ou d'hier, comparée par `assessWellness` (items z < −1,5 ; score z < −1).
- **Hypothèses à valider par Hugo** : « douleur hors règle des 3 douleurs » = douleur du matin > 3/10 ; « sommeil en baisse » =
  item sommeil z < −1,5 ou durée de sommeil montre 7 j à z < −1 (plancher 15 min) ; « séance repère ratée » et « douleur qui
  modifie la foulée » : aucune donnée dans Agon, donc jamais comptées. Le résumé roadmap « rouge à 3 sur 5 » diffère de
  regles.md : c'est regles.md qui est appliqué (charge en hausse **et** VFC sous la zone **et** ≥ 2 signes sur 5).
- **Affichage** : Retours (coach, détail des signaux) et carte wellness d'Aujourd'hui (athlète). Accueil coach et vue
  globale wellness (P26) : pas branchés (P26 bloqué), un feu par athlète y coûterait une lecture par athlète.

## 2026-11-13 — Documents légaux, version 2026-11-13 (re-consentement)

- `LEGAL_VERSION` et `CORE_CONSENT_SINCE` passent au 2026-11-13. L'accord socle couvre de nouvelles catégories de données
  de santé : photos du corps, composition corporelle, douleur et maladie du matin, bilan hebdomadaire, feu du matin,
  copie intégrale Garmin. Tous les utilisateurs sont donc re-sollicités par `ConsentGate`. L'accord IA (`AI_CONSENT_SINCE`)
  ne bouge pas : rien de nouveau n'est envoyé à une IA.
- Politique : ajouts de `docs/stores/DONNEES_COLLECTEES.md` §5 (points 2 à 6, 8 et 9) et de P39 (weekly review).
  Liste explicite de ce qui ne part jamais vers une IA.
- Faits corrigés :
  - région Supabase : Irlande (`supabase backups list`), et non eu-central-1 ;
  - la preuve du consentement n'est pas gardée 5 ans après la suppression du compte : le journal part avec le compte,
    seule `account_deletions` reste, anonyme ;
  - renvoi « section 4.2 » corrigé en 4.3.
- Constaté en lisant la base : le bucket `test-media` est **public** (migration du 2026-08-25, audit S6). Il contient des
  photos du corps. La politique ne dit donc plus « espace privé ». Correctif et qualification juridique :
  `docs/QUESTIONS_JURISTE_HDS.md` §4.
- Pas de CGV : aucun paiement aujourd'hui. Questions ouvertes : `docs/QUESTIONS_JURISTE_HDS.md`.

## 2026-11-13 — Bucket `test-media` privé (faille S6)

- **Faille** : le bucket est public depuis 2026-08-25 (`20260825000000_coach_upload_test_media.sql`). Toute personne qui
  connaît l'adresse d'un fichier peut le lire sans compte. En prod, il contient 12 photos du corps
  (`<athlete>/mensurations/…`) et 6 illustrations de séances énergie (`<coach>/sessions/…`). Seules ces 6 illustrations
  utilisent l'URL publique, et 4 liens sont enregistrés dans `energy_sessions.images`.
- **Choix** :
  - Les illustrations de séances, contenu du coach et non donnée personnelle, passent dans le bucket public
    `energy-exercise-photos` (`ENERGY_IMAGE_BUCKET`, `src/api/energy.ts`).
  - Les photos du corps restent dans `test-media`, qui devient privé ; elles sont lues par URL signée de 10 min
    (`PHOTO_URL_TTL_S`, `src/api/profile.ts`).
  - Lecture et écriture : le propriétaire du dossier ou son coach (`is_coach_of_folder` : référent ou co-coach).
    Pas de staff, car la table des mensurations n'a pas de règle staff.
- **Liens déjà enregistrés** : réécrits par migration vers `energy-exercise-photos`, seulement si la copie du fichier
  existe. Un lien sans copie reste tel quel.
- **Ordre en prod** (accord d'Hugo requis) :
  1. Copier les 6 fichiers `test-media/<coach>/sessions/*` vers `energy-exercise-photos` avec l'API Storage
     (`supabase storage cp … --experimental`), hors SQL.
  2. Appliquer `20261113190000_test_media_private_part1.sql` : règles d'accès et réécriture des liens. Compatible
     avec le client de `main`.
  3. Appliquer `20261113190100_test_media_private_part2.sql` : `public = false`. Le client de `main` lit déjà les
     photos par URL signée. Seule une **nouvelle** illustration de séance envoyée depuis `main` aurait un lien cassé
     jusqu'au déploiement de `dev`. Si cela arrive, refaire 1 puis rejouer la réécriture de la partie 1.
- Test à blanc : `supabase/tests/test_media_storage.sql`, passé le 2026-11-13 dans une transaction annulée.
- **Appliqué en prod le 2026-11-13** avec l'accord d'Hugo : 6 fichiers copiés, parties 1 et 2 appliquées. Contrôles : bucket
  privé, 0 lien `public/test-media` restant, 4 liens réécrits, photo du corps en accès anonyme → 400, image de séance → 200,
  `test_media_storage.sql` vert. `platform.sql` rafraîchi, test retiré de `known_failures.txt`.
  - Anonyme : refusé.
  - Autre coach : refusé en lecture et en dépôt.
  - Athlète et son coach : lecture, dépôt et remplacement acceptés.
  - 4 liens sur 4 réécrits.
  - La suppression SQL directe dans `storage.objects` est interdite par Supabase, donc non testable ici.
- Reste : les illustrations d'un coach dans `energy-exercise-photos` ne sont pas dans `USER_BUCKETS`
  (`_shared/userStorage.ts`). Elles ne partent pas à la suppression de son compte. À ajouter avec un redéploiement
  de `delete-account`.

## 2026-11-13 — Apps natives : tests dans la CI, pas sur un poste

- Hugo n'installe pas Xcode. Les apps iOS et Android sont construites, installées et lancées dans
  `.github/workflows/mobile.yml` : simulateur iOS sur `macos-latest`, émulateur Android sur `ubuntu-latest`. Le
  workflow capture l'écran de connexion et publie les captures et l'APK en artefacts. Il se lance à la main ou à
  chaque changement de `ios/`, `android/` ou `capacitor.config.ts`. Il n'utilise aucun secret de prod.
- La signature iOS (et l'envoi aux stores) se fera plus tard dans la CI, par Fastlane, avec les secrets du compte
  Apple dans GitHub.
- Liens de l'app native : `publicWebOrigin()` (mot de passe oublié, réclamation, staff). Autorisation des montres
  dans une fenêtre in-app (`@capacitor/browser`).
- `public/.well-known` (AASA, assetlinks) est publié avec des valeurs à remplacer (Team ID Apple, empreinte Play).
- Icônes et écran de lancement tirés de `public/brand`.

## 2026-11-13 — Retirer d'Agon une activité de montre (P38)

- **Pourquoi** : Garmin et COROS ne préviennent pas quand une activité est
  supprimée dans leur application. Sans action, elle reste dans Agon, le
  volume et le planning.
- **Qui** : l'athlète, ou son coach (référent ou co-coach, `is_coach_of`) pour
  une activité qu'il voit (même règle que `provider_activities_coach_read`).
  Un autre coach reçoit « introuvable », comme pour une ligne absente.
- **Comment** : RPC `remove_provider_activity` (migration `20261113180200`).
  Elle supprime la ligne ; courbe, tours, séries, résumés de zones et liens au
  planning partent en cascade. La séance Agon rapprochée garde son statut, ses
  séries et ses notes : seul le lien part. Refusée si la ligne porte la source
  `manual` (séance saisie dans Agon).
- **Gardé** : le brut (`provider_raw_records`, fichiers `provider-raw`), stocké
  par choix d'Hugo (09/11), part à la déconnexion, au retrait de permission ou
  à la suppression du compte. À relire si Hugo préfère l'effacer aussi (il
  faudrait passer par une Edge Function : l'athlète n'écrit pas dans ce bucket).
- **Limite connue** : une correction envoyée plus tard par Garmin
  (`manuallyUpdatedActivities`) ou un nouvel import du même fichier recrée
  l'activité.
- **Écran** : bouton « Retirer d'Agon » au dépli d'une sortie
  (`RemoveActivityButton`, partagé athlète / coach), confirmation en deux temps.

## 2026-11-13 — Export RGPD : fichiers bruts de montre par liens signés (P37)

- L'export JSON liste les fichiers du bucket `provider-raw` cités par
  `provider_raw_records` (`samples_path` .json.gz, `file_path` .FIT) dans
  `provider_raw_files`, avec un **lien signé valable 7 jours** et l'attribution
  « Garmin ».
- **Pourquoi des liens et pas un zip** : plusieurs centaines de fichiers par
  athlète, construits dans le navigateur d'un téléphone ; un zip tiendrait
  tout en mémoire. Les liens se signent avec les droits de l'utilisateur
  (policy existante `provider_raw_own_read`, dossier = son id) : pas de clé
  service_role, même principe que le reste de l'export.
- Lien expiré : refaire un export. Fichier absent ou signature en panne :
  listé sans lien et signalé dans `tables_unreadable`.

## 2026-11-13 — Séances Agon vers la montre COROS : bloqué, l'API ne sait pas retirer

Lu le 13/11/2026 : guide des outils `coroslab/COROS-MCP` (`docs/en/tools.md`)
et son README.

- **Ce que COROS permet** : `createScheduledWorkout` (une séance à une date,
  ≤ 90 jours), `createSingleWorkout` + `scheduleWorkout`, `updateScheduledWorkout`
  (contenu d'une date), `queryTrainingSchedule`. Sports : **course, vélo, trail
  seulement** (pas de muscu, pas de natation à la création).
- **Ce qu'il ne permet pas** : *« No tool in this set deletes content »* —
  aucune suppression, aucun déplacement, aucune sortie de plan ; il faut le
  faire dans l'app COROS. Le format de `course` (étapes, cibles, répétitions)
  n'est pas documenté (« complete workout content »).
- **Pourquoi c'est bloquant** : la réconciliation de `_shared/garminTraining`
  (`plan.ts`) repose sur « modifiée = supprimée puis recréée » et « annulée ou
  déplacée = retirée ». Avec COROS, une séance déplacée ou annulée par le coach
  resterait sur la montre à l'ancienne date : l'athlète s'entraînerait sur une
  version périmée, ce que la règle Garmin (DECISIONS 2026-11-13) interdit.
  La muscu et le HYROX (la moitié des séances Agon) ne passeraient pas.
- **Droits** : le README présente le MCP pour l'usage d'un assistant IA choisi
  par l'athlète ; il ne restreint pas les intégrations tierces, renvoie aux CGU
  COROS. Notre connexion actuelle est en lecture (synchro) ; l'écriture au
  calendrier serait une nouvelle finalité à annoncer à l'athlète.
- **Pistes, à décider par Hugo** : (a) attendre un outil de suppression
  (demande à COROS) ; (b) envoi partiel : course / vélo / trail, contenu mis à
  jour sur la même date, et une séance déplacée ou annulée remplacée par un
  contenu « Annulée — voir Agon » (rien d'inventé, mais l'entrée reste au
  calendrier) ; (c) abandonner COROS pour l'envoi. Avant (b), lire le schéma
  réel de `course` par `tools/list` avec le compte COROS d'Hugo.
## 2026-11-13 — Weekly review (P22, P23, P39) ; D16 et D17 tranchées

- **Table `weekly_reviews`** (une par athlète et par semaine, lundi → dimanche) : `answers` (jsonb) pour
  la saisie, `auto` = bilan figé à l'envoi, `light` = feu du matin au moment de l'envoi. Seule écriture :
  la RPC `save_weekly_review`, par l'athlète, du dimanche au lundi soir (heure de Paris), refusée après
  l'envoi. Brouillon enregistré à chaque champ (repris après fermeture).
- **Lecture** : l'athlète (brouillons compris) ; coach, co-coach (`is_coach_of`) et staff ayant
  « wellness » en lecture : reviews envoyées seulement.
- **Bilan** (`src/lib/weekly-review/`) : séances faites / prévues (activités libres hors compte), durée et
  distance (séances faites + libres, pas de tonnage), RPE moyen, séance la plus dure avec la note de
  l'athlète, moyennes du wellness à partir de 3 jours (sinon « — »). Aucune IA.
- **D16 (Hugo, 13/11)** : la question douleur apparaît si le feu du matin est orange ou rouge ; relance
  par bannière seule (dimanche et lundi) ; après le lundi soir, fermée et « non faite ».
- **D17 (Hugo, 13/11)** : la réponse du coach reste le retour hebdo (`weekly_retours.comment`) ; menu
  « Reviews » (tous les athlètes) + onglet « Review » par athlète ; staff en lecture avec le droit
  « bien-être », pas de nouveau domaine.
- **P39** : export (`weekly_reviews`), suppression par cascade, aucune donnée envoyée à l'IA. Texte de la
  politique de confidentialité à compléter par la session « légal » (`LEGAL_VERSION` inchangée).

## 2026-11-13 — Poids : une seule source (P15, décisions d'Hugo)

- **Poids de référence** : la dernière pesée (`body_weight_logs`). `profiles.weight_kg` deviendra une
  valeur dérivée ; pour les athlètes dont la fiche diffère, l'ancienne valeur de fiche part dans l'export
  avant la fusion.
- **Objectif de poids** : la stratégie nutrition est la seule source ; `body_weight_goals.target_kg` est
  alimenté par elle.
- Mise en œuvre à l'étape 3 de `docs/SANTE_TABLES.md`, qui attend la mesure des versions clientes (P4 :
  le suivi n'était pas monté dans l'app, corrigé sur dev le 13/11, actif au prochain déploiement de main).

## 2026-11-13 — Revue juridique par Claude, à la place d'un juriste (décision d'Hugo du 13/11)

- **Décision d'Hugo (13/11)** : pas de juriste, faute de moyens ; « on fait confiance à Claude pour lire vraiment toutes
  les données ». La revue n'est **pas un avis d'avocat**. Elle part du schéma réel de la prod, de `src/api/*` et de
  `supabase/functions/*`. Livrables : `docs/juridique/REVUE_2026-11.md` (risques classés et solutions, réponses aux
  23 questions de `QUESTIONS_JURISTE_HDS.md`), `REGISTRE.md` (art. 30), `AIPD.md` (obligatoire : 4 critères WP248),
  `REGISTRE_VIOLATIONS.md` (procédure, incident `test-media` inscrit).
- **HDS (D7)** : sport, bien-être et montres hors champ de l'art. L.1111-8 CSP ; diagnostics et traitements écrits
  par un professionnel de santé, antécédents et documents médicaux **dans le champ**. Recommandation : retirer ces
  champs (coût nul) plutôt qu'un hébergeur HDS. **Décision d'Hugo (13/11) : retirer ces champs** (C1).
- **IA réservée aux 18 ans** (conditions Gemini et Claude) : accord non proposé aux 15-17 ans côté client
  (`canOfferAiConsent`, `@shared/domain/age`) ; trigger `user_consents_ai_adults_only` (accord IA avant 18 ans
  enregistré en refus, sans erreur, donc compatible avec `main`). **Appliqué en prod le 13/11 avec l'accord d'Hugo**
  (migration 20261113220000, `migration repair`, `schema.sql` rafraîchi, test `ai_consent_adults_only.sql` vert en
  prod ; 0 mineur avait dit oui). Date de naissance inconnue (19 profils sur 36) : non couverte.
- **Incident `test-media`** : violation inscrite au registre, risque jugé improbable (adresse impossible à deviner ni à
  lister, jamais produite par l'app) → pas de notification CNIL ; information des athlètes concernés recommandée.
- **Pages légales** : corrections regroupées **sans nouvelle montée** : `LEGAL_VERSION` reste `2026-11-13`, version
  qu'aucun utilisateur n'a encore vue (prod en `2026-10-31`). Libellé de l'accord socle détaillé (archivé à l'acceptation).
  Mineurs : l'accord parental annoncé et non vérifié est retiré (pas exigé à 15 ans, art. 45 loi I&L).
- **Rôle du coach** : responsable de traitement distinct pour son usage, Agon responsable de la plateforme ; engagements
  écrits dans les CGU §4 et §4 bis (staff, secret professionnel). À revoir si les coachs paient (accord art. 28).
- Actions d'Hugo (DPA Supabase, facturation Gemini, offre Vercel, médiateur, téléphone, sauvegardes) :
  `REVUE_2026-11.md` §5.

## 2026-11-13 — Agon sort du champ HDS : plus aucune donnée de soins (C1)

- **Décision d'Hugo (13/11)**, revue juridique `docs/juridique/REVUE_2026-11.md` §2 (C1) et §3.2 : plutôt qu'un
  hébergeur certifié HDS, retirer ce qui relève des soins. Agon garde la **blessure sportive** : zone, type,
  mécanisme, contexte, douleur, impact, jours d'arrêt, date de retour, statut, notes de l'athlète.
- **Retiré** des écrans athlète, coach et staff et de `src/api/injuries.ts` : diagnostic, traitement, « vu par »
  (`diagnosed_by`), types « opération / pathologie / autre », antécédents (`medical_history` : allergies,
  traitements en cours…) et documents médicaux (`medical_attachments`, bucket `medical`). Le domaine staff
  « medical » s'affiche « Blessures » et ne couvre plus que la blessure sportive.
- **Données existantes** (accord d'Hugo) : 1 diagnostic, 1 traitement et 1 « vu par » recopiés en fin des notes de
  l'athlète sur la même blessure ; l'entrée « pathologie » (avec son traitement) supprimée ; la ligne
  d'antécédents (vide) supprimée ; 0 pièce jointe.
- **Base, temps 1** (migration `20261114100000`, appliquée en prod le 13/11 avec l'accord d'Hugo, essai à blanc puis
  test `supabase/tests/hds_retrait_soins.sql`) : `main` écrit encore ces champs, donc pas de suppression de colonne.
  Trigger `medical_entries_sans_soins` (force `kind = 'blessure'`, vide les trois champs, sans erreur pour `main`) +
  contraintes ; `INSERT`/`UPDATE` révoqués sur `medical_history` et `medical_attachments` ; plus de policy d'envoi
  sur le bucket `medical` (lecture et suppression gardées pour l'export et l'effacement).
- **Temps 2** (après mise en production de `dev`) : supprimer `diagnosis`, `treatment`, `diagnosed_by`, les tables
  `medical_history` / `medical_attachments`, le bucket `medical`, puis les retirer de `dataExport.ts`,
  `USER_BUCKETS`, `seed.sql` et `db_hygiene.sql`. Tâche roadmap « HDS temps 2 ».
- Textes : politique de confidentialité §2.2, durées de conservation, accord socle et accord staff (« suivi
  médical » → « blessures »), corrigés **sans monter** `LEGAL_VERSION` (déjà `2026-11-13` sur `dev`, jamais vue en
  prod ; c'est une réduction). Registre T2, AIPD (C1 fait), `docs/stores/DONNEES_COLLECTEES.md` à jour.

## 2026-11-13 — Actions juridiques d'Hugo : DPA, Vercel, mot de passe, AIPD

- **DPA Supabase (H2)** : rien à signer. Le tableau de bord (organisation › Legal Documents) indique que le DPA est
  intégré aux conditions d'utilisation et s'applique d'office à toutes les organisations ; l'évaluation des
  transferts (TIA) y est téléchargeable.
- **Vercel (H3)** : offre Hobby (gratuite, non commerciale) gardée tant qu'Agon est gratuit pour les coachs ; passage
  en Pro (20 $/mois) le jour où Agon facture. Tâche roadmap.
- **Gemini (H1)** : les deux clés visibles dans AI Studio sont en « niveau sans frais ». Hugo active la facturation
  plus tard ; d'ici là la politique promet une offre payante qui n'est pas en place (écart connu, `REVUE_2026-11.md`).
- **Mot de passe (H10)** : 8 caractères minimum dans les formulaires (inscription, réinitialisation, invitation
  staff ; la reprise de compte l'exigeait déjà). Le réglage Supabase (Auth › Email › Minimum password length, encore
  à 6) passe à 8 une fois `dev` en production, pour que l'ancien client ne bute pas sur une erreur serveur.
- **AIPD (H9)** : `docs/juridique/AIPD.md` validée par Hugo le 13/11/2026.
- **Téléphone (H6)** : numéro de l'éditeur et de Vercel ajoutés aux mentions légales (`src/lib/legal.ts`).
- **Photos test-media (H5)** : Hugo prévient lui-même les 3 athlètes concernés (texte dans `REGISTRE_VIOLATIONS.md`).
- **Sauvegardes (H8)** : offre gratuite gardée ; copie de la base chaque nuit par GitHub Actions (`backup.yml`,
  `pg_dump` avec le compte lecture seule `agon_backup` (pg_read_all_data + bypassrls, créé en prod le 13/11 avec l'accord d'Hugo)), chiffrée AES-256 (gpg, phrase connue d'Hugo seul), déposée en « release »
  dans un dépôt **privé** séparé (`Loursonn/agon-backups`) car le dépôt du code est public ; 30 jours gardés. Les
  fichiers Storage ne sont pas copiés. GitHub ajouté aux sous-traitants (données chiffrées, sans la clé). Le
  déclenchement planifié ne part que de `main` : actif après la mise en prod. Secrets posés et essai réel réussi le 13/11
  (copie de 12 Mo, déchiffrée avec la phrase d'Hugo).


## 2026-11-13 — Buckets publics en CI, mot de passe côté API, polices locales (AIPD A2, A3, A8)

- **Buckets (A2)** : `supabase/tests/storage_public_buckets.sql` échoue si un bucket hors liste blanche
  (`energy-exercise-photos`, `exercise-images`, `exercise-pdfs`, `public-assets`) est `public`, ou si un fichier
  témoin y est lisible par un anonyme ou par un compte connecté sans lien. Il tourne sur la base éphémère des
  « Tests SQL » (buckets de la prod recopiés dans `platform.sql`) **et** après le rejeu des migrations (job R2) : une
  migration qui rouvrirait un bucket rend la CI rouge même si `platform.sql` n'a pas suivi. Ajouter un bucket à la
  liste blanche = le justifier dans l'AIPD.
- **Mot de passe (A3)** : la règle des 8 caractères est aussi dans `src/api/auth.ts` (`signUp`, `updatePassword`
  lèvent avant d'appeler Supabase), seul point de passage des inscriptions ; `claim-athlete` l'exigeait déjà. La
  connexion accepte toujours les anciens mots de passe de 6. Le réglage Supabase reste à passer à 8 par Hugo après
  la mise en production (entrée précédente).
- **Polices (A8)** : Archivo (axes graisse et largeur), Geist et Geist Mono servies par le site via
  `@fontsource-variable` (`src/styles/fonts.css`, mêmes noms de familles, aucun style d'écran touché), mises en
  précache par le service worker. Plus d'appel à `fonts.googleapis.com` / `fonts.gstatic.com` ; Google Fonts retiré
  de la politique de confidentialité (modification mineure, `LEGAL_VERSION` inchangée) et du registre.

## 2026-11-13 — HDS temps 2 et purge des comptes : préparés, en attente d'accord

- **HDS temps 2 (P44)** : migration `20261115100000_hds_temps2_suppression.sql` écrite et essayée à blanc en prod
  (9/9), rangée dans `supabase/pending/` : appliquée seulement après la mise en prod de `dev` (PR #150), sinon
  l'ancien client échoue en écrivant `diagnosis`. Le code ne lit déjà plus `medical_history` /
  `medical_attachments` (export) ni le bucket `medical` (`USER_BUCKETS`) : compatible avant comme après.
- **Pourquoi `supabase/pending/`** : le rejeu des migrations (R2) est bloquant ; une migration présente dans
  `supabase/migrations/` mais pas en prod le rend rouge. Une migration non autorisée attend donc à côté, avec son
  test, et rejoint `migrations/` au moment où elle est appliquée (`supabase/pending/README.md`).
- **Purge des comptes (revue I6, AIPD A6)** : pré-créé jamais réclamé → supprimé après 6 mois **sans séance
  programmée depuis 6 mois** (protège le coach qui suit un athlète sans application) ; inactif 3 ans (connexion,
  session rafraîchie ou ouverture de l'app) → préavis par e-mail puis suppression 30 jours après, annulée par une
  reconnexion ; un coach dont un athlète est actif n'est jamais inactif. Suppression = celle du droit à
  l'effacement, désormais partagée (`_shared/accountDeletion.ts`, aussi utilisée par `delete-account`). Double
  verrou : tâche cron créée inactive + secret `RETENTION_ENABLED`. Aucun service d'e-mail n'existe : sans lui,
  aucun compte inactif n'est supprimé. Aujourd'hui en prod : 0 compte visé. Détail : `docs/PURGE_COMPTES.md`.
- **Accord d'Hugo (13/11, soir)** : purge appliquée et activée pour les comptes pré-créés (migration
  `20261115110000`, test 23/23 en prod, `account-retention` et `delete-account` déployées,
  `RETENTION_ENABLED=true`, cron actif le lundi 4 h 30 UTC ; premier passage réel : 0 compte). Service d'e-mail
  pour le préavis : plus tard (aucun compte ne peut avoir 3 ans d'inactivité avant 2029). Politique : les deux
  durées gardées. HDS temps 2 : appliqué dès que la PR #150 est en production.

## 2026-11-14 — Date de naissance des anciens comptes (revue juridique C2)

- **Constat** (prod, 13/11) : 19 profils sur 36 sans date de naissance (dont 16 athlètes), 7 avec un accord IA actif.
  Le garde-fou « IA réservée aux 18 ans » (20261113220000) ne peut rien pour eux.
- **Écran** `BirthDateGate` (avant `ConsentGate`, tous les rôles, staff compris) : demande la date une fois, sans
  bouton pour passer. Jamais bloquant pour une raison technique : hors ligne, ou fonction absente du serveur, l'app
  s'ouvre et la question revient. Moins de 15 ans : refus affiché (règle des CGU), seule sortie « Se déconnecter ».
- **Écriture** : RPC `set_my_birth_date` (migration additive 20261114110000) : une seule fois (refus si une date
  existe), même contrôle qu'à l'inscription, et avant 18 ans refus IA ajouté au journal dans la même transaction.
  Corriger une date ensuite passe par la fiche, comme avant.
- **Sans date, pas d'IA** : côté client, `canOfferAiConsent` ne propose plus l'accord IA si la date est inconnue.
  Côté serveur, en **deux temps** : la phase 2 (`supabase/pending/20261114120000_ai_requires_birth_date.sql`) rend
  l'accord IA sans effet dans `current_consents` tant que la date manque (et il revient seul une fois la date saisie,
  18 ans ou plus) ; elle ne s'applique qu'après la mise en production de l'écran, sinon ces comptes perdraient l'IA
  sans pouvoir saisir leur date. Les migrations en attente vivent dans `supabase/pending/` pour garder le job R2 vert.

## 2026-11-14 — Choix de design et mise en prod du 14/11 (Hugo)

- **Séance d'énergie athlète** : variante A du canvas (5 écrans : profil en barres, blocs en phrases, écran plein
  pendant la séance) ; B (frise verticale) et C (cartes + écran montre) écartées. Pendant l'effort, la couleur suit la
  zone FC visée (pas d'orange fixe). Un bouton « 400 m fait » termine un bloc en distance (le téléphone ne mesure pas
  la distance).
- **Texte secondaire** `--agon-tx3` = `#8E8780` (contraste conforme sur fond et carte), au lieu de `#7D7468`.
- **5 zones FC** : suite vert → rouge `#66F03C · #B5EB2E · #FF9500 · #FF6A1F · #FF3B1F` (3 et 7 zones inchangées).
- **Peps** : les 23 pages converties dans le canvas sont appliquées à l'app.
- **Mise en prod** : PR #150 mergée (squash) et déployée ; Supabase Auth exige 8 caractères minimum (comme l'app) ;
  première sauvegarde lancée depuis `main` réussie (11 Mo chiffrés). V1 : les 3 athlètes sont informés.

## 2026-11-14 — HDS temps 2 appliqué (P44)

- Après la mise en production de la PR #150 (le client de `main` n'écrit plus `diagnosis`), migration
  `20261115100000_hds_temps2_suppression` appliquée en prod : colonnes `medical_entries.diagnosis / treatment /
  diagnosed_by`, tables `medical_history` et `medical_attachments`, bucket `medical` et ses policies supprimés,
  `medical` retiré de `list_user_storage_objects`. Prod avant : 0 champ rempli, 0 ligne, 0 fichier. Test
  `supabase/tests/hds_retrait_soins.sql` 9/9 en prod.
- Premier essai à blanc tombé sur un deadlock avec une requête en cours (transaction annulée, rien changé) : la
  migration prend désormais ses verrous d'un coup en tête (`profiles`, `storage.objects`, `storage.buckets`, tables
  médicales), avec `lock_timeout`. À reprendre pour toute migration qui supprime une table liée à `profiles`.

## 2026-11-14 — Banque d'exercices et thème du jour (Hugo)

- **Banque** : on garde les types d'exercice actuels. Le sélecteur Musculaire / Énergétique / Spécifique de la
  planche n'est pas repris : changer la taxonomie toucherait la programmation et les séances déjà faites, pour un
  gain seulement visuel.
- **Thème du jour** : un clic sur l'en-tête d'un jour du planning coach (semaine et mois) ouvre un menu sur place,
  plus le panneau latéral. Le menu propose les intensités en un clic, un commentaire (la `note` du thème, que
  l'athlète lit sous son thème), « Retirer » et « Plus d'options… », qui ouvre le panneau complet (nom, dominante,
  couleur). Le reste de la case du jour ouvre toujours le panneau. Changer l'intensité garde une couleur choisie à
  la main (`colorForIntensityPick`).

## 2026-11-14 — Badge cycle de l'accueil staff : option A, sans RPC

- Le badge « HYROX PARIS · S1 / 5 » (planche CoachOrdiBStaffAccueil) est le cycle en cours de l'athlète et le rang
  de la semaine, comme sur l'en-tête téléphone du coach (`useCurrentCycle`).
- **A retenue** : lecture côté client avec les requêtes existantes (`cycles`, `microcycles`). Le pro qui a
  « Planification » en lecture les lit déjà en prod (`staff_cycles_read`, `staff_microcycles_read`, via
  `staff_can`) ; le badge s'affiche seulement si `canRead(planification)` et l'accord `staff_sharing`. Aucune
  donnée ni aucun destinataire nouveau : rien à changer côté RGPD.
- **B écartée** : pas de RPC `staff_cycle_badges()` tant que la requête client suffit (deux petites lectures par
  athlète). Test à blanc 12/12 avant décision (planification fermée, accord retiré, lien révoqué : rien de
  visible). Fichiers retirés de `supabase/pending/`.

## 2026-11-14 — Plus d'abonnement temps réel (base de prod saturée)

- Le 14/11 après-midi, la base de prod (plan gratuit, ~0,5 Go de RAM) a cessé de répondre, puis est restée lente
  après son retour (mémoire engagée 1,5 Go, swap supérieur à la RAM). Le rapport Query Performance montrait
  `realtime.list_changes` en tête : 74 000 appels en ~45 min, 28 % du temps de la base. Seul abonnement de l'app :
  le compteur de « J'aime » de la citation du jour (`postgres_changes` sur `citation_stats`), ouvert par chaque
  utilisateur sur l'accueil.
- Décision : aucun abonnement Realtime `postgres_changes` dans l'app tant que la prod est sur ce plan. Le compteur est
  relu au chargement et quand l'app revient au premier plan ; l'utilisateur voit son propre « J'aime » tout de suite.
- Les tâches cron ne sont pas en cause (toutes les 10-15 min au plus). Si la base resature, la piste suivante est
  la taille de la machine (offre payante), à trancher par Hugo.
- Mise à jour le même jour (Hugo) : les « J'aime » des citations sont **retirés** de l'app (bouton, compteur,
  lectures). Les tables `citation_likes` / `citation_stats` restent en base (export RGPD inchangé) ; leur
  suppression éventuelle passera par une migration validée par Hugo.

## 2026-11-14 — L'IA d'Agon passe de Gemini à Claude (API Anthropic)

- La clé Gemini était sur le niveau gratuit de Google AI Studio : quotas limités et données réutilisables par
  Google. Hugo choisit l'API Claude (Anthropic), payée à l'usage sur la console Anthropic. L'abonnement Claude Max
  d'Hugo ne couvre pas l'usage API d'une app : facturation séparée.
- Seule `athlete-insights` (phrases de synthèse de « Mon profil ») appelait encore l'IA. Elle utilise maintenant
  `claude-sonnet-5-5` (SDK `@anthropic-ai/sdk@1.3.0`), effort bas, sorties structurées, repli automatique sur un
  autre modèle Claude en cas de refus. Ordre de grandeur : 1 à 2 centimes par synthèse, une par athlète et par
  jour au plus. Secret `ANTHROPIC_API_KEY` dans Supabase.
- `ai-program` n'a plus d'appelant depuis la refonte #131 (ni sur `main`, ni sur `dev`) : laissée sur Gemini, à
  retirer de la prod avec l'accord d'Hugo.
- Côté serveur, l'accord IA ne compte que s'il a été donné sous le texte du 30/10/2026 ou plus récent
  (`hasConsent(…, AI_ASSISTANT_SINCE)`). Ce texte nomme déjà Anthropic (Claude) : **décision d'Hugo, on garde les
  accords donnés depuis**, sans redemander. Le cadre devient plus protecteur : Anthropic est sous-traitant, pas
  d'entraînement sur les données, 30 jours de conservation au plus.
- Pas d'hébergement « Union européenne seulement » sur l'API Anthropic (options : mondial ou États-Unis) :
  transfert encadré par les clauses contractuelles types de l'accord de traitement d'Anthropic. Textes mis à jour :
  accord IA, politique de confidentialité, liste des sous-traitants (`LEGAL_VERSION` 2026-11-14, sans
  re-sollicitation), registre, AIPD, fiche stores.
- Inchangé : rien des montres Garmin et COROS ne part vers l'IA ; accord IA réservé aux 18 ans et plus.

## 2026-11-14 — Wellness : carte douleur séparée des courbatures, poids à virgule

- Demande d'Hugo : « Douleur : oui / non », puis un **2ᵉ corps** (fond rouge, zones articulaires et dos : cou,
  épaule, coude, poignet, thorax, abdomen, hanche, cuisse, genou, tibia, cheville, nuque, haut du dos, lombaires,
  fessier, ischios, mollet, Achille), distinct de celui des courbatures (muscles). **Plusieurs zones, une note
  0-10 par zone** ; repères sous l'échelle : 0 aucune, 1-3 gêne, 4 douleur, 10 insupportable.
- Stockage : `asp:wh` garde `painLevels: { zone: note }` ; colonne `wellness_entries.pain_levels` (migration
  `20261115130000`, appliquée en prod avec l'accord d'Hugo). `pain` reste la note du jour = la plus forte des
  zones (feu du matin inchangé). Douleurs saisies avant : **gardées telles quelles**, sans zone.
- Coach : pastilles par zone dans le détail du jour (Retours), zone la plus forte dans le panneau wellness, note
  « Blessé / malade » réécrite avec zones et notes. Jamais transmis à l'IA.
- Poids du wellness : champ texte à clavier décimal ; l'athlète tape « 72,4 », le stockage reçoit 72.4
  (`src/lib/weightInput.ts`).

## 2026-11-15 — Policies RLS accélérées sans en changer le sens

- Constat : sur la base gratuite (instance nano), chaque ligne lue évaluait `is_coach_of`, `staff_can`, etc., même
  pour un utilisateur qui ne pouvait pas être concerné (un athlète payait `staff_can` et `is_coach_of` sur ses
  propres lignes). Ces fonctions SQL ne sont pas « inlinées » (SECURITY DEFINER / SET search_path / sous-requêtes) :
  exécutées ligne par ligne. `is_coach_of` (SECURITY INVOKER) relançait en plus toute la RLS de `profiles` à chaque
  appel. Les tables sont minuscules (36 profils, 340 lignes `app_data`) : tout le temps partait dans ces appels.
- Décision (migration `20261115193700_rls_perf_preconditions.sql`, appliquée avec l'accord d'Hugo) :
  - `auth.uid()`, `auth.role()`, `current_user_is_admin()`, `my_coach_id()` écrits `(SELECT …)` : une fois par requête ;
  - deux préconditions calculées une fois par requête, `i_am_coach()` (coache au moins un athlète ou rôle coach) et
    `i_am_staff()` (au moins un lien staff actif), placées devant chaque fonction coach / staff :
    `((SELECT public.i_am_coach()) AND is_coach_of(athlete_id))`. Toute fonction coach vraie implique
    `i_am_coach()`, toute fonction staff vraie implique `i_am_staff()` : même valeur, NULL compris ;
  - `is_coach_of` passe en SECURITY DEFINER, corps équivalent (la ligne cherchée est toujours visible via la policy
    permissive `profiles_select_athletes`, aucune policy restrictive sur `profiles`).
  - 316 policies réécrites mécaniquement depuis `pg_policies` (public + storage), `citation_likes` laissée (table en
    retrait). La règle de `CLAUDE.md` reste : les policies coach passent par `is_coach_of`, jamais `coach_id = auth.uid()`.
- Preuve, à blanc sur la prod (BEGIN … ROLLBACK) :
  - formules : 352 expressions modifiées, ancienne vs nouvelle sur 10 profils de rôle × échantillon de lignes,
    64 130 évaluations, 0 écart (`supabase/tests/rls_perf_equivalence.sql`) ; `is_coach_of` nouvelle vs ancienne
    pour chaque utilisateur × chaque profil, 1 444 cas, 0 écart ;
  - visibilité réelle (RLS active) avant / après sur 86 tables × 9 rôles (athlète, coach, staff actif, staff
    inactif, co-coach, athlète co-coaché, admin, sans lien, anon) : 0 écart ;
  - matrice des rôles lecture + écriture (`supabase/tests/rls_perf_roles.sql`) : verte avant et après.
- Gain mesuré (EXPLAIN ANALYZE dans la base, meilleur de 3, ms, avant → après) :

  | Qui | Requête | Avant | Après |
  |---|---|---|---|
  | athlète | séances d'énergie (`energy_sessions`) | 1 050 | 2,5 |
  | athlète | microcycles | 888 | 89 |
  | athlète | `app_data` (12 clés) | 1,2 | 0,3 |
  | coach | séances d'énergie | 1 173 | 11 |
  | coach | `app_data` d'un athlète | 13,9 | 1,0 |
  | coach | séances d'un athlète | 17,1 | 1,0 |
  | coach | wellness de ses athlètes | 24,9 | 2,9 |
  | staff | séances d'un athlète | 22,0 | 1,6 |
  | staff | `app_data` d'un athlète | 7,5 | 1,7 |

  Les requêtes en prod payaient en plus la concurrence (moyenne `pg_stat_statements` de `app_data` : 82 ms).
- Retour arrière : `supabase/rollback/20261115193700_rls_perf_preconditions.sql` (expressions d'avant, `is_coach_of`
  en invoker, fonctions retirées), puis une migration datée équivalente pour garder le rejeu R2 aligné.
- Pour la suite : toute nouvelle policy suit la forme rapide (skill `migration-bdd`). Reste lent : `microcycles`
  (`cycle_athlete_id` par ligne, en invoker), à reprendre si besoin.

## 2026-11 — Résultats HYROX : collage par l'athlète, pas d'extraction du site

- Contexte : Hugo voulait importer les temps de course HYROX sans saisie. Étude du 14/11/2026 : aucune API HYROX ;
  results.hyrox.com (Mika Timing) bloque les robots ; HYROX a mis en demeure en octobre 2026 au moins 8 sites qui
  aspiraient ses résultats (droit sur la base de données, RGPD, marque) et ne délivre pas de licence.
- Décision (option A, validée par Hugo) : l'athlète copie sa propre page de résultat et la colle dans Agon
  (« Coller mon résultat », HYROX › Courses). Agon ne lit jamais le site, ni par lien, ni par une API tierce.
- Lecture pure et testée : `src/lib/hyrox/resultImport.ts` (copie d'ordinateur, de téléphone, texte d'une capture
  en colonnes ; le tableau « Race replay » est ignoré). Le total enregistré est le chrono officiel ; alerte si la
  somme des 17 temps s'en écarte de plus de 20 s (arrondis). Doublon (même chrono à 2 s et même date ou même
  événement la même année) : mise à jour proposée, création refusée.
- Rouvrir si HYROX ouvre un accès partenaire (demande possible par Hugo).

## 2026-11-14 — Garmin : « Envoyer sur ma montre » à la main

- Demande d'Hugo : envoyer une séance vers la montre depuis la séance. Précisé par question : bouton côté
  **athlète seulement**, **Garmin seulement** (COROS n'envoie pas de séances, P7), **même règle** que l'envoi
  automatique (rien ne part tant que `push_workouts` est faux, donc pas pour les vrais athlètes avant le test d'Hugo).
- Sans migration : `provider-garmin-push-workout` (jeton de l'athlète) appelle la synchro existante en forçant la
  séance. Au-delà des 7 jours, le suivi se reconnaît à sa date enregistrée après la fenêtre ; le cron continue de
  le tenir à jour. Détail : `docs/integrations/GARMIN_TRAINING.md`.


## 2026-11-14 — IA coupée sans date de naissance : 7 jours de préavis

- Contexte : revue juridique C2, phase 2. L'accord IA (`ai_programming`) ne doit compter que pour un compte dont la
  date de naissance est connue et indique 18 ans ou plus. Migration prête : `supabase/pending/20261114120000_ai_requires_birth_date.sql`
  (vue `current_consents` + trigger `ai_consent_adults_only`), test à blanc en prod 32/32. 6 comptes ont dit oui à
  l'IA sans date.
- Décision d'Hugo : **préavis de 7 jours**. Les comptes ont jusqu'au **21/11/2026 inclus** pour saisir leur date ;
  la migration s'applique le **22/11** (accord d'Hugo déjà donné, sous cette condition).
- Côté app : l'écran « Ta date de naissance » (`BirthDateGate`, bloquant à l'ouverture, tous les rôles) affiche le
  préavis aux comptes qui ont dit oui à l'IA. Un bandeau sur l'accueil serait inutile : l'écran passe avant l'accueil.
  Côté coach : mention discrète sur la fiche athlète (Profil › Identité). Date limite en constante :
  `AI_BIRTH_DATE_DEADLINE` (`src/lib/aiBirthDateNotice.ts`), testée.
- Le 22/11 : procédure dans `supabase/pending/README.md` (section 20261114120000). Aucune Edge Function à déployer.

## 2026-11-14 — Feu du matin : hypothèses tranchées par Hugo, persistance sur 2-3 jours

- **Mot d'Hugo** : « feux du matin les douleurs, une motivation touchée, sensation de fatigue, et fc repos qui augmente
  et vfc en déclin ou anormalement au dessus, voir sur une évolution de 2-3j si ca se répète sur 2/3 jours faut
  s'inquiéter ». Appliqué dans `_shared/domain/wellnessLight.ts` (paramètres `feux-2026-11-14`).
- **Signaux du matin** (chacun seul = orange) :
  - douleur ≥ 4/10 : l'échelle de la carte douleur dit 1-3 = gêne, 4 = douleur (même seuil que l'ancien « > 3 ») ;
  - envie touchée : envie ≤ 2/5, ou z ≤ −1,5 contre les 28 jours d'avant (7 saisies au moins, plancher d'écart-type 0,5) ;
  - fatigue : item « Récupération » ≤ 2/5, ou z ≤ −1,5 (mêmes règles d'habitude) ;
  - FC de repos : moyenne 7 j à z > 1 (règle du 07/11, inchangée) ;
  - VFC en déclin : moyenne 7 j sous la zone (règle du 07/11) ; **anormalement au-dessus** : moyenne 7 j > moyenne + 1
    écart-type de l'habitude (deux fois la demi-zone : être juste au-dessus de la zone n'est pas anormal). Alerte à J14.
- **Persistance** : le **même** signal présent 2 jours de suite ou plus (jour de référence compris) = rouge, « depuis N
  jours ». Deux signaux différents sur deux jours (douleur hier, envie basse aujourd'hui) ne font pas une répétition.
  Jour de référence des ressentis : la saisie d'aujourd'hui, sinon d'hier. Un jour sans saisie ou une mesure absente
  coupe la série (une mesure absente ne compte jamais). Montre : la persistance porte sur la moyenne 7 j de chaque jour.
- **Changement de comportement** : le contre-exemple 1 sans hausse de charge (VFC sous la zone et FC de repos haute
  3 jours de suite) était orange depuis le 07/11 ; il passe **rouge** (« si ça se répète sur 2/3 jours faut s'inquiéter »).
  À confirmer par Hugo.
- **Gardé tel quel (règles du 07/11, non citées le 14/11)** : signaux de charge (prévu + 10 %, km + 7 %, sortie hors
  plafond, monotonie > 2), 2 ressentis à z < −1,5, rouge « charge en hausse + VFC sous la zone + ≥ 2 signes », et parmi
  ces signes **sommeil en baisse** (item sommeil ou durée montre). « Séance repère ratée » et « douleur qui modifie la
  foulée » restent dans le code mais ne sont jamais alimentées (aucune donnée dans Agon). Rien n'a été ajouté pour eux.
- **Affichage** : la phrase du feu dit pourquoi la couleur (« Douleur 5/10 depuis 2 jours : le signal se répète, à
  prendre au sérieux », « … : signal isolé, à surveiller (rouge s'il se répète demain) », « Rien à signaler ce matin »).
  Sans montre, le feu peut passer au rouge par la douleur, l'envie ou la fatigue répétées.

## 2026-11-15 — RLS des microcycles et des cycles accélérée, mêmes droits

- Constat : `microcycles_*` appelaient `cycle_athlete_id` (invoker) à chaque ligne, qui relisait cycles, mésocycles
  et macrocycles sous la RLS de l'appelant, en cascade (environ 89 ms pour un athlète sur 148 microcycles).
- Décision (migration `20261115230000_rls_microcycles_fast`, appliquée avec le oui d'Hugo) : dans les policies
  seulement, `cycle_athlete_id_fast` et `mesocycle_athlete_id_fast` (SECURITY DEFINER, gardées par
  `rls_linked_to` : l'athlète, son coach ou co-coach, un pro au lien actif). Le cycle « mixte » (mésocycle d'un
  athlète, `athlete_id` d'un autre ; 0 ligne en prod) repasse par l'ancienne fonction (`cycle_is_mixed`).
  `cycle_athlete_id` et `mesocycle_athlete_id` restent inchangées pour les RPC.
- Preuve d'équivalence : banc local PGlite `supabase/tests/rls_microcycles_pglite.mjs` (fonctions et policies exactes
  de `schema.sql`, 23 jeux aléatoires : 0 écart sur la lecture, la modification et l'insertion ; trois mutations
  volontaires détectées), et test `supabase/tests/rls_microcycles_equivalence.sql` (ancienne contre nouvelle
  expression lue dans `pg_policies`, cycles fictifs de chaque forme). Pas de test massif en prod : la panne du
  15/11 venait du budget Disk IO du plan gratuit. Gain non mesuré en prod pour la même raison.
- Retour arrière : `supabase/rollback/20261115230000_rls_microcycles_fast.sql`.
- Version renommée 20261115220000 → 20261115230000 le 2026-11-15 (doublon avec `measurement_segments`) ; les commentaires SQL en base gardent l'ancien numéro.

## 2026-11-15 — Weekly review : la question douleur suit les douleurs de la semaine, plus le feu

- **Mot d'Hugo** : « Sur la weekly review, le feu n'a aucune influence sur la douleur. […] Moi, typiquement, je suis
  en feu orange, mais je n'ai pas de douleur. Je ne dois donc pas avoir de questions sur ma douleur. » Remplace D16
  (13/11 : question douleur si feu orange ou rouge).
- **Règle** (`src/lib/weekly-review/pain.ts`, `weekPainReports` / `painRequired`) : le bloc « Ta douleur » apparaît
  si au moins une douleur a été saisie entre le lundi et le dimanche de la semaine revue :
  - wellness du matin avec une douleur > 0/10 (gêne 1-3 comprise ; carte par zones ou ancienne note seule) ;
  - blessure déclarée (`medical_entries`, par l'athlète, le coach ou le staff) datée de la semaine, sinon créée dans
    la semaine ; une blessure notée 0/10 ne compte pas.
  Les séances n'ont pas de champ douleur, seulement un commentaire libre : pas lu (trop d'ambiguïtés, « pas mal »).
- **Rappel** : au-dessus des questions, chaque douleur de la semaine (jour, source, zones et notes, commentaire de
  l'athlète). Le commentaire « blessé / malade » du wellness recomposé par l'app depuis le 14/11 n'est pas répété ;
  celui écrit par l'athlète dans les anciennes saisies l'est.
- Envoi bloqué tant que les douleurs de la semaine ne sont pas chargées (sinon la question pourrait manquer).
- Le feu reste enregistré avec la review envoyée et affiché au coach à côté de la douleur.

## 2026-11-15 — Temps de chargement (coach et athlète)

- **Mesure** (`scripts/perf/mesure-chargement.mjs`, build de prod sur agon-test, comptes démo, servi en HTTP/2 par
  `scripts/perf/serveur-h2.mjs`, réseau « Fast 3G » DevTools, médiane de 3) : temps jusqu'aux données affichées.
  « Froid » = rien en cache ; « chaud » = 2ᵉ ouverture (cache HTTP + cache React Query persisté). Service worker
  bloqué pendant la mesure (ses requêtes échappent au ralenti de Chrome).

  | Écran | Froid avant → après | Chaud avant → après |
  |---|---|---|
  | Athlète : ouverture → Aujourd'hui (390 px, CPU ×4) | 9,9 s → 7,4 s | 2,2 s → 1,7 s |
  | Coach : liste athlètes (1440 px) | 7,0 s → 4,8 s | 3,1 s → 1,9 s |
  | Coach : fiche Léa, planning (1440 px) | 12,8 s → 8,0 s | 5,1 s → 2,8 s |

  JS (gzip) avant l'écran : athlète 663 → 492 kB, liste coach 335 → 279 kB, planning 738 → 511 kB.
- **Causes corrigées** (sans changement d'affichage) :
  1. Cascade de démarrage : profil → accords RGPD → layout → page → données, un aller-retour chacun. Maintenant la
     page d'arrivée est préchargée dès le démarrage (`src/lib/arrivalChunks.ts`, rôle gardé sur l'appareil, sinon
     dès l'arrivée du profil), les accords sont lus avec le profil, le roster coach part avec le profil quand le rôle
     est connu, et ses deux dernières lectures sont parallèles.
  2. Profil et roster lus deux fois à chaque ouverture (`getSession` + évènement `INITIAL_SESSION`) : l'évènement est ignoré.
  3. Recharts (~100 kB gzip) tiré au démarrage athlète par des fenêtres rarement ouvertes (bilan de bloc, tiroir
     profil…) et au planning coach par la frise / la synthèse : chargés à l'ouverture (`lazy`). Le wellness est
     préchargé 4 s après l'arrivée.
  4. Texte des Nouveautés (~57 kB gzip) dans le démarrage coach pour un simple compteur : chargé à part (`useReleaseNotes`).
  5. État athlète (`useAthletePersistedState`) : cycle ouvert et drapeau de migration lus en même temps que le reste
     (deux allers-retours en série de moins avant le planning).
  Aussi : service worker enregistré 8 s après le démarrage (son précache de ~6 Mo ne concurrence plus le premier
  écran à la première visite ou après une mise en ligne ; non mesurable par le banc ci-dessus).
- **Restes** : ~80 requêtes Supabase avant l'écran Aujourd'hui (une par clé `app_data`, plus les préflights CORS
  qu'un vrai téléphone paie et que le banc ne ralentit pas) ; quelques lectures en double entre hooks
  (`asp:prog`, `asp:freesess`, compétitions, événements de vie). Pistes : regrouper les clés `app_data` en une
  lecture, ou servir l'API Supabase sous le domaine de l'app (plus de préflights).

## 2026-11-16 — Douleur de séance : question en fin de séance, enregistrée comme blessure déclarée

- **Mot d'Hugo** (15/11, réponse à « faudrait-il une vraie question douleur en fin de séance ? ») : « oui ajoute la
  question douleur en fin de séance ». Puis, à « où est-ce enregistré ? » : « Comme blessure déclarée » (badge
  « blessure active » allumé, blessure en cours jusqu'à clôture).
- **Question** : « Une douleur pendant la séance ? » Non / Oui ; si Oui, carte douleur du wellness (mêmes zones,
  `PainZoneMap`), note 0-10 par zone, commentaire facultatif. Non par défaut, jamais bloquante : sans réponse, rien
  n'est écrit. Composant `SessionPainQuestion`, logique `src/lib/sessionPain.ts`.
- **Où** : feuille RPE de la muscu (`RpeSheetForLog`), phase RPE de l'énergie (accueil et Programme), formulaire de fin
  HYROX / spécifique (`SessionEndForm`), RPE énergie de la page « Séance » (`LogSeancePage`), feuille dédiée après une
  séance classique validée depuis le Programme (`SessionPainSheet`). Pas sur l'ancienne saisie muscu de
  `LogSeancePage` (séance retrouvée par nom et date, pas par id) ni sur les activités libres (`app_data`).
- **Stockage** : chaque « oui » est une blessure déclarée (`medical_entries`) : par zone, la blessure en cours de la même
  zone est suivie (sa note de douleur est mise à jour), sinon une blessure « Douleur en séance » est créée (en cours,
  datée du jour de la séance, zone = libellé de la carte, contexte entraînement, déclarée par l'athlète). Le modèle des
  blessures n'avait pas de suivi : nouvelle table `injury_followups` (blessure, jour, note 1-10, commentaire, séance
  d'origine en lien nullable `ON DELETE SET NULL`), un suivi par blessure et par séance (rejouable sans doublon).
  Même zone : égalité sans casse, ou un mot de plus d'un côté (« Genou gauche » suit « Genou »).
  Écriture par la RPC atomique `report_session_pain` (verrou par athlète, `_session_pain_clean`), gardée hors ligne
  (`session.pain`). Lecture : athlète, coachs (`is_coach_of`), staff « medical » ; aucune policy d'écriture. Aucune
  colonne sur les séances (pas de second stockage de la même douleur). Export RGPD : `injury_followups`. Migration
  `20261116120000_session_pain_injury.sql`, test `supabase/tests/session_pain_injury.sql` ; la première version
  (colonnes `pain_levels` / `pain_note` sur les séances, `20261116110000`) n'est jamais allée en prod et a été retirée
  d'agon-test.
- **Weekly review** : les suivis de la semaine comptent dans `weekPainReports` (source « seance », une ligne par séance,
  « séance : <nom> », zones, commentaire) ; une blessure née d'une séance n'est pas répétée en ligne « blessure ».
- **Coach** : la blessure apparaît dans le profil santé et les badges « blessure active » ; sur la séance, pastille
  « Douleur » (Retours semaine et mois, panneau du jour, tiroir « Prévu et réalisé »), lue dans les suivis.

## 2026-11-16 — Fenêtre « À faire » athlète et weekly review au choix

**Contexte** : idée d'Hugo (14/11) : quand un athlète a des choses à faire, une fenêtre s'ouvre à l'ouverture de l'app, et si possible une notification.

**Décisions d'Hugo (15/11)** :
- Contenu : wellness du jour, séance pas terminée, retour du coach sans réaction, fiche jamais ouverte, compétition passée sans bilan, weekly review. Pas le test du jour.
- Une fois par jour (première ouverture du jour, s'il reste quelque chose) ; le wellness est une ligne de la liste, il ne s'ouvre pas tout seul.
- Notifications : plus tard, avec l'app native (Capacitor, 2027). Sur iPhone, le web ne notifie que si l'app est installée sur l'écran d'accueil.
- Weekly review **désactivée par défaut**, activée par le coach athlète par athlète (« ça dépend du profil »). Désactivée : plus de bandeau, plus de ligne, page vide côté athlète ; l'athlète sort de la page coach Weekly reviews. L'historique reste visible dans l'onglet Review de l'athlète.

**Choix techniques** :
- Logique pure dans `src/lib/athleteTodo.ts`, fenêtre `AthleteTodoSheet` montée dans `AthleteLayout`, attend qu'aucune autre fenêtre ne soit ouverte. « Déjà vue aujourd'hui » : localStorage par compte (`agon:todo-shown:<uid>`), donc par appareil.
- Activation de la weekly review rangée dans `profiles.home_hidden_sections` sous la forme `+weekly_review` (sections « à activer », `HOME_OPT_IN_SECTIONS`) : pas de colonne ni de migration, prod gelée ce jour-là. À migrer vers une vraie colonne si d'autres options s'ajoutent.

## 2026-11-15 — Étape de résolution d'une blessure

Demande d'Hugo : changer le statut d'une blessure active et suivre son degré de résolution. Cinq étapes : Blessé → Réhabilitation → Réhab presque finie → Réathlétisation → Guéri (`medical_entries.recovery_stage`).
- Qui la change : l'athlète, ses coachs et le staff autorisé sur « medical » (mêmes droits que la blessure, RLS inchangée).
- Où : frise de 5 étapes sur la carte blessure du profil (coach, athlète, staff) et dans Retours (ordinateur et téléphone).
- Historique daté de chaque étape (`injury_stage_history`), écrit par déclencheur seulement.
- `status` reste la source des badges « blessure active », de `report_session_pain` et de l'IA : un déclencheur le tient d'accord (Guéri ⇔ `gueri`, sinon `en_cours`). Un client qui n'écrit que `status` reste juste.
- L'assistant IA lit l'étape (liste blanche `@shared/domain/injuries`, champ `etape`).
- Migration additive `20261116160000_injury_recovery_stage`, appliquée en prod le 15/11 ; coach-api redéployée.

## 2026-11-15 — Inscription fermée : coachs sur invitation

Demande d'Hugo : empêcher n'importe qui de s'inscrire sur Agon. Choix d'Hugo :
- coach sur invitation seulement : lien lié à l'e-mail du coach, valable 7 jours, à usage unique, révocable (`coach_invitations`) ;
- invitation créée par l'admin ou par un coach certifié (page Coachs) ;
- athlètes et staff verrouillés côté serveur aussi : profil créé par RPC (`register_athlete` avec un code coach valide, rattachement dans la même transaction ; `register_staff` avec une invitation staff valide).
Deux temps (règle « durcissement côté serveur ») : migration `20261116170000_signup_invitations` additive (table, RPC `register_*`), puis, une fois en prod le client qui les appelle, une migration séparée fait refuser par `guard_profile_privileged_fields` toute création de profil hors de ces RPC (drapeau `agon.signup`). Les coachs existants gardent leur accès. Les comptes créés par le serveur (athlètes en attente, `service_role`) ne sont pas concernés.

## 2026-11-16 — La compétition est une séance à remplir le jour J

Demande d'Hugo (15/11) : « lorsqu'un athlète a une compétition, il faut la mettre comme un entraînement à remplir », liable à une sortie Garmin (« Iron Rock » = HYROX, dictée vocale), en faisant attention à l'échauffement, autre activité, avant la course, souvent la plus longue.

**Décisions d'Hugo (15/11)** :
- La compétition **elle-même** devient la séance du jour J (pas de séance copiée dans le planning, rien à synchroniser) : compétitions et matchs maintenus ; stage, off, autre gardent le simple bilan écrit.
- Échauffement : activité à part. La course proposée d'office est la plus longue du jour, ou celle dont la durée est la plus proche du chrono HYROX saisi ; l'athlète ou le coach peut choisir l'autre. L'échauffement reste une activité du jour, comptée à part dans la charge.
- Saisie : résultat libre et lien (pas de chrono ni de classement structurés), plus RPE, ressenti / bilan (`athlete_comment`, existant) et douleur de fin de séance.

**Choix techniques** :
- Migration en deux temps, parce que le client de `main` (622 commits de retard) n'affiche pas une activité rattachée à un type de séance qu'il ne connaît pas :
  - A, `20261116190000_competition_session` (additive, appliquée tout de suite) : `competitions.result_text / result_url / rpe_score` ; type `competition` dans `activity_plan_links` et `link_activity_to_plan` (rattachement choisi par l'athlète ou le coach) ; trigger sur `competitions` (date, type, annulation, suppression) ; `injury_followups.competition_id` et `report_session_pain(..., p_competition)` (dernier argument, facultatif : les appels existants ne changent pas).
  - B, `supabase/pending/20261116190500_competition_auto_link` (après mise en prod du front) : proposition automatique en base (famille `any`, durée de référence = chrono HYROX sinon plus longue activité acceptée du jour), trigger du chrono HYROX, premier calcul. D'ici là la même règle est calculée côté client dans « Ma séance ».
- Un seul mécanisme de lien : le rapprochement planning. L'analyse HYROX garde son propre lien (`hyrox_results.watch_activity_id` + recalage) mais prend d'office l'activité liée à la compétition.
- Charge : la course liée à une compétition compte comme une activité (FC), pas comme une séance prévue ; l'échauffement aussi.
- Prévu / réalisé : un lien vers une séance absente de la lecture (compétition annulée…) laisse l'activité libre, visible, au lieu de la faire disparaître.

## 2026-11-15 — L'assistant Claude du coach lit douleur, maladie et bilan hebdo (accord IA du 15/11)

- **Demande d'Hugo** : une analyse de la semaine complète par Claude, douleurs et ressenti compris. Le 13/11, ces données
  étaient promises « jamais transmises à une IA » (accord IA inchangé ce jour-là).
- **Choix d'Hugo** : élargir l'accord IA unique (pas de case séparée). `LEGAL_VERSION` et `AI_CONSENT_SINCE` passent au
  2026-11-15 : la question IA est reposée à tous les athlètes majeurs. Accord socle inchangé (`CORE_CONSENT_SINCE`).
- **Ce qui part** (bloc `details_sante` de `GET /summary`, `_shared/coachApiHealthDetails.ts`) : douleur 0-10, zones de
  douleur et de courbatures (identifiants de la carte), malade, envie ; douleur de suivi d'une blessure (`injury_followups`,
  zone de la blessure, après séance ou non) ; bilans hebdo envoyés : 5 notes, statut des engagements, cause du blocage,
  douleur (zone 40 car., type, niveau), feu à l'envoi, retour du coach oui/non et réaction de l'athlète.
- **Choix d'Hugo** : chiffres et choix seulement. Restent exclus : note de blessure du matin, note de suivi, phrases du bilan
  (engagements, « ce qui a marché / bloqué / à changer », mot au coach), commentaire de retour du coach.
- **Paliers, pas de coupure** : un accord ≥ `AI_ASSISTANT_SINCE` (30/10) reste valable pour ce qu'il nommait. Le serveur
  sert l'ancien résumé, octet pour octet (golden), et ajoute `details_sante` seulement si `doc_version ≥
  AI_HEALTH_DETAILS_SINCE`. Aucun athlète ne disparaît de l'API en attendant sa réponse ; le serveur peut être déployé
  avant le client (personne n'atteint la nouvelle version tant que `main` ne porte pas le nouveau texte).
- **API Claude d'Agon** (`athlete-insights`, `ai-program`) : rien de nouveau, ces données ne lui sont toujours pas envoyées.
- Politique (§ finalités, § assistant, liste « jamais transmis »), texte de l'accord, écran de mise à jour,
  `docs/stores/DONNEES_COLLECTEES.md` et `docs/API_COACH.md` mis à jour.

## 2026-11-16 — « Modifier tours » : tableau modifiable, tours à la main, zoom

- **Demande d'Hugo** : en mode « Modifier tours » d'une séance de montre, ajouter des tours, zoomer sur le graphique et
  modifier toutes les cases du tableau, sauf la FC (données de la montre).
- **Choix d'Hugo** : durée tapée = la limite du tour se déplace sur la courbe (le voisin suit) ; allure tapée = la distance
  se recalcule ; supprimer = le temps rejoint le tour précédent ; ajouter = couper la courbe ou un tour tapé à la main hors
  courbe (sans FC) ; types Échauffement · Effort · Récupération · Retour au calme ; cadence, D+ / D−, allure max et
  puissance modifiables aussi ; athlète et coach (référent ou co-coach).
- **La montre fait foi hors de l'écran de la séance, définitivement** : volume de la semaine, charge et IA ne lisent jamais
  les valeurs corrigées (réponse d'Hugo : « non, jamais »). Seuls le tableau, la ligne Total et les chiffres clés de la
  séance les suivent.
- **Flux brut jamais touché** : `activity_streams` (série, `watch_laps`) reste tel quel ; les corrections vivent dans
  `activity_laps` (`lap_type`, `manual_duration_s`, `overrides`), « Revenir aux tours de la montre » les efface.
- **Trace** : quand le coach modifie les tours, l'athlète voit une mention discrète « Tours modifiés par ton coach », sans
  notification (`activity_streams.laps_edited_by`).
- HYROX garde son écran « Ajuster les tours » tel quel (pas de tableau entièrement modifiable).

## 2026-11-17 — IA sans date de naissance : coupure annulée

- **Choix d'Hugo** : la phase 2 de la revue juridique C2 (IA sans effet tant que la date de naissance manque, prévue le
  22/11) est annulée. La migration `supabase/pending/20261114120000_ai_requires_birth_date.sql` n'est pas appliquée.
- Le préavis athlète « d'ici le 21 novembre » est retiré ; Nouveauté coach `2026-11-17-fix-ia-date-naissance-pas-coupee`.
- Reste en place : date de naissance demandée une fois à chaque compte (BirthDateGate), accord IA refusé avant 18 ans
  (`ai_consent_adults_only`), mention côté coach. Risque connu : un compte sans date garde l'IA (conditions Gemini et
  Claude réservées aux 18 ans et plus).

## 2026-11-28 — Suivi de la femme (cycle, bilan d'entrée, alertes)

- **Activation** : par le coach, athlète par athlète (Profil → Général → « Suivi de la femme »), désactivé par défaut.
  L'accord socle couvre ces données (« elle accepte d'office et je l'active si je veux ») : texte élargi,
  `CORE_CONSENT_SINCE` et `LEGAL_VERSION` passent au 2026-11-28, tout le monde revalide une fois.
- **Wellness du matin** : règles (non / traces / léger / moyen / abondant) + « Symptômes du cycle » 1-5 (5 = aucun) +
  symptômes cochés facultatifs (dont fuite urinaire). Stockés à part (`cycle_days`, RPC `cycle_set_day`), jamais dans
  `wellness_entries` ni `app_data`.
- **Feu** : couleur et score /100 inchangés. Un « point d'attention » s'affiche dessous quand la gêne du cycle est
  inhabituelle pour elle (z ≤ −1,5 sur ses 28 derniers jours, au moins 7 saisies ; sinon ≤ 2/5), ou des règles plus
  abondantes que d'habitude. Jamais de phase du cycle ni de programme par phase (McNulty 2020, Elliott-Sale 2021).
- **Bilan d'entrée** (minimum utile, hors champ HDS) : contraception hormonale oui / non (pas le type), régularité,
  dernières règles, cycle habituel, 3 signes à montrer à un médecin, fuites urinaires, pesanteur. À revoir tous les 3 mois.
  Retirés à la demande d'Hugo : grossesse, post-partum, type de contraception, grossesses passées, mode d'accouchement.
- **Alertes coach « à orienter »** avec « C'est fait » : pas de règles depuis ≥ 90 j (cycle naturel), cycles < 24 ou
  > 38 j deux fois de suite, règles > 8 j (FIGO 2018), énergie et envie sous l'habitude 3 semaines, fuite notée, signes
  du bilan.
- **Abandonnés** : questionnaire RED-S / LEAF-Q (licence et clé de cotation introuvables : « Tant pis, on fait pas de
  redess »), grossesse et post-partum (« Plus tard »), accès staff (« Non pour l'instant »). Jamais d'IA.
- Détail : `docs/SUIVI_FEMME.md`.

## 2026-11-29 — Un seul verdict de forme : le feu du matin, partout

- **Choix (Hugo, 29/11, audit UI T1)** : le feu (vert / orange / rouge + phrase, `_shared/domain/wellnessLight.ts`) est le
  seul verdict de forme, identique chez l'athlète et chez le coach. La note /100 et son palier (`getReco` : « Modéré »…)
  passent en détail neutre ; plus de couleur ni de conseil de verdict à côté du feu (carte d'Aujourd'hui, accueil coach
  ordinateur et téléphone, Retours › Retours et Wellness). « Score de santé » retiré du tiroir profil athlète.
- **Accueil coach** (remplace la limite du 13/11 « une lecture par athlète ») : feu **enregistré** dans
  `wellness_lights` (athlète, jour, couleur, phrase, version ; migration `20261129143000_feu_du_jour.sql`, RPC
  `wellness_light_save`, lecture `is_coach_of`). Le feu reste calculé dans l'app ; il est enregistré là où il est calculé
  (Aujourd'hui, Retours) et l'accueil lit tous les feux du jour en une requête. Recalculer la charge de 15 athlètes à
  chaque ouverture de l'accueil (~10 requêtes chacun, séries de course comprises) était exclu (prod gratuite).
- Feu vert = pas d'alerte wellness, même si une note s'écarte de l'habitude. Sans feu enregistré ce matin (athlète pas
  passé par l'app) : l'alerte d'écart à l'habitude reste, avec ses mots « Alerte / À surveiller ».

## 2026-11-29 — Le feu du matin sans la charge

- **Choix (Hugo, 29/11)** : « Ne te fie pas du tout à la monotonie, la charge, la contrainte, etc., pour donner un feu. »
  Ce sont des indicateurs du coach (suivi de charge), pas un état de l'athlète. Constat : tous les feux restaient orange,
  même à 92 de wellness, parce qu'un seul signal de charge suffisait (réalisé > prévu + 10 %, km > +7 %, sortie non
  prévue au-dessus du plafond, monotonie > 2).
- `wellnessLight` ne lit plus la charge (version `feux-2026-11-29`) : signaux d'orange et rouge « charge en hausse + VFC
  sous la zone » retirés ; le feu ne repose que sur les ressentis du matin et la montre. `getWellnessLight` ne lit plus
  `getLoadWeeks` (une requête de moins). Les feux déjà enregistrés se réécrivent au prochain calcul.

## 2026-12-01 — Accueil athlète recomposé, onglet Progrès, profil unique (chantiers 3 et 4 de l'audit)

- **Accueil épuré (Hugo)** : séance du jour, forme, semaine avec événements, messages du coach, puis nutrition et citation
  en une ligne. La fenêtre « À faire » (décision du 16/11) est supprimée. Les conseils wellness de la tendance et la
  tendance elle-même quittent l'accueil.
- **Progrès (Hugo)** : onglets en haut, Tendances | Tests | HYROX (`/athlete/progres?onglet=…`). `/athlete/test` et
  `/athlete/hyrox` redirigent en gardant `valeur` et `race`. HYROX garde ses trois vues (15/11).
- **Tiroir du menu supprimé.** Profil = identité, blessures, coachs et staff, montres, réglages. Retirés sans
  remplacement : « Mes fiches » (déjà dans Programme), le zoom « Objectifs ». Le retour d'autorisation COROS / Garmin
  arrive sur Profil et est renvoyé vers « Montres et données », qui affiche le résultat.
- **Un seul endroit** : poids dans Nutrition avec une stratégie, sinon dans Progrès (même fiche « Mon poids ») ; VMA et
  FC max dans Progrès › Mes références.
- **Onglet Nutrition (Hugo)** : stratégie posée par le coach ou repas déjà saisis (`showNutritionTab`).
- **Lectures (Hugo)** : allègement côté app seulement, sans migration. La RPC groupée reste une tâche de la roadmap.
- Aperçu du coach : mêmes onglets, sans actions personnelles et sans appel à l'IA.

## 2026-12-09 — Un seul sélecteur de RPE et une seule règle de couleur (audit ERGON, A9-A10)

- Muscu, énergie, HYROX et l'ancienne page de saisie utilisent le même sélecteur (`RpePicker`) : 10 cases teintées, un mot sous la note.
- Jeu de mots unique : **échelle de Foster** (choix de Hugo). Les mots de la muscu (« Modéré », « Rythme »…) disparaissent. La note enregistrée et l'endroit où elle est enregistrée ne changent pas.
- Couleurs déclarées une fois dans `src/lib/rpeScale.ts`, sur le vert, l'orange et le rouge des feux : RPE 1-4 vert, 5-7 orange, 8-10 rouge (choix de Hugo) ; Forme 1-5 en sens inverse (1-2 rouge, 3 orange, 4-5 vert). Les trois règles qui cohabitaient côté coach sont remplacées.
- HYROX : corrigé le 10/12, sans note choisie on n'enregistre plus de RPE (avant : 5 inventé), et « Séance respectée » n'est écrit que si l'athlète a répondu.

## 2026-12-10 — Tours : ajuster la séance prévue au Planning, rattacher un tour fait à un tour prévu

Décisions d'Hugo (questions du 10/12), sans migration :
- **Où corriger tour fait ↔ tour prévu** : la case « Prévu » du tableau des tours devient un menu (tableau HYROX, tableau énergie qui gagne une colonne « Prévu » quand une séance prévue est liée, et au téléphone dans le tour ouvert). Hors mode « Modifier les tours ». Stockage existant : `activity_laps.planned_block_ref`, écrit par `save_activity_laps` (liste entière + version).
- **Qui** : coach et athlète, mêmes droits que pour modifier les tours (16/11).
- **Suite** : choisir un tour prévu recale les tours suivants dans l'ordre (`assignPlannedBlock`, `_shared/domain/hyroxLaps.ts`). Les repos entrent dans la suite si le tour choisi est un repos, ou si le compte tombe plus juste avec eux. Au-delà du dernier tour prévu : aucun tour prévu. « Aucun » ne touche que ce tour. Nom, exercice, distance / reps / charge prévues sont repris du tour prévu ; le commentaire reste.
- **Édition des tours prévus** : sur place depuis l'aperçu du Planning, bouton « Ajuster les tours » (`EnergyQuickEditModal`) : cartes énergie (répétitions, effort, récup entre, ajouter, dupliquer, déplacer) ; blocs HYROX classiques : prescription et récup tapées, dupliquer, monter / descendre, supprimer. Même portée et même enregistrement que « Modifier la séance » (`useApplyEnergyEdit`) ; le reste de la séance repart tel quel (`payloadFromSession`).
- Non fait (éditeur complet) : récup « entre » dans `IntervalBuilder`, Dupliquer dans `ClassiqueBuilder`.

## 2026-12-13 — Séances enchaînées (échauffement, enchaînement le même jour)

Décisions d'Hugo (canvas « séances enchaînées », 13/12) :
- **Modèle** : un lien entre séances existantes du même jour, table `session_chains` (athlète, jour, `items` jsonb de 2 à 3 éléments). Chaque séance garde sa ligne et son suivi ; rien n'est fusionné.
- **Clés stables** : muscu = `workout:<id de la séance du programme>` (le déplacement par le coach change l'id du `workout_logs`, et une séance récurrente peut n'avoir aucune ligne) ; énergie = `energy:<id de l'assignation>`. Une séance absente du jour est ignorée ; moins de 2 séances présentes = l'enchaînement ne s'affiche pas (`activeChainsForDay`).
- **Jusqu'à 3 séances**, échauffement possible sur la 1re seulement, récup facultative (0 à 120 min) avant les suivantes.
- **Seul le coach** crée, modifie ou délie (`set_session_chain`, `delete_session_chain`). Coach et athlète peuvent suivre un déplacement (`move_session_chain`) ou défaire le lien d'une séance (`detach_from_session_chain`).
- **Déplacement** : celui qui déplace une séance liée choisit si les autres suivent ; sinon le lien saute pour cette séance.
- **Compteurs** : un enchaînement = une séance (prévue), faite quand toutes ses séances le sont (`countWithChains`, `countDoneWithChains`).
- **Athlète** : carte unique « Enchaînement » sur Aujourd'hui (variante B), étiquette « 1/2 » dans Programme.
- **Montre** : un entraînement par séance, « 1/2 », « 2/2 » devant le nom (`garminTraining/sync.ts`). Une lecture qui échoue n'empêche pas l'envoi.
- Non fait : vues coach au téléphone, API coach, charge de la semaine (reste calculée par séance).

## 2026-12-14 — Programmer la course en zones d'allure (% VMA, % VC, « SV2 »)

Décisions d'Hugo (questions du 14/12), sans migration :
- **Zones** : on garde les 7 allures validées le 29/11 (`_shared/domain/namedPaces.ts`), pas de « supramax » : au-delà de la VMA, le coach programme en % VMA.
- **Nouvelle cible** `{ kind: "pace_zone", zone: "sv2" }` (EF, zone 2, SV1, tempo, SV2, VO2max, VMA), résolue avec les allures de l'athlète (fixées par le coach comprises). Dans les cartes de l'éditeur : types « % VMA/VC » et « Zone allure », allure de l'athlète affichée sous la cible.
- **Over-under** : en % VC (95 puis 105 %), pas de nuance sur les zones.
- **Athlète** : allure en grand, zone dessous ; sans VMA ni VC, le nom seul. Section « Mes allures de course » en lecture seule dans « Mes seuils et mes zones ».
- **VC des séances** : la VC retenue (test ou profil, la plus récente) et son seuil 1 (`getAthleteRetainedCriticalSpeed`, sans lire les séries des courses), glissés dans les références par `useAthletePaceRefs` (clé interne `S1_REF_KEY`).
- Calculs : durée, couleur, km prévus, charge YOXX et montre Garmin lisent la zone comme l'allure de l'athlète ; sans référence, intensité usuelle de la zone (`NAMED_PACE_VMA_PCT`).
- Non fait : API coach (`coachApiEnergy`, n'accepte pas encore `pace_zone`), import YOXX en texte. L'envoi Garmin d'une cible « zone » demande de redéployer `provider-garmin-push-workout` après la mise en prod.

## 2026-12-14 — Tests de course qui remplissent le profil VC / VMA

Décisions d'Hugo (questions du 14/12), migration `20261214120000_profil_vc_tests.sql` :
- **Tests séparés** : « Course 3 min » (nouveau, global), « Course 6 min », « Course 12 min » et « Demi-Cooper » (6 min) existants, marqués par `test_definitions.cs_effort_s` (durée en s). Le coach ajoute d'autres durées dans sa banque : case « Effort de vitesse critique » + durée ; la variable lue est `distance_m` ou `distance` en mètres.
- **Saisie athlète** : distance ou allure moyenne au choix, Agon enregistre la distance (`distanceFromPace`). FC moyenne facultative.
- **Pas de fenêtre de temps** : par défaut, le plus récent de chaque durée ; le coach coche ou décoche n'importe quel effort (`athlete_test_results.cs_included`, RPC `set_cs_effort_included`, carte « Profil VC » du profil sportif). L'athlète ne choisit pas.
- **Profil mis à jour seul** dès 2 durées différentes : trigger sur `athlete_test_values` → `recompute_cs_profile` écrit les références « VC » (km/h), « Facteur d'endurance » et « Vitesse seuil 1 » (VC × 0,82 / 0,84 / 0,85 selon E, grille HYROX), datées du plus récent effort retenu, note « profil VC ». Une référence plus récente saisie à la main n'est pas écrasée.
- **6 min → VMA** (distance ÷ 100, extrapolation de la variable).
- Même calcul en TS (`_shared/domain/csProfile.ts`, affichage) et en SQL (écriture) ; tests `csProfile.test.ts` et `supabase/tests/profil_vc_tests.sql`.
- La VC retenue des séances prend la « Vitesse seuil 1 » du même jour que la VC du profil (`retainedCandidates`).
- Aperçu de séance : une cible « Allure SV2 » ou « % VC » affiche l'allure chiffrée de l'athlète (`paceOfRelativeTarget`).
- Non fait : un résultat ressaisi (date ou valeur) recrée sa ligne et perd le choix du coach pour cet effort ; graphique de l'aperçu toujours sur l'échelle générique d'intensité (EF peut sortir en Z3).

## 2026-12-21 — Notifications athlète (Web Push)

Décisions d'Hugo (questions du 21/12), migration `20261221100000_athlete_notifications.sql`, détail `docs/NOTIFICATIONS_ATHLETE.md` :
- **Canal** : Web Push seul (pas d'e-mail ni de SMS). iPhone : app ajoutée à l'écran d'accueil.
- **Déclencheurs** : wellness pas rempli, retour du coach, programme modifié, séance d'hier non saisie, montre déconnectée, test / compétition le lendemain.
- **Horaires (Paris)** : 8 h message groupé (wellness + séance d'hier) ; 11 h 2ᵉ rappel wellness ; 19 h message groupé (programme modifié + J-1) ; retour du coach aussitôt, au plus 1 par heure, rien entre 21 h et 7 h ; montre déconnectée une fois.
- **Plafond** : 3 par jour, 0 s'il n'y a rien à dire.
- **Destinataires** : `athlete` et `coach_athlete`. Chaque type se coupe dans le Profil.
- **Vue coach** : cloche barrée dans la liste des athlètes + ligne sur la fiche (nombre d'appareils, rien d'autre).
- **Confidentialité** : messages sans donnée de santé, chiffrés de bout en bout jusqu'au service de push du navigateur (Apple, Google, Mozilla) ; politique mise à jour (`LEGAL_VERSION` 2026-12-21) sans re-solliciter l'accord socle ; export RGPD sans adresse d'envoi ni clés.
- Non fait : notifications natives (APNs / FCM) pour l'app Capacitor de 2027.

## 2026-12-21 — % VC sans vitesse critique : estimée depuis la VMA
- **Règle** : VC ≈ 0,85 × VMA (littérature : 80–90 %), constante `VC_FROM_VMA_FACTOR` (`_shared/domain/vcEstimate.ts`), déjà celle du km prévisionnel par défaut.
- **Marquage** : l'estimation est toujours signalée (« ≈ », « VC estimée depuis la VMA ») dans l'éditeur, l'aperçu, la séance de l'athlète, la montre Garmin et l'API coach (`estimee: true`). Sans VC ni VMA : « — ».
- **Isolée des allures nommées** : une VC estimée n'ancre pas SV1/SV2 (elles gardent leur repli en % VMA).

## 2026-12-22 — Test VC : temps ou distance, semaine endurance, profil locomoteur

- **Programmer un test VC** : trois efforts et trois dates proposés (mardi, jeudi, samedi de la semaine qui vient, ou à partir du jour cliqué dans le Planning), tout se change avant de valider. Au temps (3 / 6 / 12 min) ou à la distance (1 000 / 2 000 / 3 000 m). « Semaine de tests endurance » = sprint 100 m + les trois efforts, et tout test d'endurance de la banque peut s'ajouter. Logique : `src/lib/vcTestPlan.ts`.
- **Effort à distance fixe** : `test_definitions.cs_distance_m` (exclusif de `cs_effort_s`), résultat = temps (`time_s`). « Le plus récent » se compte par test, pas par durée. « Course 1200 m » (HYROX) n'est pas marquée : cela changerait la VC d'athlètes déjà testés.
- **Durées trop proches** : pas de VC si la plus longue fait moins de 1,3 fois la plus courte (SQL et TypeScript).
- **Profil locomoteur** (`_shared/domain/csLocomotor.ts`) : seuils et orientations relevés dans le calculateur de Rémi Rivet (E 0,85 ; Vmax 27 km/h, 28 en sport intermittent). La Vmax depuis un 100 m est une droite calée sur deux points de ce calculateur (12 s et 15 s) : une estimation, que le coach valide.
- **FC** : les zones restent en % de la FC max. La FC moyenne des efforts donne seulement un repère de FC au seuil. Aucune étude trouvée ne compare directement FC moyenne et FC max sur des efforts de 3, 6 et 12 min.
- **Limite connue** : la case « sport intermittent » est gardée dans le navigateur du coach, pas en base.

## 2026-12-22 — Montre et IA : les valeurs recopiées ne sortent plus

Les vues `ai_provider_*` protégeaient les données brutes, pas leurs copies. Règle d'Hugo : les données Garmin et COROS ne partent jamais vers l'IA, même déduites. Code : `_shared/watchOrigin.ts`, migration `20261222180000_wellness_sleep_source.sql`.
- **Feu du bilan hebdo** : retiré de l'API coach (calculé avec la VFC et la FC de repos). Il reste visible dans Agon.
- **Sommeil du wellness** : l'origine est enregistrée (`sleep_source` : `watch`, `manual`, vide = inconnue). L'API n'envoie que les nuits déclarées. Origine inconnue : envoyée seulement si l'athlète n'a jamais relié de montre (accord de synchro ou connexion). « Corriger » sans changer les heures reste une nuit de montre.
- **Synthèse IA de l'athlète** (`athlete-insights`) : le téléphone n'envoie que des moyennes, impossibles à trier. Avec une montre, aucun chiffre de sommeil ne part, même déclaré.
- **Vitesse critique** : si elle s'appuie sur un effort détecté dans une sortie, l'API ne la lit pas et l'estime depuis la VMA. Un fichier importé à la main est traité comme une montre.
- **Textes** : politique de confidentialité et accord IA alignés. On envoie moins : `LEGAL_VERSION` inchangée, personne n'est re-sollicité.

## 2026-12-22 — Un seul état par séance, une seule règle d'assiduité (P45, étape 1)

Règles d'Hugo, appliquées par `_shared/domain/sessionState.ts` (seul endroit), lues dans le front par `src/api/assiduity.ts`. Migration `20261222220000_assiduite_etat_unique.sql`, tests `supabase/tests/session_state.sql`.

- **Assiduité = faites ÷ dues**, muscu + endurance. « — » si rien n'est dû. Une séance du jour devient due le lendemain, ou dès qu'elle est faite.
- **États** : à faire, faite (validée ou RPE), faite en partie (< 80 %, comptée faite), à confirmer (due, non faite), manquée, annulée par l'athlète, retirée par le coach (non due), déplacée (étiquette, comptée une fois). Ajoutée par l'athlète : « en plus ». Avant le « Début du coaching » : rien.
- **Excuses d'une annulation** : douleur dès **4/10** (choix d'Hugo), maladie, blessure, événement « indisponible ». L'athlète donne la raison en un tap (Maladie, Douleur, Blessure, Imprévu, Autre ; pas de texte libre).
- **Montre** : elle ne change jamais un compte. Elle ne fait que passer une endurance « manquée » en « à confirmer ». L'API et l'IA n'en lisent rien, et disent « sans réponse » pour les deux états.
- **Muscu non validée** : ≥ 80 % des séries cochées = faite ; une saisie = à confirmer ; rien = manquée. Une ancienne clôture de nuit sous 80 % n'est pas une validation : à confirmer.
- **Passé** : un passage en repos ancien, sans auteur connu, compte comme retiré ; avec une jumelle à 6 jours ou moins, comme déplacé.
- **RPE** sur une séance passée non validée : la base la valide (`validation_source = 'rpe'`) ; retirer le RPE l'annule.
- **Journal** `session_events` (qui, quand, pourquoi), écrit par des déclencheurs ; lu par l'athlète, ses coachs et le staff autorisé ; dans l'export RGPD ; effacé avec le compte.
- **Compteurs de la semaine sur l'accueil et le Programme de l'athlète** : ils restent « faites sur prévues » (avancement), pas une assiduité.

- **Copie de sécurité** (`session_status_backup`, migration `20261222230000`, demandée par Hugo) : statut, date de fin, ancienne date et heure de mise à jour de chaque séance, rien d'autre. Aucun accès depuis l'app, effacée avec le compte, pas dans l'export (ces valeurs y sont déjà). Retour arrière écrit dans la migration. Créée après la reprise du passé : les valeurs réécrites par elle (séances validées par leur RPE, anciennes dates des jumelles) y sont vides. **À supprimer plus tard, avec l'accord d'Hugo.**
- **Limite des anciens repos** : avant ce jour, rien ne disait qui avait passé une séance en repos. Ils comptent comme retirés par le coach, donc non dus, même si c'était l'athlète.

## 2026-12-22 — Test VC : efforts libres et écran allégé (P47)

Appel Hugo + Titouan du 22/12, sans migration :
- **Efforts libres** : 3 à 6 efforts, en minutes (1 à 60) ou en mètres (400 à 10 000), mélangés si besoin. Saisie et règles : `src/lib/vcTestPlan.ts`.
- **Test créé au passage** (`ensureCsTest`, `src/api/tests.ts`) : un effort présent dans la banque commune ou celle du coach est repris, sinon un test du coach est créé (« Course 1 200 m », « Course 7 min 30 »). Le résultat retrouve son test par le nom, tous coachs confondus : si le nom est déjà pris par un test qui n'est pas ce même effort, on ajoute « (VC) ». « Course 1200 m » (HYROX) n'est toujours pas un effort de VC.
- **Efforts trop proches** : la règle des 1,3 ne change pas. L'écran prévient dès la programmation, sauf si temps et distances sont mélangés (la durée d'une distance n'est connue qu'après le test).
- **Écran** : la courbe vitesse / durée, la table des % de VC, la barre du profil locomoteur et les domaines d'intensité (question du 22/12) ne s'affichent plus. `csCurve`, `csPctTable` et `csDomains` restent dans `_shared/domain`. Les zones de vitesse et de FC partiront avec P46.

## 2026-12-23 — Saisies de fin de séance complètes, prévu figé (P45, étape 2)

Choix d'Hugo, maquette validée. Migration `20261223100000_saisies_completes.sql`, tests `supabase/tests/saisies_completes.sql`. Règles pures : `_shared/domain/sessionEntry.ts`.

- **Durée de muscu** (`workout_logs.duration_s`) : proposée depuis l'heure de départ, corrigeable. Si cet écart ne veut rien dire (séance rouverte plus tard, laissée ouverte), rien n'est proposé : l'athlète écrit la durée ou laisse vide (« — »). Jamais bloquant.
- **Endurance** : durée, distance et sport proposent le prévu, marqué « prévu, non confirmé » tant que l'athlète n'y touche pas. La marque est **enregistrée** (`planned_fields`) ; `NULL` = séance d'avant la règle, on ne sait pas. Une valeur non confirmée compte dans les totaux, avec sa marque ; le futur bilan de 4 semaines l'écartera. Les blocs ne sont plus cochés d'office ; aucun bloc coché n'est pas « rien fait ».
- **Critère** : champ `success_criterion` (muscu : par occurrence, comme les charges ; adaptation du jour : dans `coachOverride`). Champ vide : on lit la phrase « Séance validée si : » de la consigne, sans rien réécrire. Réponse `criterion_met` (oui, non, vide). Elle ne change **pas** l'assiduité.
- **« Ta semaine »** : RPC `answer_session` (faite, pas faite avec sa raison, déplacée, annuler). Chaque réponse repart du jour prévu, donc la dernière suffit, même rejouée hors ligne. Déplacée à un jour passé de la même semaine = faite ce jour-là ; à la semaine suivante = à faire. On peut envoyer le bilan sans répondre, après un rappel. Une séance validée et notée n'est jamais modifiée.
- **Raisons** : 9, la même liste partout. Seules maladie, douleur et blessure excusent (règle de l'étape 1 inchangée).
- **Prévu figé** (`prescribed`) : copié à la validation, et par un déclencheur si l'ancien client valide. Une séance faite ou passée se relit avec lui (`src/lib/prescribed.ts`) ; « programme modifié depuis » quand le programme a changé après. Séances d'avant : programme actuel, comme avant.
- **Spécifique ouverte depuis Programme** : elle passait par un ancien écran qui n'affichait pas les blocs du format classique (« 0/0 blocs ») et n'enregistrait ni durée, ni distance, ni RPE, ni détail des blocs, ni commentaire. Même écran que depuis l'accueil ; l'ancien (`EnergyActiveSession`, `StepCheckRow`, `SessionPainSheet`) est supprimé.
- **Mise en prod** : la migration **avant** le nouveau client (il lit les nouvelles colonnes) ; l'ancien client continue de marcher avec les nouvelles RPC. `coach-api` se redéploie après la migration (`non_confirme`).
- **Limite** : sans réseau, une réponse de « Ta semaine » s'y affiche tout de suite, mais les autres écrans ne changent qu'une fois l'envoi fait.

## 2026-12-23 — Séries par muscle : « fait » = séries cochées

Décisions d'Hugo (questions du 23/12), sans migration. Calcul : `src/lib/muscleVolume.ts`, lecture : `listDoneSets` (`src/api/workouts.ts`), règle « série faite » : `isDoneSet` (`_shared/domain/sessionState.ts`).
- **Fait** : les séries cochées et non sautées des séances terminées, jamais le prévu.
- **Séance terminée sans série cochée** : 0 série faite (elle reste « Faite » pour l'assiduité).
- **Exercice de la banque ajouté par l'athlète** : compté ; « fait » peut dépasser « prévu ». Un ajout au nom libre n'a pas de muscle connu, il ne compte pas.

## 2026-12-23 — Bilan des 4 semaines : calcul et API (P45, étape 3)

Choix d'Hugo (questions du 23/12), sans migration ni écran. Calcul : `_shared/domain/bilan.ts` ; prescrit série par série : `_shared/domain/workoutPlan.ts` (repris par `src/lib/prescribed.ts`) ; lecture commune : `_shared/bilanRead.ts` ; app : `src/api/bilan.ts` ; API : `_shared/coachApiBilan.ts`, route `GET /athletes/:id/bilan`.

- **Semaines** : S1 à S4 = 7 jours chacune depuis le « Début du coaching » (28 jours), pas du lundi au dimanche. Dates modifiables, 90 jours au plus.
- **Weekly review** : « envoyée ou non ». L'app la ferme le lundi soir, une review envoyée n'est donc jamais en retard. Elle compte dans la semaine de son dimanche, une fois fermée. Suivi non activé pour l'athlète : bloc absent. La date d'activation n'est pas enregistrée : activée en cours de période, les reviews d'avant comptent comme attendues.
- **Engagements** : « Tenu » et « En partie » comptent comme tenus, avec « dont N en partie ».
- **Montre** : dans l'app, la sortie rattachée donne la durée et les km d'une séance faite, avec leur origine. Elle ne change ni les faites ni les dues. L'API ne la reçoit jamais : ses km réels peuvent être plus bas.
- **Raisons d'annulation** : visibles dans l'app. Hugo veut que l'assistant les lise, ce qui demande un **nouveau texte d'accord IA** accepté par chaque athlète (chantier à part). D'ici là, l'API donne le nombre d'annulations dues, ni la raison ni le nombre d'excusées.
- **Nutrition** : dans l'app seulement, l'accord IA ne la cite pas.
- **Prévu et réel** : « prévu, non confirmé » est à part, jamais dans le réel. Chaque écart se lit sur les seules séances qui ont les deux valeurs. Charge en % : 1RM connu **avant** la séance, sinon hors comparaison.
- **RPE visé** : Agon n'a pas de champ. Il est lu dans la consigne de la séance, ou dans son bloc d'effort si elle n'en a qu'un ; jamais dans un intervalle, dont le RPE n'est pas celui de la séance.
- **« À retenir »** : 3 points forts et 2 leviers au plus, les premières règles vraies dans l'ordre. Points forts : assiduité ≥ 85 % (6 dues au moins), record battu, test meilleur que le précédent, critères ≥ 80 % (3 réponses), toutes les weekly reviews, engagements ≥ 75 % (3), wellness ≥ 80 % des jours, une note en hausse de 0,5. Leviers : douleur ≥ 4/10 pendant 3 jours, assiduité < 70 %, 3 séances sans réponse, sommeil 30 min sous l'objectif (7 nuits au moins), une note en baisse de 0,5, RIR à 1 point du visé (10 séries au moins), séries < 80 % du prévu, weekly reviews < 3 sur 4, wellness < 50 %. Seuils : `TAKEAWAY_RULES`.
- **Étape 4** : le résultat (`Bilan`, champ `version`) est du JSON simple, à figer tel quel au partage. L'API devra figer sa propre version, sans montre.
- **`/summary`** : prescrit en face du fait, critère, blocs cochés, `donnees_manquantes`. Que des ajouts. Le nom libre d'un exercice ajouté par l'athlète ne sort plus : c'est un texte à lui.

## 2026-12-23 — L'assistant Claude du coach lit la raison des annulations (accord IA du 23/12)

Suite du bilan des 4 semaines. Textes et choix validés par Hugo le 23/12, avant le code. Aucune migration.

- **Ce qui part** : la raison choisie dans la liste (temps, fatigue, douleur, blessure, maladie, matériel, motivation, imprévu, autre). `raison_annulation` sur chaque séance annulée de `/summary`, `raisons_annulation` (raison et nombre) dans `/bilan`, au total et par semaine. Pas de texte libre, rien d'une montre. L'API Claude d'Agon (`athlete-insights`, `ai-program`) ne les reçoit pas.
- **Palier** : `AI_CANCEL_REASONS_SINCE` (2026-12-23), sur le modèle de `AI_HEALTH_DETAILS_SINCE`. Un accord plus ancien reste valable et la réponse de l'API ne change pas. `aiConsentScope` (`coachApiOps.ts`) dit ce que couvre une version.
- **Qui est re-sollicité** : ceux qui ont accepté sous un ancien texte, et ceux qui n'ont jamais répondu. Un refus donné depuis le 15/11 reste un refus (`AI_REFUSAL_SINCE`) : le nouveau texte ne fait qu'élargir. Accord socle inchangé.
- **Un seul accord IA** : refuser le nouveau texte coupe tout l'assistant pour cet athlète, pas seulement les raisons. L'écran le dit.
- **Nutrition** : pas citée, donc toujours pas envoyée. L'envoyer un jour demandera un nouveau texte.
- **Politique** : § 3, 4.1 et 4.3. Le « feu » du bilan hebdo, encore cité au § 3, est retiré : il ne part plus depuis le 22/12.
- **Nombres** : `raisons_annulation` compte aussi les annulations excusées ; le total peut dépasser `annulees` (les dues seulement).
- **Mise en prod** : `coach-api` peut être déployée avant ou après le client. Tant que `main` ne porte pas le nouveau texte, personne n'atteint la nouvelle version.

## 2026-12-24 — Notifications : fenêtre d'activation et messages au coach

Choix d'Hugo (questions du 24/12). Détail technique : `docs/NOTIFICATIONS_ATHLETE.md`.

- **Fenêtre plein écran** à la place du bandeau d'Aujourd'hui, chez l'athlète et chez le coach. « Plus tard » existe, mais la fenêtre revient à chaque ouverture de l'app tant que ce n'est pas activé.
- **Guide en images** pour l'écran d'accueil : dessins, pas de captures, adaptés au téléphone et au navigateur.
- **Le coach reçoit** : athlète qui active ses notifications, douleur ou blessure, mot sur une séance et weekly review (1 message par heure au plus), séances d'hier sans réponse (un message à 8 h). Chaque type se coupe.
- **Douleur ou blessure** : le message dit « a signalé quelque chose d'important », sans nommer la douleur. La politique de confidentialité promet des messages sans donnée de santé, et ils s'affichent sur l'écran verrouillé.
- **Politique** : § 4.3 complété (version du 24/12). Aucun accord redemandé : le coach voit déjà ces informations dans l'app.
- **Pas fait** : wellness en alerte, événements du staff, nouveautés d'Agon, e-mail, compteur de non lus chez le coach.

## 2026-12-28 — L'assistant Claude du coach lit les notes de bloc (accord IA du 28/12)

Demande d'Hugo : l'assistant doit lire les chronos saisis à la main pour faire le retour de séance. Aucune migration. **Textes validés par Hugo le 28/12/2026.**

- **Pourquoi un nouveau texte** : l'accord du 24/12 disait « jamais les phrases que tu écris » et la politique « jamais vos commentaires libres ». Une note de bloc est du texte libre.
- **Ce qui part** : les notes de `block_logs` des séances d'énergie, sur `/summary` seulement (`notes_blocs`). Ni le commentaire de séance, ni le ressenti. Rien d'une montre. L'API Claude d'Agon ne les reçoit pas.
- **Palier** : `AI_BLOCK_NOTES_SINCE` (2026-12-28), sur le modèle des raisons d'annulation. Un accord plus ancien reste valable et la réponse de l'API ne change pas. Un refus depuis le 15/11 reste un refus.
- **Notes déjà saisies** : elles passent aussi après le nouvel accord. Le texte le dit.
- **Limite connue** : la note est libre. L'athlète peut y écrire une douleur, ou recopier un chiffre lu sur sa montre.


## 2026-12-29 — Zones : le 6 zones remplace le 7 zones, FC et allure ensemble (P46)

Bornes et sort des athlètes en 7 zones validés par Hugo le 29/12. Sources : `docs/PROPOSITION_ZONES_6.md`. Aucune migration.

- **En base** : un modèle `custom` à 5 bornes (Z1, Z2, Z3, Z4a, Z4b, Z5). Z6 (sprint) n'existe qu'en allure : elle n'entre jamais dans le temps par zone.
- **FC** : 65 / 72 / 80 / 87 / 95 % de la FC max, sans FC repos (le 7 zones utilisait Karvonen).
- **Allures** (5 et 6 zones) : 60 / 75 / 84 / 90 / 97 / 103 % de la VC. Z5 s'arrête à la VMA, ou à VC ÷ 0,85 sans VMA (« ≈ »). Sans VC : « — ».
- **Athlètes en 7 zones** : rien d'automatique. Bouton « Passer en 6 zones », avant / après, date au choix à partir d'aujourd'hui.
- **« Zone 1 à 5 » d'une séance** : en 6 zones, Zone 4 = Z4a + Z4b et Zone 5 = Z5. Même règle à l'écran et sur la montre (`hrZonesOfTarget`).
- **Charge** : Z1-Z2 → 1, Z3 à Z4b → 2, Z5 → 3.
- **Mise en prod** : déployer `provider-garmin-push-workout` et `provider-garmin-workouts` AVANT le client. Sinon, pour un athlète en 6 zones, « Zone 5 » partirait sur la montre à 87-95 % au lieu de plus de 95 %.

## 2026-12-29 — Bilan des 4 semaines : écran, partage figé, PDF (P45, étape 4)

Maquette et choix validés par Hugo le 29/12. Migration `20261229111500_bilan_shares.sql` (table `bilan_shares`), à appliquer en prod AVANT le client.

- **Où** : Suivi › « Bilan 4 semaines » (`?view=periode`) chez le coach ; accueil puis Profil › Mes coachs chez l'athlète (`/athlete/bilan`).
- **Période proposée** : le dernier bloc de 28 jours terminé depuis le « Début du coaching » (pas toujours les 4 premières semaines, comme le fait la route API sans dates).
- **L'athlète reçoit** tout, sauf les raisons d'annulation, les saisies manquantes, la liste des séances et le levier « séances sans réponse ». Retirés avant l'écriture en base (`snapshotForAthlete`) : il peut lire sa ligne.
- **Figé** : le `Bilan` et les phrases « À retenir ». Partager à nouveau la même période remplace, et le bilan redevient non lu.
- **Montre** : la politique promet l'effacement à la déconnexion. La ligne garde donc aussi le bilan calculé sans la montre (`payload_declared`) ; un déclencheur sur `provider_activities` le met à la place dès que des sorties de la période sont effacées.
- **Droits** : athlète, référent, co-coach. Rien pour le staff (douleur et wellness dedans).
- **PDF** : fenêtre d'impression du navigateur, encre sur blanc, sans bibliothèque. Même contenu que la version de l'athlète.
- **Pas fait** : notification au partage, retouche des phrases « À retenir » avant l'envoi.

## 2026-12-30 — Montre Garmin : un chrono par côté

Demande d'Hugo : un maintien « par côté » n'envoyait qu'un chrono, l'athlète ne faisait qu'un côté.

- **Règle** : maintien (iso) d'un exercice par côté → deux étapes chronométrées, gauche puis droite, avant le repos. En répétitions : rien ne change.
- **Détection** (`isPerSide`) : consigne « par côté / jambe / bras… » ou case « unilatéral » de la banque. La case seule ne suffit pas : elle est rarement cochée.
- **Pas de doublon** : un exercice dont le nom dit « gauche » ou « droite » reste à un chrono.
- **100 étapes** : si le dédoublement dépasse la limite Garmin, la séance part comme avant.
- **Pas couvert** : les exercices chronométrés dans une séance d'énergie. Leurs tours sont rapprochés du prévu au nombre près.
- **Mise en prod** : déployer `provider-garmin-push-workout` et `provider-garmin-workouts` avant le client (la note « Nouveautés » l'annonce).

## 2026-12-31 — Rendez-vous coach / athlète dans Agon (lot 1)

Décisions d'Hugo le 31/12 : Google Agenda pour lui mais facultatif (les autres coachs : Agon seul ou Calendly), WhatsApp abandonné. Détail : `docs/RENDEZ_VOUS.md`. Migration `20261231120000_appointments.sql`, à appliquer en prod AVANT le client.

- **Écritures par RPC seulement** : l'athlète ne peut jamais écrire une heure hors des créneaux libres ; la base refuse deux rendez-vous confirmés du coach qui se chevauchent (contrainte d'exclusion).
- **Une proposition ne bloque pas le créneau** : le premier qui répond garde la place, l'autre voit « Ce créneau vient d'être pris ». Le coach est prévenu du conflit avant d'envoyer, sans blocage.
- **L'athlète choisit un créneau = confirmé tout de suite.** Le coach qui change l'heure = à reconfirmer.
- **Créneaux Agon ouverts : ils passent avant Calendly.** Fermés, ou serveur pas à jour : Calendly comme avant.
- **Notifications de rendez-vous hors du plafond de 3 par jour**, entre 7 h et 21 h, avec leur propre réglage.
- **Rien pour le staff** : les rendez-vous se lisent entre l'athlète, son référent et ses co-coachs.
- **Meet pas proposé dans le lot 1** : le lien se colle à la main ; il sera créé tout seul avec Google (lot 2).

## 2026-12-31 — Google Agenda du coach (lot 2)

Détail : `docs/RENDEZ_VOUS.md`. Migration `20261231180000_google_agenda.sql`, après celle du lot 1.

- **Droits demandés à Google** : `calendar.events.owned` et `calendar.calendarlist.readonly`. Les heures prises se calculent depuis la liste des événements ; `freebusy` demanderait un droit de plus. Conséquence : seuls les agendas dont le coach est propriétaire.
- **Relecture complète toutes les 5 minutes** (et à chaque réponse ou ouverture des créneaux), sans jeton de synchro ni notifications Google : une à deux requêtes par coach, rien à renouveler, aucun état à réparer.
- **Agon est la référence** : si les deux ont bougé, Agon réécrit.
- **Agenda pas relu depuis 12 h : créneaux fermés** aux athlètes.
- **Identifiant d'événement choisi par Agon** : une création rejouée ne fait pas de doublon.
- **Reprise des séries sans les modifier** : l'athlète est choisi par le coach, jamais par le prénom seul.
- **Titres jamais enregistrés**, ni montrés aux athlètes, ni envoyés à une IA.
- **Tables à part** de celles des montres (`provider_*`), qui sont rangées par athlète.

## 2026-12-31 : point hebdo automatique (rendez-vous, lot 3)

- Le rythme est la référence : une semaine déplacée ne décale jamais la suivante.
- L'heure habituelle est réservée même avant l'envoi de la proposition. Sinon un autre athlète pouvait la prendre dès l'ouverture des créneaux, plus tôt que les 7 jours.
- La pause annule les dates sans accord et garde les confirmées : un accord donné ne se retire pas en silence.

## 2026-12-31 : rendez-vous et assistant du coach (lot 4, accord IA du 31/12)

- L'assistant lit les prochains rendez-vous et en dépose un comme toute autre proposition (`kind: "rendez_vous"`). Détail : `docs/API_COACH.md`.
- **Nouvelle donnée lue, donc nouveau texte** : palier `AI_APPOINTMENTS_SINCE`, sur le modèle des notes de bloc. La question IA est reposée une fois à ceux qui avaient dit oui ; un ancien accord reste valable, sans les rendez-vous ; un refus reste un refus. **Textes à relire par Hugo avant la mise en ligne.**
- **L'agenda Google ne part jamais à l'IA**, même pas « occupé » : l'API ne signale que les rendez-vous Agon. Le conflit s'affiche au coach dans l'aperçu.
- Annuler un rendez-vous accepté demande un second oui : l'athlète compte dessus.
- Les fonctions SQL agissent au nom du coach de la clé et réutilisent les RPC de l'app : une seule règle pour les deux chemins.
- **Défaut trouvé pendant l'essai, corrigé ici** : la fonction `coach-api` n'autorisait pas les en-têtes de supabase-js (`x-client-info`, `apikey`). Le navigateur bloquait « Appliquer » et « Annuler » depuis l'app, pour toutes les propositions. Corrigé dès que la fonction est déployée, sans attendre le client.
