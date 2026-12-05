"""Boutons d'action LCD — la surface d'écriture, bornée.

**Ce que ce fichier n'est pas** : un accès libre aux moteurs. La passerelle
parc n'accepte que les actions de son allowlist fermée (`CIBLES` dans
la passerelle parc V1, supprimée), avec un `qui` humain, un `ref`
idempotent et un double journal. Un bouton HA est un raccourci vers cette
route, jamais un contournement.

**Le point dur, dit franchement** : la passerelle exige `qui` = un compte
humain de `acces.yaml`. Une automatisation HA n'est pas une personne. On
n'invente donc pas de compte machine — ce serait un mensonge d'auteur, et le
journal de la passerelle perdrait sa valeur de preuve. Sans `qui` renseigné
dans les options, le bouton refuse de partir et le dit.

Les boutons sont désactivés par défaut dans le registre HA : personne ne
relaie une écriture sans l'avoir activée explicitement.
"""

from __future__ import annotations

import logging
import uuid
from typing import Any

from homeassistant.components.button import ButtonEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .api import LcdAuthError, LcdConnectionError, LcdError, LcdResponseError
from .const import DOMAIN, KNOWN_ACTIONS
from .entity import EntiteLogement, logements_du_parc

_LOGGER = logging.getLogger(__name__)

# Actions sans montant à saisir. `prix`, `debiter` et les documents demandent
# des champs : ils passeront par un service, pas par un bouton muet qui
# devinerait le montant ou la pièce jointe.
ACTIONS_BOUTON: tuple[str, ...] = ("confirmer", "cloture_menage", "mission")


class BoutonAction(EntiteLogement, ButtonEntity):
    """Un bouton = une action allowlistée sur un logement."""

    _attr_entity_registry_enabled_default = False
    _attr_icon = "mdi:gesture-tap-button"

    def __init__(self, coordinator, box_id, logement_id, nom, action: str) -> None:
        self.action = action
        self.suffixe = f"action_{action}"
        self.libelle = f"Action {action}"
        super().__init__(coordinator, box_id, logement_id, nom)
        self._attr_translation_key = f"action_{action}"

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        attributs = super().extra_state_attributes
        attributs["action"] = self.action
        attributs["qui"] = self.coordinator.qui or None
        return attributs

    async def async_press(self) -> None:
        qui = self.coordinator.qui
        if not qui:
            raise HomeAssistantError(
                "Aucun compte humain configuré (`qui`). La passerelle refuse les "
                "comptes machine : renseignez un identifiant de `v2/data/migration-v1/acces.yaml` "
                "dans les options de l'intégration."
            )
        if self.action not in KNOWN_ACTIONS:
            raise HomeAssistantError(f"Action hors allowlist : {self.action}")

        payload = {
            "box_id": self.box_id,
            "logement_id": self.logement_id,
            "action": self.action,
            "qui": qui,
            # `ref` généré AVANT l'envoi : si HA rejoue l'appel après une
            # coupure réseau, la passerelle répond `idempotent: true` au lieu
            # de créer un doublon.
            "ref": f"HA-{self.action}-{uuid.uuid4().hex[:12]}",
            "data": {},
        }
        try:
            reponse = await self.coordinator.client.action(payload)
        except LcdAuthError as err:
            raise HomeAssistantError(f"Écriture refusée (auth) : {err}") from err
        except LcdResponseError as err:
            # La passerelle ne masque jamais une erreur moteur : on la remonte.
            raise HomeAssistantError(
                f"Écriture refusée par la passerelle : {err.status} {err.message}"
            ) from err
        except LcdConnectionError as err:
            raise HomeAssistantError(f"Passerelle injoignable : {err}") from err
        except LcdError as err:
            raise HomeAssistantError(f"Écriture impossible : {err}") from err

        _LOGGER.info(
            "Action LCD %s relayée sur %s/%s (ref=%s, idempotent=%s)",
            self.action,
            self.box_id,
            self.logement_id,
            reponse.get("ref"),
            reponse.get("idempotent"),
        )
        await self.coordinator.async_request_refresh()


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    coordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(
        BoutonAction(coordinator, box_id, logement_id, nom, action)
        for box_id, logement_id, nom in logements_du_parc(coordinator)
        for action in ACTIONS_BOUTON
    )


__all__ = ["async_setup_entry", "ACTIONS_BOUTON", "BoutonAction"]
