# Requirements Checklist — Comblement des divergences 2026-12

```text
But : vérifier que la spec 009 est complète, mesurable et exécutable
Date : 2026-12-05
```

## Complétude

- [x] Chaque divergence de `features.csv` est rattachée à une histoire (US1–US11)
- [x] Chaque histoire a un test indépendant
- [x] Chaque histoire a au moins un scénario d'acceptation Given/When/Then
- [x] Les cas limites sont listés (webhook, expiration, opt-out, chevauchement, hors ligne)
- [x] Les exigences fonctionnelles sont numérotées FR-001 à FR-086
- [x] Les critères de succès sont mesurables (SC-001 à SC-012)
- [x] Le hors-périmètre est explicite
- [x] Les dépendances externes sont marquées EXTERNE
- [x] Les décisions ouvertes sont listées dans `research.md`

## Clarté

- [x] « PARTIEL » et « ABSENT » sont définis et utilisés de façon cohérente
- [x] Le vocabulaire métier est stable (réservation, échéance, caution, empreinte, saison, gap night)
- [x] Chaque FR dit qui fait quoi, sans ambiguïté
- [x] Les routes et fichiers existants sont nommés
- [x] Les contrats sont séparés par domaine

## Mesurabilité

- [x] Chaque SC a une valeur cible (100 %, < 2 min, < 30 min, < 3 s, 0 doublon)
- [x] Les preuves attendues sont identifiées (tests, captures, audit, payload)
- [x] Les gates sont explicites (Gate 1 à Gate 13)
- [x] Les commandes de vérification sont listées dans `quickstart.md`

## Cohérence avec le dépôt

- [x] La spec respecte la constitution (V2, HTML-first, RLS, qualité, i18n)
- [x] Les migrations sont additives
- [x] Les noms de tables et de routes correspondent au code existant
- [x] Les flags sont nommés et documentés
- [x] Les FR étendues renvoient à `specs/002-parite-lodgify` quand c'est pertinent
- [x] Aucune réintroduction de V1, `replica/`, lab ou code pompé

## Risques

- [x] Le double débit est couvert par un test de rejeu
- [x] L'expiration d'empreinte est couverte
- [x] Le hors-fenêtre WhatsApp est couvert
- [x] L'absence de messaging OTA est couverte par un refus explicite
- [x] L'import Airbnb est limité à l'assisté
- [x] Le chevauchement de saisons est couvert
- [x] Le gap night vs buffer est couvert
- [x] Le PWA iOS sans push est couvert

## Décisions

- [x] D1 mode de réservation : par logement, instantané par défaut
- [x] D2 caution : avant le séjour, expirée après le départ (autorisation étendue + reprise J-30/J-7)
- [x] D3 WhatsApp : configurable, plateforme ou tenant, choix admin
- [x] D4 import : navigateur automatisé, une annonce à la fois
- [x] D5 messages OTA : tous les canaux exposés + fallback email
- [x] D6 prix par canal : règle ou prix indépendant, selon gestionnaire
- [x] D7 mobile : PWA d'abord, natif Capacitor ensuite
- [x] D8 caution lointaine : autorisation étendue + reprise J-30/J-7 (défaut)
- [x] D9 portée de l'automatisation navigateur : une annonce à la fois (défaut)
- [x] D10 seuil quatre yeux caution : seuil existant (défaut)
- [x] D11 ordre PWA / natif : PWA d'abord, natif ensuite (défaut)

## Verdict

La spec est **complète pour planifier**. Les décisions D1–D7 sont tranchées ; D8–D11 sont tranchées par défaut et restent modifiables. US1 et US2 peuvent démarrer.
