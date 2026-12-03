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
        # Poussée d'états (spec 008, T026). Désactivée tant qu'aucun webhook
        # n'est configuré : inutile de lire des entités pour rien.
        self.pousser_etats: bool = False
        # Dernière valeur poussée par cible : HA n'a pas de notion de « rien
        # n'a bougé » côté notre API, donc c'est nous qui la portons. Sans ça,
        # un état identique repartirait à chaque cycle de 5 minutes.
        self._derniers_etats: dict[str, Any] = {}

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

        donnees = LcdParcData(
            generated_at=reponse.get("generated_at"),
            fanout_ms=reponse.get("fanout_ms"),
            boxes=_liste_dicts(reponse.get("boxes")),
            logements=[x for x in logements if isinstance(x, dict)],
            alertes=_liste_dicts(reponse.get("alertes")),
            alertes_parc=list(reponse.get("alertes_parc") or []),
            raw_keys=sorted(reponse.keys()),
        )

        # La poussée d'états vient APRÈS la lecture : un échec de poussée ne
        # doit jamais faire échouer le rafraîchissement des capteurs. Un état
        # perdu est un affichage en retard, pas une box muette.
        if self.pousser_etats:
            try:
                await self._pousser_etats()
            except Exception:  # noqa: BLE001 - jamais fatal
                _LOGGER.debug("Poussée d'états HA ignorée (erreur)", exc_info=True)

        return donnees

    async def _pousser_etats(self) -> None:
        """Pousse les cibles déclarées dont la valeur a changé.

        `entity_id` et la correspondance nom logique → entité viennent de
        l'option `entites` : ce module ne les connaît pas, et ne doit pas.
        """
        from homeassistant.helpers.aiohttp_client import async_get_clientsession

        from .capacites import lire_entites
        from .etats import construire_etat, envoyer_etats

        entree = self.config_entry
        if entree is None:
            return
        options = entree.options
        url = str(options.get("webhook_url") or entree.data.get("webhook_url") or "")
        secret = str(
            options.get("webhook_secret") or entree.data.get("webhook_secret") or ""
        )
        site = str(options.get("site_code") or entree.data.get("site_code") or "")
        # Le code logement n'existe pas encore par entrée : une box sert un
        # site, et le logement est porté par chaque enregistrement d'état. On
        # lit la table de correspondance explicite, à défaut rien.
        logement = str(options.get("logement_code") or entree.data.get("logement_code") or "")
        if not (url and secret and site and logement):
            return

        entites = lire_entites(options.get("entites") or entree.data.get("entites"))
        if not entites:
            return

        a_pousser: list[dict[str, Any]] = []
        for cible, entity_id in entites.items():
            etat = self.hass.states.get(entity_id)
            if etat is None:
                # Entité absente : on ne pousse PAS `None`. Une valeur nulle
                # envahirait l'écran et ferait croire à un équipement éteint.
                continue
            valeur: Any = etat.state
            attribut_temperature = etat.attributes.get("temperature")
            if attribut_temperature is not None:
                valeur = attribut_temperature

            if self._derniers_etats.get(cible) == valeur:
                continue
            self._derniers_etats[cible] = valeur
            a_pousser.append(
                construire_etat(
                    site=site,
                    logement=logement,
                    cible=cible,
                    capacite=cible,
                    valeur=valeur,
                )
            )

        if not a_pousser:
            return
        await envoyer_etats(
            async_get_clientsession(self.hass), url, secret, a_pousser
        )


def _liste_dicts(valeur: Any) -> list[dict[str, Any]]:
    if not isinstance(valeur, list):
        return []
    return [x for x in valeur if isinstance(x, dict)]


def _secondes(valeur: int):
    from datetime import timedelta

    return timedelta(seconds=valeur)


__all__ = ["LcdCoordinator", "LcdParcData", "DOMAIN"]
