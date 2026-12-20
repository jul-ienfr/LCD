# Runbook i18n - ajouter une langue, publier une vague, revenir en arrière

```text
Statut : ACTIF
Propriétaire : produit / technique
Dernière vérification : 2026-12-19
Remplace / remplacé par : -
Source de vérité : v2/src/domain/langue.ts, v2/src/lib/i18n/, v2/scripts/i18n-*.ts
```

Le registre `v2/src/domain/langue.ts` est la seule source des codes de langue,
de l'ordre du sélecteur, du sens d'écriture (`dir`) et des surfaces servies.
Les listes `LANGUES`, `LANGUES_VOYAGEUR`, `LANGUES_PUBLIQUES` et
`LANGUES_GUIDE` en sont dérivées : aucune page ne déclare de langue à part.

## 1. Le sélecteur de langue (public et staff)

- **Public** : `v2/src/lib/components/ui/selecteur-langue.svelte` rend un lien
  GET `?lang=<code>` par langue publiée, dans l'ordre du registre
  (`LANGUES_PUBLIQUES`, dérivée de `LOCALES`). Chaque lien porte `hreflang`,
  `lang`, le code visible et le nom natif en texte pour lecteurs d'écran
  (`langueInfo(code).nom`, classe `sr-only`) ; la langue active est marquée
  `aria-current="true"`, jamais par la seule couleur. Cibles ≥ 44 px
  (`min-w-11`), aucun JavaScript.
- **Staff** : `v2/src/routes/hote/+layout.svelte:157-158` et
  `v2/src/routes/presta/+layout.svelte:104-106` listent les 18 locales
  (`LANGUES_STAFF` = `localesDe("staff").map((l) => l.code)`, donc dans l'ordre
  du registre) ; chaque `<option>` affiche le nom natif (`option.nom`) et,
  seulement si la couverture est inférieure à 100 %, le badge
  `${option.couverture} %` calculé par `couvertureStaff(code)`. À 100 %, aucun
  badge n'est affiché.
- **Accessibilité** : les noms natifs utilisent la pile système
  (`[data-selecteur-langue] .sr-only`, `v2/src/app.css:1173-1179`) pour ne pas
  télécharger de sous-ensembles Inter ; contraste et cibles sont contrôlés par
  axe et par les campagnes de cibles (T054/T066).

## 2. Ajouter une langue en 5 étapes

1. **Déclarer la locale** dans `v2/src/domain/langue.ts` (`LOCALES`) :
   `code` BCP-47, `nom` natif, `dir` (`ltr` ou `rtl`), `intl` (ex. `pt-PT`),
   `vague`, `surfaces` (`["invite", "staff"]`), `publie`. Tant que `surfaces`
   ne contient pas une surface, la langue n'est ni proposée au sélecteur ni
   résolue par `?lang=`, le cookie ou `Accept-Language` sur cette surface.

2. **Créer le catalogue invité** `v2/src/lib/i18n/catalogues/invite/<code>.ts`
   à partir de `fr.ts` (même forme, mêmes clés, même ordre), puis l'enregistrer
   dans `CATALOGUES_INVITE` (`catalogues/invite/index.ts`).

3. **Créer le catalogue staff** : un fichier par domaine sous
   `v2/src/lib/i18n/catalogues/staff/domaines/<domaine>/<code>.ts` (5 domaines :
   `accueil-navigation`, `exploitation-terrain`, `finances-revenus`,
   `voyageurs-relation`, `reglages-equipe`), l'agrégat
   `catalogues/staff/<code>.ts` qui les étend, puis l'entrée dans `SERVEUR`
   (`catalogues/staff/index.ts`). Un catalogue partiel est accepté : les clés
   absentes retombent sur le français (`fusionnerSections`), et
   `couvertureStaff(code)` calcule le pourcentage affiché en badge sous 100 %.

4. **Vérifier la parité et les messages** depuis `v2/` :

   ```text
   npm run i18n:parite        # clés/types/valeurs vides des 18 catalogues invité
   npm run i18n:placeholders  # placeholders ICU et branches de pluriel
   npm run i18n:emails        # e-mails (réservation, facture, relevé, avis…)
   npm run i18n:rtl           # aucun utilitaire directionnel physique
   npm run i18n:etat          # 5 293 clés staff par locale, code 1 si manquante
   ```

   Pour un lot traduit hors dépôt, valider le JSON avec
   `node verifier-traduction.cjs <locale>` puis le fusionner dans les fichiers
   de domaine, et refaire `npm run i18n:etat`.

5. **Valider la recette** : `npm run check`, `npm test`, `npm run build`,
   `npm run audit:a11y` et `npm run audit:a11y:staff`, puis `npm run test:e2e`.
   Une langue n'est publiée qu'après **relecture native** (voir ci-dessous).

## 3. Publier une vague

1. S'assurer que les langues de la vague sont à 100 % (`npm run i18n:etat`,
   code de sortie 0) et que les quatre contrôles invité sont verts.
   Pour la vague 4 (`hi`, `bn`, `id`, `ur`), vérifier d'abord la porte de
   décision : `npm run i18n:mesurer` (seuil 0,5 % des séjours ou segment cible
   documenté, voir `docs/i18n-mesure-usage-et-relecture-2026-12-19.md`).
2. Faire relire les CSV exportés :
   `npm run i18n:export <code>` écrit `exports/i18n/invite-<code>.csv` et
   `exports/i18n/staff-<code>.csv` (colonnes `cle;francais;traduction`, hors
   git). Le relecteur ne modifie que la colonne `traduction`.
3. Réintégrer les corrections en simulation puis en application :
   `npx tsx scripts/i18n-import-csv.ts <code>` puis
   `npx tsx scripts/i18n-import-csv.ts <code> --appliquer`.
4. Ajouter la surface voulue dans `surfaces` de la locale (`LOCALES`) : le
   sélecteur, les balises `hreflang`/sitemap et la résolution
   (`?lang=` → cookie → `Accept-Language` → `fr`) suivent automatiquement.
5. Déployer, puis contrôler `/voyageur?lang=<code>` et `/hote?lang=<code>`
   (titre traduit, `lang` et `dir` sur `<html>`, aucune clé brute, badge de
   couverture absent à 100 %).
6. Le déploiement d'une vague est indépendant du précédent : les surfaces
   invité et staff se publient langue par langue.

## 4. Revenir en arrière

- **Retirer une langue d'une surface** : supprimer `"invite"` ou `"staff"` de
  `surfaces` dans `LOCALES` (ou vider `surfaces`), redéployer. Les requêtes
  avec `?lang=<code>` ou un cookie vers cette langue retombent sur le français
  sans erreur ; sitemap et alternates ne l'exposent plus.
- **Revenir sur une traduction** : réimporter le CSV précédent avec
  `--appliquer`, ou `git revert` du lot de catalogues ; les clés restent
  fusionnées sur le français en cas d'absence.
- **Pseudo-locale `en-XA`** : disponible en développement uniquement
  (`?lang=en-XA`), jamais servie en production.

## 5. Relecture native

- Les catalogues sont complets sur les 18 locales mais traduits par LLM : la
  relecture native reste un préalable de publication définitive, en priorité
  `zh-CN`, `ja`, `ar`, `hi`, `bn`, `ur` puis les autres locales.
- Critères de relecture : exactitude métier, ton, longueur à l'écran,
  conservation des placeholders `{…}` et des branches de pluriel ICU, marques
  et sigles techniques inchangés.
- Après import, relancer `npm run i18n:parite`, `i18n:placeholders`,
  `i18n:emails`, `i18n:etat`, `npm test` et `npm run build`.
