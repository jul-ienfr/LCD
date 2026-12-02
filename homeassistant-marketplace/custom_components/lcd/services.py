"""Service `lcd.ouvrir_porte` — la moitié HA du contrat d'ouverture.

**Ce que ce service fait** : exécuter un script HA déjà autorisé, puis rendre
compte à v2 par un événement signé.

**Ce qu'il ne fait pas, volontairement** :

- il ne décide pas si ce logement peut ouvrir cette porte. Cette décision est
  prise par v2, en base, avant tout appel réseau
  (`contracts/ouverture.contract.md`, étapes 2 → 4). La recopier ici créerait
  deux vérités, et la seconde serait périmée dès la première révocation ;
- il ne réessaie jamais (FR-011). Une écriture sans clé d'idempotence peut
  avoir abouti : un second appel peut ouvrir deux fois ;
- il ne lit ni ne reproduit le cooldown. Celui-ci vit dans le script de garde
  du dépôt RING, qui reste le seul à presser le bouton Ring (R8).

La garde réelle est donc le script ciblé. Ce service est un **transport
tracé**, pas un garde-fou. Un appel direct à `lcd.ouvrir_porte` sans passer par
v2 est possible : c'est assumé, documenté, et borné par les mêmes contrôles
que tout service HA (authentification, droits de l'utilisateur).

Correspondance des réponses du script vers le vocabulaire fermé de v2
(`data-model.md` §6) : `ok` → exécuté ; `cooldown_active` → cooldown ;
`disabled` / `outside_schedule` → garde refusée ; tout le reste → garde
refusée, texte d'origine conservé.
"""

from __future__ import annotations

import asyncio
import logging
import re
from typing import Any

import voluptuous as vol

from homeassistant.core import HomeAssistant, ServiceCall, ServiceResponse
from homeassistant.exceptions import HomeAssistantError, ServiceNotFound
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .const import (
    ATTR_ACTOR,
    ATTR_CONFIRME,
    ATTR_LOGEMENT_ID,
    ATTR_PORTE,
    ATTR_SCRIPT_CIBLE,
    ATTR_SOURCE,
    CONF_SITE_CODE,
    CONF_WEBHOOK_SECRET,
    CONF_WEBHOOK_URL,
    DOMAIN,
    OUTCOME_FAILED,
    OUTCOME_PERFORMED,
    OUTCOME_REFUSED,
    REASON_BOX,
    REASON_COOLDOWN,
    REASON_CONFIRMATION,
    REASON_GARDE,
    SCRIPT_TIMEOUT,
    SERVICE_OUVRIR_PORTE,
    SOURCE_MANUEL,
    SOURCES,
)
from . import webhook

_LOGGER = logging.getLogger(__name__)

# Un nom de script HA : `unlock_front`, `relais_shelly`. Pas de domaine, pas
# d'entity_id, pas d'espace.
SCRIPT_VALIDE = re.compile(r"^[a-z0-9_]{1,64}$")

SCHEMA_OUVRIR = vol.Schema(
    {
        vol.Required(ATTR_PORTE): cv.string,
        vol.Required(ATTR_SCRIPT_CIBLE): cv.string,
        vol.Optional(ATTR_LOGEMENT_ID): vol.Any(None, cv.string),
        vol.Optional(ATTR_ACTOR, default="ha"): cv.string,
        vol.Optional(ATTR_SOURCE, default=SOURCE_MANUEL): vol.In(SOURCES),
        # `confirme` est obligatoire et doit valoir True : un appel muet ne
        # doit pas ouvrir une porte. Le schéma HA ne sait pas exiger `true`
        # (vol.Required accepte False), d'où le contrôle explicite plus bas.
        vol.Optional(ATTR_CONFIRME, default=False): cv.boolean,
    }
)


def _verifier_script(script_cible: str) -> str | None:
    """Retourne le nom de script si valide, `None` sinon.

    L'invariant v2 (I7 / SC-004) interdit qu'un `entity_id` HA apparaisse dans
    une colonne ou une requête. Le refuser ici évite qu'une valeur glissée
    depuis un formulaire devienne un `entity_id` déguisé.

    Pas de `vol.Invalid` levé : dans un handler de service HA, l'erreur utile
    est `HomeAssistantError`. Le schéma reste volontairement permissif
    (`cv.string`) pour que le message soit le nôtre, pas celui de voluptuous.
    """
    valeur = (script_cible or "").strip()
    if not SCRIPT_VALIDE.match(valeur):
        return None
    return valeur


