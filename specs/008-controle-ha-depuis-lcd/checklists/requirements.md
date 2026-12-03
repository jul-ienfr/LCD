# Checklist — Exigences

**Feature** : `008-controle-ha-depuis-lcd` | **Date** : 2026-12-02

Une case n'est cochée que si le code **et** le test existent. Une exigence sans
test reste non cochée, même si le code semble là.

## Complétude

- [x] Aucun marqueur `[NEEDS CLARIFICATION]` ne subsiste (les questions ouvertes
      sont en `research.md` §6 avec une décision proposée).
- [x] Chaque FR est rattachée à une histoire ou à une contrainte.
- [ ] Chaque FR a au moins une tâche dans `tasks.md` (à cocher après la phase 2).

## Testabilité

- [x] Chaque SC est mesurable sans interprétation.
- [x] Chaque refus a un motif fermé.
- [x] Les cas temporels (avant, à, après la fenêtre) sont explicites.
- [x] Le départ anticipé et la prolongation ont chacun des scénarios dédiés.

## Cohérence

- [x] Aucune fenêtre stockée : cohérent avec `data-model.md` §1.
- [x] Aucun `entity_id` HA : cohérent avec la spec 007 (SC-004).
- [x] Le jeton porte l'identité, pas la validité : cohérent avec `research.md` §4.
- [x] Les quatre transitions (clôture, prolongation, déplacement, annulation)
      suivent la même règle.

## Risques identifiés

- [x] Faille D1 (jeton plus long que le séjour) documentée et corrigée par FR-001 à FR-005.
- [x] Faille D2 (validité jamais recalculée) documentée et corrigée par FR-009 et FR-011.
- [x] Troisième occurrence (déplacement) documentée dans le contrat séjour.
- [ ] Risque résiduel : détection automatique de départ non traitée (hors périmètre assumé).

## Ce qui reste ouvert

- [ ] Facturation d'une prolongation (décision commerciale).
- [ ] Remboursement d'un départ anticipé (politique).
- [ ] Heure de départ par logement (colonne à ajouter).
