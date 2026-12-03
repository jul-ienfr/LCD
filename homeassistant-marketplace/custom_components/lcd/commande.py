"""Service `lcd.commander` et vues HTTP `/api/lcd/*` (spec 008, T015).

Le pendant HA de `v2/src/domain/ha/capacites.ts` : LCD envoie un nom logique
(`clim_salon`, `hall`), la box traduit en entité réelle et exécute le service
HA correspondant. Aucun `entity_id` ne traverse, et aucun service HA libre
n'est appelable : seule la liste de `capacites.py` existe.

Séquence d'une commande :

1. résoudre la capacité (liste fermée) ;
2. résoudre la cible (option `entites`) et vérifier le domaine ;
3. valider la valeur (bornes) ;
4. relire l'état AVANT ;
5. appeler le service HA, une seule fois ;
6. relire l'état APRÈS ;
7. rendre un verdict structuré (`outcome`, `etat_avant`, `etat_apres`).

Ce service ne décide PAS de l'autorisation : v2 le fait avant l'appel, en
base. Il ne réessaie jamais : une commande de clim est idempotente, mais un
script de scène ou une porte ne le sont pas forcément.

Les vues HTTP existent pour que v2 n'ait pas besoin d'un jeton de longue
durée HA avec accès aux services : `/api/lcd/commander` accepte le même
`Bearer` que le reste de l'intégration, mais n'expose que cette liste fermée.
"""

from __future__ import annotations

import asyncio
import logging
import time
from typing import Any

import voluptuous as vol

from homeassistant.components.http import HomeAssistantView
from homeassistant.core import HomeAssistant, ServiceCall, ServiceResponse
from homeassistant.exceptions import HomeAssistantError, ServiceNotFound
from homeassistant.helpers import config_validation as cv

from .capacites import (
    ATTRIBUT_STATE,
    CAPACITES,
    Capacite,
    CapaciteRefusee,
    Cible,
    lire_entites,
    resoudre_capacite,
    resoudre_cible,
    valider_valeur,
)
from .const import (
    CONF_ENTITES,
    DOMAIN,
    OUTCOME_FAILED,
    OUTCOME_PERFORMED,
    OUTCOME_REFUSED,
    OUTCOME_SANS_EFFET,
    REASON_BORNES,
    REASON_BOX,
    REASON_CONFIRMATION,
    REASON_INCONNUE,
    REASON_OK,
    SERVICE_COMMANDER,
)

_LOGGER = logging.getLogger(__name__)

# Délai total d'une commande, relecture comprise. v2 attend au plus 10 s côté
# réseau : rester en dessous évite une course entre son timeout et le nôtre.
COMMANDE_TIMEOUT: float = 8.0
# Attente avant relecture : 0,8 s suffit pour `set_temperature` (état optimiste
# immédiat) et pour `light.turn_on`. Une clim en mode manuel, elle, ne bougera
# jamais : c'est justement ce que `sans_effet` doit signaler.
ATTENTE_RELECTURE: float = 0.8

SCHEMA_COMMANDER = vol.Schema(
    {
        vol.Required("capacite"): cv.string,
        vol.Required("cible"): cv.string,
        vol.Optional("valeur"): vol.Any(None, bool, int, float, str),
        vol.Optional("acteur", default="ha"): cv.string,
        # Une porte exige une confirmation explicite. Le schéma ne sait pas
        # exiger `true` (vol.Required accepte False) : contrôle plus bas.
        vol.Optional("confirme", default=False): cv.boolean,
    }
)


def _entites_de(hass: HomeAssistant) -> dict[str, str]:
    entrees = hass.config_entries.async_entries(DOMAIN)
    if not entrees:
        return {}
    entree = entrees[0]
    return lire_entites(
        entree.options.get(CONF_ENTITES) or entree.data.get(CONF_ENTITES)
    )


def _etat(hass: HomeAssistant, cible: Cible, attribut: str) -> Any:
    etat = hass.states.get(cible.entity_id)
    if etat is None:
        return None
    if attribut == ATTRIBUT_STATE:
        return etat.state
    return etat.attributes.get(attribut)


