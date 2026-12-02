# Portes et intercoms (spec 007) — exploitation

Ce document dit ce que le code fait, où vit chaque réglage, et ce qui reste à
faire côté Home Assistant. La spec fait foi : `specs/007-intercom-ring-lcd/`.

## Le modèle en une phrase

Un **site** porte une **box** Home Assistant ; un site contient des
**intercoms** (appareils Ring, identifiés par leur `deviceApiId`) ; une
**porte** est l'unité qu'on autorise, et `portes_logements` dit quel logement
peut l'ouvrir.

```
lcd_sites ⊃ intercoms ⊃ portes ↔ portes_logements ↔ logements
```

Les deux topologies demandées sont deux remplissages de la même table :

| Topologie | Lignes |
|---|---|
| Ring par site (hall partagé) | 1 intercom, 1 porte `hall`, N lignes d'autorisation |
| Ring par logement | N intercoms, N portes, 1 ligne chacune |
| Mixte | les deux en même temps |

Aucune branche de code ne distingue les cas : c'est une jointure.

## Où vit chaque chose

| Besoin | Emplacement |
|---|---|
| Déclarer un site, un intercom, une porte, associer des logements | `/hote/portes` (cinq langues) |
| Ouvrir une porte | `POST /api/portes/ouvrir` — corps `{logementId, porteId, confirme: true}` |
| Recevoir un événement de la box | `POST /api/ha/evenements` (signature HMAC) |
| Règles d'autorisation | `v2/src/domain/portes/politique-ouverture.ts` (pur, testable) |
| Séquence d'ouverture | `v2/src/application/services/ouvrir-porte.ts` |
| Accès base | `v2/src/infrastructure/db/repositories/portes-repository.ts` |
| Audit | table `audit_logs`, `action: porte.ouverture` |
| Migration | `v2/drizzle/0122_sites_intercoms_portes.sql` |

## Ce que le code garantit

- **Refus avant réseau** : un couple (logement, porte) non autorisé est refusé
  par une requête unique sous RLS, avant tout appel à la box.
- **Un seul chemin** : l'ouverture appelle `scriptCible` (un nom logique), qui
  est le script gardé de Home Assistant. Aucun `entity_id` ne descend dans V2.
- **Une ligne d'audit par demande**, refus et échec compris.
- **Pas de réessai** sur échec réseau : une écriture sans idempotence peut avoir
  abouti, un second appel ouvrirait deux fois.
- **Isolation tenant** : deux tenants, deux `box_id` valides, aucun échange
  possible (test d'intégration réel).

## Ce qui reste à faire côté Home Assistant

Le dépôt RING a été paramétré par porte et par logement, mais rien n'a été
exécuté sur une box :

1. Poser `script.lcd_ouvrir_porte` comme cible (`scriptCible`) : c'est le point
   d'entrée stable appelé par V2, qui délègue à `script.unlock_front`.
2. Renseigner `door_button` à l'installation : c'est le seul endroit où le
   bouton Ring est écrit (Q-03 de RING).
3. Le profil de garde (`guard_profile`) est **indicatif** : les entités de
   politique RING restent globales, donc deux portes de profils différents
   partagent le même cooldown tant que la préfixation par porte n'est pas faite.
4. Le webhook sortant (`ha/rest_commands/lcd_webhook.yaml`) n'est pas signé :
   Home Assistant ne permet pas `!secret` dans un template. Trois options sont
   documentées dans ce fichier ; sans `HA_WEBHOOK_SECRET` posé côté LCD, la
   route refuse les appels.

## Variables d'environnement

| Variable | Rôle |
|---|---|
| `BOX_RUNTIME_CONFIG` | Configuration des box, **repli** quand aucun site n'est déclaré |
| `HA_WEBHOOK_SECRET` | Secret du webhook entrant ; absent = route en 503 |

Les jetons de box ne sont jamais en base ni en clair : les tables portent des
références (`jetonRef`, `compteRingRef`) vers le coffre.

## Vérifier après un changement

```bash
cd v2
npm run check          # types
npx vitest run         # suite complète
npm run build          # build production
npm run db:check       # cohérence des migrations
npm run db:test-migrations
```

Les tests d'intégration `tests/infrastructure/portes-repository.test.ts`
parlent à PostgreSQL : sans base joignable, ils s'ignorent au lieu d'échouer.
