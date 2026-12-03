"""Point d'entrée de l'intégration LCD.

Cycle de vie minimal et explicite : créer le client, faire un premier
rafraîchissement (HA refuse une entrée dont le premier refresh échoue, ce qui
évite de laisser une entrée « configurée » devant une box morte), puis
créer les plateformes.
"""

from __future__ import annotations

import logging

import aiohttp
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryAuthFailed, ConfigEntryNotReady
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api import LcdAuthError, LcdClient, LcdConnectionError, LcdError
from .const import (
    CONF_BASE_URL,
    CONF_ENTITES,
    CONF_LOGEMENT_CODE,
    CONF_QUI,
    CONF_SCAN_INTERVAL,
    CONF_TOKEN,
    CONF_VERIFY_SSL,
    DEFAULT_SCAN_INTERVAL,
    DEFAULT_VERIFY_SSL,
    DOMAIN,
)
from .coordinator import LcdCoordinator

_LOGGER = logging.getLogger(__name__)

PLATFORMS: list[Platform] = [
    Platform.SENSOR,
    Platform.BINARY_SENSOR,
    Platform.BUTTON,
]


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    base_url: str = entry.data[CONF_BASE_URL]
    token: str | None = entry.data.get(CONF_TOKEN) or None
    verify_ssl = bool(
        entry.options.get(
            CONF_VERIFY_SSL, entry.data.get(CONF_VERIFY_SSL, DEFAULT_VERIFY_SSL)
        )
    )
    scan_interval = int(
        entry.options.get(
            CONF_SCAN_INTERVAL,
            entry.data.get(CONF_SCAN_INTERVAL, DEFAULT_SCAN_INTERVAL),
        )
    )

    session = async_get_clientsession(hass, verify_ssl=verify_ssl)
    client = LcdClient(session, base_url, token)
    coordinator = LcdCoordinator(hass, client, scan_interval)
    # `qui` vit dans les options (jamais dans les données d'entrée : c'est un
    # identifiant d'exploitation, pas un secret, et il change sans recréer
    # l'entrée).
    coordinator.qui = str(entry.options.get(CONF_QUI) or "").strip()
    # Poussée d'états : seulement si de quoi la faire (webhook + site +
    # logement + au moins une cible déclarée). Sinon on ne lit rien.
    from .capacites import lire_entites

    entites = lire_entites(
        entry.options.get(CONF_ENTITES) or entry.data.get(CONF_ENTITES)
    )
    coordinator.pousser_etats = bool(
        entites
        and (entry.options.get(CONF_WEBHOOK_URL) or entry.data.get(CONF_WEBHOOK_URL))
        and (
            entry.options.get(CONF_WEBHOOK_SECRET)
            or entry.data.get(CONF_WEBHOOK_SECRET)
        )
        and (entry.options.get(CONF_SITE_CODE) or entry.data.get(CONF_SITE_CODE))
        and (
            entry.options.get(CONF_LOGEMENT_CODE)
            or entry.data.get(CONF_LOGEMENT_CODE)
        )
    )

    try:
        await coordinator.async_config_entry_first_refresh()
    except ConfigEntryAuthFailed:
        raise
    except ConfigEntryNotReady as err:
        # Le message porte l'URL, jamais le token (voir api.LcdClient.__repr__).
        raise ConfigEntryNotReady(
            f"passerelle LCD injoignable ({base_url}) : {err}"
        ) from err

    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    entry.async_on_unload(entry.add_update_listener(_async_options_updated))

    # Services de porte (spec 007, moitié HA). Enregistrés une seule fois,
    # quel que soit le nombre d'entrées : `async_enregistrer_services` est
    # idempotent. Les décharger au déchargement de l'entrée rendrait un
    # service fantôme si une autre entrée reste active.
    from .commande import async_enregistrer_services_commande
    from .services import async_enregistrer_services

    await async_enregistrer_services(hass)
    await async_enregistrer_services_commande(hass)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    decharge = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if decharge:
        hass.data.get(DOMAIN, {}).pop(entry.entry_id, None)
    return decharge


async def _async_options_updated(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Options modifiées (intervalle, `qui`, TLS) : on recharge l'entrée."""
    await hass.config_entries.async_reload(entry.entry_id)


__all__ = ["async_setup_entry", "async_unload_entry", "PLATFORMS", "aiohttp", "LcdError"]
