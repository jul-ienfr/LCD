# Contract — Import d'annonce

```text
Statut : CONTRAT PROPOSÉ
Version : 1
Source : specs/009-comblement-divergences/spec.md US3
```

## But

Préremplir un logement depuis une annonce existante, sans scraping, avec validation humaine.

## Flux

```
POST /hote/import/annonce/previsualiser
  -> lit le lien fourni (ou demande un copier-coller)
  -> retourne un brouillon : titre, description, photos, équipements, adresse
  -> aucune écriture

POST /hote/import/annonce/confirmer
  -> crée le logement + guide de base + messages + canal iCal proposé
  -> marque import_annonces.statut=valide
```

## Entrées

| Champ | Type | Règle |
|---|---|---|
| `url` | string? | http(s), domaine autorisé |
| `contenu` | string? | copier-coller si l'URL n'est pas lisible |
| `logementId` | uuid? | mise à jour d'un brouillon existant |

## Sorties

| Champ | Type | Règle |
|---|---|---|
| `brouillon` | object | champs récupérés + `source` |
| `champsManquants` | array | à compléter par l'hôte |
| `logementId` | uuid | après confirmation |

## Invariants

1. Aucun scraping d'un site dont les CGU l'interdisent.
2. Aucune publication automatique : l'hôte valide.
3. Un second appel avec la même URL ne duplique pas le logement.
4. Les photos importées sont copiées dans le stockage LCD, pas liées à chaud.
5. Les champs manquants sont listés, jamais inventés.

## Erreurs

| Code | HTTP | Sens |
|---|---|---|
| `IMPORT_NON_AUTORISE` | 403 | domaine/CGU |
| `IMPORT_ILLISIBLE` | 422 | lien sans contenu exploitable |
| `IMPORT_DOUBLON` | 409 | annonce déjà importée |

## Tests

- Domaine : normalisation, champs manquants.
- Application : prévisualiser, confirmer, rejouer.
- E2E : compte vide → logement prérempli → publication.
