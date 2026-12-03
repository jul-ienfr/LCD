"""Poussée des états vers v2 (spec 008, T026).

La box **pousse**, v2 n'interroge jamais la box pour ça : la box n'ouvre aucun
port entrant. Même signature que les événements de porte (HMAC-SHA256 sur le
corps exact).

Ce que ce module ne fait pas :

- il ne pousse pas une valeur qu'il n'a pas lue : `None` (= entité absente)
  est ignoré, pas envoyé comme « 0 » ;
- il ne pousse pas en boucle serrée : l'appelant décide de la cadence, et une
  entité qui ne change pas n'a pas besoin d'être repoussée toutes les 5 s ;
- il ne lève jamais : un état manqué est un décalage d'affichage, pas une
  raison de faire échouer une automatisation.

Le corps envoyé :

    {
      "type": "etat.consigne_clim",
      "site": "site_santa_severa",
      "logement": "log1",
      "cible": "clim_salon",
      "capacite": "consigne_clim",
      "valeur": 21.5,
      "constate": "2026-12-03T21:14:00Z"
    }

`cible` est un NOM LOGIQUE. Aucun `entity_id` ne sort de la box.
"""

from __future__ import annotations

import json
import logging
import time
from typing import Any

import aiohttp

from .const import WEBHOOK_TIMEOUT

_LOGGER = logging.getLogger(__name__)


def construire_etat(
    *,
    site: str,
    logement: str,
    cible: str,
    capacite: str,
    valeur: Any,
    constate: str | None = None,
) -> dict[str, Any]:
    """Corps attendu par `POST /api/ha/evenements` pour un état."""
    return {
        "type": f"etat.{capacite}",
        "site": site,
        "logement": logement,
        "cible": cible,
        "capacite": capacite,
        "valeur": valeur,
        "constate": constate
        or time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }


def signer(secret: str, corps: str) -> str:
    """Réutilise la signature du webhook de porte : une seule implémentation."""
    from .webhook import signer as signer_webhook

    return signer_webhook(secret, corps)


async def envoyer_etats(
    session: aiohttp.ClientSession,
    url: str,
    secret: str,
    etats: list[dict[str, Any]],
) -> tuple[int, int]:
    """Envoie une salve d'états. Retourne `(envoyés, échoués)`, sans lever.

    Une salve, un échec réseau : les états sont perdus volontairement. Ils
    seront repoussés au prochain changement ; rejouer ferait doublon avec un
    état plus récent que l'appelant est déjà en train de lire.
    """
    if not url or not secret or not etats:
        return 0, 0

    envoyes = 0
    echoues = 0
    for etat in etats:
        corps = json.dumps(etat, separators=(",", ":"), ensure_ascii=False)
        entetes = {
            "Content-Type": "application/json",
            "X-LCD-Signature": signer(secret, corps),
            "X-LCD-Timestamp": str(int(time.time())),
        }
        try:
            async with session.post(
                url,
                data=corps,
                headers=entetes,
                timeout=aiohttp.ClientTimeout(total=WEBHOOK_TIMEOUT),
            ) as reponse:
                if reponse.status in (200, 202):
                    envoyes += 1
                else:
                    echoues += 1
                    _LOGGER.debug(
                        "État %s non accepté : HTTP %s",
                        etat.get("cible"),
                        reponse.status,
                    )
        except TimeoutError:
            echoues += 1
        except aiohttp.ClientError as err:
            # Le message porte l'URL, jamais le secret ni la signature.
            echoues += 1
            _LOGGER.debug("État %s non transmis : %s", etat.get("cible"), str(err)[:200])
    return envoyes, echoues


__all__ = ["construire_etat", "envoyer_etats", "signer"]
