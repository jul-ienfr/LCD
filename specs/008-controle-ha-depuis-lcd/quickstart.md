# Quickstart — vérifications exécutables

**Feature** : `008-controle-ha-depuis-lcd`

Chaque vérification est une commande et un résultat attendu. Aucune ne demande
d'interprétation.

---

## Q-01 — La fenêtre est une fonction pure, sans base

```bash
cd v2 && npx vitest run tests/domain/ha/fenetre.test.ts
```

**Attendu** : vert. La fonction ne prend ni repository ni `db` en paramètre.

---

## Q-02 — Le jeton ne porte aucune date de séjour

```bash
cd v2 && grep -n "valideDe\|valideA\|debut\|fin" src/lib/voyageur-token.ts
```

**Attendu** : aucun résultat. Le jeton porte `tenantId`, `logementId`,
`reservationId`, `exp` uniquement.

---

## Q-03 — Hors fenêtre, l'action est refusée à la minute

```bash
cd v2 && npx vitest run -t "hors_fenetre"
```

**Attendu** : trois cas verts — 10 h 59, 11 h 00, 11 h 01.

---

## Q-04 — Le guide reste lisible après le départ

```bash
cd v2 && npx vitest run -t "lecture après départ"
```

**Attendu** : la route renvoie le guide, et aucune action n'est possible.

---

## Q-05 — Annuler révoque les accès

```bash
cd v2 && npx vitest run tests/application/annuler-reservation.test.ts
```

**Attendu** : un cas « annulation à J-3 → accès révoqué → refus à J-1 ».

---

## Q-06 — Prolonger prend effet sans réémettre de jeton

```bash
cd v2 && npx vitest run -t "prolongation"
```

**Attendu** : la fenêtre s'allonge ; aucun `creerTokenVoyageur` n'est appelé
(espion de test).

---

## Q-07 — Une commande sans effet est marquée

```bash
cd v2 && npx vitest run -t "sans_effet"
```

**Attendu** : `outcome: "sans_effet"`, jamais `performed`.

---

## Q-08 — Aucun entity_id ni service libre ne fuit

```bash
cd "Location courte duree" && \
  grep -rn "entity_id\|\.set_temperature\|services/" v2/src/application v2/src/domain | head
```

**Attendu** : aucun résultat.

---

## Q-09 — Types, tests, build

```bash
cd v2 && npm run check && npx vitest run && npm run build
```

**Attendu** : `0 errors and 0 warnings`, tous les tests verts, build OK.

---

## Q-10 — Les deux étages restent autonomes

```bash
# HA local sans LCD : une automatisation locale doit fonctionner seule
grep -rn "http://.*lcd\|api.exemple" homeassistant/packages/ | head
```

**Attendu** : aucune automatisation locale n'appelle LCD. HA fonctionne seul.

---

## Q-11 — Performance

```bash
cd v2 && node scripts/mesure-ha.mjs --logements 150 --lectures 1000
```

**Attendu** : lecture cache chaud < 20 ms p95, écran < 1,5 s.

---

## Q-12 — La doc reflète les quatre transitions

```bash
grep -c "cloturer\|prolonger\|deplacer" specs/008-controle-ha-depuis-lcd/contracts/sejour.contract.md
```

**Attendu** : au moins 3 occurrences chacune.
