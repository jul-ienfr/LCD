"""Coordinateur de données LCD.

Un seul fan-out vers la passerelle alimente toutes les entités de l'entrée.
La passerelle fait elle-même le fan-out vers les boxes (TTL 90 s) : HA ne
doit pas marteler les moteurs, donc l'intervalle minimal est borné
(`MIN_SCAN_INTERVAL`) et l'intervalle par défaut est large (300 s).

`stale` est une donnée de premier ordre, pas un détail : la doctrine LCD est
« dégradé dit, jamais inventé ». Une carte `stale` remonte dans
`last_update_success` ET dans des attributs explicites, pour qu'une
automatisation puisse distinguer « pas d'alerte » de « box muette ».
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .api import LcdAuthError, LcdClient, LcdConnectionError, LcdError
from .const import DOMAIN, NAME

_LOGGER = logging.getLogger(__name__)


@dataclass(slots=True)
class LcdParcData:
    """Photo d'un parc, telle qu'un cycle de rafraîchissement l'a produite."""

    generated_at: str | None = None
    fanout_ms: int | None = None
    boxes: list[dict[str, Any]] = field(default_factory=list)
    logements: list[dict[str, Any]] = field(default_factory=list)
    alertes: list[dict[str, Any]] = field(default_factory=list)
    alertes_parc: list[Any] = field(default_factory=list)
    raw_keys: list[str] = field(default_factory=list)

    def by_logement(self, logement_id: str) -> dict[str, Any] | None:
        for logement in self.logements:
            if logement.get("logement_id") == logement_id:
                return logement
        return None

    @property
    def all_logements(self) -> list[tuple[str, str, str]]:
        """Triplets (box_id, logement_id, nom), dédupliqués et ordonnés."""
        vus: set[tuple[str, str]] = set()
        out: list[tuple[str, str, str]] = []
        for logement in self.logements:
            box_id = str(logement.get("box_id") or "")
            logement_id = str(logement.get("logement_id") or "")
            if not logement_id or (box_id, logement_id) in vus:
                continue
            vus.add((box_id, logement_id))
            out.append((box_id, logement_id, str(logement.get("nom") or logement_id)))
        return sorted(out, key=lambda item: (item[0], item[1]))


class LcdCoordinator(DataUpdateCoordinator[LcdParcData]):
    """Rafraîchit l'aperçu du parc et le met à disposition des entités."""

    def __init__(
        self,
        hass: HomeAssistant,
        client: LcdClient,
        scan_interval: int,
    ) -> None:
        super().__init__(
            hass,
            _LOGGER,
            name=f"{NAME} ({client.base_url})",
            update_interval=_secondes(scan_interval),
        )
        self.client = client
        # Compte humain sous lequel les écritures relayées sont tracées.
        # Renseigné par `__init__.py` depuis les options ; vide = écritures
        # indisponibles (les boutons lèvent une erreur explicite).
        self.qui: str = ""

    async def _async_update_data(self) -> LcdParcData:
        try:
            reponse = await self.client.apercu_parc()
        except LcdAuthError as err:
            # Une auth cassée ne se répare pas en réessayant toutes les 5 min :
            # HA affiche « reauth required » sur l'entrée.
            raise UpdateFailed(f"authentification refusée : {err}") from err
        except LcdConnectionError as err:
            raise UpdateFailed(f"passerelle injoignable : {err}") from err
        except LcdError as err:
            raise UpdateFailed(f"réponse inexploitable : {err}") from err

        if not isinstance(reponse, dict):
            raise UpdateFailed("l'aperçu du parc n'est pas un objet JSON")

        logements = reponse.get("logements")
        if not isinstance(logements, list):
            # Ne jamais transformer une réponse malformée en « parc vide » :
            # 0 logement et « je n'ai rien compris » ne se ressemblent que
            # trop dans un dashboard.
            raise UpdateFailed("l'aperçu ne contient pas de liste `logements`")

        return LcdParcData(
            generated_at=reponse.get("generated_at"),
            fanout_ms=reponse.get("fanout_ms"),
            boxes=_liste_dicts(reponse.get("boxes")),
            logements=[x for x in logements if isinstance(x, dict)],
            alertes=_liste_dicts(reponse.get("alertes")),
            alertes_parc=list(reponse.get("alertes_parc") or []),
            raw_keys=sorted(reponse.keys()),
        )


def _liste_dicts(valeur: Any) -> list[dict[str, Any]]:
    if not isinstance(valeur, list):
        return []
    return [x for x in valeur if isinstance(x, dict)]


def _secondes(valeur: int):
    from datetime import timedelta

    return timedelta(seconds=valeur)


__all__ = ["LcdCoordinator", "LcdParcData", "DOMAIN"]
