# FR-054 — Connexion par lien magique

## Objectif

Permettre à un utilisateur déjà invité de se connecter sans mot de passe, en
recevant par e-mail un lien à usage unique. Le lien n'est jamais une porte
d'entrée pour créer un compte : il sert uniquement un compte existant.

## Comportement

| Point | Valeur |
| --- | --- |
| Plugin | `better-auth/plugins` → `magicLink` |
| Durée de validité | 15 minutes (`expiresIn: 60 * 15`) |
| Création de compte | Désactivée (`disableSignUp: true`) |
| Rafale par e-mail | 5 demandes / 60 s (`rateLimit`) |
| Rafale par IP | 5 essais / 60 s (compteur applicatif + table d'essais) |
| Anti-énumération | Réponse identique pour un e-mail connu ou inconnu |
| Captcha | Exigé comme pour la connexion par mot de passe |
| Redirection | `/login/retour`, puis tableau de bord selon le rôle |

### Chaîne de traitement

1. `POST /login?/magic` (`src/routes/login/+page.server.ts`).
2. Normalisation de l'e-mail (`trim().toLowerCase()`) et validation par
   expression régulière.
3. Vérification du captcha et du compteur d'essais par IP ; dépassement →
   `429` avec message localisé.
4. `auth.api.signInMagicLink({ body: { email, callbackURL: "/login/retour" } })`.
5. `sendMagicLink` délègue à `envoyerLienMagique` (`src/lib/server/magic-link.ts`),
   qui compose l'e-mail texte + HTML et l'envoie par le transport SMTP existant.
6. L'utilisateur clique le lien : Better Auth vérifie le jeton, crée la session,
   puis redirige vers `/login/retour`.
7. `src/routes/login/retour/+page.server.ts` lit `locals.session` et redirige
   vers `destinationRole(role)` ; sans session → `/login?erreur=session`.

### Anti-énumération

`signInMagicLink` lève `BAD_REQUEST` aussi bien pour un e-mail inconnu que pour
un e-mail désactivé. L'action intercepte ce cas et renvoie `{ magicOk: true }`,
exactement comme pour un envoi réussi. Un `TOO_MANY_REQUESTS` est le seul cas
distingué, car il ne dépend pas de l'existence du compte.

### Sécurité

- Le jeton est stocké haché par Better Auth dans `verification` et consommé à
  la première utilisation.
- `disableSignUp` empêche la création d'un compte via un lien magique.
- Le lien expire en 15 minutes et n'est pas réutilisable.
- Les tentatives sont journalisées via `logErreur("auth.magicLink", …)` en cas
  d'erreur serveur, sans exposer l'e-mail dans les logs.

## Interface

`src/routes/login/+page.svelte` ajoute une section « Connexion sans mot de
passe » avec :

- champ e-mail, bloc captcha, bouton d'envoi ;
- confirmation « Si un compte existe, un lien vient d'être envoyé » ;
- messages d'erreur localisés (`trop`, `indisponible`, `emailInvalide`).

Les libellés sont dans `src/lib/i18n-staff.ts` (fr, en, es, it, de) :
`lienMagiqueTitre`, `lienMagiqueIntro`, `lienMagiqueEnvoyer`,
`lienMagiqueEnvoye`, `lienMagiqueEmailInvalide`, `lienMagiqueTrop`,
`lienMagiqueIndisponible`.

## Configuration

Aucune variable nouvelle n'est requise au-delà du transport SMTP déjà utilisé
par les invitations (`SMTP_*`). Sans SMTP configuré, `creerEmailSmtp()` applique
le comportement existant de repli et l'action renvoie `indisponible`.

## Tests

- `npm run check` : 0 erreur, 0 avertissement.
- `npm test` : suite complète verte (339 fichiers).
- Parcours manuel : demande avec e-mail connu → e-mail reçu → clic → session
  créée → redirection selon le rôle. Demande avec e-mail inconnu → même
  message, aucun e-mail.

## Hors périmètre

- Lien magique pour les clients finaux (voyageurs) : non prévu, les voyageurs
  accèdent par le portail de séjour.
- Révocation manuelle d'un lien déjà émis : couverte par l'expiration à
  15 minutes.
