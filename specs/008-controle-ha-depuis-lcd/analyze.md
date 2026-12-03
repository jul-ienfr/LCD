# Analyse de cohérence — spec 008

**Feature** : `008-controle-ha-depuis-lcd` | **Date** : 2026-12-02

Contrôle croisé entre `spec.md`, `plan.md`, `data-model.md`, `contracts/`,
`tasks.md` et le code existant.

---

## A. Couverture exigences → tâches

| FR | Tâche | Statut |
|---|---|---|
| FR-001 à FR-005 (fenêtre) | T001, T002, T012 | couvert |
| FR-006, FR-007 (clôture) | T020, T021 | couvert |
| FR-008 (prolongation) | T022, T023 | couvert |
| FR-009 (recalcul) | T003, T004, T005, T025 | couvert |
| FR-010 (prolongation après fin) | T022 | couvert |
| FR-011 (centralisation) | T001 | couvert |
| FR-012, FR-013 (capacités en données) | T008, T009, T015 | couvert |
| FR-014 (acteur, source, ref) | T014, T017 | couvert |
| FR-015 (bornes) | T010, T014 | couvert |
| FR-016 (débit) | T018 | couvert |
| FR-017 (vérification d'effet) | T019 | couvert |
| FR-018 (événements HA → LCD) | T026 | couvert |
| FR-019 (âge visible) | T028 | couvert |
| FR-020 (repli script) | T016 | couvert |
| FR-021, FR-022 (audit) | T014, T020 | couvert |
| FR-023 (révocation < 10 s) | T003 | **partiel** — pas de test de latence |
| FR-024 (secrets) | T035 | couvert |
| FR-025 (pas de rejeu) | T016 | couvert |
| FR-026, FR-027 (performance) | T029, T036 | couvert |

**Écart C1** : FR-023 demande une coupure en moins de 10 s, mais aucune tâche
ne mesure cette latence. À ajouter : un test qui révoque un droit et vérifie le
refus au coup suivant, avec horloge.

---

## B. Cohérence entre documents

| Point | spec.md | data-model.md | contracts/ | Verdict |
|---|---|---|---|---|
| Fenêtre non stockée | §2 D2 | §1, §5 I1 | §Fenêtre | cohérent |
| Jeton sans date | D2 | §5 I2 | §Fenêtre | cohérent |
| Capacités en données | D6 | §2 | §Capacité → moteur | cohérent |
| Deux niveaux lecture/action | D4 | — | — | **écart C2** |
| Quatre transitions | FR-009 | §7 | sejour.contract | cohérent |

**Écart C2** : le modèle de données ne distingue pas `lecture_sejour` de
`action_sejour`. Les deux niveaux sont dans la spec et le plan, pas dans le
modèle. À ajouter dans `droits_ha` : soit une capacité `lire_etat` toujours
accordée, soit une colonne `niveau` (`lecture` | `action`).

**Recommandation** : une capacité `lire_etat` accordée à tous les profils, et
les autres capacités accordées conditionnellement. Plus simple qu'une colonne.

---

## C. Cohérence avec le code existant

| Brique réutilisée | Fichier | Compatible ? |
|---|---|---|
| `fenetreAcces` | `domain/acces-serrure.ts` | oui, signature à réutiliser telle quelle |
| `verifierTokenVoyageur` | `lib/voyageur-token.ts` | oui, à ne **pas** modifier pour ajouter une date |
| `logement_proprietaires` | schéma | oui, `statut` + dates exploitables |
| `RuntimeBox.executer` | `ports/runtime-box.ts` | partiel — pas de lecture, d'où T015/T016 |
| `POST /api/ha/evenements` | routes | oui, à étendre en types |
| `reservations.statut` | schéma | oui, `annulee` / `terminee` exploitables |

**Écart C3** : `RuntimeBox` n'a pas de méthode de lecture d'entités, alors que
la vérification d'effet (FR-017) en a besoin. T015 doit l'ajouter, ou passer par
un port séparé.

**Recommandation** : ajouter `lire(boxId, entites[])` à `RuntimeBox`, plutôt que
créer un second port : la box est la même, la configuration aussi.

---

## D. Incohérences détectées

| # | Incohérence | Correction proposée |
|---|---|---|
| C4 | `plan.md` parle de « 11 jours », `etude-critique.md` de « 15 jours » | adopter 15, le plan n'a pas été remis à jour après l'étude |
| C5 | ~~`gestionnaire` absent de `ROLES_UTILISATEUR`~~ | **tranché** : alias d'`operateur`, aucune migration (D0) |
| C6 | `checkout_heure` absent du schéma alors que la borne de fin en dépend | ajouté en T006 |
| C7 | Trois occurrences du même défaut (annulation, déplacement, création) | T001 centralise, T003/T004/T025 corrigent les chemins |
| C8 | Une réservation ne stocke qu'un montant total, pas le prix nuit par nuit | `pleine_nuit` utilise le prix **moyen** ; l'écran doit le dire, pas le laisser croire exact |

---

## E. Ce qui manque encore

| Manque | Impact | Proposition |
|---|---|---|
| Mesure de révocation < 10 s | FR-023 non prouvée | ajouter T039 |
| ~~Décision `gestionnaire`~~ | **tranché** : alias d'`operateur` | — |
| ~~Politique de facturation~~ | **tranché** : trois politiques par logement, défaut `grille_courante` (D10) | T022 septies à undecies |
| Blocage manuel inexistant | bloque la règle « sauf blocage » | ajouté en T022 bis |
| Heure de départ par logement | bloque T006 | incluse dans la migration |
| Test de non-régression sur les 60 j du jeton | risque de régression | ajouter au test T002 |

---

## F. Verdict

La spec est **cohérente sur l'essentiel** (fenêtre dérivée, jeton inchangé,
capacités en données). Trois points à régler avant d'implémenter :

1. tranchér `gestionnaire` (C5) ;
2. ajouter le niveau lecture dans `droits_ha` (C2) ;
3. ajouter la mesure de révocation (FR-023).

Le reste peut avancer : les correctifs T001 à T005 sont indépendants et
devraient être livrés **avant** la feature, car ils ferment des failles
existantes.
