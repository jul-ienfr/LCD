# Périmètre de logements (utilisateurs et groupes)

```text
Statut : ACTIF
Propriétaire : exploitation
Dernière vérification : 2026-12-04
Migration : drizzle/0125_perimetre_logements.sql
Écran : /hote/perimetre
```

## Le besoin

Chaque compte de l’équipe doit avoir **sa propre vue** : un gestionnaire ne
voit et ne modifie que les logements qu’on lui confie. L’administrateur, lui,
voit et modifie tout le parc, et c’est lui qui règle les périmètres.

## Modèle

Un compte porte une **portée** (`users.portee_logements`) :

| Portée | Effet |
|---|---|
| `tenant` (défaut) | tout le parc — comportement historique, aucun compte existant ne change |
| `restreinte` | uniquement les logements nommés, directement ou par ses groupes |

Deux sources d’autorisation se recouvrent :

- `logement_utilisateurs` : un droit **direct** (compte → logement) ;
- `groupes_logements` + `groupe_logements_membres` +
  `groupe_logements_droits` : un **groupe** réunit des comptes et des
  logements.

Chaque autorisation porte un niveau : `lecture` ou `gestion`. En cas de
recouvrement, **le niveau le plus fort gagne** (`domain/perimetre.ts`) : un
groupe ne peut jamais retirer un droit direct, et un retrait de groupe ne
laisse pas de trou si le droit direct existe encore.

Règles fermes :

1. `admin` et `super_admin` restent toujours `tenant`, même si la base dit le
   contraire (`resoudrePortee`). L’écran refuse de les restreindre : un
   administrateur qui se couperait le parc se couperait aussi l’écran de
   réglage.
2. Une portée `restreinte` **sans aucun droit** ne voit rien. C’est explicite :
   restreindre est un geste volontaire, pas un accident.
3. Une erreur de lecture du périmètre referme (`restreinte` vide), jamais
   n’ouvre.
4. Un compte restreint ne crée pas de logement : il ne le verrait pas
   (`exigerPorteeTenant`).

## Application

| Écran / action | Lecture | Écriture |
|---|---|---|
| `/hote` tableau de bord | logements et séjours filtrés | — |
| `/hote/logements` | liste filtrée | création réservée à `tenant` |
| `/hote/logements/[id]` et sous-écrans (guide, calendrier, serrure) | 404 hors périmètre | `gestion` exigée |
| `/hote/planning` | logements filtrés | création, déplacement, blocages : `gestion` |
| `/hote/planning` vente suspendue | — | réservé à `tenant` |
| `/hote/menage`, `/hote/inventaire` | logements filtrés | `gestion` |
| `/hote/dispatch`, `/hote/missions` | logements filtrés | — |
| `/hote/factures` | logements, séjours et factures filtrés | émission `gestion`, relances réservées à `tenant` |
| `/hote/compta` | séjours, factures et paiements filtrés | — |
| `/hote/depenses` | logements et dépenses filtrés (les frais généraux restent à `tenant`) | `gestion` |
| `/hote/rapports`, `/hote/previsions` | mandats et séjours filtrés | — |
| `/hote/recherche` | les onze tables de la recherche sont bornées au périmètre | — |
| `/hote` compteurs (impayés, incidents, messages) | bornés au périmètre, y compris les échéances hors mois | — |
| `/hote/cautions`, `/hote/avis-voyageur`, `/hote/messages/fils`, `/hote/fils` | enregistrements filtrés par logement | `gestion` sur le logement, ou portée `tenant` pour un fil commun |
| `/hote/portes` | recherche de logements bornée au périmètre | déclaration du matériel réservée à `admin`, association et ouverture sous `gestion` |
| `/hote/demandes-extra` | demandes filtrées par logement | décision sous `gestion` |
| `/hote/annonce`, `/hote/phrases`, `/hote/onboarding`, `/hote/ha`, `/hote/import`, `/hote/messages`, `/hote/objets-trouves`, `/hote/sinistres`, `/hote/tranquillite`, `/hote/planning/canaux`, `/hote/planning/import`, `/hote/menage/photos-reference`, `/hote/menage/referentiel`, `/hote/etats-des-lieux`, `/hote/prix` | sélecteur de logement filtré | `gestion` exigée sur le logement visé |
| `/hote/avis`, `/hote/demandes`, `/hote/promotions`, `/hote/tourisme` | enregistrements filtrés par logement | `gestion` sur le logement, ou portée `tenant` pour un objet commun |
| `/api/exports/reservations`, `/api/exports/factur-x`, `/api/exports/proprio`, `/api/proprio/releve` | exports bornés au périmètre du compte connecté | — |

Les blocages manuels (spec 008) suivent le même périmètre : un gestionnaire
restreint ne pose ni ne retire un blocage hors de ses logements
(`lib/server/blocage-acces.ts`).

## Administration

`/hote/perimetre` (administrateurs uniquement) :

- changer la portée d’un compte ;
- ajouter ou retirer un droit direct (logement + niveau) ;
- créer, renommer, activer/désactiver, supprimer un groupe ;
- composer le groupe (membres) et ses logements ;
- chaque geste est tracé dans `audit_logs` (`perimetre.*`).

Les gestes destructeurs (retirer un droit, un membre, un logement de groupe,
supprimer un groupe) demandent **deux étapes** (FR-039), via le composant
`ConfirmationAction`.

## Retrait (plan de repli)

Le périmètre est **additif et inerte par défaut**. Pour revenir au
comportement d’avant :

1. repasser les comptes en `tenant` (`update users set portee_logements =
   'tenant'`), ou ;
2. retirer l’appel à `perimetreDeSession` dans les écrans concernés.

Les tables peuvent rester : elles ne sont lues que par ce module. La migration
ne supprime ni ne renomme aucune colonne.

## Limites connues

- L’export de portabilité `/api/exports/tenant` reste complet : il est
  réservé aux administrateurs et sert l’export RGPD de l’espace. Le borner
  produirait un export incomplet.
- L’API partenaires (`/api/v1/*`) reste à l’échelle du tenant : une clé
  appartient à l’espace, pas à un compte, et n’a donc pas de périmètre
  utilisateur. Le filtrage y serait un autre chantier (scopes de clé).
- La modération d’un avis et la conversion d’une demande relisent la ligne
  avant d’écrire pour connaître son logement : deux lectures de plus par
  geste, volontairement.
- Le commercial garde l’accès au tenant : sa surface (prospects, offres) n’est
  pas rattachée à un logement. Le comptable, lui, voit les agrégats filtrés
  comme les autres rôles staff.
- `proprietaire` et `presta` gardent leurs règles propres
  (`logement_proprietaires`, `prestataire_zones`), antérieures et inchangées.
