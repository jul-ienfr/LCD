# 05 — Locadirect

```text
Statut : CLOS — service non identifié
Dernière vérification : 2026-12-05
URL observée : aucune URL valide
Méthode : DNS, Wayback Machine, moteur de recherche, lecture des domaines candidats
```

## 1. Ce que disait la liste de novembre

Le screening du 2026-11-26 notait :

- nom cité dans la capture WhatsApp ;
- URL non lisible ;
- domaines candidats testés (`locadirect.fr`, `locadirect.com`, `locodirect.com`) sans identification du service visé ;
- statut : non vérifié.

## 2. Ce que vérifie l'analyse du 2026-12-05

| Test | Résultat |
|---|---|
| DNS `locadirect.fr` | Résout |
| Contenu de `locadirect.fr` | **Loueur d'échafaudages** du BTP (Blois, Chartres, Saint-Brieuc), créé en 2001, archive Wayback du 14/07/2026 |
| DNS `locadirect.com` | Snapshot Wayback de 2010, rien de récent |
| Recherche `Locadirect` + location saisonnière | Aucun service de location de vacances identifiable |
| Recherche `Locadirect` + réservation | Aucun résultat exploitable |
| Wayback `locadirect.fr` | Site d'échafaudages |
| Wayback `locadirect.com` | Site de 2010, hors sujet |

**Conclusion :** il n'existe pas, à ce jour, de service de location saisonnière identifiable sous le nom « Locadirect ». Le domaine `.fr` appartient à une société de location de matériel d'échafaudage. Le nom a peut-être été mal lu par l'OCR de la capture, ou désigne un service disparu, ou un service régional sans site.

## 3. Hypothèses plausibles

| Hypothèse | Vraisemblance | Vérification possible |
|---|---|---|
| Mauvaise lecture OCR d'un autre nom (ex. « Locadirect » = « Locat-direct », « Locadirect » = « Lokadirect ») | Moyenne | Comparer avec la capture d'origine en meilleure résolution |
| Service régional / associatif sans site web | Faible | Bouche à oreille, annuaires locaux |
| Service disparu avant 2026 | Moyenne | Wayback, archives de presse |
| Confusion avec « Localoge » ou « Driing » | Faible | Non |

## 4. Décision

- **Retirer Locadirect de la liste active** tant qu'aucune URL ou capture nette n'est fournie.
- **Ne pas créer de fiche REA** : il n'y a rien à observer.
- **Action demandée au fondateur** : fournir la capture d'origine ou l'URL exacte s'il l'a encore.

## 5. Ce qu'il faut retenir pour la veille

- Une liste de concurrents sans URL vérifiée produit des fiches fantômes.
- La règle « pas de fiche sans URL vivante » doit s'appliquer à toute veille future.
- Les domaines `.io`, `.com`, `.fr` changent : re-tester à chaque mise à jour.

## 6. Sources

| # | Source | URL | Date |
|---|---|---|---|
| 1 | Screening d'origine | `docs/analyses/ALTERNATIVES-RESERVATION-DIRECTE-2026-11.md` | 2026-11-26 |
| 2 | Wayback `locadirect.fr` | https://web.archive.org/web/20260714011201/https://www.locadirect.fr/ | 2026-07-14 |
| 3 | Wayback `locadirect.com` | https://web.archive.org/web/20100514152559/http://locadirect.com/ | 2010-05-14 |
| 4 | DNS `locadirect.fr` | Résolution directe | 2026-12-05 |
