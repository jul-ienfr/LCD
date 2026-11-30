# Plan d'implémentation 006 — Autonomie d'exploitation, fiabilité et finitions produit

**État actuel (au 2026-11-30, branche v2) :**
- Spécification : `specs/006-autonomie-et-finitions/spec.md` (331 lignes, statut DRAFT)
- FR-001 → FR-058 sur 6 User Stories + SC-001→SC-017 + indicateurs T-11→T-14
- 454 commits sur la branche, FR-004→FR-047 couverts par des commits git
- FR-048→FR-053 implémentés, testés, commités et poussés sur `v2`
- FR-057 (calendrier multi-biens + déplacement d’un séjour) implémenté et testé
- FR-056 (tournée staff) implémenté et testé
- FR-058 (prévisions de revenus + rendement des upsells) implémenté et testé ;
  multi-entités documenté, consolidation de groupe hors périmètre
- FR-054 (lien magique) et FR-055 (vérification d'identité) implémentés et
  testés ; migration `0120_verification_identite.sql` validée sur PostgreSQL
  jetable (121 migrations, 109 tables)

---

## 1. CARTOGRAPHIE DE L'ÉTAT

| Groupe FR | Couverture | Source | Statut |
|-----------|------------|--------|--------|
| **FR-001 à FR-003** | 3/3 couverts | `registre-taches.ts` (référentiel unique), `journal-execution.ts`, `verifierAbsencesTaches()` (contrôle 2× cadence), cron `/api/cron/verifier-taches`, test `registre-taches.test.ts` | ✅ Terminé |
| **FR-004 à FR-011** | 8/8 couverts | Sujets commits (`fiabilite`, `ops`, `terrain`) | ✅ Terminé |
| **FR-012 à FR-014** | 3/3 couverts | `alertes-exploitation.ts` (supervision visible/alertante), schéma `env.ts` + `/secrets`, `seuils-alerte.ts` (défauts env, override `parametres_site`, TTL 60 s) et formulaire `/supervision` | ✅ Terminé |
| **FR-015 à FR-021** | 7/7 couverts | Purges planifiées, `/supervision/journaux`, `maintenance.ts` + `/supervision/maintenance`, `CreerEspace`, métriques, `handleError`, propagation `requestId` (`hooks.server.ts`) | ✅ Terminé |
| **FR-022 à FR-024** | 3/3 couverts | Retry idempotent, disjoncteur fournisseur (`fournisseur-sync.ts`, `/supervision/fournisseurs`), `evenements-stripe.ts` avec rejeu | ✅ Terminé |
| **FR-025 à FR-029** | 5/5 couverts | Commits `verifier-taches`, `cache SSR`, `N+1`, `RevPar` | ✅ Terminé |
| **FR-030** | Couverture CI mesurée + e2e quotidiens | `v2-ci.yml` (seuil 80 %), `v2-recette-quotidienne.yml` | ✅ Terminé |
| **FR-031 à FR-039** | 7/9 couverts | Commits terrain (pointage, checklist, photos) | 🟡 Couvert par tests ; RTO/RPO à prouver par restauration réelle |
| **FR-040 à FR-047** | 8/8 couverts | Derniers commits terrain (langues, alertes, UI) | ✅ Terminé |
| **FR-048** | 1/1 couvert | Domain `depense.ts`, route `/depenses`, calcul du relevé direct et relevés archivés, migration `0116_depenses_zones.sql`, test `calculer-releve-direct.test.ts` | ✅ Terminé (allocation propriétaire une seule fois) |
| **FR-049** | 1/1 couvert | Annuaire prestataires (`domain/prestataire.ts`, repository, use case), migration `0119_prestataires.sql`, intégration intervenants/dispatch/entretien, export tenant | ✅ Terminé, migration et garde-fous validés sur PostgreSQL jetable |
| **FR-050** | 1/1 couvert | Domaine `escalade-messagerie.ts`, câblage serveur, cron HTTP unique, alertes persistées et notifiées, tests dédiés | ✅ Terminé |
| **FR-051** | 1/1 couvert | Domain `zone.ts`, route `/zones`, filtres rapports/exports, trigger `0118_zone_tenant.sql`, tests de zone | ✅ Terminé, trigger validé sur PostgreSQL jetable |
| **FR-052** | 1/1 couvert | Domain `fec.ts`, route `/api/exports/fec/+server.ts`, filtre zone, test `fec.test.ts` | ✅ Terminé |
| **FR-053** | 1/1 couvert | Registre RGPD, minimisation auteur, migration `0117_rgpd_operations.sql`, purges planifiées bornées | ✅ Terminé ; migration et purges validées sur sauvegarde restaurée (PostgreSQL 18 jetable) |
| **FR-057** | 1/1 couvert | `domain/planning-vue.ts`, `application/use-cases/deplacer-reservation.ts`, vue `?vue=multi`, action `?/deplacer`, tests dédiés | ✅ Terminé (durée conservée, anti-chevauchement, blocages, isolation tenant) |
| **FR-056** | 1/1 couvert | `domain/tournee.ts`, route `/hote/missions/tournee`, i18n dédiée, tests | ✅ Terminé (zones, adresses, rendez-vous fixes, retards) |
| **FR-058** | 1/1 couvert | `domain/previsions-revenus.ts`, route `/hote/previsions`, `i18n-previsions.ts`, `RapportsRepository.listerUpsellsParReservation`, tests | ✅ Terminé (prorata, ADR/RevPAR, potentiel, upsells projetés, hypothèses) ; multi-entités documenté, consolidation hors périmètre |
| **FR-054 et FR-055** | 2/2 couverts | Plugin Better Auth `magicLink`, `server/magic-link.ts`, route `/login/retour` ; domaine `verification-identite.ts`, use case `ExaminerVerificationIdentite`, route `/hote/verifications-identite`, migration `0120_verification_identite.sql` | ✅ Terminé (lien 15 min, anti-énumération ; décision staff sans copie de pièce) |

**Succès criteria (SC) :**
- SC-001 à SC-017 : plupart couverts par les commits FR correspondants
- Couverture tests CI : 90,19% / 84,19% / 95,8% / 91,2 % (seuil 80 %) — à vérifier e2e quotidiens (FR-030)

---

## 2. PLAN PRIORITAISE POUR ATTEINDRE 100%

### Phase A — Fondation (FR-001 → FR-003 + FR-012 → FR-014) — Terminé ✅
| Tâche | Dépendances | Acceptation |
|------|-------------|-------------|
| Valider `FR-001` : référence unique des tâches + journal exécution | Repos `executions_taches`, `alertes_exploitation`, `tenants.flags` | `registre-taches.ts` exposé + journal consultable |
| Finaliser `FR-002` : détection absence exécution | Moteur alerts-exploitation déjà partiel | Page erreur visible, jamais silencieuse |
| Corriger `FR-003` : contrôle absence à 2x cadence | Chronométrage tâches planifiées | Alerte si tâche en erreur > 2 cycles |
| Finaliser `FR-012` : supervision critique visible/alerter | Code `alertes-exploitation.ts` partiel | Moteur alerte + référentiel sev. vérifié |
| Finaliser `FR-013` : interrupteur env dans schema + /secrets | Variables d'environnement | `seuils-alerte.ts` utilise env déclarés |
| Finaliser `FR-014` : seuils alerte (disque, TLS, heartbeat) | `seuils-alerte.ts` partiellement implémenté | Valeurs par défaut env + override base |

### Phase B — Fiabilité & performance (FR-015 → FR-024, FR-030) — Terminé ✅
| Tâche | Dépendances | Acceptation |
|------|-------------|-------------|
| Valider `FR-015` : échecs jobs pas purge auto 180j | Scripts de purge, âge échecs | Pas de purge automatique ; ménage manuel |
| Corriger `FR-016` : journaux applicatifs supervisables | Points d'entrée journal, table plateforme | Journal consultable depuis supervision |
| Valider `FR-019` : métriques scrapees + compteurs dérivés | Metrics expose, recette e2e | Compteurs dérivés visibles |
| Finaliser `FR-022` : politique retry + disjoncteur fournisseur | Migration 0106, effets échec | Rejet idempotent, politique retry définie |
| Finaliser `FR-023` : gestion erreurs API + résumé fils sans N+1 | Journalisation API | API errors journalisées, fils résumés |
| Finaliser `FR-024` : chaque événement Stripe reçu trace/rejet | Code Stripe événement partiel | Traçabilité événement, rejeu possible |
| Corriger `FR-030` : couverture tests seuil CI + e2e quotidiens | Workflow CI, suite e2e | Couverture ≥ 80 % CI ; tests e2e au moins/jour sur main |

### Phase C — Modules métier (FR-048 → FR-053) — Terminé ✅

| Tâche | Fichiers | Acceptation |
|------|----------|-------------|
| **FR-048** : saisie dépenses avec justificatif, catégorie, imputation bien/propriétaire, récapitulé propriétaire | `v2/src/domain/depense.ts`, `v2/tests/domain/depense.test.ts`, `v2/drizzle/0116_depenses_zones.sql`, routes `/depenses/+page.*` | Formulaire complète, justificatif attaché, imputation bien/propriétaire OK, récapitulé dans relevé ; allocation propriétaire unique et partage déterministe |
| **FR-049** : annuaire prestataires (spécialités, tarifs, zones, contact) alimentant dispatch & entretiens | `v2/src/domain/prestataire.ts`, repository et use case, `v2/drizzle/0119_prestataires.sql`, routes `/intervenants`, `/dispatch`, `/entretien` | Liste prestataires, filtres spécialité/zone, candidats compatibles, lien dispatch/entretien, export tenant |
| **FR-050** : règles escalade messagerie (délai première réponse, mot-clé urgence), alerter & tracer | `v2/src/domain/escalade-messagerie.ts`, `v2/src/lib/server/escalade-messagerie.ts`, cron HTTP, tests dédiés | Règles configurables, alerte persistée/notifiée, traçabilité, déclencheur unique |
| **FR-051** : zones opérationnelles = référentiel (logements affectés) utilisé par planning/dispatch/rapports | `v2/src/domain/zone.ts`, `v2/tests/domain/zone.test.ts`, routes `/zones/+page.*`, `v2/drizzle/0118_zone_tenant.sql` | Liste zones, affectation logements, filtres planning/dispatch/rapports/exports, garde-fou SQL inter-tenant |
| **FR-052** : export FEC à la demande d'un expert-comptable | `v2/src/domain/fec.ts`, `v2/tests/domain/fec.test.ts`, route `/api/exports/fec/+server.ts` | Export FEC générable, format comptable, déclenchable manuellement, filtre zone |
| **FR-053** : dépenses, pointages et validations conformes RGPD (base légale, minimisation, rétention, purge) | `v2/src/domain/rgpd.ts`, `v2/src/lib/server/retention.ts`, `v2/drizzle/0117_rgpd_operations.sql` | Registre 10 traitements ; durées par tenant 1–120 mois ; fichier avant ligne ; lots bornés ; preuves/score préservés |

### Phase D — Décisions T-11 → T-14 (produit)
| Tâche | Décideur | Délai |
|------|----------|-------|
| T-14 : soldé le 2026-11-30 — FR-054 (lien magique) et FR-055 (vérification d'identité) implémentés ; plus aucune option ouverte | Équipe produit | Soldé |
| T-14 déjà tranchés : FR-052 (FEC), FR-056 (itinéraire staff), FR-057 (DnD calendrier), FR-058 (prévisions/upsells, multi-entités documenté) | Équipe produit | Soldés le 2026-11-30 |

---

## 3. DÉLIVRABLES & CHECK-LIST "100%"

| Catégorie | Actions concret | Statut cible |
|-----------|----------------|--------------|
| **Code** | Passer en revue les 19 fichiers WIP, valider chaque FR, commiter proprement | `git status` propre, tous les FR coverts |
| **Tests** | Corriger seuils CI (FR-030), ajouter tests e2e quotidiens (FR-030), valider tests domaine (FR-048/051/052) | Couverture CI ≥ 80 %, e2e quotidiens |
| **RGPD** | FR-053 implémenté : registre, minimisation, rétention par tenant et purges planifiées ; migrations 0117–0119 validées par `db:test-migrations` + `db:test-garde-fous-006`, purges rejouées sur sauvegarde restaurée par `db:test-purges-rgpd` (PostgreSQL 18 jetable) | ✅ 2 292 tests, types et build OK ; 30 contrôles de purge sur copie restaurée |
| **Supervision** | S'assurer FR-012 (supervision critique visible) et FR-014 (seuils alerte) sont operatifs en production | Alertes actives, pas de silencieux |
| **Product** | T-11 → T-14 réglés dans le registre `a-trancher.md` ; aucune option produit ouverte | Décisions enregistrées |

---

## 4. RISQUES & MITIGATIONS

| Risque | Impact | Mitigation |
|--------|--------|-----------|
| Ce plan a été audité le 30 nov. : les statuts sont alignés sur le code et Git. | Réimplémenter un FR déjà livré ou manquer un vrai écart | Faire primer la spec 006, le code et Git ; tracer les preuves de chaque audit |
| Tests e2e quotidiens (FR-030) non configurés | Non-respect CI seuil | Ajouter workflow `.github/workflows/v2-recette-quotidienne.yml` |
| Réouverture d'une décision T-11→T-14 après coup | Périmètre non figé | Toute nouvelle option repasse par le registre `a-trancher.md` et une revue produit |
| Couverture tests CI sous seuil 80 % | Échec déploiement | Ajuster seuils ou ajouter/tests manquants |

---

## 5. PROCHAINES ÉTAPES IMMÉDIATES (Week 1)

1. **Purges RGPD** : ✅ rejouées sur une sauvegarde restaurée (base jetable,
   `npm run db:test-purges-rgpd`) ; à refaire sur une sauvegarde réelle avant
   bascule, jamais sur la production
2. **T-11 → T-14** — ✅ consignés dans le registre `a-trancher.md` (aucune option ouverte)
3. **Vérifier en CI** le seuil de couverture et la recette quotidienne (`v2-ci.yml`, `v2-recette-quotidienne.yml`)
4. **Relire le diff V2** avant commit — les FR-048 à FR-053 sont implémentés, testés et poussés

---

*Plan généré le 2026-11-25 — étatique par rapport au repo `C:\Users\julie\Desktop\Location courte duree`, branche `v2`.*