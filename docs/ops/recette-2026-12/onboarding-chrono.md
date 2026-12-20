# Preuve — onboarding d'un espace neuf (T082)

Date : 2026-12-07. Base locale migrée et seedée. Test : `e2e/onboarding-chrono.spec.ts`.

## Parcours mesuré

1. Le super-admin crée un espace neuf depuis `/supervision/espaces` :
   tenant, compte administrateur, premier logement.
2. Le nouvel administrateur se connecte (session séparée) et ouvre l'onboarding
   de son logement.
3. Il vérifie la copropriété, publie le logement, crée la réservation test.
4. Le chrono du domaine (`construireChrono`) est calculé depuis le journal
   d'audit, et le test compare la date du dernier jalon à la création du tenant.

## Résultat

| Projet Playwright | Durée du parcours | Chrono |
|---|---|---|
| `js` | 8,0 s | terminé, sous 30 min |
| `sans-js` | 4,8 s | terminé, sous 30 min |

Le temps machine inclut la connexion de deux comptes, la création de l'espace
et les quatre étapes ; il reste très en dessous du seuil de 30 minutes. La
mesure humaine (une personne qui remplit ses propres informations) sera plus
longue, mais la mécanique produit ne bloque aucune étape.

## Correction produit trouvée par ce test

`/supervision/espaces` n'écrivait pas d'audit `logement.creer` pour le premier
logement créé avec l'espace : le chrono affichait « Premier logement — Non
franchie » alors que le logement existait. L'action écrit maintenant les deux
lignes (`espace.creer` et `logement.creer`) dans la même transaction.

## Commande

```bash
npx playwright test e2e/onboarding-chrono.spec.ts
```

Le test élève temporairement l'admin seedé au rôle `super_admin`, puis rétablit
son rôle d'origine ; l'espace créé est supprimé (réservations, logements,
utilisateur, tenant, audit).