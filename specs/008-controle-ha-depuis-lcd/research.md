# Phase 0 — Recherche : départ anticipé, prolongation, déplacement

**Feature** : `008-controle-ha-depuis-lcd` | **Date** : 2026-12-02

Cette recherche répond à deux questions posées explicitement : que se passe-t-il
si le voyageur **part avant** la date de fin prévue, et s'il **prolonge** son
séjour ? Elle s'appuie sur la lecture du code, chaque constat citant le fichier.

---

## 1. Ce que le modèle sait aujourd'hui

### Statuts de réservation

`src/domain/reservation.ts` :

```
"brouillon" | "confirmee" | "en_sejour" | "terminee" | "annulee"
```

### Dates

`reservations.debut` et `fin` sont des `text` au format `AAAA-MM-JJ`,
**sans heure** (`fin` est exclusive : un séjour du 1 au 5 occupe 4 nuits).

### Heures

Elles existent, mais **uniquement** pour le code de serrure :
`src/domain/acces-serrure.ts` définit `HEURE_ARRIVEE_DEFAUT = "15:00"` et
`HEURE_DEPART_DEFAUT = "11:00"`, et `fenetreAcces()` produit `valideDe` /
`valideA`.

C'est la seule expression, dans tout le code, de « le séjour commence à 15 h et
finit à 11 h ».

---

## 2. Départ anticipé

### Question

Le voyageur part le jour 3 d'un séjour prévu jusqu'au jour 5. Que devient son
accès ?

### Ce que le code fait

| Élément | Comportement constaté |
|---|---|
| Fenêtre du code serrure | calculée à la création, `valideDe` → `valideA` prévus ; **rien ne la raccourcit** |
| Jeton voyageur | `exp` = +60 jours, indépendant du séjour |
| Statut | reste `en_sejour` jusqu'à ce qu'un processus le passe à `terminee` |
| Révocation | seul `revoquerAcces` explicite l'élimine ; l'annulation de réservation ne l'appelle pas |

**Conséquence** : un voyageur parti tôt conserve l'accès au logement jusqu'à la
fin prévue. Il peut revenir, ou transmettre son lien.

### Risque concret

Un séjour se termine souvent plus tôt (vol avancé, imprévu). Entre son départ
réel et la fin prévue, le ménage intervient : le logement est accessible à
quelqu'un qui n'y habite plus, pendant que des personnes y travaillent.

### Ce que la cible doit faire

Le départ anticipé n'est pas un état du système aujourd'hui : rien ne le
signale. Il faut une **action explicite** (« le voyageur est parti »), qui :

1. passe la réservation à `terminee` avec `fin_reelle` = maintenant ;
2. révoque les accès serrure actifs ;
3. coupe les capacités `action_sejour` (clim, lumières, porte) ;
4. **conserve** les capacités de lecture (guide, factures, avis) ;
5. déclenche le mode éco et, si configuré, la préparation du ménage.

Détecter automatiquement un départ anticipé n'est pas fiable (présence
téléphone, capteur de porte) : l'action reste **humaine** (gestionnaire) ou
déclenchée par le voyageur lui-même depuis son espace.

### Décision proposée

| Cas | Réponse |
|---|---|
| Le voyageur signale son départ | `fin_reelle = maintenant`, accès coupés immédiatement |
| Le gestionnaire le fait | idem, avec acteur tracé |
| Personne ne signale | l'accès expire à `valideA` prévu (comportement actuel), dégradé mais borné |
| Départ anticipé détecté par capteur | **pas en v1** : trop de faux positifs (fenêtre ouverte, voyageur qui sort) |

---

## 3. Prolongation

### Question

Le voyageur reste 2 nuits de plus. Que devient son accès ?

### Ce que le code fait

Il n'existe **aucun** cas d'usage « prolonger ». Les briques disponibles :

| Brique | Effet | Réutilisable ? |
|---|---|---|
| `deplacer-reservation.ts` | change `debut`, **conserve la durée** (`nuitsSejour`), contrôle chevauchement et blocage | Non : il déplace, il n'allonge pas |
| `demander-extra.ts` (`depart-tardif`) | facture un départ tardif, prix indexé sur la nuit | Partiellement : le prix, pas les dates |
| `repo.deplacer(...)` | écrit de nouvelles dates | Oui pour l'écriture |

