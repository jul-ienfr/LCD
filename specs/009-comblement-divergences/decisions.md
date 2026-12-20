# Décisions — Comblement des divergences 2026-12

```text
Statut : DÉCISIONS — 11 tranchées (D8–D11 par défaut, modifiables)
Propriétaire : fondateur
Dernière vérification : 2026-12-05
Source : réponses du fondateur + specs/009-comblement-divergences/spec.md
```

## Décisions tranchées

### D1 — Mode de réservation : par logement, instantané par défaut

Chaque logement porte `mode_reservation` (`instant` ou `demande`). Les logements créés à partir de maintenant sont en **instantané** ; les logements existants restent en `demande` tant que l'hôte ne bascule pas.

**Conséquences :**
- En instantané, `/reserver` crée réservation + échéancier + échéances et redirige vers le paiement.
- En demande, rien ne change : la réservation est créée sans échéancier, à l'acceptation de l'hôte.
- L'écran de création/modification de logement expose le choix, avec un libellé clair.
- Migration M1 : `mode_reservation text default 'demande'`, puis backfill `instant` pour les logements créés après la mise en service.

### D2 — Caution par empreinte : avant le séjour, expirée après le départ

L'empreinte est prise **avant** l'arrivée pour garantir le paiement, et doit rester valable **jusqu'après le départ**. Stripe limite en pratique l'autorisation (7 jours par défaut, jusqu'à 30 jours sur certains réseaux). Le comportement retenu :

1. À la réservation, si le séjour commence dans **≤ 30 jours**, prendre l'empreinte immédiatement avec la durée d'autorisation maximale disponible.
2. Si le séjour commence dans **> 30 jours**, prendre l'empreinte **à J-30**, puis **renouveler à J-7** si la banque n'accorde pas une autorisation qui couvre le départ.
3. La capture ou la libération se fait **après le départ**, dans la fenêtre de validité restante.
4. Si aucune autorisation ne peut couvrir le départ, l'écran affiche la limite réelle et propose :
   - une **nouvelle empreinte** à J-1 ;
   - un **virement de caution** (mode existant `virement`) ;
   - une **capture immédiate** avec accord écrit du voyageur.
5. Aucune caution ne reste `recue` sans `expire_le` renseigné ; une alerte part à J-1 avant expiration.

**Conséquences techniques :**
- `cautions.expire_le` (M4) est obligatoire pour le mode `empreinte`.
- L'écran `/hote/cautions` affiche « valable jusqu'au … » et un badge si la validité ne couvre pas le départ.
- Le webhook traite `payment_intent.amount_capturable_updated`, `succeeded`, `canceled`.
- Un cron vérifie les empreintes qui expirent dans 24 h et alerte l'hôte.

### D3 — WhatsApp : configurable, plateforme ou par client, choix admin

Le canal WhatsApp est **configurable** :
- **Numéro plateforme LCD** : un seul numéro, boîte partagée, modèles approuvés. Mode par défaut.
- **Numéro par client** : chaque tenant branche son propre numéro et son propre compte Meta ; l'admin plateforme l'autorise.

**Conséquences :**
- Table `whatsapp_configs` (tenant ou plateforme) : `scope` (`plateforme|tenant`), `phone_number_id`, `token_ref` (coffre), `actif`.
- Le super-admin choisit le mode global ; le tenant peut demander un numéro dédié si le mode est autorisé.
- Le webhook reçoit `metadata.phone_number_id` et résout le tenant ou la plateforme.
- Les modèles sont gérés au niveau du compte concerné.

### D4 — Import d'annonce : navigateur automatisé

L'import passe par le **navigateur embarqué**, pas par une API partenaire :
- L'hôte fournit l'URL de son annonce.
- Le navigateur ouvre la page, lit les champs visibles (titre, description, photos, équipements) et préremplit un brouillon.
- L'hôte **valide** avant toute création.
- **Une annonce à la fois**, à vitesse humaine, sans crawl de masse, sans contournement de connexion ou de paywall.

**Conséquences :**
- Port `ImportAnnoncePort` avec un adapter navigateur et un adapter « copier-coller » de secours.
- Aucun stockage de cookie ou de session Airbnb/Booking.
- Si la page exige une connexion, l'écran le dit et propose le copier-coller ; aucun contournement.
- `import_annonces` trace `url_source`, `statut`, `donnees`, `logement_id`.

### D5 — Messages OTA : tous les canaux

L'inbox doit couvrir **tous les canaux OTA** que le fournisseur expose, plus email, SMS et WhatsApp :
- `lireMessages`/`envoyerMessage` implémentés pour chaque fournisseur qui les expose.
- Si un canal n'est pas exposé, l'inbox affiche « non disponible » et propose l'email OTA.
- Aucun appel direct à Airbnb/Booking hors fournisseur certifié.

**Conséquences :**
- `messages_canal.canal` accepte `airbnb`, `booking`, `vrbo`, `expedia`, `autre`.
- Le fil unifié regroupe par voyageur, pas par canal.
- Un test de contrat vérifie, par fournisseur, quels canaux sont réellement disponibles.

### D6 — Prix par canal : les deux modes, selon le gestionnaire

Le prix par canal est **configurable par le gestionnaire** (propriétaire ou admin) :
- **Mode règle** : prix de base + `+X %`, `-X %` ou prix fixe.
- **Mode indépendant** : prix propre au canal, sans lien avec le prix de base.

**Conséquences :**
- `canaux.prix_mode` : `base`, `pourcentage`, `fixe`.
- `canaux.prix_valeur` : centimes ou base 10000.
- Le site direct garde toujours le prix de base (ou son propre plan).
- Un changement de mode est tracé et testé.

### D7 — Mobile : PWA et natif, les deux

La cible est **PWA + push** et **app native**, pas l'un ou l'autre :
- **Phase 1** : PWA complète (manifest, installation, push VAPID, offline).
- **Phase 2** : enveloppe Capacitor autour des mêmes écrans, notifications natives, caméra pour les photos de ménage.
- Aucune réécriture d'UI : le natif embarque la PWA.

**Conséquences :**
- US10 a deux gates : « PWA installable et push » puis « app native buildée ».
- Le code reste HTML-first ; Capacitor charge le serveur ou un build local.
- Les stores exigent une revue : prévoir les captures, la politique de confidentialité, la suppression de compte.

## Décisions par défaut (D8–D11)

Ces quatre points n'ont pas reçu de réponse explicite. Ils sont tranchés avec l'option recommandée pour ne pas bloquer le plan ; ils restent modifiables tant que le lot correspondant n'est pas livré.

### D8 — Caution lointaine : autorisation étendue puis reprise

**Défaut retenu :** autorisation étendue jusqu'à 30 jours si la carte le permet ; sinon reprise à J-30, puis J-7 si nécessaire ; capture ou libération après le départ. Si aucune autorisation ne couvre le départ : nouvelle empreinte à J-1, virement, ou capture immédiate avec accord écrit.

**Débloque :** US2.

### D9 — Portée de l'automatisation navigateur : une annonce à la fois

**Défaut retenu :** une annonce à la fois, déclenchée par l'hôte, à vitesse humaine, avec validation. Pas de file de masse, pas de crawl de compte, pas de session OTA stockée. Le copier-coller reste le secours.

**Débloque :** US3.

### D10 — Quatre yeux : seuil existant

**Défaut retenu :** la validation à quatre yeux s'applique au-dessus de `SEUIL_VALIDATION_CAUTION_CENTIMES`, comme pour les sorties. En dessous, l'hôte qui a créé la caution peut capturer seul, avec audit.

**Débloque :** US2 en production.

### D11 — Mobile : PWA d'abord, natif ensuite

**Défaut retenu :** PWA + push en premier, puis enveloppe Capacitor autour des mêmes écrans. Pas de réécriture UI.

**Débloque :** le séquencement de US10.
