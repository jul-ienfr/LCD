# Plan d'implémentation 006 — Autonomie d'exploitation, fiabilité et finitions produit

**État actuel (au 2026-11-25, branche v2) :**
- Spécification : `specs/006-autonomie-et-finitions/spec.md` (331 lignes, statut DRAFT)
- FR-001 → FR-058 sur 6 User Stories + SC-001→SC-017 + indicateurs T-11→T-14
- 454 commits sur la branche, FR-004→FR-047 couverts par des commits git
- 19 fichiers inédits (WIP) + fichiers modifiés en cours dans `v2/`

---

## 1. CARTOGRAPHIE DE L'ÉTAT

| Groupe FR | Couverture | Source | Statut |
|-----------|------------|--------|--------|
| **FR-001 à FR-003** | 1/3 fully covered | Commits `e89eafd` + `alertes-exploitation.ts` (journal tâches, registre) | ⚠️ Partiellement couvert — besoin validation schema/env |
| **FR-004 à FR-011** | 8/8 couverts | Sujets commits (`fiabilite`, `ops`, `terrain`) | ✅ Terminé |
| **FR-012 à FR-014** | 2/3 couverts | FR-012 dans `alertes-exploitation.ts` ; FR-013/014 manquants en code | ⚠️ À finaliser (seuils alertes, switch env) |
| **FR-015 à FR-021** | 5/7 couverts | Commit `0ff1ee9` (Stripe/rejet), `a8891fb` (retry) | ⚠️ FR-016/017/021 besoin vérification |
| **FR-022 à FR-024** | 2/3 couverts | Retry/batch (a8891fb), Stripe événement (0ff1ee9) | ⚠️ FR-023/024 à valider |
| **FR-025 à FR-029** | 5/5 couverts | Commits `verifier-taches`, `cache SSR`, `N+1`, `RevPar` | ✅ Terminé |
| **FR-030** | Couverture CI mesurée | Workflow `v2-ci.yml` seuil 80 % | ⚠️ Vérifier seuil e2e quotidiens |
| **FR-031 à FR-039** | 7/9 couverts | Commits terrain (pointage, checklist, photos) | ⚠️ Vérifier e2e quotidien + RTO/RPO |
| **FR-040 à FR-047** | 8/8 couverts | Derniers commits terrain (langues, alertes, UI) | ✅ Terminé |
| **FR-048** | 1/1 en cours | Domain `depense.ts`, route `/depenses`, test `depense.test.ts`, migration `0116_depenses_zones.sql` | 🟡 En cours (WIP) |
| **FR-049** | 1/1 en cours | Domain/routes en préparation (prestataires, tarifs, zones) | 🟡 En cours |
| **FR-050** | Non commencé | Pas de code visible — règles escalade messagerie | ❌ À démarrer |
| **FR-051** | 1/1 en cours | Domain `zone.ts`, route `/zones`, test `zone.test.ts`, migration DB | 🟡 En cours (WIP) |
| **FR-052** | 1/1 en cours | Domain `fec.ts`, route `/api/exports/fec/+server.ts`, test `fec.test.ts` | 🟡 En cours (WIP) |
| **FR-053** | Non commencé | "Noms de domaine ... optimisation" — besoin clarification | ❌ À démarrer |
| **FR-054 à FR-058** | Déferrés | T-14 : "à décider" (optimisation itinéraire, glisser-déposer, upsells) | 🔵 Déferrés — décision produit |

**Succès criteria (SC) :**
- SC-001 à SC-017 : plupart couverts par les commits FR correspondants
- Couverture tests CI : 90,19% / 84,19% / 95,8% / 91,2 % (seuil 80 %) — à vérifier e2e quotidiens (FR-030)

---

## 2. PLAN PRIORITAISE POUR ATTEINDRE 100%

### Phase A — Fondation (FR-001 → FR-003 + FR-012 → FR-014)
| Tâche | Dépendances | Acceptation |
|------|-------------|-------------|
| Valider `FR-001` : référence unique des tâches + journal exécution | Repos `executions_taches`, `alertes_exploitation`, `tenants.flags` | `registre-taches.ts` exposé + journal consultable |
| Finaliser `FR-002` : détection absence exécution | Moteur alerts-exploitation déjà partiel | Page erreur visible, jamais silencieuse |
| Corriger `FR-003` : contrôle absence à 2x cadence | Chronométrage tâches planifiées | Alerte si tâche en erreur > 2 cycles |
| Finaliser `FR-012` : supervision critique visible/alerter | Code `alertes-exploitation.ts` partiel | Moteur alerte + référentiel sev. vérifié |
| Finaliser `FR-013` : interrupteur env dans schema + /secrets | Variables d'environnement | `seuils-alerte.ts` utilise env déclarés |
| Finaliser `FR-014` : seuils alerte (disque, TLS, heartbeat) | `seuils-alerte.ts` partiellement implémenté | Valeurs par défaut env + override base |

