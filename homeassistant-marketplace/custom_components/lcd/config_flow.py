"""Configuration flow de l'intégration LCD.

Deux étapes seulement : l'adresse de la passerelle, puis un contrôle réel
de `/ready`. On refuse d'enregistrer une entrée qui ne répond pas — une
entrée cassée qui « a l'air » configurée ferait croire à une box saine.

Le token est optionnel aujourd'hui : la passerelle parc n'a pas
d'authentification machine (voir `docs/DECISIONS.md` §3). Il est présent pour
le jour où elle en aura une, et pour un proxy qui l'exigerait déjà.
"""

from __future__ import annotations

import logging
from typing import Any

import aiohttp
import voluptuous as vol

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.core import callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api import LcdAuthError, LcdClient, LcdConnectionError, LcdError, LcdResponseError
from .const import (
    CONF_BASE_URL,
    CONF_ENTITES,
    CONF_LOGEMENT_CODE,
    CONF_QUI,
    CONF_SCAN_INTERVAL,
    CONF_SITE_CODE,
    CONF_TOKEN,
    CONF_VERIFY_SSL,
    CONF_WEBHOOK_SECRET,
    CONF_WEBHOOK_URL,
    DEFAULT_SCAN_INTERVAL,
    DEFAULT_VERIFY_SSL,
    DOMAIN,
    MAX_SCAN_INTERVAL,
    MIN_SCAN_INTERVAL,
    NAME,
)

_LOGGER = logging.getLogger(__name__)

STEP_USER_DATA_SCHEMA = vol.Schema(
    {
        vol.Required(CONF_BASE_URL): str,
        vol.Optional(CONF_TOKEN, default=""): str,
        vol.Optional(CONF_VERIFY_SSL, default=DEFAULT_VERIFY_SSL): bool,
    }
)


def _normaliser_url(valeur: str) -> str:
    """Accepte `10.99.0.1:8443` comme `https://parc.exemple.fr`.

    Une URL sans schéma est une erreur classique de saisie ; on la complète
    plutôt que de renvoyer un message d'erreur obscur.
    """
    url = valeur.strip().rstrip("/")
    if not url:
        return ""
    if "://" not in url:
        url = f"http://{url}"
    return url


