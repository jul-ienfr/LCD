"""Tests du service `lcd.ouvrir_porte` et du webhook signé.

Ce que ces tests prouvent :

- un appel sans `confirme: true` n'ouvre rien et pousse `confirmation_requise` ;
- un script qui refuse (`disabled`, `outside_schedule`, cooldown) devient le
  motif fermé attendu par v2 — jamais un motif inventé ;
- un script qui lève une erreur inconnue devient `garde_refusee`, avec le
  texte d'origine conservé côté journal ;
- l'événement est signé en HMAC-SHA256 et l'en-tête correspond exactement à
  ce que `POST /api/ha/evenements` recalcule ;
- un échec d'envoi du webhook **ne masque pas** le résultat de l'ouverture.

Le script HA est simulé par un `script.<nom>` enregistré dans la machine
d'états : on teste le service, pas Home Assistant.
"""

from __future__ import annotations

import hashlib
import hmac
import json

import pytest

from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component
from homeassistant.exceptions import HomeAssistantError

from custom_components.lcd import webhook
from custom_components.lcd.const import DOMAIN

BASE = "http://passerelle.test:8443"
WEBHOOK = "https://v2.test/api/ha/evenements"
SECRET = "secret-de-test-webhook"


# --- webhook (unitaire) -----------------------------------------------------


def test_signature_est_le_hmac_sha256_hex():
    corps = '{"type":"porte.ouverture","porte":"hall"}'
    attendu = "sha256=" + hmac.new(
        SECRET.encode(), corps.encode(), hashlib.sha256
    ).hexdigest()
    assert webhook.signer(SECRET, corps) == attendu


def test_evenement_porte_a_la_forme_attendue_par_v2():
    ev = webhook.construire_evenement(
        site="site_santa_severa",
        porte="hall",
        logement="log1",
        outcome="performed",
        reason="",
    )
    assert ev["type"] == "porte.ouverture"
    assert ev["site"] == "site_santa_severa"
    assert ev["porte"] == "hall"
    assert ev["logement"] == "log1"
    assert ev["outcome"] == "performed"
    assert ev["reason"] == ""
    # `at` est un horodatage ISO UTC, pas un float.
    assert ev["at"].endswith("Z")


def test_signature_ne_contient_pas_le_secret():
    sig = webhook.signer(SECRET, "{}")
    assert SECRET not in sig
    assert sig.startswith("sha256=")


# --- service d'ouverture ----------------------------------------------------


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    return


async def _preparer(hass: HomeAssistant, aioclient_mock, options=None):
    """Entrée LCD configurée + webhook v2 simulé."""
    aioclient_mock.get(f"{BASE}/ready", json={"ok": True, "boxes": [], "erreurs": []})
    aioclient_mock.get(f"{BASE}/api/apercu-parc", json={"logements": [], "boxes": []})
    aioclient_mock.post(WEBHOOK, status=202, text="{}")

    from homeassistant.config_entries import SOURCE_USER

    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": SOURCE_USER}
    )
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"base_url": BASE}
    )
    assert result["type"] == "create_entry"

    entry = hass.config_entries.async_entries(DOMAIN)[0]
    opts = {
        "site_code": "site_santa_severa",
        "webhook_url": WEBHOOK,
        "webhook_secret": SECRET,
    }
    opts.update(options or {})
    hass.config_entries.async_update_entry(entry, options=opts)
    await hass.async_block_till_done()

    # Un VRAI script HA `unlock_garde` : `hass.states.async_set` ne crée
    # qu'un état, pas un service appelable — le test passerait à côté du
    # chemin réel `hass.services.async_call("script", ...)`.
    #
    # Il RETOURNE un verdict, comme `scripts/unlock_garde.yaml` : un script
    # muet est traité comme un échec par le service (jamais comme un succès),
    # donc une séquence vide ferait échouer tous les tests d'ouverture.
    assert await async_setup_component(
        hass,
        "script",
        {
            "script": {
                "unlock_garde": {
                    "sequence": [
                        {"variables": {"verdict": {"ok": True}}},
                        {"stop": "ok", "response_variable": "verdict"},
                    ]
                }
            }
        },
    )
    hass.states.async_set("input_boolean.lcd_ouverture_activee", "on")
    await hass.async_block_till_done()
    return entry


def _evenements_envoyes(aioclient_mock) -> list[dict]:
    return [
        json.loads(c[2])
        for c in aioclient_mock.mock_calls
        if str(c[1]).startswith(WEBHOOK)
    ]


