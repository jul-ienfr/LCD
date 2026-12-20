# PSP alternatifs à Stripe — analyse 2026-12

```text
Statut : ACTIF — veille et décision
Propriétaire : produit
Dernière vérification : 2026-12-05
Périmètre : prestataires de paiement pour LCD (EUR, cartes, SEPA, caution, remboursements)
Sources : pages tarifs éditeurs, SDK publics, GitHub API
```

## 1. Réponse courte

- **Le moins cher pour les cartes EEE est Stancer** : 0,7 % + 0,15 € par paiement en ligne, sans abonnement, établissement de paiement agréé ACPR.
- **Stancer sait faire ce dont LCD a besoin pour la caution** : son SDK Node documente `capture: false`, le statut `to_capture` et `payments.capture()`, ainsi que le SEPA et les remboursements.
- **Mais le moins cher n'est pas automatiquement le meilleur** : il faut vérifier la durée réelle de l'autorisation, les cartes commerciales/premium, les chargebacks, le support, et surtout l'absence de payouts marketplace.
- **Aucun projet GitHub ne permet d'encaisser des cartes Visa/Mastercard gratuitement** : l'interchange et les frais de réseau sont obligatoires. Les projets « sans frais » sont soit des orchestrateurs (Hyperswitch, OwnPay), soit du crypto (BTCPay), soit du paiement bancaire (GNU Taler), pas un acquéreur carte.

## 2. Comparatif des PSP

| PSP | Carte EEE | SEPA | Capture différée | Payouts / marketplace | Points forts | Points faibles |
|---|---|---|---|---|---|---|
| **Stripe** | 1,5 % + 0,25 € (standard) ; 2,8 % premium ; 3,15 % international | Oui | Oui, manuelle + autorisation étendue | Stripe Connect | Déjà intégré, écosystème, robustesse | Plus cher que Stancer/Payplug Pro ; comptes parfois suspendus |
| **Stancer** | **0,7 % + 0,15 €** | Oui (SDK) | **Oui** (`capture: false`, `payments.capture`) | Non documenté | Le moins cher, français, ACPR, sans abonnement | Petit acteur ; durée d'autorisation à vérifier ; pas de marketplace |
| **Payplug** | 1,5 % + 0,25 € (Starter, 10 €/mois) ; 1,1 % + 0,25 € (Pro, 30 €/mois) | À vérifier | À vérifier | Non natif | Français (BPCE), onboarding simple | Abonnement, moins riche à l'international |
| **Mollie** | 1,80 % + 0,25 € | 0,35 € | Oui (`captureMode: manual`) | Mollie Connect | API simple, SEPA, bon support | Plus cher que Stripe sur carte EEE |
| **Adyen** | Interchange++ / devis | Oui | Oui | Adyen for Platforms | Acceptation, international | Onboarding lourd, minimums |
| **Checkout.com** | Devis | Oui | Oui | Oui | Entreprise | Complexe, cher |
| **Mangopay / Lemonway** | Devis | Oui | Wallet/escrow | Oui, KYC | Paiements pour owners, split | Complexité, conformité |
| **GoCardless** | Non | Oui | Non | Non | SEPA à faible coût | Pas de carte, pas de caution |
| **PayPal / Braintree** | ~2,90 % + 0,25 € | Partiel | Braintree oui | Non | Wallet connu | Cher, expérience moins maîtrisée |

Prix vérifiés le 2026-12-05 sur les pages éditeurs. Les tarifs hors EEE, premium, conversion de devise et chargeback s'ajoutent.

## 3. Le calcul qui compte

Sur une réservation de **1 000 €** :

| PSP | Frais | Économie vs Stripe |
|---|---|---|
| Stripe standard | 15,25 € | — |
| Mollie | 18,25 € | −3,00 € |
| Payplug Pro | 11,25 € + 30 €/mois | +4,00 € par paiement, abonnement à amortir |
| **Stancer** | **7,15 €** | **+8,10 €** |

Sur 100 réservations de 1 000 € par mois, Stancer économise ~810 €/mois vs Stripe. Sur de petits volumes, le coût d'intégration et de réconciliation peut dépasser l'économie.

## 4. Pourquoi ne pas basculer uniquement sur Stancer

1. **Caution** : la capture différée est confirmée, mais la durée de l'autorisation (7 jours ? 30 jours ?) doit être prouvée en sandbox. Si elle ne couvre pas le départ, la caution casse.
2. **Cartes commerciales/premium** : Stancer indique que si l'interchange dépasse sa commission variable, il facture l'interchange + 10 %. Le 0,7 % n'est donc pas universel.
3. **Payouts** : aucun payout marketplace documenté. Si LCD encaisse pour les propriétaires, il faut Stripe Connect, Mangopay ou Lemonway.
4. **Support et continuité** : un PSP moins cher a moins de marge pour le support ; une panne ou un gel de compte bloque les réservations.
5. **Migration** : le code est stripe-shaped (`payment_intent.*`, `cs_`/`pi_`, `empreinte_id`). Il faut un adaptateur, un webhook, des tests et une réconciliation.
6. **Concentration** : un seul PSP = un seul point de panne. Garder Stripe en secours ou en secondaires.

## 5. Projets GitHub « PSP sans frais »

