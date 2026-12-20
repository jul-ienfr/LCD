# ADR-11 — Import d'annonce : une à la fois, par lecture publique, jamais par navigateur automatisé sur les OTA

```text
Statut : ACCEPTÉ
Date : 2026-12-07
Décideur : produit
Source : spec 009, US3 ; tâche T004
```

## Contexte

L'import d'annonce doit faire gagner du temps à un nouvel hôte : il colle un lien,
LCD propose les champs récupérables (titre, description, photos, équipements),
l'hôte valide, puis crée un logement en brouillon. Tot-Ora et Lodgify en font un
argument d'entrée.

Deux voies sont possibles :

1. **Lecture publique de la page** (requête HTTP simple, sans compte, sans
   exécution de scripts) ;
2. **Navigateur automatisé** (Playwright/Selenium) piloté sur la page OTA, y
   compris derrière une session, pour lire un contenu rendu en JavaScript.

## Ce que disent les conditions des plateformes (vérifié le 2026-12-07)

- **Airbnb** — Conditions de service pour les utilisateurs en Europe, dernière
  mise à jour du **5 février 2026** : « N'utilisez pas de robots, de crawlers, de
  scrapers ou d'autres moyens automatiques pour accéder à des données ou
  d'autres contenus, les récupérer ou pour interagir avec la Plateforme
  Airbnb. » (section 3, Vos responsabilités)
- **Booking.com** — Conditions générales, version en vigueur **mise à jour le
  25 août 2025** (nouvelle version annoncée au 10 décembre 2026) : l'utilisation
  est interdite « à l'aide d'un robot, d'une araignée, d'un grattoir, d'autres
  moyens automatisés ou d'assistants automatisés (y compris […] ceux qui
  fonctionnent en interagissant avec votre navigateur […], tels que des
  assistants basés sur l'IA) à quelque fin que ce soit sans l'autorisation
  écrite expresse préalable de Booking.com. » (section 2)
- **Abritel/Vrbo** : même famille de clauses anti-extraction ; l'import est
  refusé par cohérence, sans dépendre d'une lecture ligne à ligne.

Un navigateur automatisé qui lit une annonce Airbnb ou Booking tombe donc dans
l'interdiction, même pour une seule page, même à vitesse humaine, même si
l'hôte est propriétaire de l'annonce : la restriction vise le moyen, pas le
volume.

## Décision

1. **Aucun navigateur automatisé sur les OTA.** LCD n'ouvre jamais Airbnb,
   Booking ou Abritel avec un pilotage automatisé, connecté ou non. La voie
   « navigateur embarqué » (T075b) est **abandonnée**, pas reportée.
2. **Import par collage ou par URL publique, une annonce à la fois.** L'hôte
   colle le texte de son annonce (ou un lien d'un site qui n'interdit pas la
   lecture) ; LCD lit une page, avec un délai humain, sans parcourir le site,
   sans compte, sans contourner de protection. C'est ce que fait déjà
   `ImporterAnnonce`.
3. **Les domaines OTA sont refusés explicitement**, avec un motif lisible :
   l'hôte doit copier-coller le texte depuis son extranet. Le refus est dans le
   domaine (`import-annonce.ts`), donc identique partout.
4. **Validation humaine obligatoire.** Rien n'est publié depuis l'import : le
   logement est créé en brouillon, l'hôte relit chaque champ.
5. **Photos : jamais recopiées automatiquement d'un OTA.** Elles sont repérées
   pour l'hôte, qui les fournit lui-même (il en détient les droits).
6. **API officielles d'abord.** Un import automatisé d'OTA ne passera que par
   une API partenaire certifiée (Beds24, Channex…), jamais par une page web.

## Conséquences

- L'expérience « coller un lien Airbnb et tout récupérer » n'existe pas dans
  LCD, et ne doit pas être promise. Le parcours officiel est : coller le texte
  de l'annonce, vérifier, compléter.
- Le gain de temps reste réel (pré-remplissage) sans exposer le compte de
  l'hôte à une suspension.
- Toute demande future de « navigateur intégré » devra citer une autorisation
  écrite de la plateforme ; sans elle, la réponse est non.
- `docs/analyses/alternatives-2026-12/` et la fiche US3 doivent refléter cette
  limite comme un choix assumé, pas comme un manque.

## Sources

- Airbnb, Conditions de service (Europe), dernière mise à jour 5 février 2026 :
  <https://www.airbnb.fr/terms> (consulté le 2026-12-07).
- Booking.com, Conditions générales, version mise à jour le 25 août 2025,
  nouvelle version au 10 décembre 2026 :
  <https://www.booking.com/content/terms.fr.html> (consulté le 2026-12-07).