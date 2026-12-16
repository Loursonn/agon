# Règles ERGO AGON (vue coach)

> Plan d'exécution de l'ergonomie coach. **Ne contient que ce qui est validé.** Ce qui est encore en discussion vit dans l'artefact « Agon · chantier ergonomie » (https://claude.ai/artifact/SDpgnjsXmdeHTSviW5DF5u), avec les visuels avant / après.
> **À chaque décision, ce MD change** : une tâche validée y entre, une tâche abandonnée en sort, une tâche livrée est cochée. Le lire doit suffire pour exécuter.
> On ne code un chantier qu'après validation avec Hugo (revue du lundi).

## Le but
Simplifier la vue coach au maximum : moins d'entrées et d'onglets, chaque info à un seul endroit.

## Règles validées
1. **Un chantier = une vue de l'app.**
2. **Une info = un seul endroit.** Ailleurs, un lien vers cet endroit.
3. **Le menu de gauche reste à 6 entrées** : Accueil, Athlètes, Bilans, Banque, Communauté, Paramètres.
4. **Ce qui vient des autres va dans Communauté** (Nouveautés, Avis athlètes, Coachs). **Paramètres = les réglages seulement**, rangés avec un sommaire à gauche.
5. **Les bibliothèques vont dans Banque**, en onglets au même niveau : Musculaire, Énergétique, Spécifique, Tests, Fiches.
6. **Même en-tête sur chaque onglet de Banque, de Communauté et de Paramètres** : « BANQUE » en petit (mono, or), le nom de l'onglet en grand en dessous (modèle : en-tête actuel de la page Fiches).
7. **Pas d'icône sans nom** dans le menu replié.

---

## ▶ Chantier en cours : Barre de gauche
Validé Hugo : ☑ (13/12) · Fait en local, branche `ergo/barre-gauche`, pas poussé sur dev.

### 1. La barre
- [x] Passer de 10 entrées à 6 : Accueil, Athlètes, Bilans, Banque, Communauté, Paramètres.
- [x] Écrire le nom sous chaque icône dans le menu replié.
- [ ] Garder le bilan de la semaine à 2 endroits au lieu de 4.

Code : `NAV_ITEMS` dans `src/features/coach/CoachShell.tsx` · recherche ⌘K `components/CommandPalette.tsx` · téléphone `phone/CoachPhoneShell.tsx`.

### 2. Ce qui en découle : onglets de Banque
- [x] Tests devient un onglet de Banque.
- [x] Fiches devient un onglet de Banque.
- [x] Même en-tête sur les 5 onglets (règle 6).

Code : `pages/LibraryPage.tsx` (onglets actuels), `CoachTestsBankPage.tsx`, `FichesPage.tsx`, routes `src/App.tsx` (`library`, `tests`, `fiches`) ; téléphone `CoachPhoneBanque`, `CoachPhoneFiches`.

### 3. Ce qui en découle : Communauté
- [x] Nouvelle entrée Communauté, en onglets : Nouveautés (tous), Avis athlètes (coachs certifiés et admin), Coachs (coachs certifiés).
- [x] Le badge des nouveautés non vues passe sur Communauté.

Code : `pages/CommunityPage.tsx`, `CoachUpdatesPage.tsx`, `AthleteFeedbackPage.tsx`, `CoachesListPage.tsx`, routes `community`, `nouveautes`, `avis`, `coaches` ; téléphone `CoachPhonePlus` (pas touché).

### 4. Ce qui en découle : Paramètres
- [x] Sommaire à gauche, une section à la fois : Mon compte (profil, mode coach-athlète, déconnexion), Mes athlètes (code coach, point hebdo), Assistant IA, Données.
- [x] Sur téléphone : toutes les sections à la suite, sans sommaire.

Code : `pages/SettingsPage.tsx`.

---

## Chantiers suivants (validé, pas commencé)

