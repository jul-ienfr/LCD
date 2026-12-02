"""Tests du client HTTP LCD - sans socket, via `aioclient_mock`."""

from __future__ import annotations

import json

import pytest

from custom_components.lcd.api import (
    LcdAuthError,
    LcdClient,
    LcdConnectionError,
    LcdResponseError,
)
from custom_components.lcd.const import (
    DEFAULT_SCAN_INTERVAL,
    MAX_SCAN_INTERVAL,
    MIN_SCAN_INTERVAL,
)

BASE = "http://passerelle.test:8443"
TOKEN = "jeton-de-test-ne-doit-jamais-fuiter"


# --- lecture ----------------------------------------------------------------


async def test_health_envoie_le_token_en_entete(hass, aioclient_mock):
    # Sans `enable_custom_integrations`, le harnais n'installe pas ses propres
    # mocks aiohttp : le premier test du fichier en dépend.
    from homeassistant.helpers.aiohttp_client import async_get_clientsession

    aioclient_mock.get(f"{BASE}/health", json={"ok": True})
    client = LcdClient(async_get_clientsession(hass), BASE, TOKEN)

    assert await client.health() == {"ok": True}

    call = aioclient_mock.mock_calls[0]
    assert call[1].path == "/health"
    assert call[3]["Authorization"] == f"Bearer {TOKEN}"


async def test_sans_token_aucun_entete_authorization(hass, aioclient_mock):
    from homeassistant.helpers.aiohttp_client import async_get_clientsession

    aioclient_mock.get(f"{BASE}/api/apercu-parc", json={"logements": []})
    client = LcdClient(async_get_clientsession(hass), BASE, None)

    await client.apercu_parc()

    headers = aioclient_mock.mock_calls[0][3]
    assert "Authorization" not in headers


async def test_apercu_parc_sans_parametre(hass, aioclient_mock):
    from homeassistant.helpers.aiohttp_client import async_get_clientsession

    aioclient_mock.get(f"{BASE}/api/apercu-parc", json={"logements": []})
    client = LcdClient(async_get_clientsession(hass), BASE, TOKEN)

    await client.apercu_parc()

    call = aioclient_mock.mock_calls[0]
    assert call[1].path == "/api/apercu-parc"
    assert not call[1].query_string


async def test_apercu_transmet_box_et_logement(hass, aioclient_mock):
    from homeassistant.helpers.aiohttp_client import async_get_clientsession

    aioclient_mock.get(f"{BASE}/api/apercu", json={"box_id": "box-lab"})
    client = LcdClient(async_get_clientsession(hass), BASE, TOKEN)

    await client.apercu("box-lab", "log1")

    assert dict(aioclient_mock.mock_calls[0][1].query) == {
        "box_id": "box-lab",
        "logement_id": "log1",
    }


async def test_action_postee_en_json_avec_ref(hass, aioclient_mock):
    from homeassistant.helpers.aiohttp_client import async_get_clientsession

    aioclient_mock.post(f"{BASE}/v1/action", json={"ok": True, "idempotent": False})
    client = LcdClient(async_get_clientsession(hass), BASE, TOKEN)

    payload = {
        "box_id": "box-lab",
        "logement_id": "log1",
        "action": "confirmer",
        "qui": "personne_02",
        "ref": "HA-confirmer-abc123",
        "data": {},
    }
    await client.action(payload)

    call = aioclient_mock.mock_calls[0]
    assert call[0] == "POST"
    # Le mock enregistre (method, url, data, headers) : data = corps décodé.
    assert call[2] == payload


# --- erreurs ----------------------------------------------------------------


async def test_403_leve_auth_error_sans_fuite_de_token(hass, aioclient_mock):
    from homeassistant.helpers.aiohttp_client import async_get_clientsession

    aioclient_mock.get(f"{BASE}/refuse", status=403, json={"erreur": "hors allowlist"})
    client = LcdClient(async_get_clientsession(hass), BASE, TOKEN)

    with pytest.raises(LcdAuthError) as err:
        await client._request("GET", "/refuse")
    assert TOKEN not in str(err.value)


async def test_404_leve_response_error_avec_le_code(hass, aioclient_mock):
    from homeassistant.helpers.aiohttp_client import async_get_clientsession

    aioclient_mock.get(f"{BASE}/inconnu", status=404, text="pas de route")
    client = LcdClient(async_get_clientsession(hass), BASE, TOKEN)

    with pytest.raises(LcdResponseError) as err:
        await client._request("GET", "/inconnu")
    assert err.value.status == 404


async def test_corps_non_json_refuse(hass, aioclient_mock):
    from homeassistant.helpers.aiohttp_client import async_get_clientsession

    aioclient_mock.get(f"{BASE}/casse", text="<html>pas du json</html>")
    client = LcdClient(async_get_clientsession(hass), BASE, TOKEN)

    with pytest.raises(LcdResponseError, match="non JSON"):
        await client._request("GET", "/casse")


async def test_passerelle_injoignable_leve_connection_error(hass, aioclient_mock):
    import aiohttp

    from homeassistant.helpers.aiohttp_client import async_get_clientsession

    aioclient_mock.get(f"{BASE}/health", exc=aiohttp.ClientError("connexion refusée"))
    client = LcdClient(async_get_clientsession(hass), BASE, TOKEN)

    with pytest.raises(LcdConnectionError):
        await client.health()


# --- unitaires purs ---------------------------------------------------------


def test_repr_ne_contient_jamais_le_token():
    class FauxSession:
        pass

    client = LcdClient(FauxSession(), BASE, TOKEN)  # type: ignore[arg-type]
    assert TOKEN not in repr(client)


def test_url_sans_schema_acceptee():
    from custom_components.lcd.config_flow import _normaliser_url

    assert _normaliser_url(" 10.99.0.1:8443 ") == "http://10.99.0.1:8443"
    assert _normaliser_url("https://parc.exemple.fr/") == "https://parc.exemple.fr"
    assert _normaliser_url("   ") == ""


def test_bornes_intervalle_coherentes():
    assert 0 < MIN_SCAN_INTERVAL <= DEFAULT_SCAN_INTERVAL <= MAX_SCAN_INTERVAL