class LcdConfigFlow(ConfigFlow, domain=DOMAIN):
    """Ajout d'une passerelle parc LCD."""

    VERSION = 1

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        erreurs: dict[str, str] = {}

        if user_input is not None:
            base_url = _normaliser_url(user_input[CONF_BASE_URL])
            token = (user_input.get(CONF_TOKEN) or "").strip() or None
            verify_ssl = bool(user_input.get(CONF_VERIFY_SSL, DEFAULT_VERIFY_SSL))

            if not base_url:
                erreurs["base"] = "url_vide"
            else:
                erreur = await self._tester(base_url, token, verify_ssl)
                if erreur:
                    erreurs["base"] = erreur
                else:
                    await self.async_set_unique_id(base_url)
                    self._abort_if_unique_id_configured()
                    donnees = {
                        CONF_BASE_URL: base_url,
                        CONF_VERIFY_SSL: verify_ssl,
                        CONF_SCAN_INTERVAL: DEFAULT_SCAN_INTERVAL,
                    }
                    if token:
                        donnees[CONF_TOKEN] = token
                    return self.async_create_entry(title=f"{NAME} ({base_url})", data=donnees)

        return self.async_show_form(
            step_id="user",
            data_schema=self.add_suggested_values_to_schema(
                STEP_USER_DATA_SCHEMA, user_input or {}
            ),
            errors=erreurs,
        )

    async def async_step_reauth(
        self, entry_data: dict[str, Any]
    ) -> ConfigFlowResult:
        """Ré-authentification : on redemande seulement le token."""
        return await self.async_step_reauth_confirm()

    async def async_step_reauth_confirm(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        erreurs: dict[str, str] = {}
        entry = self.hass.config_entries.async_get_entry(self.context["entry_id"])

        if user_input is not None and entry is not None:
            token = (user_input.get(CONF_TOKEN) or "").strip() or None
            erreur = await self._tester(
                entry.data[CONF_BASE_URL],
                token,
                entry.data.get(CONF_VERIFY_SSL, DEFAULT_VERIFY_SSL),
            )
            if erreur:
                erreurs["base"] = erreur
            else:
                self.hass.config_entries.async_update_entry(
                    entry, data={**entry.data, CONF_TOKEN: token} if token else entry.data
                )
                await self.hass.config_entries.async_reload(entry.entry_id)
                return self.async_abort(reason="reauth_successful")

        return self.async_show_form(
            step_id="reauth_confirm",
            data_schema=vol.Schema({vol.Optional(CONF_TOKEN, default=""): str}),
            errors=erreurs,
        )

    async def _tester(
        self, base_url: str, token: str | None, verify_ssl: bool
    ) -> str | None:
        """Retourne une clé d'erreur de traduction, ou None si tout va bien."""
        session = async_get_clientsession(self.hass, verify_ssl=verify_ssl)
        client = LcdClient(session, base_url, token)
        try:
            reponse = await client.ready()
        except LcdAuthError:
            return "auth"
        except LcdConnectionError:
            return "cannot_connect"
        except LcdResponseError as err:
            # `/ready` répond 503 quand `boxes.yaml` est vide ou sans
            # endpoints : la passerelle est joignable, elle n'a juste rien à
            # servir. Ce n'est ni « injoignable » ni « erreur inconnue ».
            if err.status == 503:
                return "not_ready"
            return "unknown"
        except LcdError:
            return "unknown"
        except Exception:  # noqa: BLE001 - jamais de trace brute dans l'UI
            _LOGGER.exception("Erreur inattendue pendant le test de connexion LCD")
            return "unknown"

        if not isinstance(reponse, dict) or not reponse.get("ok"):
            # `/ready` répond 503 quand boxes.yaml est vide ou sans endpoints :
            # la passerelle est joignable mais n'a rien à servir.
            return "not_ready"
        return None

    @staticmethod
    @callback
    def async_get_options_flow(config_entry) -> OptionsFlow:
        return LcdOptionsFlow()


class LcdOptionsFlow(OptionsFlow):
    """Intervalle de rafraîchissement et vérification TLS."""

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        if user_input is not None:
            nouveau = dict(self.config_entry.options)
            nouveau[CONF_SCAN_INTERVAL] = int(user_input[CONF_SCAN_INTERVAL])
            nouveau[CONF_VERIFY_SSL] = bool(user_input[CONF_VERIFY_SSL])
            # `qui` reste optionnel : sans lui, les boutons d'action refusent
            # de partir, mais la lecture fonctionne.
            nouveau[CONF_QUI] = str(user_input.get(CONF_QUI) or "").strip()
            nouveau[CONF_SITE_CODE] = str(user_input.get(CONF_SITE_CODE) or "").strip()
            nouveau[CONF_WEBHOOK_URL] = str(
                user_input.get(CONF_WEBHOOK_URL) or ""
            ).strip()
            nouveau[CONF_WEBHOOK_SECRET] = str(
                user_input.get(CONF_WEBHOOK_SECRET) or ""
            ).strip()
            # `entites` : JSON `{"clim_salon": "climate.salon"}`. Validé au
            # chargement (commande.py), pas ici — une valeur invalide refuse
            # les commandes sans empêcher l'intégration de démarrer.
            nouveau[CONF_ENTITES] = str(user_input.get(CONF_ENTITES) or "").strip()
            nouveau[CONF_LOGEMENT_CODE] = str(
                user_input.get(CONF_LOGEMENT_CODE) or ""
            ).strip()
            return self.async_create_entry(title="", data=nouveau)

        actuel = self.config_entry

        def _opt(cle, defaut):
            return actuel.options.get(cle, actuel.data.get(cle, defaut))

        return self.async_show_form(
            step_id="init",
            data_schema=vol.Schema(
                {
                    vol.Required(
                        CONF_SCAN_INTERVAL,
                        default=_opt(CONF_SCAN_INTERVAL, DEFAULT_SCAN_INTERVAL),
                    ): vol.All(
                        int, vol.Range(min=MIN_SCAN_INTERVAL, max=MAX_SCAN_INTERVAL)
                    ),
                    vol.Required(
                        CONF_VERIFY_SSL, default=_opt(CONF_VERIFY_SSL, DEFAULT_VERIFY_SSL)
                    ): bool,
                    vol.Optional(CONF_QUI, default=_opt(CONF_QUI, "")): str,
                    vol.Optional(CONF_SITE_CODE, default=_opt(CONF_SITE_CODE, "")): str,
                    vol.Optional(
                        CONF_WEBHOOK_URL, default=_opt(CONF_WEBHOOK_URL, "")
                    ): str,
                    vol.Optional(
                        CONF_WEBHOOK_SECRET, default=_opt(CONF_WEBHOOK_SECRET, "")
                    ): str,
                    vol.Optional(
                        CONF_ENTITES, default=_opt(CONF_ENTITES, "")
                    ): str,
                    vol.Optional(
                        CONF_LOGEMENT_CODE, default=_opt(CONF_LOGEMENT_CODE, "")
                    ): str,
                }
            ),
        )


__all__ = ["LcdConfigFlow", "LcdOptionsFlow", "aiohttp"]
