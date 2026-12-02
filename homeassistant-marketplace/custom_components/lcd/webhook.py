"""Émission d'un événement de porte vers v2 (`POST /api/ha/evenements`).

Contrat : `specs/007-intercom-ring-lcd/contracts/portes-api.contract.md`.
La box **pousse**, v2 n'appelle jamais la box pour ça. Deux en-têtes, un corps
JSON :

    X-LCD-Signature: sha256=<hex>
    X-LCD-Timestamp: <epoch secondes>

Points tenus ici :

- **Signature avant tout** : HMAC-SHA256 sur le corps exact envoyé, en
  hexadecimal. v2 compare en temps constant et refuse au-delà de 300 s.
- **Aucun secret journalisé** : ni le secret, ni la signature, ni l'URL
  complète dans un message d'erreur.
- **Pas de rejeu automatique** : un événement d'ouverture perdu est un
  manque d'audit, pas une raison d'ouvrir deux fois. On le signale, on
  n'insiste pas.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import time
from typing import Any

import aiohttp

from .const import WEBHOOK_TIMEOUT

_LOGGER = logging.getLogger(__name__)


def signer(secret: str, corps: str) -> str:
    """`sha256=<hex>` — même calcul que `signerWebhook` côté v2."""
    digest = hmac.new(secret.encode("utf-8"), corps.encode("utf-8"), hashlib.sha256)
    return f"sha256={digest.hexdigest()}"


def construire_evenement(
    *,
    site: str,
    porte: str,
    logement: str | None,
    outcome: str,
    reason: str,
) -> dict[str, Any]:
    """Corps attendu par v2. `type` est le seul type que v2 accepte aujourd'hui."""
    return {
        "type": "porte.ouverture",
        "site": site,
        "porte": porte,
        "logement": logement,
        "outcome": outcome,
        "reason": reason,
        "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }


async def envoyer(
    session: aiohttp.ClientSession,
    url: str,
    secret: str,
    evenement: dict[str, Any],
) -> tuple[bool, str]:
    """Envoie un événement signé. Retourne `(ok, message)` sans jamais lever.

    Un échec d'audit ne doit pas masquer le résultat de l'ouverture : la
    porte s'est peut-être ouverte. L'appelant décide quoi en faire.
    """
    corps = json.dumps(evenement, separators=(",", ":"), ensure_ascii=False)
    entetes = {
        "Content-Type": "application/json",
        "X-LCD-Signature": signer(secret, corps),
        "X-LCD-Timestamp": str(int(time.time())),
    }
    try:
        # La session est INJECTÉE, jamais créée ici : HA gère son pool, son
        # DNS et sa fermeture. Ouvrir une session à chaque événement fuyait
        # des connexions et contournait la configuration de HA.
        async with session.post(
            url,
            data=corps,
            headers=entetes,
            timeout=aiohttp.ClientTimeout(total=WEBHOOK_TIMEOUT),
        ) as reponse:
            texte = (await reponse.text())[:300]
            if reponse.status in (200, 202):
                return True, texte or "OK"
            return False, f"HTTP {reponse.status} {texte}".strip()
    except TimeoutError:
        return False, "délai dépassé"
    except aiohttp.ClientError as err:
        # Le message d'aiohttp porte l'URL, jamais le secret ni la signature.
        return False, str(err)[:300]


async def envoyer_ou_consigner(
    session: aiohttp.ClientSession,
    url: str,
    secret: str,
    evenement: dict[str, Any],
) -> bool:
    """Envoi + trace. Un échec est journalisé, jamais propagé en exception."""
    if not url or not secret:
        _LOGGER.debug(
            "Événement de porte non envoyé : webhook non configuré (%s)",
            evenement.get("porte"),
        )
        return False
    ok, message = await envoyer(session, url, secret, evenement)
    if ok:
        _LOGGER.info(
            "Événement porte %s/%s envoyé (outcome=%s)",
            evenement.get("site"),
            evenement.get("porte"),
            evenement.get("outcome"),
        )
    else:
        # Volontairement WARNING et non ERROR : l'ouverture a eu lieu, c'est
        # la trace côté v2 qui manque. Un ERROR réveillerait à tort.
        _LOGGER.warning(
            "Événement porte %s/%s NON transmis : %s",
            evenement.get("site"),
            evenement.get("porte"),
            message,
        )
    return ok


__all__ = ["signer", "construire_evenement", "envoyer", "envoyer_ou_consigner"]