async def async_enregistrer_services(hass: HomeAssistant) -> None:
    """Enregistre `lcd.ouvrir_porte` et `lcd.evenement_porte`."""
    if hass.services.has_service(DOMAIN, SERVICE_OUVRIR_PORTE):
        return

    async def ouvrir_porte(call: ServiceCall) -> ServiceResponse:
        return await _executer_ouverture(hass, call)

    hass.services.async_register(
        DOMAIN,
        SERVICE_OUVRIR_PORTE,
        ouvrir_porte,
        schema=SCHEMA_OUVRIR,
        supports_response=True,
    )

    async def evenement_porte(call: ServiceCall) -> ServiceResponse:
        return await _emettre_evenement(hass, call)

    hass.services.async_register(
        DOMAIN,
        "evenement_porte",
        evenement_porte,
        schema=vol.Schema(
            {
                vol.Required(ATTR_PORTE): cv.string,
                vol.Optional(ATTR_LOGEMENT_ID): vol.Any(None, cv.string),
                vol.Required("outcome"): vol.In(
                    (OUTCOME_PERFORMED, OUTCOME_REFUSED, OUTCOME_FAILED)
                ),
                vol.Optional("reason", default=""): cv.string,
            }
        ),
        supports_response=True,
    )


async def _executer_ouverture(
    hass: HomeAssistant, call: ServiceCall
) -> ServiceResponse:
    entree = _entree_configuree(hass)
    if entree is None:
        raise HomeAssistantError("Intégration LCD non configurée.")

    script_cible = _verifier_script(call.data[ATTR_SCRIPT_CIBLE])
    if script_cible is None:
        raise HomeAssistantError(
            "`script_cible` doit être un nom de script HA (ex. `unlock_garde`), "
            "jamais un entity_id comme `button.intercom_hall`."
        )
    porte = str(call.data[ATTR_PORTE]).strip()
    logement = call.data.get(ATTR_LOGEMENT_ID)
    source = call.data.get(ATTR_SOURCE, SOURCE_MANUEL)
    actor = str(call.data.get(ATTR_ACTOR) or "ha")
    confirme = bool(call.data.get(ATTR_CONFIRME))

    if not confirme:
        await _rendre_compte(
            hass, entree, porte, logement, OUTCOME_REFUSED, REASON_CONFIRMATION
        )
        return {
            "outcome": OUTCOME_REFUSED,
            "reason": REASON_CONFIRMATION,
            "porte": porte,
            "logement": logement,
        }

    # 1. Lancer le script gardé. Un seul essai, jamais de rejeu.
    try:
        verdict = await asyncio.wait_for(
            hass.services.async_call(
                "script",
                script_cible,
                {
                    "porte": porte,
                    "logement": logement,
                    "source": source,
                    "actor": actor,
                    # `confirme` est transmis pour que le script de garde
                    # puisse le revérifier lui-même : le contrôle du service
                    # est une première barrière, pas un laissez-passer.
                    "confirme": confirme,
                },
                blocking=True,
                # Le script RETOURNE son verdict. On ne peut pas se fier à une
                # exception : HA avale l'erreur d'un script top-level et renvoie
                # `None`, ce qui ressemblerait à un succès.
                return_response=True,
            ),
            timeout=SCRIPT_TIMEOUT,
        )
        outcome, reason = _lire_verdict(verdict)
    except asyncio.TimeoutError:
        # Le script a pu agir avant de bloquer : on ne rejoue pas.
        outcome, reason = OUTCOME_FAILED, REASON_GARDE
        _LOGGER.warning(
            "Script %s au-delà de %.0fs : ouverture considérée échouée, "
            "AUCUN rejeu (porte=%s, logement=%s)",
            script_cible,
            SCRIPT_TIMEOUT,
            porte,
            logement,
        )
    except Exception as err:  # noqa: BLE001 - tout refus du script est un résultat
        outcome, reason = _classifier_refus(err)

    # 2. Rendre compte à v2, sans jamais masquer le résultat par un échec d'audit.
    await _rendre_compte(hass, entree, porte, logement, outcome, reason)

    return {
        "outcome": outcome,
        "reason": reason,
        "porte": porte,
        "logement": logement,
        "script": script_cible,
    }


