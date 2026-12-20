# Contract — Widget et site direct

```text
Statut : CONTRAT PROPOSÉ
Version : 1
Source : specs/009-comblement-divergences/spec.md US8
```

## But

Intégrer le moteur de réservation en iframe, bouton ou flottant, et finaliser le site direct (pages, domaine, comparateur).

## Widget

```html
<script src="https://lcd.example/widget.js"
        data-tenant="slug"
        data-mode="button|floating|iframe"
        data-theme="light|dark"
        data-label="Réserver"></script>
```

| Mode | Comportement |
|---|---|
| `iframe` | iframe inline (existant) |
| `button` | bouton qui ouvre une modale iframe |
| `floating` | bouton flottant en bas à droite |

Paramètres transmis : `utm_source`, `utm_medium`, `utm_campaign`, `code`.

## Site

| Route | Rôle |
|---|---|
| `/site/[slug]` | page publique |
| `/site/[slug]/blog` | articles |
| `/site/[slug]/faq` | FAQ |
| `/site/[slug]/[ville]` | page locale |
| `/api/domaine` | vérification DNS |
| `/api/widget` | rendu iframe |

## Comparateur

- Affiche le prix direct et le prix OTA **si connu**, avec source et date.
- Si le prix OTA est inconnu : « comparaison indisponible », jamais un prix inventé.
- Le calcul est fait côté serveur, pas dans le navigateur.

## Invariants

1. Le widget ne charge pas plus de 10 Ko gzip.
2. Le mode bouton/flottant est accessible au clavier.
3. Le domaine est vérifié avant activation.
4. Le site reste HTML-first et 6 langues.
5. Le comparateur ne stocke pas de prix OTA non sourcé.

## Erreurs

| Code | HTTP | Sens |
|---|---|---|
| `TENANT_INCONNU` | 404 | slug |
| `DOMAINE_NON_VERIFIE` | 409 | DNS |
| `PRIX_OTA_INCONNU` | 200 | comparateur masqué |

## Tests

- Contrat widget : 3 modes, thème, attribution.
- E2E : intégration bouton, domaine, comparateur.
