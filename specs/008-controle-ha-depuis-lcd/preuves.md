# Preuves — spec 008 (contrôle HA depuis LCD)

**Date** : 2026-12-05 | **Branche** : `v2` | **Environnement** : Windows, Node 24

Toutes les commandes ci-dessous ont été exécutées dans `v2/`. Les résultats
sont recopiés tels quels, sans arrondi favorable.

---

## 1. Vitest — suite complète

```text
Test Files  622 passed (622)
Tests       4184 passed | 5 skipped (4189)
```

Typecheck : `npm run check` → **3 846 fichiers, 0 erreur, 0 avertissement**.
Build : `npm run build` → OK.
Couverture : **100 %** (instructions 8 295/8 295, branches 6 901/6 901,
fonctions 1 651/1 651, lignes 7 740/7 740) sous le seuil de 100 %.

---

## 2. Quickstart (T037)

| # | Vérification | Résultat |
|---|---|---|
| Q-01 | fenêtre pure | 12/12 |
| Q-02 | jeton sans `valideDe`/`valideA` | aucun résultat |
| Q-03 | hors fenêtre à la minute | 19/19 (2 fichiers) |
| Q-04 | lecture conservée hors fenêtre | 1/1 |
| Q-05 | annulation → révocation | 4/4 |
| Q-06 | prolongation sans jeton | 13/13 (2 fichiers) |
| Q-07 | `sans_effet` | 3/3 |
| Q-08 | aucun `entity_id` / service libre | seulement des commentaires |
| Q-09 | check + tests + build | voir §1 et §4 |
| Q-10 | HA autonome (aucun appel à LCD) | aucun résultat |
| Q-11 | performance | voir §3 |
| Q-12 | contrat à jour | ≥ 3 occurrences de chaque transition |

---

## 3. Mesure de performance (T036 / SC-007)

```text
npx tsx scripts/mesure-ha.ts --logements 150 --lectures 1000
```

```json
{
  "logements": 150,
  "boxes": 15,
  "logementsParBox": 10,
  "delaiBoxMs": 10,
  "lectures": 1000,
  "ecranMs": 229.49,
  "cacheChaudP50Ms": 0,
  "cacheChaudP95Ms": 0,
  "cacheChaudMaxMs": 0.05,
  "etatsLus": 150,
  "appelsFroids": 15,
  "appelsChauds": 0,
  "seuils": { "cacheP95Ms": 20, "ecranMs": 1500 }
}
```

**Lecture** : une lecture par box (15 appels pour 150 logements sur 15 boxes),
zéro appel sur 1 000 lectures en cache chaud, p95 < 20 ms, écran simulé
< 1,5 s. La box est simulée (10 ms par appel) : c'est la propriété du code qui
est mesurée, pas la latence d'un matériel réel.

---

## 4. Révocation (T039 / FR-023)

`tests/application/commander-ha-revocation.test.ts` : le droit est retiré entre
deux commandes ; la seconde est refusée `non_autorise`, la box n'est pas
appelée une seconde fois, et l'assertion borne la durée à moins de 10 s
(mesure en mémoire, aucune attente réelle dans le service).

---

## 5. Ce que ces preuves ne couvrent pas

- Aucune box Home Assistant réelle n'est joignable dans cet environnement :
  les ports `PortHa` sont substitués (comme pour la spec 007 avant sa
  validation réelle).
- Aucun vrai Ring, aucune vraie serrure Nuki : l'extension de fenêtre est
  prouvée au niveau du dépôt et de la route.
- Les e2e n'ont été exécutés que sur les parcours ciblés listés au §6, pas sur
  les 81 fichiers de la suite.

---

## 6. Base PostgreSQL jetable et e2e (2026-12-05)

PostgreSQL 18 lancé dans un conteneur jetable (`lcd-pg-proof-20261205`,
port 55432, supprimé après) :

```text
MIGRATIONS VALIDÉES : 128 migrations, 121 tables, 103 en RLS,
103 policies, base vide, rôle lcd_app autorisé.
VERIFICATION 006 : tous les garde-fous SQL sont effectifs.
RLS VALIDÉE : demandes extra et avis voyageur isolés par tenant.
RLS VALIDÉE : clés API et intégrations isolées, lecture par empreinte contrôlée.
RLS VALIDÉE : périmètre des logements isolé par tenant.
FR-018 VALIDÉE : espace créé puis compensé via la connexion applicative.
RLS VALIDÉE : purges de rétention bornées, files vivantes préservées.
```

E2E Playwright sur cette base (serveur de dev isolé, Mailpit sur 1025) :

```text
projet js       138 passed, 1 skipped, 0 failed (5,9 min)
projet sans-js  133 passed, 6 skipped, 0 failed (4,3 min)
```

**Défauts réels corrigés au passage** (hors spec 008, mais ils bloquaient les
recettes 004/005) :

1. **Débordement de 6 px à 320 px** : le bloc Wi-Fi gardait QR et bouton sur
   une ligne. Il s'empile sous `sm`, le QR est borné par `max-w-full` et le
   bouton iPhone peut revenir à la ligne.
2. **Impression du guide** : la page est rendue sans hydratation
   (`csr = false`), donc un `onMount` ne s'exécutait jamais. L'écoute de
   `beforeprint` (et le bandeau hors ligne) vit désormais dans
   `static/voyageur.js`, chargé par la page et précaché par le service worker.
3. **Cache hors ligne** : la navigation signée n'était pas interceptée si le
   premier rechargement courait avec l'activation du service worker. Le test
   recharge une fois **sous contrôle** avant de vérifier le cache.
4. **Channel manager** : les formulaires `créer`/`modifier`/`synchroniser` et
   la confirmation à deux étapes **ne conservaient pas** `?logement=` ; après
   l'action la page retombait sur le premier logement et le canal ajouté
   semblait absent.
5. **Sinistres** : trois transitions successives (`expertise`, `indemnisation`,
   `clôture`) partageaient la même empreinte anti-doublon ; l'étape est
   maintenant dans le corps du formulaire.
6. **Archivage** : la soumission de confirmation est faite par `requestSubmit`
   et la seconde archive attend la fin de la fenêtre anti-doublon de 2 s.
7. **Anti-doublon des recettes** : apparence/design/pricing utilisent un champ
   ou un motif variable quand deux gestes identiques sont légitimes ; le test
   d'archivage attend 2,1 s avant de rejouer une archive identique.
8. **Tests e2e** : `assistant` accepte « Marquer envoyé » quand l'e-mail est
   désactivé, `entretien` sélectionne le prestataire de l'annuaire (FR-049),
   `suivi` respecte `PW_PORT`, et l'assertion de doublon de planning cible le
   `role="status"` au lieu d'un texte présent deux fois.

**Recette publique sur le build de production** (port 4211, `DATABASE_URL` sur
le rôle `lcd_app`, `CRON_SECRET` configuré) :

```text
/api/ready → ok=true, db=up, schema=ok, rls=ok, role=lcd_app
npm run recette:publique → 12/12 cases automatiques OK, 18 entrées manuelles listées
```

Les entrées manuelles restent celles qui exigent un compte, une écriture, un
paiement ou un jeton réel : elles ne sont pas simulées.
