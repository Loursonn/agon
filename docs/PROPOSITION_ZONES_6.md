# P46 : bornes proposées pour le modèle « 6 zones »

29/12/2026. **Proposition à valider par Hugo, rien n'est codé.** En gras : ce que je propose. Le reste vient de l'appel du 22/12.

| Zone | FC (% FC max) | Allure (% VC) |
|---|---|---|
| Z1 endurance fondamentale | **50-65** | **60-75** |
| Z2 endurance active | **65-72** | **75-84** |
| Z3 tempo | **72**-80 | **84-90** |
| Z4a sub-SV2 | 80-87 | **90-97** |
| Z4b SV2 | 87-95 | **97-103** |
| Z5 VO2max | > 95 | **de 103 % à la vitesse à VO2max** |
| Z6 sprint | aucune | > vitesse à VO2max |

Vitesse à VO2max : la VMA de l'athlète. Sans VMA : VC ÷ 0,85, affichée « ≈ », règle déjà en place dans Agon (`vcEstimate.ts`).

## D'où viennent ces chiffres

- **Allures** : celles du modèle 5 zones (méthode Rivet), déjà validées. Un athlète qui change de modèle garde les mêmes allures.
- **Fin de Z2 à 84 % VC** : une méta-analyse de 26 études (527 coureurs) place le premier seuil à 82,3 % de la VC, et à 84,2 % chez les plus rapides (Hunter et al. 2024, lu par des extraits de recherche, pas l'article entier). Agon calcule déjà le seuil 1 entre 82 et 85 %.
- **Fin de Z1 à 65 % FC max** : méthode Rivet, comme le modèle 5 zones.
- **Fin de Z2 à 72 % FC max** : l'échelle olympique norvégienne 2024 fait passer d'I-1 à I-2 à 72 %. Tes notes « Endurance simplifiée » mettent la fin de zone 2 vers 70 %, et le tempo entre 70 et 80 %.

## Deux points à savoir

- **La FC et l'allure ne tomberont pas toujours dans la même zone.** Chez des coureurs entraînés, une étude trouve le premier seuil à 85 % de la FC de pointe, bien au-dessus de la fin de Z2 (72 %) et du tempo (80 %). L'échelle norvégienne met aussi I-3 à 82-87 %. En basse intensité la FC du modèle 6 zones est donc prudente.
- **Z6 n'entre jamais dans le temps par zone en FC** : un sprint est trop court pour que la FC suive.

## Athlètes déjà en 7 zones

Proposé : rien ne change tout seul. Leurs séances passées gardent leurs zones. Dans le profil, un bouton « Passer en 6 zones » montre l'avant et l'après, puis s'applique à partir du jour choisi. Le 7 zones n'est plus proposé aux autres.

Pour la charge (3 intensités) : Z1-Z2 → 1, Z3, Z4a et Z4b → 2, Z5 → 3.

## À trancher

1. Ces bornes, telles quelles ou corrigées.
2. Le sort des athlètes en 7 zones.

## Sources

- [Hunter et al. 2024, premier seuil et vitesse critique](https://pubmed.ncbi.nlm.nih.gov/39048094/)
- [Olympiatoppen, échelle d'intensité 2024](https://olt-skala.nif.no/olt_2024_en.pdf)
- Coureurs entraînés, premier seuil à 85 % de la FC de pointe : chiffre vu dans un extrait de recherche, article à retrouver avant de le citer.
- Notes locales : `Endurance-simplifiee.md` (Sources-RR) ; `csZones.ts` pour la méthode Rivet.
