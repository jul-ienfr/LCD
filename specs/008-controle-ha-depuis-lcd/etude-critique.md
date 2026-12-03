# Étude critique — Contrôle du Home Assistant depuis LCD

```text
Statut : ACTIF (étude)
Date : 2026-12-02
Objet : critique du plan `plan.md`, fonctionnalités manquantes, fiabilité,
        qualité, performance, modularité, maintenabilité, architecture
Source de vérité : ce fichier pour l'analyse ; le code pour l'état
```

Cette étude s'appuie sur la lecture du code existant, pas sur les intentions du
plan. Chaque constat cite le fichier qui le prouve.

---

## 1. Verdict général

Le plan est **juste sur son axe principal** (LCD décide, HA exécute, aucune
règle dupliquée) et **incomplet sur trois points bloquants** :

1. La fenêtre temporelle du voyageur est traitée comme un détail, alors que le
   jeton actuel ne la porte pas du tout.
2. Le plan suppose qu'un seul canal suffit ; or vous avez demandé deux étages
   qui doivent rester fiables **ensemble**.
3. Le modèle de permissions est en « liste de capacités » mais ne dit rien de
   la fraîcheur, du conflit entre deux acteurs, ni du retour à l'état sûr.

---

## 2. Faille majeure : la fenêtre du voyageur

### Ce que le code fait aujourd'hui

`src/lib/voyageur-token.ts` :

```
const DUREE_JOURS = 60;
exp = maintenant + 60 jours
```

Le jeton porte `tenantId`, `logementId`, `reservationId`, `exp` — et **rien sur
les dates du séjour**. Un voyageur qui reçoit son lien peut agir **60 jours**,
quel que soit son séjour.

### Ce que le plan proposait

« Résolution voyageur : réservation du jeton, dates du séjour. » C'est correct
mais insuffisant : `reservations.debut` et `fin` sont des `text` au format
`AAAA-MM-JJ`, **sans heure** (schéma `reservations`).

### La brique qui existe déjà et qu'il faut réutiliser

`src/domain/acces-serrure.ts` implémente exactement la règle demandée :

```ts
HEURE_ARRIVEE_DEFAUT = "15:00"
HEURE_DEPART_DEFAUT  = "11:00"
fenetreAcces({ arrivee, depart, heureArrivee, heureDepart })
  → { valideDe: "AAAA-MM-JJTHH:MM:00.000Z", valideA: … }
```

C'est la fenêtre du **code de serrure**. Elle doit devenir la **source unique**
de la fenêtre d'accès du voyageur, et pas seulement pour la porte.

### Règle cible, telle que vous l'avez énoncée

| Instant | Accès au logement | Accès aux informations |
|---|---|---|
| Avant `valideDe` (ex. 10 h 59) | **refusé** | guide, adresse, horaires : autorisé |
| Entre `valideDe` et `valideA` | autorisé | autorisé |
| Après `valideA` (ex. 11 h 01) | **refusé** | guide, factures, avis, support : autorisé |

C'est **deux choses distinctes** :

- `exp` du jeton : combien de temps le lien reste valable techniquement ;
- `fenetreAcces` : quand le voyageur peut agir sur le logement.

Le premier reste long (60 j ou plus). Le second est strict, à la minute.

### Correction à porter dans le plan

- Le jeton doit porter `valideDe` et `valideA` (ou être résolu côté serveur à
  chaque appel — préférable, car une réservation modifiée change la fenêtre).
- **Recommandation** : ne pas figer la fenêtre dans le jeton. La résoudre à
  chaque requête depuis la réservation, avec `fenetreAcces`. Un jeton signé qui
  embarque une date devient faux dès qu'une réservation est modifiée ou annulée.
- Le jeton doit rester le porteur de l'**identité** (`reservationId`), pas de
  la **validité temporelle**.

### Conséquence sur le modèle de permissions

La ligne `permissions_ha` du voyageur ne peut pas être statique. Elle doit être
évaluée avec l'instant courant :

```
capacitesPour(profil='voyageur', logement, reservationId, instant):
  si instant < fenetre.valideDe  → capacites_lecture_seule
  si instant > fenetre.valideA   → capacites_lecture_seule
  sinon                          → capacites_sejour
```

Et `capacites_lecture_seule` **exclut** toute action sur le logement : clim,
lumières, porte, scénarios.

### Ce qui doit être testé, explicitement