| Projet | Étoiles | Licence | Langage | Ce que c'est | Verdict LCD |
|---|---|---|---|---|---|
| **juspay/hyperswitch** | 45 967 | Apache-2.0 | Rust | Orchestrateur de paiements : une API vers Stripe, Adyen, etc., routage intelligent, retries, vault, réconciliation | Le plus sérieux, mais **pas un PSP** : les frais des acquéreurs restent. Utile si multi-PSP, pas maintenant |
| **juspay/hyperswitch-prism** | 1 397 | Apache-2.0 | Rust | Bibliothèque multi-processeurs | Même logique, plus léger |
| **own-pay/OwnPay** | 225 | AGPL-3.0 | PHP | Passerelle self-hosted, 120+ gateways, ledger, marque blanche ; beta 0.2 | Intéressant mais beta, AGPL, et dépend des gateways sous-jacents |
| **btcpayserver/btcpayserver** | 7 948 | MIT | C# | Paiement Bitcoin self-hosted, sans frais | Uniquement crypto, pas carte/SEPA |
| **GNU Taler** | — | Logiciel libre | C++ | Paiement électronique libre, sans frais de plateforme | Nécessite un exchange/banque, pas un PSP carte |
| **malwarebo/conductor** | 39 | MIT | — | « Smart payment switch » | Trop petit, à auditer |
| **velixio/paymux** | 5 | Apache-2.0 | Go | Orchestrateur self-hosted, Inde (Razorpay, UPI) | Hors Europe |

**Conclusion GitHub** : il n'existe pas de PSP carte open source à frais nuls. Hyperswitch est le seul projet mature pour **orchestrer** plusieurs PSP et potentiellement réduire les coûts par routage, mais il ajoute Rust + Postgres + Redis + ops et ne supprime pas l'interchange.

## 6. Recommandation

1. **Garder Stripe** comme PSP par défaut : caution, remboursements, Connect, webhooks déjà branchés.
2. **Ajouter Stancer comme challenger tarifaire** pour les paiements carte des logements sans payout propriétaire :
   - audit sandbox : capture différée, durée de hold, 3DS, capture partielle, remboursement, webhook, chargeback ;
   - si la durée couvre le départ, router les cartes EEE vers Stancer et garder Stripe pour le reste ;
   - sinon, l'utiliser seulement pour les acomptes/soldes, pas pour la caution.
3. **Mollie** comme second choix si Stancer ne convainc pas : SEPA 0,35 €, capture manuelle, Connect.
4. **Hyperswitch** uniquement si le multi-PSP devient un besoin réel (routage, failover, réconciliation multi-acquéreurs). Pas pour un premier lot.
5. **Mangopay/Lemonway** si LCD porte les fonds des propriétaires et doit les reverser.

## 7. Ce qu'il faudrait modifier dans LCD

- Port `Paiement` générique : `autoriser`, `capturer`, `rembourser`, `lireWebhook`, `creerSession`.
- Colonne `provider` sur `paiements` et `cautions` ; remplacer `empreinte_id` par `provider_ref`.
- Un webhook par PSP, avec vérification de signature et mapping des statuts.
- Un flag par tenant ; jamais deux PSP sur la même réservation.
- Tests de contrat sandbox et réconciliation.

## 8. Implémentation crypto

Le lot « paiements crypto + multi-PSP » est codé (2026-12). **BTCPay Server** est retenu : self-hosted, API Greenfield (facture EUR, redirection, webhook signé `BTCPay-Sig`), sans frais de plateforme. Le **multi-PSP** se règle par `PSP_ACTIFS` (ex. `stripe,btcpay`) : seuls les PSP à adaptateur branché sont retenus. **Stancer** dispose désormais d'un adaptateur API v2 (`paiement-stancer.ts` : intention hébergée, capture, annulation, remboursement, webhook `Stancer-Signature`) et d'une route `/api/stancer/webhook`, mais il reste **désactivé dans `PSPS`** : la capture partielle n'est pas documentée et la preuve sandbox (T183) manque. **Mollie reste non implémenté.**

Côté données : champs `fournisseur` et `crypto_*` sur `paiements` (migration 0132), conversion EUR sans flottant, use case `TraiterPaiementCrypto`, route `/api/btcpay/webhook` idempotente. L'**export comptable v2** ajoute les colonnes crypto et isole les actifs numériques (`512500`) des frais réseau (`627000`).

Limites : aucun sandbox BTCPay réel, pas de remboursement crypto automatique, pas de calcul de plus-value ; validation expert-comptable à faire (T187). Détail : `docs/ops/CRYPTO-COMPTA.md`.

## 9. Sources

- Stripe FR, tarifs : https://stripe.com/fr/pricing (2026-12-05)
- Mollie FR, tarifs : https://www.mollie.com/fr/pricing (2026-12-05)
- Payplug, tarifs : https://www.payplug.com/fr/tarifs/ (2026-12-05)
- Stancer, tarifs : https://www.stancer.com/fra/fr/tarifs/ (2026-12-05)
- Stancer Node SDK, capture différée : https://github.com/feelautom/stancer-node (2026-12-05)
- Hyperswitch : https://github.com/juspay/hyperswitch (2026-12-05)
- OwnPay : https://github.com/own-pay/OwnPay (2026-12-05)
- BTCPay Server : https://github.com/btcpayserver/btcpayserver (2026-12-05)
