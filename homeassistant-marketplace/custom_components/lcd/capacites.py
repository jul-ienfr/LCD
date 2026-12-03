"""Capacités Home Assistant exposées à LCD — liste FERMÉE.

C'est ici, et **seulement** ici, que vivent les noms d'entités. v2 ne connaît
que des noms logiques (`clim_salon`, `hall`) ; la box traduit. C'est
l'invariant SC-004 / SC-009 du projet : aucun `entity_id` dans le dépôt v2.

Trois garde-fous, dans cet ordre :

1. **La capacité doit exister dans `CAPACITES`.** Un appel qui demanderait
   `climate.set_temperature` librement est refusé, même si le service existe
   dans Home Assistant. LCD ne devient pas un accès root à HA.
2. **La cible doit être déclarée** dans l'option `entites` de l'entrée. Un nom
   logique inconnu ne se résout pas « au plus proche » : il est refusé.
3. **Le domaine réel de l'entité doit correspondre** à celui de la capacité.
   Une lumière déclarée sur `climate.*` est une erreur de configuration, pas
   une autorisation implicite.

Le fichier ne fait aucun I/O : il lit un dictionnaire, il rend une décision.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from typing import Any, Final

_LOGGER = logging.getLogger(__name__)

# Attribut relu quand la capacité n'en déclare pas d'autre.
ATTRIBUT_STATE: Final = "state"


@dataclass(frozen=True)
class Capacite:
    """Une capacité : un service HA fermé, des bornes, une vérification."""

    domaine: str
    service: str
    type: str  # "nombre" | "booleen" | "choix" | "lecture"
    attribut: str | None = None
    min: float | None = None
    max: float | None = None
    choix: tuple[str, ...] = ()
    #: Exige `confirme: true` dans la requête (ouverture de porte).
    confirmation: bool = False

    @property
    def lecture(self) -> str:
        """Attribut relu pour vérifier l'effet."""
        return self.attribut or ATTRIBUT_STATE


# Miroir exact de `v2/src/domain/ha/capacites.ts`. Toute divergence est un
# défaut : le jour où l'un change, l'autre doit changer dans le même commit.
CAPACITES: Final[dict[str, Capacite]] = {
    "lire_etat": Capacite(domaine="homeassistant", service="lire", type="lecture"),
    "consigne_clim": Capacite(
        domaine="climate",
        service="set_temperature",
        type="nombre",
        attribut="temperature",
        min=16,
        max=30,
    ),
    "consigne_chauffage": Capacite(
        domaine="climate",
        service="set_temperature",
        type="nombre",
        attribut="temperature",
        min=14,
        max=24,
    ),
    "lumieres": Capacite(domaine="light", service="turn_on", type="booleen"),
    "ouvrir_porte": Capacite(
        domaine="script",
        service="unlock_garde",
        type="booleen",
        confirmation=True,
    ),
    "scenario": Capacite(
        domaine="script",
        service="scene",
        type="choix",
        attribut="scene",
    ),
}


class CapaciteRefusee(Exception):
    """Refus métier : rien n'est appelé. Le message est destiné au journal."""


@dataclass(frozen=True)
class Cible:
    """Une cible déclarée : son nom logique et son entity_id réel."""

    nom: str
    entity_id: str

    @property
    def domaine(self) -> str:
        return self.entity_id.split(".", 1)[0]

    @property
    def objet(self) -> str:
        """Nom d'objet sans domaine — `unlock_garde` pour un script."""
        return self.entity_id.split(".", 1)[1]


def _entity_id_valide(valeur: str) -> bool:
    if valeur.count(".") != 1:
        return False
    domaine, objet = valeur.split(".", 1)
    if not domaine or not objet:
        return False
    autorise = set("abcdefghijklmnopqrstuvwxyz0123456789_")
    return set(domaine) <= autorise and set(objet) <= autorise


def lire_entites(brut: Any) -> dict[str, str]:
    """Lit l'option `entites` : un JSON `{"clim_salon": "climate.salon"}`.

    Une valeur invalide rend un dictionnaire vide plutôt qu'une exception :
    une entrée mal configurée doit refuser les commandes, pas empêcher
    l'intégration de démarrer (les capteurs de suivi restent utiles).
    """
    if isinstance(brut, dict):
        source = brut
    elif isinstance(brut, str) and brut.strip():
        try:
            source = json.loads(brut)
        except ValueError:
            _LOGGER.warning(
                "Option `entites` illisible : les commandes LCD seront refusées"
            )
            return {}
    else:
        return {}

    if not isinstance(source, dict):
        return {}
    propres: dict[str, str] = {}
    for nom, entity_id in source.items():
        if not isinstance(nom, str) or not isinstance(entity_id, str):
            continue
        valeur = entity_id.strip()
        if _entity_id_valide(valeur):
            propres[nom.strip()] = valeur
    return propres


def resoudre_capacite(nom: str) -> Capacite:
    """Capacité par nom logique, ou par `domaine.service` quand c'est unique.

    v2 envoie `domaine.service` (c'est tout ce qu'il connaît côté box). On
    accepte les deux formes, mais on ne devine jamais : un `domaine.service`
    absent de la liste fermée est refusé.
    """
    capacite = CAPACITES.get(nom)
    if capacite is not None:
        return capacite

    correspondances = [
        c for c in CAPACITES.values() if f"{c.domaine}.{c.service}" == nom
    ]
    if len(correspondances) == 1:
        return correspondances[0]
    if len(correspondances) > 1:
        # `climate.set_temperature` sert deux capacités : la forme explicite
        # est requise, sinon on ne peut pas distinguer une clim d'un chauffage.
        raise CapaciteRefusee(
            f"Capacité ambiguë : « {nom} ». Utilisez son nom logique."
        )
    raise CapaciteRefusee(f"Capacité inconnue : « {nom} ».")


def resoudre_cible(
    nom: str, entites: dict[str, str], capacite: Capacite
) -> Cible:
    """Nom logique → cible déclarée, avec contrôle de domaine."""
    entity_id = entites.get(nom)
    if not entity_id:
        raise CapaciteRefusee(
            f"Cible inconnue : « {nom} ». Déclarez-la dans l'option `entites`."
        )
    cible = Cible(nom=nom, entity_id=entity_id)
    if capacite.type != "lecture" and cible.domaine != capacite.domaine:
        raise CapaciteRefusee(
            f"« {nom} » est déclarée sur `{cible.domaine}`, "
            f"la capacité attend `{capacite.domaine}`."
        )
    return cible


def valider_valeur(capacite: Capacite, valeur: Any) -> str | None:
    """Motif de refus, ou `None`. Même vocabulaire que v2."""
    if capacite.type == "lecture":
        return None
    if capacite.type == "nombre":
        if isinstance(valeur, bool) or not isinstance(valeur, (int, float)):
            return "valeur_non_numerique"
        if capacite.min is not None and valeur < capacite.min:
            return "hors_bornes"
        if capacite.max is not None and valeur > capacite.max:
            return "hors_bornes"
        return None
    if capacite.type == "booleen":
        return None if isinstance(valeur, bool) else "valeur_non_booleenne"
    if capacite.type == "choix":
        if not isinstance(valeur, str):
            return "valeur_non_textuelle"
        if capacite.choix and valeur not in capacite.choix:
            return "valeur_hors_choix"
        return None
    return "type_inconnu"


__all__ = [
    "ATTRIBUT_STATE",
    "CAPACITES",
    "Capacite",
    "CapaciteRefusee",
    "Cible",
    "lire_entites",
    "resoudre_capacite",
    "resoudre_cible",
    "valider_valeur",
]