| Cas | Attendu |
|---|---|
| 10 h 59, séjour 11 h → 11 h | aucune action, informations OK |
| 11 h 00 pile | action autorisée |
| 11 h 00 côté départ | action autorisée |
| 11 h 01 | action refusée, informations OK |
| réservation annulée | aucune action, à tout instant |
| réservation prolongée | la nouvelle borne s'applique sans réémission de jeton |

Ce dernier point est le plus important : si la fenêtre est dans le jeton, une
prolongation oblige à réémettre. Si elle est résolue à chaque appel, non.

---

## 2 bis. Deuxième faille : annuler un séjour ne révoque pas le code

Constaté en suivant le chemin d'annulation.

`src/application/use-cases/annuler-reservation.ts` fait, à l'annulation :

- remboursement selon la politique ;
- annulation des échéances restantes ;
- libération des cautions ;
- passage du statut à `annulee`.

Il **ne touche jamais** aux accès serrure. Le fichier n'importe ni
`AccesSerrureRepository` ni le port serrure, et le mot `revoque` n'y apparaît
pas.

### Conséquence

Un séjour annulé garde son code actif jusqu'à sa date de fin prévue. Le
voyageur — ou toute personne ayant reçu le lien — peut encore ouvrir la porte
pendant la fenêtre du séjour annulé.

Ce n'est pas un cas théorique : une annulation est fréquente, et le code a été
posé à J-7 (`planificateur-messages.ts`, `preparerAccesArrivee`).

### Ce qu'il faut ajouter

| Action | Effet attendu |
|---|---|
| Annulation | révoquer tout accès `actif` de la réservation, immédiatement |
| Modification des dates | recalculer la fenêtre, et révoquer si le séjour devient passé |
| Séjour terminé (`valideA`) | révocation automatique, pas seulement expiration naturelle |

### Portée

Cette correction dépasse le pilotage HA : elle touche la serrure. Mais elle
partage exactement la même cause que la faille du jeton — **une validité
temporelle qui n'est pas vérifiée au moment de l'usage**. Les deux doivent être
corrigées ensemble, sinon on ferme la clim et on laisse la porte.

### Test à écrire

```
Given une réservation confirmée avec un code actif posé à J-7
When  la réservation est annulée à J-3
Then  le code est révoqué le jour même
And   `verifierAcces` refuse l'ouverture à J-1
```

---

## 3. Fonctionnalités à ajouter

### 3.1 Confort et énergie (le vrai usage quotidien)

| Fonctionnalité | Pourquoi |
|---|---|
| **Préchauffage / pré-refroidissement à J-1** | Le logement doit être à température à l'arrivée, avant que le voyageur ait le droit d'agir. C'est une capacité du **gestionnaire**, pas du voyageur |
| **Mode éco automatique au départ** | À `valideA`, la clim/chauffage repasse en éco sans intervention. Sans cela, un voyageur parti laisse la clim à 18 °C |
| **Consigne bornée par logement** | Le plan mentionne `limites` mais ne dit pas qui les fixe : le gestionnaire, dans l'écran du logement |
| **Historique de consommation** | Le propriétaire veut voir l'impact de ses consignes |

Le mode éco au départ est **le point le plus rentable** du plan : il évite une
dérive de consommation sur chaque séjour, sans aucune action humaine.

### 3.2 Ce qui manque pour que « les deux étages » restent cohérents

Vous avez dit : « certaines tâches faites directement dans HA local, mais il
faut aussi les connexions entre ».

Le plan prévoit un webhook HA → LCD, mais **pas de réconciliation**. Si un
geste est fait sur le mur pendant que LCD affiche autre chose :

| Situation | Comportement attendu |
|---|---|
| Geste local pendant que LCD est ouvert | LCD se met à jour sous 30 s, ou affiche « modifié localement » |
| LCD et HA en désaccord | HA gagne : c'est lui qui tient l'appareil |
| HA redémarre | LCD affiche « état inconnu » et non un état périmé |

**Recommandation** : ajouter un événement `etat.ecart` quand la commande LCD
n'a pas produit l'état attendu après 10 s. C'est le seul moyen de savoir qu'une
clim n'a pas obéi (mode manuel, appareil hors ligne).

### 3.3 Sécurité et traçabilité

| Manque | Recommandation |
|---|---|
| Aucune limite de débit | Une capacité `consigne_clim` doit avoir un quota (ex. 10 changements/heure) : sinon un script peut faire osciller la clim |
| Aucune confirmation sur les actions coûteuses | Ouvrir une porte et couper le chauffage ne méritent pas le même geste |
| Audit seulement côté LCD | Le journal HA local doit aussi porter l'acteur : sans cela, une enquête ne peut pas recouper |
| Pas de révocation immédiate | Révoquer un gestionnaire doit couper l'accès HA en < 10 s, comme le fait déjà la passerelle |

