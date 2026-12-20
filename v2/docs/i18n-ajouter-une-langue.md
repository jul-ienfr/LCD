# Ajouter une langue (i18n)

Le registre `src/domain/langue.ts` est la seule source de vérité. Une langue
existe pour le public (`invite`) et pour le staff (`staff`) ; une surface peut
être partielle, mais elle replie alors clé par clé sur le français.

## 1. Déclarer la locale

Dans `src/domain/langue.ts`, ajouter une entrée `LOCALES` :

```ts
{ code: "xx", nom: "Nom natif", dir: "ltr", intl: "xx-XX", vague: 5,
  surfaces: ["invite", "staff"], publie: false },
```

- `code` : BCP-47 court (`pt`, `zh-CN`, `ur`).
- `dir` : `rtl` pour l'arabe, l'urdu, l'hébreu…
- `intl` : locale `Intl` pour dates, nombres et devises.
- `publie: false` tant que la relecture native n'est pas faite : la langue
  reste sélectionnable côté staff, mais n'est pas exposée au public.

## 2. Catalogue invité

Créer `src/lib/i18n/catalogues/invite/xx.ts` à partir de `fr.ts` : mêmes
sections, mêmes clés, mêmes placeholders. Puis l'ajouter à
`CATALOGUES_INVITE` dans `catalogues/invite/index.ts`.

- Les messages dynamiques sont en ICU : `{nom}`, `{n, plural, one {…} other {…}}`.
- Ne jamais traduire un placeholder ni le nom d'une branche (`one`, `few`…).
- Respecter les catégories de pluriel de la langue (`Intl.PluralRules`).
- La section `emails` alimente les e-mails transactionnels.

## 3. Catalogue staff

Créer `src/lib/i18n/catalogues/staff/xx.ts` à partir de `staff/fr.ts` et
l'ajouter à `SERVEUR` dans `catalogues/staff/index.ts`. Une traduction
partielle est acceptée : la fusion par clé garantit le repli français et le
sélecteur affiche la couverture réelle.

## 4. Vérifier

```bash
npm run i18n:parite    # catalogues invité : clés, types, chaînes vides
npm run i18n:etat      # couverture staff par locale
npm run i18n:emails    # e-mails : clés, placeholders, pluriels
npm run i18n:export xx # CSV de relecture native dans exports/i18n/
npm run i18n:import xx # relire le CSV corrigé (simulation)
npm run i18n:import xx -- --appliquer  # écrire les catalogues
npx tsc --noEmit
npm run test
npm run build
```

## 5. Publier

1. Relecture native de toutes les chaînes (priorité : e-mails, réservation,
   paiement, sécurité).
2. Recette visuelle des écrans critiques, en `dir=rtl` si applicable.
3. Passer `publie: true`, puis vérifier `hreflang`, `?lang=xx`, le cookie
   `lcd_langue` et l'en-tête `Accept-Language`.

## Retour arrière

Repasser `publie: false` retire la langue du public sans supprimer le
catalogue ; les liens `?lang=xx` retombent sur `Accept-Language`, puis `fr`.
