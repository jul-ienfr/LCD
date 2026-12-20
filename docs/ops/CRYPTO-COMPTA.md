# Paiements crypto et comptabilité

```text
Statut : ACTIF — premier lot
Périmètre : BTCPay Server, paiements de réservation, export comptable v2
Dernière mise à jour : 2026-12-05
```

## 1. Ce qui est branché

- **BTCPay Server** self-hosted via son API Greenfield : création d'une facture en EUR, redirection vers la page de paiement, webhook signé.
- **Multi-PSP** : `PSP_ACTIFS` liste les prestataires actifs (`stripe,btcpay`). Les adaptateurs Stancer et Mollie sont déclarés mais pas encore implémentés.
- **Mode de paiement `crypto`** dans les paiements, avec actif, réseau, montant crypto, taux EUR, date du taux, source, txid, adresse, confirmations, statut et frais réseau.
- **Export comptable v2** : colonnes `fournisseur`, `actif_crypto`, `montant_crypto`, `taux_eur`, `txid`, `reseau`, `statut_crypto`.
- **Comptes** : `512500` (actifs numériques), `627000` (frais réseau), `411000` (clients). Le paiement est valorisé en EUR à la date du paiement ; les frais réseau sont isolés.

## 2. Configuration

```dotenv
PSP_ACTIFS=stripe,btcpay
BTCPAY_URL=https://btcpay.example.org
BTCPAY_STORE_ID=...
BTCPAY_API_KEY=...
BTCPAY_WEBHOOK_SECRET=...
```

Dans BTCPay :

1. Créer un store et une clé API avec les droits `btcpay.store.cancreateinvoice` et `btcpay.store.canviewinvoices`.
2. Ajouter un webhook vers `https://lcd.example.org/api/btcpay/webhook`, secret = `BTCPAY_WEBHOOK_SECRET`, événements `InvoiceSettled`, `InvoiceExpired`, `InvoiceInvalid`.
3. Vérifier que la devise du store est EUR et que le taux est fourni par BTCPay.

## 3. Flux de paiement

1. Le voyageur clique « Payer en crypto » sur `/reserver/<ref>`.
2. Le serveur crée une facture BTCPay avec `metadata.tenant_id`, `echeance_id`, `reservation_id`.
3. BTCPay affiche le montant crypto et le taux ; le voyageur paie.
4. Le webhook vérifie `BTCPay-Sig`, lit la facture et ses moyens de paiement, puis enregistre un `paiement` `mode=crypto`, `fournisseur=btcpay`.
5. L'échéance est marquée payée ; la réservation suit son statut normal.
6. L'export comptable valorise le paiement en EUR et isole les frais réseau.

## 4. Règles comptables

- **Valorisation** : montant EUR de la facture (prix de vente), pas la valeur de marché au jour de l'encaissement. Le taux et la quantité crypto sont conservés pour la traçabilité.
- **Frais réseau** : débit `627000`, crédit `512500` ; le compte crypto est débité du net.
- **TVA / taxe de séjour** : inchangées, calculées sur la facture en EUR.
- **Remboursement crypto** : pas d'automatisme. Créer un avoir, rembourser manuellement, puis enregistrer un paiement négatif ou une écriture d'extourne selon la méthode comptable retenue.
- **Plus/moins-value** : non calculée automatiquement. Si l'entreprise conserve la crypto, la variation de valeur doit être traitée séparément (compte de résultat et inventaire). Faire valider par l'expert-comptable.
- **Conversion** : le taux BTCPay est la source ; `source_taux=btcpay`. Pour une saisie manuelle, `source_taux=manuel`.

## 5. Export

`GET /api/exports/comptable?mois=AAAA-MM` produit le CSV v2. Les colonnes crypto sont vides pour les paiements fiat. Le numéro de pièce reste la référence du paiement ; le txid est une colonne distincte.

## 6. Limites et points à valider

- Pas de test avec un vrai BTCPay dans ce lot : le sandbox et le webhook réel restent à faire.
- Pas de remboursement crypto automatique.
- Pas de gestion de portefeuille custodian : BTCPay reste self-hosted, la clé du wallet est hors application.
- Pas de calcul de plus-value latente.
- Les cartes commerciales/premium et la durée de hold Stancer restent à auditer (spec 009, T183).