### 3.4 Voyageur : au-delà du séjour

Vous avez accepté que le voyageur garde l'accès aux **informations** après son
départ. Le plan doit nommer cette séparation :

| Contenu | Pendant | Après |
|---|---|---|
| Guide, adresse, horaires, WiFi | ✓ | ✓ |
| Factures, avis, support | ✓ | ✓ |
| Clim, lumières, porte, scénarios | ✓ | **✗** |

Cela demande un second niveau de capacité (`lecture_sejour`) distinct de
`lecture_totale`, et une vérification dans **chaque** route, pas seulement dans
l'écran.

---

## 4. Fiabilité

### 4.1 Un seul point de défaillance non traité

Le plan fait passer **toutes** les commandes par l'intégration HA. Si
l'intégration tombe (mise à jour, erreur Python), plus aucune commande ne passe,
alors que HA lui-même fonctionne.

**Recommandation** : prévoir un **chemin de repli** par `script.*` appelé par
l'API REST de HA (`/api/services/script/<nom>`), que `RuntimeBox` sait déjà
faire. Si `lcd.commander` est indisponible, LCD bascule sur le script. Le script
applique les mêmes bornes.

### 4.2 Idempotence incomplète

Le plan parle de `ref` idempotent. Il faut préciser **par quoi** :

- `ref` = `(logement, capacité, valeur, fenêtre de 10 s)` ;
- deux clics dans la même seconde produisent le même `ref`, donc une seule
  commande ;
- au-delà de 10 s, un nouveau `ref` est légitime (l'utilisateur a changé d'avis).

Sans cette règle, soit on bloque les vrais changements, soit on laisse passer
les doubles.

### 4.3 Panne partielle

| Panne | Aujourd'hui | Cible |
|---|---|---|
| HA lent | pas de timeout global | 5 s lecture / 10 s écriture, état `lent` affiché |
| HA muet | `enLigne: false` | idem + action désactivée dans l'UI, pas seulement une erreur au clic |
| LCD muet | HA continue | automatisations locales autonomes, à vérifier explicitement |
| Réseau coupé pendant une commande | une seule tentative (déjà correct) | idem, et l'UI affiche « issue inconnue » |

Le dernier cas mérite une mention : « issue inconnue » n'est pas un échec. Une
commande peut avoir abouti. L'UI ne doit pas afficher « échec ».

---

## 5. Performance

### 5.1 Ce que le plan ne dit pas

Le plan propose un cache de 30 s mais ne fixe aucun budget. Pour 150 logements
et 4 profils, cela veut dire :

| Métrique | Cible |
|---|---|
| Lecture d'état d'un logement (cache froid) | < 300 ms |
| Lecture (cache chaud) | < 20 ms |
| Commande aller-retour vers HA | < 2 s p95 |
| Écran `/hote/ha` avec 150 logements | < 1,5 s, rendu serveur |

### 5.2 Le piège du fan-out

Si l'écran admin affiche l'état de 150 logements et que chaque lecture appelle
HA, on produit 150 appels par rafraîchissement. À 30 s d'intervalle, c'est
5 appels/seconde en permanence.