async def executer_commande(
    hass: HomeAssistant,
    *,
    capacite: str,
    cible: str,
    valeur: Any = None,
    confirme: bool = False,
) -> dict[str, Any]:
    """Exécute une capacité fermée et rend un verdict. Ne lève jamais pour un refus."""
    try:
        definition = resoudre_capacite(capacite)
    except CapaciteRefusee as refus:
        return _verdict(OUTCOME_REFUSED, REASON_INCONNUE, str(refus), capacite, cible)

    entites = _entites_de(hass)
    try:
        cible_resolue = resoudre_cible(cible, entites, definition)
    except CapaciteRefusee as refus:
        return _verdict(OUTCOME_REFUSED, REASON_INCONNUE, str(refus), capacite, cible)

    motif = valider_valeur(definition, valeur)
    if motif:
        return _verdict(OUTCOME_REFUSED, REASON_BORNES, motif, capacite, cible)

    if definition.confirmation and confirme is not True:
        return _verdict(
            OUTCOME_REFUSED,
            REASON_CONFIRMATION,
            "`confirme: true` requis pour cette capacité.",
            capacite,
            cible,
        )

    if definition.type == "lecture":
        return {
            "outcome": OUTCOME_PERFORMED,
            "reason": REASON_OK,
            "capacite": capacite,
            "cible": cible,
            "etat_avant": None,
            "etat_apres": _etat(hass, cible_resolue, definition.lecture),
        }

    etat_avant = _etat(hass, cible_resolue, definition.lecture)

    # Un seul appel. `blocking=True` : on veut l'erreur du service, pas une
    # tâche détachée qui échoue après notre réponse.
    service = definition.service
    if definition.type == "booleen" and valeur is False:
        service = "turn_off"
    domaine = definition.domaine
    donnees = _donnees_service(definition, cible_resolue, valeur)

    try:
        await asyncio.wait_for(
            hass.services.async_call(
                domaine, service, donnees, blocking=True
            ),
            timeout=COMMANDE_TIMEOUT,
        )
    except asyncio.TimeoutError:
        return _verdict(
            OUTCOME_FAILED,
            REASON_BOX,
            f"service {domaine}.{service} au-delà de {COMMANDE_TIMEOUT}s",
            capacite,
            cible,
        )
    except ServiceNotFound:
        return _verdict(
            OUTCOME_FAILED,
            REASON_BOX,
            f"service absent sur cette box : {domaine}.{service}",
            capacite,
            cible,
        )
    except HomeAssistantError as err:
        return _verdict(OUTCOME_FAILED, REASON_BOX, str(err), capacite, cible)

    # Relecture : sans elle, on afficherait ce qu'on a demandé, pas ce qui est.
    await asyncio.sleep(ATTENTE_RELECTURE)
    etat_apres = _etat(hass, cible_resolue, definition.lecture)

    effectif = _effet_constate(definition, valeur, etat_avant, etat_apres)
    return {
        "outcome": OUTCOME_PERFORMED if effectif else OUTCOME_SANS_EFFET,
        "reason": REASON_OK if effectif else "etat_inchange",
        "capacite": capacite,
        "cible": cible,
        "etat_avant": etat_avant,
        "etat_apres": etat_apres,
    }


def _donnees_service(
    definition: Capacite, cible: Cible, valeur: Any
) -> dict[str, Any]:
    """Corps de l'appel HA pour cette capacité.

    Un script reçoit `entity_id` sous forme du nom du script ; une lumière ou
    une clim reçoivent l'entity_id et, si la capacité porte un attribut, la
    valeur sous cet attribut.
    """
    if definition.domaine == "script":
        donnees: dict[str, Any] = {"entity_id": cible.entity_id}
        if definition.attribut and valeur is not None:
            donnees[definition.attribut] = valeur
        return donnees

    donnees = {"entity_id": cible.entity_id}
    if definition.attribut and definition.type in ("nombre", "choix"):
        donnees[definition.attribut] = valeur
    return donnees


def _effet_constate(
    definition: Capacite, valeur: Any, avant: Any, apres: Any
) -> bool:
    """L'état relu correspond-il à la consigne ?"""
    if definition.type == "nombre":
        if isinstance(apres, str):
            try:
                apres = float(apres)
            except ValueError:
                return False
        if not isinstance(apres, (int, float)) or not isinstance(valeur, (int, float)):
            return False
        return abs(apres - valeur) <= 0.5
    # Booléen, choix, script : on ne peut conclure que si quelque chose a bougé
    # ou si l'état relu correspond à la valeur demandée.
    if isinstance(valeur, str):
        return apres == valeur or apres != avant
    return apres != avant


def _verdict(
    outcome: str, reason: str, explication: str, capacite: str, cible: str
) -> dict[str, Any]:
    if explication:
        _LOGGER.info(
            "Commande LCD refusée/échouée (%s/%s, %s/%s) : %s",
            capacite,
            cible,
            outcome,
            reason,
            explication,
        )
    return {
        "outcome": outcome,
        "reason": reason,
        "capacite": capacite,
        "cible": cible,
        "etat_avant": None,
        "etat_apres": None,
    }