### Vue Suivi
Fait en local (branche `ergo/barre-gauche`), validé Hugo : ☑ (13/12)
- [x] Suivi = Retours · Santé · HYROX · Bilan de la semaine.
- [x] Wellness fusionné dans Santé (nom retenu : Santé) : en haut « Ce matin » (feu, VFC de nuit, FC de repos, ressenti, courbatures, dernière saisie), en dessous sommeil, courbe wellness, alimentation.
- [x] Santé en deux boutons : **Jour** (feu, VFC et FC de repos du matin, saisie du matin, nuit de la montre, alimentation du jour) et **Chronique** (période 7 j · 28 j · 3 mois : VFC et FC de repos avec la zone habituelle, items wellness, ressenti / douleur / courbatures par séance et par zone, sommeil, alimentation). Chronique remplace l'ancienne page « Détails ».
- [x] Période **Cycle** dans Chronique : niveau Macro, Méso ou Cycle, et 1 à 4 cycles (le cycle en cours + les précédents). Plusieurs cycles : trait pointillé + nom du cycle à chaque début, sur tous les graphiques et blocs. Sur chaque graphique : noms des cycles au-dessus du graphique, fond grisé un cycle sur deux, moyenne de chaque cycle affichée (« Bloc Force 1 **6,2** »). Code : `components/sante/cycleLines.tsx` et `CycleMeans.tsx`.
- [ ] Ajouter les périodes 60 j et trimestre.
- [x] Historique des wellness enlevé de Suivi, rangé dans Profil › Historique (historique global).
- [x] Historique déplacé dans Profil.
- [x] HYROX devient une sous-vue de Suivi, seulement si la case HYROX est cochée ; ses 6 vues en boutons dedans. L'ancien onglet HYROX redirige.

Code : `src/lib/coachAthleteTabs.ts`, `pages/SuiviPage.tsx`, `RetoursPage.tsx` (section sante), `HyroxPage.tsx` (prop embedded), `ProfilAthletePage.tsx` (vue historique), `components/ContextBar.tsx`, `phone/CoachPhoneAthleteHeader.tsx`. `components/FeltVsMeasured.tsx` n'est plus utilisé côté coach.

### Vue Profil
- [x] Le poids à un seul endroit (Athlète › Biométrie).
- [x] Taille et envergure à un seul endroit (Athlète › Bilan morpho).
- [x] Sortir Blessures de Profil général (déjà dans Suivi › Retours).
- [x] Volume de course : sorti de Profil général, mis dans Suivi › Retours sous Blessures (présentation à revoir).

- [x] Profil passe de 6 sous-vues à 3, dans la même barre que Suivi : **Athlète** · **Performance** · **Dossier** (Dossier = Fiches, Coachs & staff, Historique, en boutons dedans).
- [x] Athlète (remplace Profil général et Profil sportif) : Identité et corps (nom, âge, genre, poids, taille, envergure, morpho), Nutrition (stratégie, macros), Réglages repliés. Le bilan articulaire y est aussi (rangé là par Claude, à confirmer).
- [x] Performance : sommaire à gauche (comme Paramètres), une section à la fois : Cardio (seuils, zones FC, allures) · Force (1RM, records) · Puissance (profil explosif ; force-vitesse plus tard) · Tests (à remplir, historique ; l'ancien onglet Tests y redirige) · Mes métriques.
- [x] Les réglages (HYROX, Suivi de la femme, Accueil de l'athlète, tracker d'habitudes, objectifs de sommeil) dans un bloc replié en bas : « Réglages de l'athlète ».
- [x] Performances à valider : vont dans Suivi › Retours (avec les blessures).

Code : `ProfilSportifPage.tsx`, `ProfilAthletePage.tsx`, `components/profil/`.

---

## Comment exécuter (après validation Hugo)
État au 13/12 : tout le coché ci-dessus est codé en **local** sur la branche `ergo/barre-gauche` (commits 335e5fed → f3689c82), **pas poussé**. Base locale : Léa Démo a 4 cycles de 14 j (Volume, Hypertrophie, Force 1, Force 2) pour tester la période Cycle.
1. Un chantier à la fois, en commençant par le chantier en cours.
2. Suivre `CLAUDE.local.md` : base locale, test sur Léa Démo avec demo.coach, capture avant / après à Titouan, `npm run check`, push sur `dev`, roadmap à jour.
3. Une ancienne adresse (ex. `/coach/tests`) redirige vers son nouvel emplacement : aucun lien cassé.
4. Tâche livrée : cocher ici et dans l'artefact.