# Motifs acceptés dans un verdict de script. Fermé : tout le reste devient
# `garde_refusee`, avec le texte conservé au journal.
_MOTIFS_VERDICT = {
    "confirmation_requise": REASON_CONFIRMATION,
    "cooldown_active": REASON_COOLDOWN,
    "garde_refusee": REASON_GARDE,
}


def _lire_verdict(verdict: Any) -> tuple[str, str]:
    """Traduit la réponse d'un script de garde en `(outcome, reason)`.

    Forme attendue, produite par `scripts/unlock_garde.yaml` :
        {"ok": true}                       → ouverture exécutée
        {"ok": false, "reason": "<motif>"} → refus

    **Absence de verdict = échec**, jamais succès. Un script muet (ancienne
    version, réponse perdue) ne doit pas être compté comme une ouverture : la
    porte n'a peut-être pas bougé, et v2 écrirait une ligne d'audit fausse.
    """
    if not isinstance(verdict, dict) or "ok" not in verdict:
        _LOGGER.warning(
            "Script de garde sans verdict exploitable (%r) : traité comme échec", verdict
        )
        return OUTCOME_FAILED, REASON_GARDE

    if verdict.get("ok") is True:
        return OUTCOME_PERFORMED, ""

    motif = str(verdict.get("reason") or "").strip()
    return OUTCOME_REFUSED, _MOTIFS_VERDICT.get(motif, REASON_GARDE)


def _classifier_refus(err: Exception) -> tuple[str, str]:
    """Traduit une erreur de script en motif fermé de v2.

    L'ordre compte : `confirmation` avant `garde`, `cooldown` avant le reste.
    Un script absent n'est pas un refus métier : c'est une box qui ne sait pas
    exécuter ce qu'on lui demande — `failed` / `box_injoignable`, comme le
    contrat le prévoit pour l'étape 4.
    """
    # `ServiceNotFound` : le script n'existe pas sur cette box.
    if isinstance(err, ServiceNotFound):
        return OUTCOME_FAILED, REASON_BOX

    texte = str(err) or err.__class__.__name__
    bas = texte.lower()
    if "confirmation" in bas:
        return OUTCOME_REFUSED, REASON_CONFIRMATION
    if "cooldown" in bas:
        return OUTCOME_REFUSED, REASON_COOLDOWN
    if "disabled" in bas or "outside_schedule" in bas or "hors" in bas:
        return OUTCOME_REFUSED, REASON_GARDE
    # Motif inconnu : on ne l'invente pas, on garde le texte d'origine.
    _LOGGER.info("Refus de script non classé, traité comme garde_refusee : %s", texte)
    return OUTCOME_REFUSED, REASON_GARDE


async def _emettre_evenement(
    hass: HomeAssistant, call: ServiceCall
) -> ServiceResponse:
    entree = _entree_configuree(hass)
    if entree is None:
        raise HomeAssistantError("Intégration LCD non configurée.")
    return {
        "envoye": await _rendre_compte(
            hass,
            entree,
            str(call.data[ATTR_PORTE]).strip(),
            call.data.get(ATTR_LOGEMENT_ID),
            str(call.data["outcome"]),
            str(call.data.get("reason") or ""),
        )
    }


async def _rendre_compte(
    hass: HomeAssistant,
    entree,
    porte: str,
    logement: str | None,
    outcome: str,
    reason: str,
) -> bool:
    """Pousse l'événement signé vers v2. Ne lève jamais."""
    site = str(entree.options.get(CONF_SITE_CODE) or entree.data.get(CONF_SITE_CODE) or "")
    url = str(
        entree.options.get(CONF_WEBHOOK_URL) or entree.data.get(CONF_WEBHOOK_URL) or ""
    )
    secret = str(
        entree.options.get(CONF_WEBHOOK_SECRET)
        or entree.data.get(CONF_WEBHOOK_SECRET)
        or ""
    )
    evenement = webhook.construire_evenement(
        site=site, porte=porte, logement=logement, outcome=outcome, reason=reason
    )
    return await webhook.envoyer_ou_consigner(
        async_get_clientsession(hass), url, secret, evenement
    )


def _entree_configuree(hass: HomeAssistant):
    """Une seule entrée LCD est supportée : la première configurée."""
    entrees = hass.config_entries.async_entries(DOMAIN)
    return entrees[0] if entrees else None


__all__ = ["async_enregistrer_services", "SCHEMA_OUVRIR", "_verifier_script"]
