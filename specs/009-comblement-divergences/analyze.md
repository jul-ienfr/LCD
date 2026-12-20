# Analyze — SpecKit 009 Comblement des divergences

```text
Statut : ANALYSE — rapport de cohérence
Dernière vérification : 2026-12-05
Périmètre : spec.md, plan.md, research.md, decisions.md, data-model.md, contracts/, tasks.md
Verdict : PRÊT pour US1/US2 ; conditionnel pour US3/US5/US9
```

## 1. Chiffres

| Élément | Valeur |
|---|---|
| Histoires | 11 (US1–US11) |
| Exigences fonctionnelles | 86 (FR-001 à FR-086) |
| Critères de succès | 12 (SC-001 à SC-012) |
| Contrats | 11 |
| Migrations | 17 (M1–M17) |
| Tâches | 152 |
| Décisions | 11 (D1–D7 explicites, D8–D11 par défaut) |

## 2. Couverture par histoire

| Histoire | FR | Tâches | Gate | État |
|---|---|---|---|---|
| US1 Paiement | FR-001–010 | T040–T051 | Gate 3 | Prêt |
| US2 Caution | FR-011–018 | T060–T068 | Gate 4 | Prêt (D8/D10 par défaut) |
| US3 Onboarding | FR-019–026 | T075–T082 | Gate 5 | Prêt (D9 par défaut) |
| US4 Pricing | FR-027–035 | T090–T099 | Gate 6 | Prêt |
| US5 Inbox | FR-036–044 | T110–T120 | Gate 7 | Conditionnel Meta/fournisseur |
| US6 Guide | FR-045–052 | T130–T136 | Gate 8 | Prêt |
| US7 Avis | FR-053–059 | T145–T152 | Gate 9 | Conditionnel fournisseur |
| US8 Site/widget | FR-060–067 | T160–T167 | Gate 10 | Prêt |
| US9 Distribution | FR-068–075 | T175–T182 | Gate 11 | Conditionnel clés sandbox |
| US10 Mobile | FR-076–080 | T190–T197 | Gate 12 | Prêt (PWA d'abord) |
| US11 Académie/conformité | FR-081–086 | T200–T206 | Gate 13 | Prêt |

## 3. Constats

### 3.1 Forces

- Les deux écarts critiques (paiement, caution) ont un code existant à brancher, pas à réécrire : `ReserverDirect`, `PayerEcheance`, `GererCaution`.
- Les FR sont numérotées sans trou et sans doublon (86/86).
- Les tâches sont uniques (146/146) et rattachées à une histoire.
- Les migrations sont additives et les flags permettent un retrait sans rollback.
- Les critères de succès sont mesurables et les gates sont explicites.

### 3.2 Écarts de couverture corrigés

| # | Constat | Impact | Correction appliquée |
|---|---|---|---|
| A1 | FR-008 (page paiement sans JS) n'a pas de tâche de test dédiée | Moyen | T044b ajoutée |
| A2 | FR-033 (prix par personne visible) n'a pas de tâche d'écran dédiée | Moyen | T096b ajoutée |
| A3 | FR-052 (guide, isolation/expiration) s'appuie sur des tests existants mais aucune tâche ne le prouve | Moyen | T136b ajoutée |
| A4 | FR-059 (audit modération avis) n'a pas de tâche explicite | Faible | T152b ajoutée |
| A5 | FR-086 (source datée) n'a pas de test dédié | Moyen | T205b ajoutée |
| A6 | FR-061 (documentation widget) est couverte par T162 mais sans preuve de snippet | Faible | T162b ajoutée |

### 3.3 Incohérences détectées

| # | Incohérence | Détail | Résolution |
|---|---|---|---|
| I1 | Constitution : 5 langues ; guide : 6 langues | La constitution cite `fr,en,es,it,de` ; `guide-voyageur.ts` ajoute `nl` | Documenter `nl` comme langue guide uniquement, ou étendre la constitution |
| I2 | `SEUIL_VALIDATION_CAUTION_CENTIMES` vs seuil quatre yeux | Le seuil caution peut différer du seuil de sortie | T064 doit réutiliser la même constante que `validation-sensible` |
| I3 | `whatsapp_configs.token_ref` vs variables d'environnement | Le token doit venir du coffre, pas d'une variable en clair | T110b doit utiliser `openbot`/coffre, jamais `env` en base |
| I4 | Webhook Stripe : `checkout.session.*` et `payment_intent.*` | Deux formats d'événements, deux chemins | T045 et T062 doivent partager la même trace idempotente |
| I5 | `echeances_paiement` : unicité `(tenant, reservation, type)` | Une caution et un solde peuvent avoir le même type si mal modélisés | Utiliser des types distincts (`acompte`, `solde`, `caution`) et tester |
| I6 | Import navigateur vs CGU OTA | Le navigateur automatisé reste un risque de suspension | D9 par défaut : une annonce à la fois, validation, pas de crawl |

### 3.4 Dépendances externes

| Dépendance | Bloque | Contournement |
|---|---|---|
| Compte Meta WhatsApp | US5 | Flag off, inbound webhook prêt, email/SMS |
| Clés sandbox Beds24/Channex | US9 | Tests de contrat mockés, preuve réelle plus tard |
| API avis OTA | US7 | Import assisté + lien |
| Stripe test + webhook | US1/US2 | Mode « paiement indisponible » |
| Domaine DNS | US8 | Sous-domaine LCD en attendant |

## 4. Prêt à implémenter ?

| Lot | Prêt ? | Condition |
|---|---|---|
| US1 | **Oui** | Stripe test, T040–T051 |
| US2 | **Oui** | D8/D10 par défaut, Stripe test |
| US3 | **Oui** | D9 par défaut, navigateur embarqué |
| US4 | **Oui** | aucune |
| US5 | **Non** | compte Meta + messaging fournisseur |
| US6 | **Oui** | lib QR |
| US7 | **Conditionnel** | API avis fournisseur |
| US8 | **Oui** | DNS de test |
| US9 | **Conditionnel** | clés sandbox |
| US10 | **Oui** | PWA d'abord ; Capacitor plus tard |
| US11 | **Oui** | sources datées |

## 5. Premier sprint recommandé

1. T009 flags, T011–T017 migrations US1/US2 (M1–M7).
2. T040–T045 : brancher `ReserverDirect`, `PayerEcheance`, webhook.
3. T060–T062 : exposer `GererCaution`, webhook `payment_intent`.
4. T050 + T067 : e2e sans SQL, caution 500 € → 120 €.
5. Preuve : `npm run check`, `npx vitest run`, `npm run build`, `npm run db:check`, e2e.

**Ne pas** démarrer US5/US9 avant les comptes et clés.

## 6. Décisions restantes

Aucune décision bloquante : D1–D7 sont explicites, D8–D11 sont prises par défaut et documentées comme modifiables. Si le fondateur change D8–D11, seuls US2, US3 et US10 sont impactés.

## 7. Verdict

La spec est **cohérente et exécutable** pour le MVP (US1 + US2). Les écarts A1–A6 ont été corrigés par des tâches de preuve (T044b, T096b, T136b, T152b, T205b, T162b). Les incohérences I1–I6 sont documentées avec une résolution. Le programme peut démarrer par le paiement et la caution, puis l'onboarding.
