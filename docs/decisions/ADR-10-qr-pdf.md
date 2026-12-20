# ADR-10 — Guide voyageur : QR `qrcode`, PDF `pdf-lib`

```text
Statut : ACCEPTÉ
Date : 2026-12-06
Décideur : technique
Source : spec 009, US6 ; tâche T007
```

## Contexte

Le guide voyageur doit être partageable par un QR code imprimé et exportable en
PDF, sans dépendre d'un service externe ni d'un navigateur headless côté
serveur. Les liens de guide sont signés (HMAC, durée limitée) et ne doivent
jamais exposer les données d'un autre séjour.

Contraintes :

- licences permissives (MIT) compatibles avec un déploiement auto-hébergé ;
- génération serveur, testable hors navigateur ;
- aucune donnée personnelle dans le PDF ;
- taille raisonnable, pas de police exotique à embarquer.

## Décision

1. **QR** : `qrcode` 1.5.4 (MIT). Il produit un PNG en mémoire (data URL) et un
   SVG si besoin, sans réseau ni service tiers. Le contenu est un lien signé
   `creerLienGuide` ; le QR ne contient aucune donnée personnelle en clair.
2. **PDF** : `pdf-lib` 1.17.1 (MIT). Il compose un A4 côté serveur avec les
   polices standard, les sections dans l'ordre de la langue active et un pied
   de page. Aucun navigateur headless, donc pas de Chromium à maintenir en
   production.
3. **Rendu** : le HTML reste la source d'affichage ; le PDF est une projection
   du même contenu, pas un second modèle éditorial.
4. **Sécurité** : la route PDF exige une session hôte et le logement du tenant ;
   le QR public utilise le jeton signé, vérifié avant tout chargement.

## Conséquences

- Les deux bibliothèques sont déjà des dépendances directes (`package.json`),
  testées par l'e2e `guide-qr-pdf` (PNG du QR, en-tête `%PDF`).
- Un futur export plus riche (photos, polices) devra rester borné : pas
  d'embarquement d'images non validées ni de HTML arbitraire.
- Le PDF ne remplace pas la page publique pour la mise à jour : toute
  modification du guide se reflète au prochain téléchargement.