**Recommandation** : lecture **groupée par box**. Un seul appel HA par box
(l'API `/api/states` renvoie tout), puis filtrage en mémoire. Une box sert
souvent plusieurs logements ; c'est là que le gain est réel.

### 5.3 Écriture

Les commandes sont rares (dizaines par jour). Inutile de les optimiser. En
revanche, elles doivent être **sérialisées par logement** : deux commandes de
clim simultanées produisent un état imprévisible.

---

## 6. Modularité et maintenabilité

### 6.1 Le point faible du plan : la liste de capacités

Une liste fermée de capacités est bonne pour la sécurité, mauvaise pour
l'extension : ajouter « volets » demande de toucher le domaine, l'intégration
HA, le schéma de permissions et les écrans.

**Recommandation** : une capacité est décrite en **données**, pas en code :

```yaml
# capacites.yaml (versionné, côté box)
clim:
  domaine: climate
  service: set_temperature
  attribut: temperature
  bornes: {min: 16, max: 30, pas: 1}
  delai_s: 10
```

Le code ne connaît que le **moteur** (`domaine.service`, bornes, vérification
d'état). Ajouter « volets » devient un ajout de fichier, pas un changement de
code. C'est ce qui rend le système maintenable sur 150 logements.

### 6.2 Où doit vivre cette configuration

| Emplacement | Avantage | Inconvénient |
|---|---|---|
| Dans l'intégration HA (Python) | proche de l'appareil | dupliqué si plusieurs box |
| Dans `v2` (base) | centralisé, audité | ne connaît pas les entités réelles |
| **Fichier par box, versionné, monté** (recommandé) | une source par box, relue par HA et par LCD | demande un mécanisme de synchronisation |

Recommandation : le fichier vit **sur la box**, et LCD le lit par une route
dédiée (`GET /capacites`). Une seule source, deux lecteurs.

### 6.3 Ce qui va poser problème dans un an

- `RuntimeBox.executer(boxId, commande, payload)` est trop générique : il ne
  peut pas porter les bornes ni le contrôle d'état. Il faut `commander(...)`
  typé, pas `executer` avec une chaîne.
- Le port `RuntimeBox` mélange aujourd'hui lecture d'état de la box et
  exécution. Séparer `RuntimeBox` (santé, identité) et `BoiteHA` (entités,
  capacités) éviterait un port fourre-tout.

---

## 7. Architecture : ce que je changerais

### 7.1 Un quatrième étage manquant

Le plan a trois couches. Il en manque une : **la vérification d'effet**.

```
commande → HA exécute → ??? → LCD affiche
```

Sans vérification, LCD affiche ce qu'il a *demandé*, pas ce qui *est*. Sur une
clim qui refuse (mode manuel, appareil hors ligne), l'utilisateur croit avoir
réussi.

**Recommandation** : après chaque commande, relire l'état cible à +3 s et
+10 s. Si l'état n'a pas bougé, marquer `sans_effet` et l'afficher. C'est peu
coûteux et cela transforme un mensonge en information.

### 7.2 Séparation des préoccupations

| Responsabilité | Où |
|---|---|
| Qui peut quoi, quand | `v2/domain/ha/capacites.ts` (pur) |
| Résolution des cibles | configuration versionnée par box |
| Transport vers HA | `RuntimeBox` / `BoiteHA` |
| Garde physique | script HA local |
| Preuve | `audit_logs` + journal HA |

Aucune de ces cinq responsabilités ne doit en connaître deux autres.

### 7.3 Ce que je ne changerais pas

- Le webhook signé HMAC avec anti-rejeu : solide, réutilisable tel quel.
- L'audit unique par demande : c'est la bonne granularité.
- Les motifs fermés : ils évitent le « une erreur s'est produite ».

---

## 8. Plan corrigé — ce qui change

| Élément | Avant | Après |
|---|---|---|
| Fenêtre voyageur | « dates du séjour » (vague) | `fenetreAcces` réutilisée, résolue à chaque appel, **jamais dans le jeton** |
| Annulation de séjour | ne révoque rien | révoque les accès serrure et coupe l'action sur le logement |
| Action sur logement | une capacité parmi d'autres | **refusée** hors fenêtre, lecture seule maintenue |
| Éco au départ | absent | automatisation à `valideA` |
| Capacités | liste en code | décrites en données (`capacites.yaml`) |
| Repli si intégration HS | absent | `script.*` par API REST |
| Vérification d'effet | absent | relecture +3 s / +10 s, marquage `sans_effet` |
| Lecture 150 logements | 1 appel par logement | 1 appel par box |
| Quotas | absents | par capacité, par logement, par heure |

**Estimation révisée : 15 jours** (au lieu de 11), dont 2 pour la fenêtre
voyageur et ses tests, 1 pour la vérification d'effet, 1 pour le repli.

---

## 9. Ce qui reste à trancher

1. **Qui fixe `heureArrivee` / `heureDepart` ?** Aujourd'hui : défauts 15 h / 11 h
   dans `acces-serrure.ts`, surchargeables. Sont-ils par logement ou par
   réservation ? Le plan doit le dire.
2. **Que se passe-t-il pour un séjour modifié pendant qu'il est en cours ?**
   Réponse recommandée : la fenêtre suit la réservation, à chaque requête.
3. **Le propriétaire peut-il agir pendant un séjour ?** Recommandation : lecture
   seule pendant qu'un voyageur est présent, pour éviter deux pilotes.
4. **Quota ou confirmation ?** Les deux, mais pas partout : quota sur les
   consignes, confirmation sur la porte.

---

## 10. Ce que je n'ai pas vérifié

- Le comportement d'un `climate.set_temperature` réel sur un appareil hors
  ligne : le plan suppose qu'il échoue franchement. Il peut aussi réussir en
  mettant l'état en attente.
- La latence réelle d'une box HA derrière WireGuard.
- Si `reservations.statut` exclut bien les annulées (le plan le suppose).
