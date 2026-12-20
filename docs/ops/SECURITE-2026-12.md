# Revue de sécurité — décembre 2026 (spec 009, T226)

Périmètre : les ajouts de la spec 009 encore récents, en particulier l'inbox
WhatsApp (`0145_inbox_canaux`, webhook Meta, envoi texte/modèle) et la page
publique de conformité. La revue est ciblée et manuelle : `/security-review`
n'a pas pu s'exécuter depuis le répertoire de l'agent OpenBot (hors dépôt Git),
et aucun outil de scan automatique n'est installé dans l'environnement.

## Ce qui a été vérifié

| Sujet | Constat |
|---|---|
| Secrets | Aucun jeton, secret d'application ni verify token en base, dans Git ou dans les journaux. Ils vivent uniquement dans l'environnement (`WHATSAPP_API_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`). `whatsapp_configs` ne stocke que le `phone_number_id`, public par nature. |
| Signature webhook | `x-hub-signature-256` vérifiée en HMAC SHA-256 sur le corps brut, comparaison `timingSafeEqual`, format hexadécimal contrôlé. Signature absente ou invalide → 401. |
| Taille du corps | Corps plafonné à 1 Mo (en-tête et lecture réelle), réponse 413 au-delà, avant tout parsage. |
| Rejeu | Déduplication `(tenant, canal, external_id)` en base ; un rejeu Meta ne crée ni second fil ni second message. Test e2e dédié. |
| Résolution du tenant | Le webhook ne reçoit pas de tenant. La fonction `tenant_pour_phone_number_id(text)` est `SECURITY DEFINER`, `search_path` figé sur `public`, ne renvoie que les configurations actives, et n'expose aucune autre colonne. Elle est la seule lecture cross-tenant. |
| RLS | `whatsapp_configs` et `messages_canal` ont une policy d'isolation `app.tenant_id` et sont couvertes par `npm run db:test-rls` (lecture autre tenant = 0, insertion hors tenant refusée, configuration inactive non résolue). |
| Injection / XSS | Les contenus entrants sont stockés en texte et rendus par Svelte (échappement automatique). Aucun `{@html}` sur les messages. Les contenus média ne sont pas téléchargés ni affichés comme HTML. |
| SSRF / médias | Seuls l'identifiant, le type MIME et la légende du média sont conservés. Aucune URL fournie par Meta n'est appelée par le serveur, donc pas de SSRF. |
| Journalisation | `logErreur` ne journalise que `phoneNumberId` et le genre d'événement. Aucun corps de message, numéro de voyageur, jeton ou secret. |
| Consentement | Un message entrant vaut consentement WhatsApp ; un « STOP » entrant coupe le canal. L'envoi vérifie le consentement (`CONSENTEMENT_REQUIS`) et la fenêtre de 24 h (`MODELE_REQUIS`). |
| Administration | `/supervision/whatsapp` est protégé par `requireSuperAdmin`, écrit dans l'audit du tenant et ne permet pas de saisir de secret. |
| Conformité publique | Sources en HTTPS uniquement, dates validées au format calendaire, obligation masquée si la revue est échue. Aucune donnée personnelle. |

## Risques résiduels acceptés

1. **Pas de limitation de débit** sur le webhook : Meta est le seul appelant
   attendu et la signature coûte peu. Un reverse proxy peut ajouter un quota
   sans changer le code.
2. **Pas de téléchargement des médias** : l'inbox affiche `[image] légende` et
   l'identifiant Meta. Télécharger exigerait le jeton et une validation de type
   de fichier ; hors périmètre tant que le besoin n'est pas confirmé.
3. **Secret de test dans `playwright.config.ts`** : valeurs factices
   (`test-whatsapp-*`), injectées uniquement au serveur de la suite e2e, jamais
   utilisées en production.
4. **Compte Meta réel absent** : l'envoi et les modèles sont prouvés par tests
   contractuels, pas contre la sandbox Meta (T002/T182 restent ouverts).

## Preuves

- `npm run db:test-rls` : « inbox canaux et résolution webhook isolées ».
- `npx playwright test e2e/inbox-whatsapp.spec.ts` : challenge GET, signature
  invalide 401, message entrant, rejeu unique, affichage inbox (js et sans-js).
- `tests/domain/message-canal.test.ts` et
  `tests/application/recevoir-message-canal.test.ts` : parsing, fenêtre 24 h,
  opt-out, statuts, idempotence.
