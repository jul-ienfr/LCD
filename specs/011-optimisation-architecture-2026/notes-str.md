# Note STR — texte applicable et format d'export (T002, spec 011)

**Date de revérification : 2026-12-16.** Périmètre : enregistrement des meublés de tourisme en France et données d'activité à transmettre. Statut : **vérification partielle** — textes de base confirmés à la source, décret d'application non consultable ce jour.

## 1. Droit de l'Union — règlement (UE) 2024/1028

Source consultée le 2026-12-16 : texte intégral en français sur EUR-Lex,
`https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32024R1028`
(règlement du Parlement européen et du Conseil du 11 avril 2024, JO L 2024/1028 du 29.4.2024,
ELI `http://data.europa.eu/eli/reg/2024/1028/oj`). Copie locale de travail :
`v2/.artifacts/ue-2024-1028-fr.txt` (non versionnée).

Points confirmés dans le texte :

- **Application au 20 mai 2026** (art. 19 : entrée en vigueur le 20e jour suivant la publication, application à partir du 20 mai 2026).
- **Numéro d'enregistrement** : identifiant unique d'une unité, **ne contenant pas de données à caractère personnel**, délivré automatiquement et immédiatement par une procédure d'enregistrement en ligne, gratuite si possible ou à coût raisonnable ; une seule procédure d'enregistrement par unité (art. 4, §3 a) à h) et §5).
- **Registre public** des numéros d'enregistrement, tenu par l'autorité qui les délivre (art. 4, §5).
- **Informations déclarées par l'hôte** : adresse précise de l'unité (numéro, boîte aux lettres, étage, référence cadastrale), type d'unité, résidence principale/secondaire ou autre usage, nombre maximal de places-lits et de clients, régime d'autorisation le cas échéant ; identité et coordonnées de l'hôte personne physique ou morale (art. 5, §1). L'hôte met à jour ces informations en cas de changement important (art. 5, §4) et reste responsable de leur exactitude (art. 5, §6).
- **Obligations des plateformes** : faire déclarer par l'hôte l'existence d'une procédure d'enregistrement, exiger et afficher le numéro dans chaque référencement, effectuer des contrôles aléatoires de validité via le point d'entrée numérique unique, signaler les numéros invalides ou les usages abusifs (art. 7 et 8).
- **Données d'activité** : définition à l'art. 2, point 12 — **nombre de nuitées** pour lesquelles une unité est louée et **nombre de clients par nuit**, avec **pays de résidence des clients**, conformément au règlement (UE) 692/2011. Les recitals 17 et 25 ajoutent, pour le partage par les plateformes, l'adresse précise de l'unité, le numéro d'enregistrement et l'URL du référencement.
- Les obligations d'enregistrement sont **sans préjudice** des obligations fiscales, statistiques et de recensement nationales (recital 9).

## 2. Droit français — loi n° 2024-1039 du 19 novembre 2024

Source consultée le 2026-12-16 : synthèse officielle Vie publique,
`https://www.vie-publique.fr/loi/292100-loi-du-19-novembre-2024-airbnb-desequilibres-du-marche-locatif-le-meur`
(loi publiée au Journal officiel du 20 novembre 2024 ; lien Légifrance consolidé
`https://www.legifrance.gouv.fr/loda/id/JORFTEXT000050612711/`, non ouvert ce jour — Cloudflare).

Points confirmés par la synthèse :

- **Généralisation de la déclaration avec enregistrement en mairie à toutes les mises en location de meublés de tourisme**, quelle que soit la commune et qu'il s'agisse ou non d'une résidence principale ; **applicable au plus tard le 20 mai 2026**.
- Le maire peut contrôler la réglementation et **suspendre la validité du numéro** dans certains cas (par exemple arrêté de péril).
- **Le dispositif doit être précisé par décret** : la synthèse ne donne ni le format du numéro, ni le téléservice national, ni le schéma d'export attendu par les communes/authorités.
- Amendes administratives : **10 000 € maximum** pour défaut d'enregistrement, **20 000 € maximum** pour fausse déclaration ou usage d'un faux numéro.

## 3. Conséquences pour LCD (état au 2026-12-16)

- Le champ `logements.numero_enregistrement` (migration 0150) est un texte libre validé par `numeroEnregistrementValide` (4 à 64 caractères alphanumériques, `/`, `-`). **Aucun format officiel de numéro n'étant confirmé**, ne pas coder en dur les exemples locaux (13 ou 14 caractères, type `06088202600012`) : la validation reste volontairement large et le décret devra être relu avant toute contrainte plus stricte.
- L'obligation d'enregistrement est bien **généralisée** au plus tard le 20 mai 2026, ce qui valide le choix d'un indicateur `enregistrement_obligatoire` par logement plutôt qu'une liste de communes.
- L'export mensuel d'activité (`GET /api/exports/activite`) fournit période, code/nom du logement, numéro d'enregistrement, nuitées et revenus. **Écart connu** : les données harmonisées de l'Union incluent aussi le **nombre de clients par nuit** et le **pays de résidence des clients**. Ces colonnes ne sont pas exigées par la loi française dans sa version connue, mais devront être ajoutées si le décret ou l'autorité locale le demande. Le format exact d'export autorité reste donc **ouvert**.

## 4. Ce qui reste à vérifier avant clôture de T002

1. Consulter le **décret d'application** de la loi 2024-1039 (format du numéro, téléservice d'enregistrement, données et format d'export attendus par les autorités), sur Légifrance ou au Journal officiel, dès qu'une source non bloquée est accessible.
2. Confirmer le **format du numéro** délivré par le téléservice national et aligner, si nécessaire, `numeroEnregistrementValide` (aujourd'hui volontairement permissif).
3. Confirmer si l'**export mensuel** doit inclure le nombre de clients par nuit et le pays de résidence (données harmonisées UE) ou si le CSV actuel suffit pour les communes pilotes.

Tant que ces trois points ne sont pas datés et sourcés, T002 reste `[~]` : les textes de base sont revérifiés, le décret d'application ne l'est pas.