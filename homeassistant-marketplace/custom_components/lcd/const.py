"""Constantes de l'intégration LCD (Location Courte Durée) pour Home Assistant.

Règle de nommage du dépôt (ADR-008, §20.4) : un objet logique stable
`logX_objet_fonction` est traduit en identifiant runtime ici, jamais en dur
dans les moteurs. Côté HA, l'objet logique devient un attribut d'entité
(`logement_id`), pas une partie de l'`entity_id` — voir unique_id plus bas.
"""

from __future__ import annotations

from typing import Final

DOMAIN: Final = "lcd"
NAME: Final = "LCD"
VERSION: Final = "0.1.0"

# --- Configuration entry -----------------------------------------------------
CONF_BASE_URL: Final = "base_url"
CONF_TOKEN: Final = "token"
CONF_VERIFY_SSL: Final = "verify_ssl"
CONF_SCAN_INTERVAL: Final = "scan_interval"
# Compte humain de `custom/acces.yaml` (ex. `personne_02`) sous lequel les
# écritures relayées depuis HA sont tracées. Jamais un compte machine :
# la passerelle refuse `auto`, `llm`, `jev`, `moteur-*` (400).
CONF_QUI: Final = "qui"

DEFAULT_SCAN_INTERVAL: Final = 300  # secondes : la passerelle a un TTL de 90 s
DEFAULT_VERIFY_SSL: Final = True
MIN_SCAN_INTERVAL: Final = 60
MAX_SCAN_INTERVAL: Final = 3600

# --- Routes passerelle (custom/passerelle-parc/gateway.py, lecture) ----------
ROUTE_HEALTH: Final = "/health"
ROUTE_READY: Final = "/ready"
ROUTE_APERCU_PARC: Final = "/api/apercu-parc"
ROUTE_APERCU: Final = "/api/apercu"
ROUTE_ETAT_PARC: Final = "/etat-parc"
ROUTE_ACTION: Final = "/v1/action"

# --- Actions relayables (allowlist fermée côté passerelle) -------------------
# Ne JAMAIS élargir ici : cette liste est un miroir de `CIBLES` dans
# `custom/passerelle-parc/gateway.py`. Toute action absente là-bas ressort en
# 403 ; l'ajouter ici ne la débloque pas, et l'y oublier ne la bloque pas.
# La source de vérité reste la passerelle : ce miroir sert à ne pas exposer
# dans HA un service que la passerelle refusera.
KNOWN_ACTIONS: Final[tuple[str, ...]] = (
    "resa",
    "confirmer",
    "prix",
    "mission",
    "cloture_menage",
    "sinistre_declarer",
    "facture_valider",
    "payout",
    "cloture_compta",
    "debiter",
    "restituer_caution",
    "doc_facture",
    "doc_valider",
    "commande_extras",
)

# --- Champs d'aperçu consommés (sous-ensemble volontaire) --------------------
# On ne recopie PAS tout l'aperçu dans HA : un attribut d'entité finit dans la
# base de données du recorder et dans les exports. Ces clés sont les seules
# utiles à une automatisation ; le reste se lit dans l'UI LCD.
APERCU_KEYS: Final[tuple[str, ...]] = (
    "stale",
    "erreurs",
    "copro_verifiee",
    "config_ok",
    "alertes",
    "occupation",
    "ha_vivante",
    "age_s",
    "fetched_at",
)

# --- Bornes de robustesse ----------------------------------------------------
REQUEST_TIMEOUT: Final = 15  # secondes
MAX_BODY_BYTES: Final = 2_000_000

# --- Portes (spec 007, moitié HA) --------------------------------------------
# La box ne décide RIEN : l'autorisation (ce logement peut-il ouvrir cette
# porte ?) est tranchée par v2 en base, avant tout appel réseau
# (`contracts/ouverture.contract.md`, séquence 2 → 4). Ici on exécute un
# script déjà autorisé, puis on rend compte. Deux conséquences assumées :
#   - aucun état d'autorisation n'est recopié dans HA (pas de 2e vérité) ;
#   - un appel direct à ce service sans passer par v2 reste possible : la
#     garde réelle est le script HA lui-même (kill-switch, cooldown, fenêtre),
#     fourni par le dépôt RING. Le service LCD ne le remplace pas.
CONF_WEBHOOK_URL: Final = "webhook_url"
CONF_WEBHOOK_SECRET: Final = "webhook_secret"
CONF_SITE_CODE: Final = "site_code"

SERVICE_OUVRIR_PORTE: Final = "ouvrir_porte"
SERVICE_EVENEMENT_PORTE: Final = "evenement_porte"

# Champs du service d'ouverture. `script_cible` est un nom de script HA
# (`unlock_front`), JAMAIS un entity_id : même règle que le modèle v2
# (invariant I7 / SC-004). On refuse explicitement une valeur qui ressemble à
# un entity_id pour que l'erreur arrive tôt, pas au moment de l'appel.
ATTR_LOGEMENT_ID: Final = "logement_id"
ATTR_PORTE: Final = "porte"
ATTR_SCRIPT_CIBLE: Final = "script_cible"
ATTR_ACTOR: Final = "actor"
ATTR_SOURCE: Final = "source"
ATTR_CONFIRME: Final = "confirme"

SOURCE_MANUEL: Final = "manuel"
SOURCE_AUTOMATION: Final = "automation"
SOURCES: Final[tuple[str, ...]] = (SOURCE_MANUEL, SOURCE_AUTOMATION)

# Vocabulaire de résultat partagé avec v2 (`data-model.md` §6). Il est FERMÉ :
# un motif inconnu devient `garde_refusee`, avec le texte d'origine conservé
# dans `payload.erreur` — jamais un motif inventé.
OUTCOME_PERFORMED: Final = "performed"
OUTCOME_REFUSED: Final = "refused"
OUTCOME_FAILED: Final = "failed"
# Une commande acceptée par HA mais sans effet constaté : la clim est en mode
# manuel, ou l'entité n'existe pas. v2 ne doit jamais afficher « fait ».
OUTCOME_SANS_EFFET: Final = "sans_effet"
REASON_COOLDOWN: Final = "cooldown_active"
REASON_GARDE: Final = "garde_refusee"
REASON_BOX: Final = "box_injoignable"
REASON_CONFIRMATION: Final = "confirmation_requise"
REASON_INCONNUE: Final = "capacite_inconnue"
REASON_BORNES: Final = "hors_bornes"
REASON_OK: Final = "ok"

# --- Commandes HA (spec 008) -------------------------------------------------
SERVICE_COMMANDER: Final = "commander"
#: JSON `{"clim_salon": "climate.salon", "hall": "script.unlock_garde"}`.
CONF_ENTITES: Final = "entites"
#: Code du logement servi par cette box, pour la poussée d'états (`etat.*`).
#: Un site peut servir plusieurs logements ; l'option dit lequel ce déploiement
#: représente. Vide = aucune poussée d'état (les événements de porte marchent).
CONF_LOGEMENT_CODE: Final = "logement_code"

# Délai maximal d'un appel de script HA. Un script de garde qui bloque plus
# longtemps doit échouer franchement : une ouverture « peut-être partie » ne
# se rejoue pas (FR-011).
SCRIPT_TIMEOUT: Final = 30.0
WEBHOOK_TIMEOUT: Final = 5.0