async def async_enregistrer_services_commande(hass: HomeAssistant) -> None:
    """Enregistre `lcd.commander` et les deux vues HTTP. Idempotent."""
    if not hass.services.has_service(DOMAIN, SERVICE_COMMANDER):

        async def commander(call: ServiceCall) -> ServiceResponse:
            return await executer_commande(
                hass,
                capacite=str(call.data["capacite"]),
                cible=str(call.data["cible"]),
                valeur=call.data.get("valeur"),
                confirme=bool(call.data.get("confirme")),
            )

        hass.services.async_register(
            DOMAIN,
            SERVICE_COMMANDER,
            commander,
            schema=SCHEMA_COMMANDER,
            supports_response=True,
        )

    if not hass.http:
        return
    if not hass.data.get(f"{DOMAIN}_vues"):
        hass.http.register_view(LcdEtatView(hass))
        hass.http.register_view(LcdCommanderView(hass))
        hass.data[f"{DOMAIN}_vues"] = True


class LcdEtatView(HomeAssistantView):
    """`GET /api/lcd/etat?cibles=clim_salon,hall` — lecture groupée.

    Rend `{"clim_salon.temperature": 22, "hall": "on"}`. Un nom inconnu rend
    `null` pour cette clé plutôt qu'une erreur globale : une cible mal déclarée
    ne doit pas rendre tout l'écran aveugle.
    """

    url = "/api/lcd/etat"
    name = "api:lcd:etat"
    requires_auth = True

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass

    async def get(self, request) -> Any:
        from aiohttp import web

        brutes = request.query.get("cibles", "")
        noms = [n.strip() for n in brutes.split(",") if n.strip()]
        if len(noms) > 50:
            return web.json_response(
                {"erreur": "trop_de_cibles"}, status=400
            )

        entites = _entites_de(self.hass)
        etats: dict[str, Any] = {}
        for nom in noms:
            entity_id = entites.get(nom)
            if not entity_id:
                etats[nom] = None
                continue
            etat = self.hass.states.get(entity_id)
            if etat is None:
                etats[nom] = None
                continue
            etats[nom] = etat.state
            # Attributs utiles d'un climatiseur, sous une clé `<nom>.<attribut>`
            # que v2 relit pour vérifier l'effet.
            for attribut in ("temperature", "current_temperature"):
                if attribut in etat.attributes:
                    etats[f"{nom}.{attribut}"] = etat.attributes[attribut]
        return web.json_response(etats)


class LcdCommanderView(HomeAssistantView):
    """`POST /api/lcd/commander` — commande fermée, jamais de service libre."""

    url = "/api/lcd/commander"
    name = "api:lcd:commander"
    requires_auth = True

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass

    async def post(self, request) -> Any:
        from aiohttp import web

        try:
            corps = await request.json()
        except ValueError:
            return web.json_response({"erreur": "corps_invalide"}, status=400)
        if not isinstance(corps, dict):
            return web.json_response({"erreur": "corps_invalide"}, status=400)

        verdict = await executer_commande(
            self.hass,
            capacite=str(corps.get("capacite") or ""),
            cible=str(corps.get("cible") or ""),
            valeur=corps.get("valeur"),
            confirme=corps.get("confirme") is True,
        )
        # 200 pour tout verdict métier : un refus n'est pas une erreur HTTP.
        # v2 lit `outcome`, pas le code.
        return web.json_response(verdict, status=200)


def etats_par_cible(hass: HomeAssistant, noms: list[str]) -> dict[str, Any]:
    """Lecture groupée réutilisable (capteurs, diagnostics)."""
    entites = _entites_de(hass)
    resultat: dict[str, Any] = {}
    for nom in noms:
        entity_id = entites.get(nom)
        if not entity_id:
            resultat[nom] = None
            continue
        etat = hass.states.get(entity_id)
        resultat[nom] = etat.state if etat else None
        if etat:
            for attribut in ("temperature", "current_temperature"):
                if attribut in etat.attributes:
                    resultat[f"{nom}.{attribut}"] = etat.attributes[attribut]
    return resultat


__all__ = [
    "ATTENTE_RELECTURE",
    "COMMANDE_TIMEOUT",
    "LcdCommanderView",
    "LcdEtatView",
    "SCHEMA_COMMANDER",
    "async_enregistrer_services_commande",
    "etats_par_cible",
    "executer_commande",
]
