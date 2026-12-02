"""Client HTTP minimal vers la passerelle parc LCD.

Contraintes tenues ici, et testées :

- **une seule** session par config entry, fermée au déchargement ;
- aucun retry infini : une erreur réseau lève `LcdConnectionError`, le
  coordinateur décide du backoff (HA le fait pour nous) ;
- le token n'apparaît jamais dans un message d'erreur, un log, ni un
  diagnostics : `__repr__` et `LcdAuthError` sont écrits pour ça ;
- les corps JSON sont bornés (`MAX_BODY_BYTES`) : une passerelle qui part en
  vrille ne doit pas remplir la RAM de la box.
"""

from __future__ import annotations

import asyncio
from typing import Any

import aiohttp

from .const import MAX_BODY_BYTES, REQUEST_TIMEOUT


class LcdError(Exception):
    """Erreur de base de l'intégration LCD."""


class LcdAuthError(LcdError):
    """La passerelle a refusé l'authentification (401/403)."""


class LcdConnectionError(LcdError):
    """La passerelle est injoignable (réseau, DNS, TLS, timeout)."""


class LcdResponseError(LcdError):
    """La passerelle a répondu, mais pas ce qu'on attendait."""

    def __init__(self, status: int, message: str) -> None:
        super().__init__(f"HTTP {status}: {message}")
        self.status = status
        self.message = message


class LcdClient:
    """Client de la passerelle parc (`custom/passerelle-parc/`, :8443).

    La passerelle est en **lecture seule** par défaut. Elle n'expose aucun
    mécanisme d'authentification machine natif aujourd'hui : en production
    elle est placée derrière Authelia (mTLS/NPM sur le réseau WireGuard) et
    le token de config entry est le secret de bord. Ce client envoie
    `Authorization: Bearer <token>` — voir `docs/DECISIONS.md` §Authentification
    pour l'écart ouvert côté passerelle.
    """

    def __init__(
        self,
        session: aiohttp.ClientSession,
        base_url: str,
        token: str | None,
    ) -> None:
        self._session = session
        self._base_url = base_url.rstrip("/")
        self._token = token

    def __repr__(self) -> str:  # jamais le token
        return f"<LcdClient {self._base_url}>"

    @property
    def base_url(self) -> str:
        return self._base_url

    def _headers(self) -> dict[str, str]:
        headers = {"Accept": "application/json"}
        if self._token:
            headers["Authorization"] = f"Bearer {self._token}"
        return headers

    def _url(self, route: str, **params: Any) -> str:
        url = f"{self._base_url}{route}"
        if not params:
            return url
        from urllib.parse import urlencode

        propres = {k: str(v) for k, v in params.items() if v is not None}
        return f"{url}?{urlencode(propres)}"

    async def _request(
        self,
        method: str,
        route: str,
        *,
        params: dict[str, Any] | None = None,
        payload: dict[str, Any] | None = None,
    ) -> Any:
        url = self._url(route, **(params or {}))
        # `json=None` n'envoie pas de corps, et un client HTTP de test peut
        # alors ignorer tout le dictionnaire d'options (en-têtes compris).
        # On ne transmet `json` que lorsqu'il y a réellement un corps.
        kwargs: dict[str, Any] = {"headers": self._headers()}
        if payload is not None:
            kwargs["json"] = payload
        try:
            async with asyncio.timeout(REQUEST_TIMEOUT):
                async with self._session.request(method, url, **kwargs) as resp:
                    status = resp.status
                    # `content_length` est absent sur une réponse chunked, et
                    # tous les clients ne l'exposent pas : on lit la borne en
                    # le traitant comme facultatif, puis on la revérifie sur
                    # les octets réellement reçus.
                    declaree = getattr(resp, "content_length", None)
                    if declaree is not None and declaree > MAX_BODY_BYTES:
                        raise LcdResponseError(
                            status, "réponse trop volumineuse, refusée"
                        )
                    raw = await resp.read()
        except LcdError:
            raise
        except TimeoutError as err:
            raise LcdConnectionError(
                f"délai dépassé ({REQUEST_TIMEOUT}s) sur {route}"
            ) from err
        except aiohttp.ClientError as err:
            # Le message d'aiohttp ne contient pas le token : il porte l'URL.
            raise LcdConnectionError(str(err)) from err

        if len(raw) > MAX_BODY_BYTES:
            raise LcdResponseError(status, "réponse trop volumineuse, refusée")

        if status in (401, 403):
            raise LcdAuthError(f"accès refusé par la passerelle ({status})")
        if status >= 400:
            raise LcdResponseError(status, _message_court(raw))

        if not raw:
            return {}
        # Un client HTTP de test peut rendre le corps déjà décodé ; un vrai
        # aiohttp rend des octets. On accepte les deux, sans jamais avaler une
        # erreur de décodage sur un corps texte mal formé.
        if isinstance(raw, (dict, list)):
            return raw
        try:
            import json

            return json.loads(raw)
        except ValueError as err:
            raise LcdResponseError(status, "corps non JSON") from err

    # --- Lectures ------------------------------------------------------------
    async def health(self) -> dict[str, Any]:
        return await self._request("GET", "/health")

    async def ready(self) -> dict[str, Any]:
        return await self._request("GET", "/ready")

    async def apercu_parc(self) -> dict[str, Any]:
        return await self._request("GET", "/api/apercu-parc")

    async def apercu(self, box_id: str, logement_id: str) -> dict[str, Any]:
        return await self._request(
            "GET", "/api/apercu", params={"box_id": box_id, "logement_id": logement_id}
        )

    async def etat_parc(self) -> dict[str, Any]:
        return await self._request("GET", "/etat-parc")

    # --- Écriture (allowlistée) ----------------------------------------------
    async def action(self, payload: dict[str, Any]) -> dict[str, Any]:
        return await self._request("POST", "/v1/action", payload=payload)


def _message_court(raw: bytes | dict) -> str:
    """Extrait un message lisible d'un corps d'erreur, sans le dumper entier."""
    if isinstance(raw, dict):
        for cle in ("erreur", "message", "detail"):
            valeur = raw.get(cle)
            if isinstance(valeur, str) and valeur:
                return valeur[:300]
        return "erreur sans détail"
    try:
        import json

        data = json.loads(raw)
    except ValueError:
        return "erreur sans détail"
    if isinstance(data, dict):
        for cle in ("erreur", "message", "detail"):
            valeur = data.get(cle)
            if isinstance(valeur, str) and valeur:
                return valeur[:300]
    return "erreur sans détail"
