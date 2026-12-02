# Checklist qualité — Exigences

**Feature**: `007-intercom-ring-lcd` | **Date**: 2026-12-01

Contrôle de la **qualité de la rédaction** des exigences. Chaque case se coche par une lecture vérifiable, pas par une impression.

## Complétude

- [ ] CHK001 — Chaque histoire a une section « Independent Test » qui ne dépend d'aucune autre histoire ? `grep -c "Independent Test"` = 6
- [ ] CHK002 — Chaque histoire a au moins 2 scénarios d'acceptation en Given/When/Then ? Vérifier US1 à US6
- [ ] CHK003 — Chaque FR est numéroté sans trou de 001 à 018 ? `grep -o "FR-0[0-9][0-9]" | sort -u | wc -l` = 18
- [ ] CHK004 — Chaque FR a un verbe normatif (DOIT / NE DOIT PAS / DOIT permettre) ? Aucun « devrait »
- [ ] CHK005 — Les entités du modèle sont toutes décrites dans « Key Entities » ? 4 entités : Site, Intercom, Porte, PorteLogement
- [ ] CHK006 — Les cas limites couvrent au moins suppression, doublon, panne réseau, donnée orpheline ? 7 cas listés
- [ ] CHK007 — Le hors-périmètre est explicite et nomme les 3 dépôts concernés ? talk, garde, matériel

## Testabilité

- [ ] CHK008 — Aucun SC n'est un adjectif seul ? Chaque SC a un chiffre ou une condition binaire
- [ ] CHK009 — Chaque SC peut être mesuré sans lire le code ? SC-004 et SC-005 passent par grep et test de contrat
- [ ] CHK010 — Les 6 motifs de refus sont-ils énumérés une seule fois et réutilisés ? `data-model.md` §6 est la source
- [ ] CHK011 — Le délai « moins de 5 minutes » de SC-001 est-il mesurable par chronomètre ? oui, test manuel T036 (à créer, cf. analyze C2)
- [ ] CHK012 — Les seuils de performance sont-ils rattachés à un contexte ? « < 2 s hors latence box » dans plan.md

## Non-ambiguïté

- [ ] CHK013 — Le mot « assistant » est-il défini une seule fois, sans deux sens concurrents ? `research.md` R11 tranche : box uniquement
- [ ] CHK014 — « Ring par site » et « Ring par logement » sont-ils définis par des lignes de tables, pas par des adjectifs ? `spec.md` §2 D5 + `data-model.md` §1
- [ ] CHK015 — `device_api_id` est-il défini comme l'unique identité d'un intercom, partout ? spec D3, research R1, data-model §2
- [ ] CHK016 — `guard_profile` a-t-il un statut explicite (effectif ou indicatif) ? **NON — voir analyze C3.** À trancher
- [ ] CHK017 — La différence entre « refusé » et « échoué » est-elle définie ? `data-model.md` §5 (transitions) + §6

## Cohérence

- [ ] CHK018 — Le vocabulaire des motifs est identique dans spec, data-model et les deux contrats ? 6 valeurs, même orthographe
- [ ] CHK019 — Les histoires P1 sont-elles toutes nécessaires au MVP ? US1, US2, US3, US4 ; US5 et US6 sont P2/P3
- [ ] CHK020 — Une histoire peut-elle être retirée sans casser une autre ? US5 et US6 sont retirables ; US1→US4 forment une chaîne
- [ ] CHK021 — La spec cite-t-elle les sources avec commit ? oui : `f2951cd`, `f6a7cae`
- [ ] CHK022 — Aucune exigence n'impose un `entity_id` ou un nom de script en entrée d'API ? vérifié, contrat §Interdictions

## Portée

- [ ] CHK023 — Le talk est-il hors périmètre, avec le dépôt qui le fournit nommé ? oui, §7
- [ ] CHK024 — La politique de garde est-elle hors périmètre, avec son dépôt nommé ? oui, §7
- [ ] CHK025 — Le choix matériel est-il hors périmètre tout en restant supporté par le modèle ? `intercom_id` nullable
- [ ] CHK026 — Le snapshot est-il explicitement exclu avec sa raison technique ? HA ≥ 2026.10, R14

**Total** : 26 contrôles. **2 en échec** (CHK011 partiel, CHK016) — traités par `analyze.md` C2 et C3.