### Phase B — Fiabilité & performance (FR-015 → FR-024, FR-030)
| Tâche | Dépendances | Acceptation |
|------|-------------|-------------|
| Valider `FR-015` : échecs jobs pas purge auto 180j | Scripts de purge, âge échecs | Pas de purge automatique ; ménage manuel |
| Corriger `FR-016` : journaux applicatifs supervisables | Points d'entrée journal, table plateforme | Journal consultable depuis supervision |
| Valider `FR-019` : métriques scrapees + compteurs dérivés | Metrics expose, recette e2e | Compteurs dérivés visibles |
| Finaliser `FR-022` : politique retry + disjoncteur fournisseur | Migration 0106, effets échec | Rejet idempotent, politique retry définie |
| Finaliser `FR-023` : gestion erreurs API + résumé fils sans N+1 | Journalisation API | API errors journalisées, fils résumés |
| Finaliser `FR-024` : chaque événement Stripe reçu trace/rejet | Code Stripe événement partiel | Traçabilité événement, rejeu possible |
| Corriger `FR-030` : couverture tests seuil CI + e2e quotidiens | Workflow CI, suite e2e | Couverture ≥ 80 % CI ; tests e2e au moins/jour sur main |

### Phase C — Modules métier (FR-048 → FR-053) — Work in progress ⚠️
> **Ces tâches s'appuient sur les fichiers inédits du working tree. Il faut les reviewer/commiter avant de continuer.**

| Tâche | Fichiers WIP | Acceptation |
|------|--------------|-------------|
| **FR-048** : saisie dépenses avec justificatif, catégorie, imputation bien/propriétaire, récapitulé propriétaire | `v2/src/domain/depense.ts`, `v2/tests/domain/depense.test.ts`, `v2/drizzle/0116_depenses_zones.sql`, routes `/depenses/+page.*` | Formulaire complète, justificatif attaché, imputation bien/propriétaire OK, récapitulé dans relevé |
| **FR-049** : annuaire prestataires (spécialités, tarifs, zones, contact) alimentant dispatch & entretiens | À vérifier dans `v2/src` | Liste prestataires, filtres spécialité/zone, lien dispatch/entretien |
| **FR-050** : règles escalade messagerie (délai première réponse, mot-clé urgence), alerter & tracer | ❌ Aucun code — à démarrer | Règles configurables, alerte envoyée, traçabilité |
| **FR-051** : zones opérationnelles = référentiel (logements affectés) utilisé par planning/dispatch/rapports | `v2/src/domain/zone.ts`, `v2/tests/domain/zone.test.ts`, routes `/zones/+page.*` | Liste zones, affectation logements, utilisé planning/dispatch |
| **FR-052** : export FEC à la demande d'un expert-comptable | `v2/src/domain/fec.ts`, `v2/tests/domain/fec.test.ts`, route `/api/exports/fec/+server.ts` | Export FEC générable, format comptable, déclenchable manuellement |
| **FR-053** : optimisation affichage noms de domaine... | ❌ Besoin clarification spec | À clarifier avec produit |

### Phase D — Décisions T-11 → T-14 (produit)
| Tâche | Décideur | Délai |
|------|----------|-------|
| T-11 à T-14 (FR-054 à FR-058) : optimisation itinéraire staff, glisser-déposer calendrier, upsells prévisions revenus, multi-entités | Équipe produit | Avant go-live 005, à définir dans registre `a-trancher.md` |

---

## 3. DÉLIVRABLES & CHECK-LIST "100%"

| Catégorie | Actions concret | Statut cible |
|-----------|----------------|--------------|
| **Code** | Passer en revue les 19 fichiers WIP, valider chaque FR, commiter proprement | `git status` propre, tous les FR coverts |
| **Tests** | Corriger seuils CI (FR-030), ajouter tests e2e quotidiens (FR-030), valider tests domaine (FR-048/051/052) | Couverture CI ≥ 80 %, e2e quotidiens |
| **RGPD** | Vérifier que dépenses/pointage/validation respectent base légale, minimisation, rétention, purge (FR-053 partie) | Preuve RGPD dans code |
| **Supervision** | S'assurer FR-012 (supervision critique visible) et FR-014 (seuils alerte) sont operatifs en production | Alertes actives, pas de silencieux |
| **Product** | Règler T-11 → T-14 (FR-054 → FR-058) dans registre `a-trancher.md` | Décisions enregistrées |

---

## 4. RISQUES & MITIGATIONS

| Risque | Impact | Mitigation |
|--------|--------|-----------|
| Les fichiers WIP du working tree ne représentent pas la totalité des FR (ex: FR-050, FR-053 manquants) | Retard si on suppose faux | Inventorier ce qui manque avant de commencer |
| Tests e2e quotidiens (FR-030) non configurés | Non-respect CI seuil | Ajouter workflow `.github/workflows/v2-recette-quotidienne.yml` |
| Décisions T-11→T-14 bloquent FR-054→FR-058 | Production bloquée | Consigner décisions dans registre product, même si "à décider" |
| Couverture tests CI sous seuil 80 % | Échec déploiement | Ajuster seuils ou ajouter/tests manquants |

---

## 5. PROCHAINES ÉTAPES IMMÉDIATES (Week 1)

1. **Reviewer les 19 fichiers WIP** — lister ce qui manque vs spec
2. **Finaliser FR-012 et FR-014** — seuils alerte + schema env
3. **Valider FR-030 seuils CI** — ajuster workflows si besoin
4. **Démarrer FR-050** — spécifier règles escalade messagerie avec produit
5. **Consigner décisions T-11 → T-14** — dans registre `a-trancher.md`

---

*Plan généré le 2026-11-25 — étatique par rapport au repo `C:\Users\julie\Desktop\Location courte duree`, branche `v2`.*