# Recette datée — décembre 2026 (spec 009, T229)

Relevé des preuves exécutées sur la base locale, dernière passe le 2026-12-11.
Les chiffres datent de la dernière exécution complète ; les preuves externes
(Stripe réel, Meta, fournisseurs, Stancer, BTCPay) restent explicitement
manquantes.

## Commandes et résultats

| Commande | Résultat |
|---|---|
| `npm run check` | 4 073 fichiers, 0 erreur, 0 avertissement |
| `npx vitest run` | 669 fichiers, 4 693 réussis, 5 ignorés, 0 échec |
| `npm run test:coverage` | 100 % : instructions 9 592/9 592, branches 8 131/8 131, fonctions 1 912/1 912, lignes 8 899/8 899 ; gate CI OK |
| `npm run build` | OK (adapter-node) |
| `npm run db:check` | OK |
| `npm run db:test-rls` | OK, dont « inbox canaux et résolution webhook isolées » |
| `npx playwright test e2e/inbox-whatsapp.spec.ts` | 2/2 (js et sans-js) |
| `npx playwright test e2e/conformite-publique.spec.ts` | 2/2 (js et sans-js) |
| `npx playwright test e2e/site-blog-faq.spec.ts` | 2/2 (js et sans-js) |
| `npx playwright test e2e/reservation-directe-paiement.spec.ts` | 8/8 (js et sans-js, réservation créée par l'UI) |
| `npx playwright test e2e/reservation-instantanee.spec.ts e2e/reservation-directe.spec.ts` | 4/4 (js et sans-js) |
| `npx playwright test e2e/assistant.spec.ts` | 2/2 avec `EMAIL_ENABLED=false` (sans SMTP local) |
| `npx playwright test e2e/demande-sejour.spec.ts` | 10/10 avec `ENQUIRY_ENABLED=true` |
| `npm run audit:a11y:public` | 26 routes, 0 violation, gate OK |
| `npm run audit:a11y:staff` | 90 routes, 0 violation, gate OK |
| `npm run audit:cibles` | 4 routes, 0 cible < 44 px, 0 débordement |
| `npm run audit:js` | 1 618 Ko, chunk max 70,2 Ko — budgets 1 800/80 Ko OK |
| Lighthouse 13 (desktop, build prod) | performance 99, accessibilité 100, bonnes pratiques 100, SEO 100 ; LCP 1,0 s, TBT 0 ms, CLS 0,002 |

## Parcours couverts par e2e (extraits)

- Réservation directe : demande et instantanée, calendrier, prix, capacité.
- Caution par empreinte : historique, capture, libération.
- Import d'annonce et onboarding.
- Guide voyageur : QR, PDF, recommandations, message, hors ligne, isolation.
- Avis externes et cron J+1/J+7.
- Widget, tarifs, blog/FAQ/villes.
- Inbox WhatsApp : challenge, signature invalide, message entrant, rejeu.
- Conformité publique : obligations et sources datées.

## Preuves externes manquantes (blocages)

| Tâche | Ce qu'il faut fournir | État du code |
|---|---|---|
| T008/T067 Stripe | Clés `sk_test_…` + `whsec_…`, `stripe listen` | Prêt ; capture/remboursement à exécuter |
| T002 Meta WhatsApp | Compte Business, `phone_number_id`, jeton, secret d'app, 3 modèles approuvés | Prêt ; réception testée, envoi à prouver |
| T175/T182 Fournisseurs OTA | Compte sandbox Beds24/Channex/Smoobu/HostPort/Nobeds | Contrats de capacités verts, push réel à prouver |
| T183/T184 Stancer | Compte Stancer (clé `stest_…`), webhook créé | Adaptateur API v2 écrit et testé ; non activé |
| T187 BTCPay | URL, store ID, clé API, secret webhook, validation comptable | Prêt ; facture/webhook réels à prouver |
| T197 Capacitor | SDK Android (ou Xcode), décision de publication stores | Non démarré ; Java 21 présent, pas de SDK |

Les tests de contrat ne remplacent pas ces preuves : ils vérifient la forme des
appels, pas l'acceptation par le fournisseur.

## Reste technique interne (sans compte externe)

- **T042/T050** : faits le 2026-12-10. La réservation et ses échéances sont
  écrites dans une transaction (`creerAvecEcheances`), et l'e2e paiement crée
  la réservation par le formulaire public. Preuve DB : une échéance invalide
  annule la réservation ; cas valide : 1 réservation + 2 échéances.
- **T067** : l'e2e caution vérifie l'UI (500 € → capture 120 € → libération),
  mais la capture réelle exige une clé Stripe sandbox.
- **T146** : l'import d'avis passe par l'extranet ; l'API fournisseur exige un
  compte OTA de l'utilisateur.
- **Relecture native i18n** : paquet CSV prêt pour `pl`, `zh-CN`, `ar` et `uk`
  dans `v2/exports/i18n/relecture-native-2026-12/` (archive
  `relecture-native-LCD-2026-12.zip`), avec 627 clés invité et 3 330 clés staff
  par langue. Aller-retour testé : une valeur modifiée puis importée, catalogue
  restauré, CSV ré-exporté propre. Corrections évidentes appliquées :
  `codeExemple` dans onze locales, messages d'audit anglais, et pluriels
  comptables/expiration allemands et italiens. Une relecture par un locuteur
  natif reste nécessaire avant publication.
- **E2E complet** : la suite complète (298 tests) n'a pas été menée à son terme
  dans cette passe, faute de temps machine. Les parcours ciblés listés plus haut
  sont verts ; un run complet reste à relancer avant une mise en production.
