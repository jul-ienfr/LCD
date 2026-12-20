# Glossaire i18n métier

```text
Statut : ACTIF
Propriétaire : produit / technique
Dernière vérification : 2026-12-19
Remplace / remplacé par : -
Source de vérité : v2/src/lib/i18n/catalogues/invite/fr.ts et v2/src/lib/i18n/catalogues/staff/fr.ts
```

Périmètre : les six termes socle du produit (logement, séjour, ménage,
caution, extra, état des lieux) dans les 18 locales publiées. Les traductions
ne sont pas saisies à la main : elles sont extraites des catalogues réels des
surfaces invité et staff le 2026-12-19 par
`v2/.artifacts/glossaire-extraire.mts` (log
`v2/.artifacts/glossaire-extraction-20261219.log`, données
`v2/.artifacts/glossaire-donnees.json`). Les 108 valeurs (18 locales × 6
termes) sont présentes et non vides.

## 1. Sens métier

| Terme | Définition | Clé source | Surface |
| --- | --- | --- | --- |
| Logement | Bien immobilier géré par l'hôte : fiche, équipements, codes d'accès, inventaire et consommables. | `reservation.resumeLogement` | invité |
| Séjour | Période entre l'arrivée et le départ d'un voyageur dans un logement, avec ses préférences, extras et échanges. | `voyageur.sejour` | invité |
| Ménage | Prestation de nettoyage du logement, planifiée entre deux séjours (fréquence, linge, ménage supplémentaire). | `navigation.menage` | staff |
| Caution | Dépôt de garantie demandé au voyageur, suivi comme échéance de réservation et ligne financière. | `reservation.echeanceTypeCaution` | invité |
| Extra | Option ou service complémentaire demandé pendant le séjour (départ tardif, lit bébé, ménage supplémentaire…). | `tourisme.extra` | staff |
| États des lieux | Constat descriptif du logement à l'arrivée ou au départ (inventaire, équipements, dommages). | `navigation.etatsDesLieux` | staff |

## 2. Traductions retenues (18 locales)

| Locale | Logement | Séjour | Ménage | Caution | Extra | États des lieux |
| --- | --- | --- | --- | --- | --- | --- |
| fr | Logement | Séjour | Ménage | Caution | Extra | États des lieux |
| en | Property | Stay | Cleaning | Security deposit | Extra | Inventory checks |
| es | Alojamiento | Estancia | Limpieza | Fianza | Extra | Inventarios |
| it | Alloggio | Soggiorno | Pulizie | Cauzione | Extra | Stati dei luoghi |
| de | Unterkunft | Aufenthalt | Reinigung | Kaution | Extra | Zustandsberichte |
| nl | Woning | Verblijf | Schoonmaak | Waarborg | Extra | Staat van de accommodatie |
| pt | Alojamento | Estadia | Limpeza | Caução | Extra | Inventários |
| pl | Obiekt | Pobyt | Sprzątanie | Kaucja | Dodatek | Protokoły |
| ru | Жильё | Проживание | Уборка | Залог | Допуслуга | Опись имущества |
| zh-CN | 房源 | 住宿 | 清洁 | 押金 | 附加服务 | 房屋状况 |
| ja | 施設 | 滞在 | 清掃 | 保証金 | オプション | 現状報告 |
| ar | المسكن | الإقامة | التنظيف | تأمين | خدمة إضافية | حالة المسكن |
| uk | Помешкання | Проживання | Прибирання | Застава | Додаткова послуга | Описи майна |
| ro | Locuință | Ședere | Curățenie | Garanție | Extra | Starea locuinței |
| hi | आवास | ठहराव | सफ़ाई | जमानत | अतिरिक्त | आवास की स्थिति |
| bn | বাসস্থান | অবস্থান | পরিষ্কার | জামানত | অতিরিক্ত | বাসস্থানের অবস্থা |
| id | Properti | Masa inap | Kebersihan | Jaminan | Layanan tambahan | Kondisi properti |
| ur | رہائش | قیام | صفائی | ضمانت | اضافی | رہائش کی حالت |

## 3. Règles d'usage

- Modifier un terme = modifier la clé source dans **toutes** les locales du
  catalogue concerné, puis régénérer ce tableau par le script d'extraction et
  rejouer `npm run i18n:etat` et `npm run i18n:parite`.
- Un nouveau terme métier n'entre ici qu'avec sa définition, sa clé source et
  sa surface ; une valeur vide ou un repli français silencieux est refusé.
- Ces traductions sont celles publiées dans les catalogues ; la relecture
  native des 17 locales reste ouverte (spec 010, T080 à T114) et vaut
  validation linguistique finale.