**Constat majeur** : `deplacer-reservation` écrit les nouvelles dates via
`repo.deplacer()` et **ne touche pas aux accès serrure**. Un séjour déplacé
garde donc sa fenêtre d'origine. C'est la troisième occurrence du même défaut :
la validité temporelle n'est recalculée nulle part après la création.

### Ce que la cible doit faire

La prolongation est une **écriture de dates avec contrôle**, pas un déplacement :

1. vérifier que le logement est libre sur les nuits ajoutées (séjours +
   blocages, même contrôle que `validerDeplacement`) ;
2. vérifier que la fin n'est pas déjà passée ;
3. facturer : soit un extra `nuit-supplementaire`, soit une modification de
   prix (décision commerciale, hors v2 si elle n'existe pas) ;
4. **recalculer** `valideA` du code serrure ;
5. **ne pas** réémettre le jeton voyageur : la fenêtre étant résolue à chaque
   requête, elle suit la réservation.

Le point 5 est la raison pour laquelle la décision « fenêtre jamais dans le
jeton » compte : avec un jeton qui embarque la date, prolonger exigerait de
renvoyer un lien au voyageur, avec le risque qu'il ne le reçoive pas.

### Le piège de la prolongation en cours de séjour

Si le voyageur est déjà sur place et prolonge, `valideA` reculé doit être
effectif **sans redémarrage** de quoi que ce soit. Comme la fenêtre est lue à
chaque requête, c'est immédiat. À condition de ne pas mettre la fenêtre en
cache pour 30 s sans invalidation : **la fenêtre est une donnée de fraîcheur
courte, pas une donnée cachée**.

### Décision proposée

| Cas | Réponse |
|---|---|
| Prolongation acceptée avant l'arrivée | nouvelles dates écrites, fenêtre recalculée |
| Prolongation pendant le séjour | idem, effet immédiat (aucune réémission) |
| Prolongation refusée (logement pris) | `409`, aucune écriture, fenêtre inchangée |
| Prolongation demandée après `valideA` | refusée : le séjour est terminé, il faut une nouvelle réservation |
| Départ tardif déjà facturé | la prolongation le remplace, pas de double facturation |

---

## 4. La règle commune aux trois cas

| Événement | Effet sur la fenêtre | Effet sur le jeton |
|---|---|---|
| Départ anticipé | raccourcie à `maintenant` | inchangé |
| Prolongation | allongée à la nouvelle fin | inchangé |
| Déplacement | recalculée sur les nouvelles dates | inchangé |
| Annulation | supprimée (accès révoqués) | inchangé, mais refusé au prochain appel |

**Le jeton ne change jamais. La fenêtre change toujours.** C'est le principe qui
rend les quatre cas tenables avec un seul mécanisme.

---

## 5. Conséquences sur la spec 008

- Un cas d'usage `cloturer-sejour` (départ anticipé) est requis.
- Un cas d'usage `prolonger-sejour` est requis.
- `deplacer-reservation` doit être corrigé : recalculer la fenêtre.
- `annuler-reservation` doit être corrigé : révoquer les accès.
- La résolution de fenêtre doit être centralisée dans **une** fonction, appelée
  par les cinq chemins, et testée par table de cas temporels.

Sans cette centralisation, chaque nouveau cas d'usage reproduira l'oubli.

---

## 6. Inconnues restantes

| # | Question | Impact |
|---|---|---|
| R1 | Que facture une prolongation ? | Modèle commercial, hors v2 aujourd'hui |
| R2 | Qui décide d'accepter une prolongation ? | Gestionnaire seul, ou automatique si libre ? |
| R3 | `en_sejour` est-il passé automatiquement quelque part ? | Trouvé dans `planificateur-messages` et `planificateur-pricing` en lecture, pas de transition écrite |
| R4 | Un départ anticipé doit-il rembourser ? | Politique commerciale, hors périmètre 008 |