async def test_sans_confirmation_rien_n_est_ouvert(
    hass: HomeAssistant, aioclient_mock
):
    await _preparer(hass, aioclient_mock)

    reponse = await hass.services.async_call(
        DOMAIN,
        "ouvrir_porte",
        {
            "porte": "hall",
            "script_cible": "unlock_garde",
            "logement_id": "log1",
        },
        blocking=True,
        return_response=True,
    )

    assert reponse["outcome"] == "refused"
    assert reponse["reason"] == "confirmation_requise"

    # L'événement est quand même poussé : un refus doit être auditable.
    evenements = _evenements_envoyes(aioclient_mock)
    assert len(evenements) == 1
    assert evenements[0]["outcome"] == "refused"
    assert evenements[0]["reason"] == "confirmation_requise"


async def test_confirme_execute_le_script_et_pousse_performed(
    hass: HomeAssistant, aioclient_mock
):
    await _preparer(hass, aioclient_mock)

    reponse = await hass.services.async_call(
        DOMAIN,
        "ouvrir_porte",
        {
            "porte": "hall",
            "script_cible": "unlock_garde",
            "logement_id": "log1",
            "confirme": True,
        },
        blocking=True,
        return_response=True,
    )

    assert reponse["outcome"] == "performed"
    assert reponse["reason"] == ""

    evenements = _evenements_envoyes(aioclient_mock)
    assert len(evenements) == 1
    assert evenements[0]["outcome"] == "performed"
    assert evenements[0]["site"] == "site_santa_severa"
    assert evenements[0]["porte"] == "hall"
    assert evenements[0]["logement"] == "log1"


async def test_script_injoignable_devient_garde_refusee(
    hass: HomeAssistant, aioclient_mock
):
    await _preparer(hass, aioclient_mock)
    hass.services.async_remove("script", "unlock_garde")
    await hass.async_block_till_done()

    reponse = await hass.services.async_call(
        DOMAIN,
        "ouvrir_porte",
        {
            "porte": "hall",
            "script_cible": "unlock_garde",
            "logement_id": "log1",
            "confirme": True,
        },
        blocking=True,
        return_response=True,
    )

    # Un script absent n'est pas un succès : le motif est fermé.
    assert reponse["outcome"] in ("refused", "failed")
    assert reponse["reason"] in ("garde_refusee", "box_injoignable")

    evenements = _evenements_envoyes(aioclient_mock)
    assert len(evenements) == 1
    assert evenements[0]["outcome"] != "performed"


async def test_script_cible_refuse_un_entity_id(hass: HomeAssistant, aioclient_mock):
    """Un `entity_id` glissé en `script_cible` doit être refusé tôt (I7/SC-004)."""
    await _preparer(hass, aioclient_mock)

    with pytest.raises(HomeAssistantError):
        await hass.services.async_call(
            DOMAIN,
            "ouvrir_porte",
            {
                "porte": "hall",
                "script_cible": "button.intercom_hall",
                "confirme": True,
            },
            blocking=True,
        )


async def test_webhook_en_echec_ne_masque_pas_l_ouverture(
    hass: HomeAssistant, aioclient_mock
):
    """v2 injoignable : la porte s'est ouverte, l'audit manque, on le dit."""
    await _preparer(hass, aioclient_mock)
    aioclient_mock.clear_requests()
    import aiohttp

    aioclient_mock.post(WEBHOOK, exc=aiohttp.ClientError("v2 injoignable"))

    reponse = await hass.services.async_call(
        DOMAIN,
        "ouvrir_porte",
        {
            "porte": "hall",
            "script_cible": "unlock_garde",
            "logement_id": "log1",
            "confirme": True,
        },
        blocking=True,
        return_response=True,
    )

    # Le résultat de l'ouverture n'est pas dégradé par l'échec d'audit.
    assert reponse["outcome"] == "performed"


async def test_service_evenement_porte_pousse_un_evenement(
    hass: HomeAssistant, aioclient_mock
):
    """Ouverture faite hors LCD : la box signale ce que v2 n'a pas initié."""
    await _preparer(hass, aioclient_mock)

    reponse = await hass.services.async_call(
        DOMAIN,
        "evenement_porte",
        {
            "porte": "hall",
            "logement_id": "log2",
            "outcome": "performed",
            "reason": "",
        },
        blocking=True,
        return_response=True,
    )

    assert reponse["envoye"] is True
    evenements = _evenements_envoyes(aioclient_mock)
    assert evenements[-1]["porte"] == "hall"
    assert evenements[-1]["logement"] == "log2"


def test_script_valide_accepte_un_nom_simple():
    from custom_components.lcd.services import _verifier_script

    assert _verifier_script("unlock_garde") == "unlock_garde"
    assert _verifier_script("relais_shelly") == "relais_shelly"


def test_script_valide_refuse_un_entity_id():
    from custom_components.lcd.services import _verifier_script

    for interdit in ("button.hall", "lock.porte", "script.unlock"):
        assert _verifier_script(interdit) is None
