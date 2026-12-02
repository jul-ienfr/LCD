# Passage V1 → V2 (ouverture de porte)

Ce document explique ce qui change entre le fonctionnement historique de la box (V1, pilotée par YAML/packages) et le flux cible V2, où la décision d'ouverture vit dans `v2` et Home Assistant exécute le geste physique.

## Résumé en une phrase

V1 ouvrait depuis la box. V2 décide en base, HA exécute, puis rend compte par événement signé.

## Qui fait quoi

| Sujet | V1 (box YAML) | V2 (LCD + HA) |
|---|---|---|
| Qui autorise | La box, via ses automations/scripts locaux | `v2`, en base, avant tout appel réseau |
| Qui ouvre | Le script local de la box | Le script HA de garde (`script_cible`) |
| Qui sait qu'une porte existe pour un logement | Implicite dans la config HA | Tables `sites / intercoms / portes / porte_logements` |
| Cooldown / fenêtre horaire / kill-switch | Script/automation box | Script HA de garde ; v2 ne les duplique pas |
| Journal d'audit | Journal HA local | Ligne `audit_logs` dans v2 + événement signé HA→v2 |
| Rejeu après erreur réseau | Possible selon les automatisations | **Interdit** (FR-011) : l'état est inconnu |

## Pourquoi la décision n'est pas dans HA

Le contrat `specs/007-intercom-ring-lcd/contracts/ouverture.contract.md` impose :

1. Valider le corps.
2. Résoudre le couple `logementId, porteId` en base. Zéro ligne → `non_autorise`, aucun réseau.
3. Dériver le script cible.
4. Résoudre la box.
5. Appeler `RuntimeBox.executer(...)`.
6. Écrire l'audit, exactement une ligne.

L'ordre 2 → 4 est une exigence de sécurité : aucun appel réseau sans autorisation établie en base. Recopier la décision dans HA créerait une seconde vérité, périmée dès la première révocation.

## Ce que porte l'intégration LCD

L'intégration `homeassistant-marketplace/custom_components/lcd` fournit le transport tracé :

- `lcd.ouvrir_porte` : appelle le script de garde, classe le refus, envoie l'événement signé à v2.
- `lcd.evenement_porte` : signale une ouverture faite hors LCD (bouton physique, autre automatisation).
- Signature : HMAC-SHA256, en-tête `X-LCD-Timestamp` + signature, corps JSON identique à ce que v2 recalcule.
- Aucun rejet silencieux : un refus ou un échec produit un événement.

Elle ne fournit **pas** : la décision d'autorisation, la résolution logement→porte, le cooldown, ni l'idempotence métier.

## Script de garde (cote box)

`scripts/unlock_garde.yaml` est le modele a installer dans `/config/scripts/` de la box. Il porte :

- confirmation explicite ;
- kill-switch `input_boolean.lcd_ouverture_activee` (ferme par defaut : entite absente = refus) ;
- fenetre horaire ;
- cooldown ;
- le seul `button.press` materiel.

### Il retourne un verdict, il ne leve pas

Mesure dans Home Assistant : un script **top-level** qui fait `stop: error: true` voit son `_AbortScript` avale par `helpers/script.py` (« Let the _AbortScript bubble up if this is a sub-script »). L'appelant recoit `None`, exactement comme pour un succes.

Un service qui se fierait a l'exception annoncerait donc **« porte ouverte » sur un refus**. C'est le pire des mensonges pour une serrure, et ca a ete reproduit par un test avant d'etre corrige.

La forme correcte est celle du contrat : chaque issue fait `stop` avec `response_variable`, et le service lit le verdict.

```yaml
- variables:
    verdict: { ok: false, reason: cooldown_active }
- stop: cooldown
  response_variable: verdict
```

Sortie fermee :

| Reponse du script | Interpretation |
|---|---|
| `{"ok": true}` | ouverture executee |
| `{"ok": false, "reason": "..."}` | refus, motif du vocabulaire v2 |
| absente, vide ou malformee | **echec**, jamais succes |

Un script muet (ancienne version, reponse perdue) n'est pas compte comme une ouverture : la porte n'a peut-etre pas bouge, et v2 ecrirait une ligne d'audit fausse.

## Motifs fermés (v2 fait foi)

| Situation | outcome | reason |
|---|---|---|
| `confirme` absent/faux | `refused` | `confirmation_requise` |
| kill-switch off, hors fenêtre, refus garde | `refused` | `garde_refusee` |
| cooldown actif | `refused` | `cooldown_active` |
| script absent / box injoignable / timeout | `failed` ou `refused` | `box_injoignable` ou `garde_refusee` selon le cas |
| ouverture exécutée | `performed` | `""` |

Texte d'origine d'un refus non classé : conservé côté journal, motif exposé = `garde_refusee`.

## Checklist de migration d'une box

1. Installer/mettre à jour l'intégration LCD (Marketplace/HACS selon version HA).
2. Configurer l'adresse de la passerelle parc et les options `site_code`, `webhook_url`, `webhook_secret`.
3. Copier `scripts/unlock_garde.yaml` dans `/config/scripts/` et adapter `entite_bouton`, `cooldown_s`, la fenêtre horaire.
4. Créer `input_boolean.lcd_ouverture_activee` (ou le garder géré par le package RING).
5. Vérifier que `script.unlock_garde` est appelable depuis Outils de développement > Services.
6. Vérifier qu'un appel sans `confirme: true` renvoie `confirmation_requise` et n'ouvre rien.
7. Vérifier qu'un événement signé arrive bien à `POST /api/ha/evenements` de v2.
8. Ne pas câbler de bouton physique ou de carte directement sur un `button.*`/`lock.*` : passer par le script de garde.

## Limites assumées

- Un appel direct à `lcd.ouvrir_porte` depuis HA contourne la décision v2 ; il reste soumis à l'auth HA et au script de garde. C'est un transport tracé, pas une autorité.
- Le cooldown est par script tant que RING T101 n'est pas livré ; il n'est pas par porte.
- Un échec d'envoi du webhook n'annule pas une ouverture déjà effectuée : l'événement est consigné en log, la réconciliation se fait côté exploitation.