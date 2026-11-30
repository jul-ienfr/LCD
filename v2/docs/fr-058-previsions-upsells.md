# FR-058 — Upsells, prévisions de revenus, multi-entités

## Portée

FR-058 était une option produit différée (T-14), formulée comme des
« futurs documentés, à décider ». La partie **prévisions de revenus** et
**rendement des upsells** est désormais implémentée, sans migration et sans
écriture : l'écran `/hote/previsions` est une lecture pure des tables
existantes. La partie **multi-entités** reste une décision produit : elle est
documentée ci-dessous et affichée sur l'écran, sans table ni consolidation de
groupe inventée.

## Écran `/hote/previsions`

- Accès : `admin`, `hôte`, `opérateur`, `comptable`, `commercial`
  (`super_admin` inclus par la garde) ; lien placé dans le groupe Finance de
  la navigation, sans dépasser les 7 entrées principales.
- Paramètres d'URL : `?mois=AAAA-MM` (validé, défaut mois courant) et
  `?horizon=3|6|12` (défaut 6). Le filtre de zone (`?zone=`) est repris comme
  sur les rapports.
- Contenu : KPI (CA réservé, CA total, upsells, occupation, ADR, RevPAR,
  nuits restantes), tableau mois par mois (nuits disponibles, réservées, à
  vendre, occupation, CA hébergement, upsells, total, potentiel), synthèse
  upsells, hypothèses affichées telles quelles, encart multi-entités.
- Traductions : `src/lib/i18n-previsions.ts` (fr, en, es, it, de).

## Domaine `src/domain/previsions-revenus.ts`

`calculerPrevisionsRevenus(entree)` est pur et borné :

- `moisDebut` doit être un mois valide (`AAAA-MM`) ;
- `horizonMois` est un entier entre `HORIZON_MIN_MOIS = 1` et
  `HORIZON_MAX_MOIS = 24` ;
- `nombreLogements` est un entier positif ou nul ;
- `aujourdHui`, s'il est fourni, doit être une date ISO valide.

Une entrée invalide lève une erreur explicite : un écran de prévision ne doit
jamais afficher un résultat silencieusement faux à cause d'un paramètre d'URL.

### Règles de calcul

1. **Statuts comptés** : `statutCompteEnPrevision` exclut `brouillon` et
   `annulee` ; tout autre statut (confirmee, en_sejour, terminee…) compte.
2. **Répartition du CA** : le montant d'un séjour est réparti au prorata des
   nuits réellement passées dans chaque mois :
   `CA_mois = arrondi(montant × nuits_dans_le_mois / nuits_totales)`.
   Un séjour n'est jamais imputé en bloc au mois d'arrivée.
3. **Capacité** : `nuitsDisponibles = nombreLogements × jours du mois`.
4. **Nuits futures seulement** : `debutUtile = max(aujourdHui, premier jour du
   mois)` ; `nuitsUtiles = nombreLogements × nuits entre debutUtile et la fin
   du mois`. Les nuits déjà écoulées ne sont pas proposées à la vente.
5. **Reste à vendre** :
   `nuitsRestantes = max(0, nuitsUtiles − nuits réservées futures)`.
6. **Occupation** : `nuitsReservees / nuitsDisponibles`, plafonnée à 1 en cas
   de chevauchements de données.
7. **ADR** : `CA hébergement du mois / nuits réservées` (0 sans réservation).
8. **RevPAR** : `CA total du mois / nuits disponibles`.
9. **Potentiel** : `nuitsRestantes × ADR du mois`, sans taux de remplissage
   cible inventé.
10. **Upsells** : rendement moyen
    `upsellParSejour = CA upsells historiques / séjours historiques` ;
    projection `séjours prévus dans le mois × upsellParSejour`. Un séjour
    compte s'il démarre dans la partie encore utile du mois.

### Historique d'upsells

`agregerHistoriqueUpsells(commandes, sejours)` déduplique par réservation,
ignore les montants non entiers ou négatifs, et renvoie le CA total, le nombre
de séjours de la fenêtre et le nombre de séjours ayant au moins un upsell
(taux d'attache). Les commandes sont lues via
`RapportsRepository.listerUpsellsParReservation`, qui ne retient que les
statuts `confirmee` et `livree` de `commandes_extras`, sous RLS.

### Hypothèses affichées

L'écran ne masque pas ses hypothèses : statuts comptés, prorata des nuits,
potentiel au tarif moyen, rendement upsell observé (ou absence d'historique),
et absence de date du jour le cas échéant.

## Multi-entités

Le modèle actuel est **un workspace = un tenant**, avec isolation stricte par
`tenant_id` et RLS PostgreSQL. Aucune table d'entité juridique ni de
consolidation de groupe n'existe, et FR-058 ne l'invente pas : une
consolidation multi-entités suppose des règles comptables (périmètre,
élimination des flux internes, devise, fiscalité) qui relèvent d'une décision
produit et d'une spec dédiée.

Décision retenue et affichée :

- chaque tenant ne voit que ses propres données, y compris sur les prévisions ;
- une société qui exploite plusieurs entités utilise un workspace par entité ;
- la consolidation de groupe est explicitement hors périmètre de cette
  livraison et reste ouverte à T-14.

## Tests

- `tests/domain/previsions-revenus.test.ts` : 19 cas — statuts exclus,
  horizon vide, prorata sur deux mois, exclusion brouillon/annulée,
  occupation/ADR/RevPAR, capacité multi-logements, nuits futures seulement,
  potentiel à l'ADR, réservation hors horizon ignorée, plafond d'occupation,
  projection upsell, absence d'historique, hypothèses, mois invalide, horizon
  invalide, logements négatifs, lignes corrompues ignorées, agrégation et
  déduplication des upsells.
- `tests/ergonomie/navigation.test.ts` : 56 cas, dont la cohérence des gardes
  du nouveau lien.

## Migration

Aucune. La fonctionnalité lit `reservations`, `logements`, `commandes_extras`
et `extras` sous les politiques RLS existantes.
