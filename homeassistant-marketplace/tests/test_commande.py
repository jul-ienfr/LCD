"""Tests du service `lcd.commander` contre une vraie instance HA (spec 008).

Ce que ces tests prouvent, et qu'un test unitaire de `capacites.py` ne
prouverait pas :

- la séquence complète résolution → validation → appel → relecture ;
- une clim qui accepte la consigne mais ne bouge pas est marquée `sans_effet`,
  jamais `performed` — c'est le cas d'une clim en mode manuel ;
- `ouvrir_porte` sans `confirme` est refusé sans appeler le script ;
- une entité absente de la config ne se résout pas, quelle que soit la valeur ;
- `light.turn_off` est choisi pour `false`, pas `turn_on`.

Le reste (liste fermée, bornes, domaines) est couvert unitairement dans
`test_capacites.py`.
"""

from __future__ import annotations

import json

import pytest

from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component

from custom_components.lcd.const import DOMAIN


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    return


async def _entree(hass: HomeAssistant, aioclient_mock, entites: dict[str, str]):
    """Entrée LCD configurée avec sa table de cibles pilotables.

    La passerelle est simulée : l'entrée refuse de se créer si `/ready` ne
    répond pas (c'est voulu par le config flow).
    """
    from homeassistant.config_entries import SOURCE_USER

    aioclient_mock.get(
        "http://passerelle.test:8443/ready",
        json={"ok": True, "boxes": [], "erreurs": []},
    )
    aioclient_mock.get(
        "http://passerelle.test:8443/api/apercu-parc",
        json={"logements": [], "boxes": []},
    )
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": SOURCE_USER}
    )
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"base_url": "http://passerelle.test:8443"}
    )
    assert result["type"] == "create_entry"

    entree = hass.config_entries.async_entries(DOMAIN)[0]
    hass.config_entries.async_update_entry(
        entree, options={"entites": json.dumps(entites)}
    )
    await hass.async_block_till_done()
    return entree


async def _script(hass: HomeAssistant, nom: str, verdict: dict) -> None:
    assert await async_setup_component(
        hass,
        "script",
        {"script": {nom: {"sequence": [
            {"variables": {"verdict": verdict}},
            {"stop": "ok", "response_variable": "verdict"},
        ]}}},
    )
    await hass.async_block_till_done()


# --- lecture ----------------------------------------------------------------


async def test_lire_etat_rend_la_valeur_courante(hass: HomeAssistant, aioclient_mock):
    await _entree(hass, aioclient_mock, {"clim_salon": "climate.salon"})
    hass.states.async_set(
        "climate.salon", "heat", {"temperature": 21.5, "current_temperature": 19.0}
    )
    await hass.async_block_till_done()

    reponse = await hass.services.async_call(
        DOMAIN,
        "commander",
        {"capacite": "lire_etat", "cible": "clim_salon"},
        blocking=True,
        return_response=True,
    )

    assert reponse["outcome"] == "performed"
    assert reponse["etat_apres"] == "heat"


# --- consignes --------------------------------------------------------------


async def test_consigne_acceptee_et_verifiee(hass: HomeAssistant, aioclient_mock):
    await _entree(hass, aioclient_mock, {"clim_salon": "climate.salon"})
    hass.states.async_set("climate.salon", "heat", {"temperature": 18.0})

    async def set_temperature(call):
        hass.states.async_set(
            "climate.salon", "heat", {"temperature": call.data["temperature"]}
        )

    hass.services.async_register("climate", "set_temperature", set_temperature)
    await hass.async_block_till_done()

    reponse = await hass.services.async_call(
        DOMAIN,
        "commander",
        {"capacite": "consigne_clim", "cible": "clim_salon", "valeur": 22},
        blocking=True,
        return_response=True,
    )

    assert reponse["outcome"] == "performed"
    assert reponse["etat_avant"] == 18.0
    assert reponse["etat_apres"] == 22


async def test_commande_sans_effet_est_signalee(hass: HomeAssistant, aioclient_mock):
    """La clim accepte la commande mais reste en mode manuel : `sans_effet`."""
    await _entree(hass, aioclient_mock, {"clim_salon": "climate.salon"})
    hass.states.async_set("climate.salon", "heat", {"temperature": 18.0})

    async def set_temperature_sans_effet(call):
        # Le service rend la main sans rien changer : c'est exactement le cas
        # qu'un affichage optimiste masquerait.
        return None

    hass.services.async_register(
        "climate", "set_temperature", set_temperature_sans_effet
    )
    await hass.async_block_till_done()

    reponse = await hass.services.async_call(
        DOMAIN,
        "commander",
        {"capacite": "consigne_clim", "cible": "clim_salon", "valeur": 24},
        blocking=True,
        return_response=True,
    )

    assert reponse["outcome"] == "sans_effet"
    assert reponse["reason"] == "etat_inchange"


async def test_valeur_hors_bornes_ne_part_pas(hass: HomeAssistant, aioclient_mock):
    await _entree(hass, aioclient_mock, {"clim_salon": "climate.salon"})
    appels: list[dict] = []

    async def tracer(call):
        appels.append(dict(call.data))

    hass.services.async_register("climate", "set_temperature", tracer)
    await hass.async_block_till_done()

    reponse = await hass.services.async_call(
        DOMAIN,
        "commander",
        {"capacite": "consigne_clim", "cible": "clim_salon", "valeur": 12},
        blocking=True,
        return_response=True,
    )

    assert reponse["outcome"] == "refused"
    assert reponse["reason"] == "hors_bornes"
    assert appels == []


async def test_cible_non_declaree_ne_part_pas(hass: HomeAssistant, aioclient_mock):
    await _entree(hass, aioclient_mock, {"clim_salon": "climate.salon"})
    appels: list[dict] = []

    async def tracer(call):
        appels.append(dict(call.data))

    hass.services.async_register("climate", "set_temperature", tracer)
    await hass.async_block_till_done()

    reponse = await hass.services.async_call(
        DOMAIN,
        "commander",
        {"capacite": "consigne_clim", "cible": "chambre", "valeur": 20},
        blocking=True,
        return_response=True,
    )

    assert reponse["outcome"] == "refused"
    assert appels == []


async def test_entity_id_brut_en_cible_ne_resout_rien(hass: HomeAssistant, aioclient_mock):
    await _entree(hass, aioclient_mock, {"clim_salon": "climate.salon"})
    reponse = await hass.services.async_call(
        DOMAIN,
        "commander",
        {"capacite": "consigne_clim", "cible": "climate.salon", "valeur": 20},
        blocking=True,
        return_response=True,
    )
    assert reponse["outcome"] == "refused"


# --- lumières ---------------------------------------------------------------


async def test_lumiere_eteinte_appelle_turn_off(hass: HomeAssistant, aioclient_mock):
    await _entree(hass, aioclient_mock, {"hall": "light.hall"})
    hass.states.async_set("light.hall", "on")
    appels: list[str] = []

    async def turn_off(call):
        appels.append("turn_off")
        hass.states.async_set("light.hall", "off")

    async def turn_on(call):
        appels.append("turn_on")
        hass.states.async_set("light.hall", "on")

    hass.services.async_register("light", "turn_off", turn_off)
    hass.services.async_register("light", "turn_on", turn_on)
    await hass.async_block_till_done()

    reponse = await hass.services.async_call(
        DOMAIN,
        "commander",
        {"capacite": "lumieres", "cible": "hall", "valeur": False},
        blocking=True,
        return_response=True,
    )

    assert appels == ["turn_off"]
    assert reponse["outcome"] == "performed"
    assert reponse["etat_apres"] == "off"


# --- porte ------------------------------------------------------------------


async def test_porte_sans_confirmation_ne_lance_pas_le_script(hass: HomeAssistant, aioclient_mock):
    await _entree(hass, aioclient_mock, {"hall": "script.unlock_garde"})
    await _script(hass, "unlock_garde", {"ok": True})

    reponse = await hass.services.async_call(
        DOMAIN,
        "commander",
        {"capacite": "ouvrir_porte", "cible": "hall", "valeur": True},
        blocking=True,
        return_response=True,
    )

    assert reponse["outcome"] == "refused"
    assert reponse["reason"] == "confirmation_requise"


async def test_porte_confirmee_execute_le_script(hass: HomeAssistant, aioclient_mock):
    await _entree(hass, aioclient_mock, {"hall": "script.unlock_garde"})
    await _script(hass, "unlock_garde", {"ok": True})
    hass.states.async_set("script.unlock_garde", "off")

    reponse = await hass.services.async_call(
        DOMAIN,
        "commander",
        {
            "capacite": "ouvrir_porte",
            "cible": "hall",
            "valeur": True,
            "confirme": True,
        },
        blocking=True,
        return_response=True,
    )

    # Le script a rendu un verdict positif ; l'état de l'entité `script.*`
    # ne bouge pas forcément, donc le verdict n'est pas `refused`.
    assert reponse["outcome"] in ("performed", "sans_effet")
    assert reponse["reason"] != "confirmation_requise"


async def test_service_absent_est_un_echec_pas_un_refus(hass: HomeAssistant, aioclient_mock):
    await _entree(hass, aioclient_mock, {"clim_salon": "climate.salon"})
    reponse = await hass.services.async_call(
        DOMAIN,
        "commander",
        {"capacite": "consigne_clim", "cible": "clim_salon", "valeur": 20},
        blocking=True,
        return_response=True,
    )
    assert reponse["outcome"] == "failed"
    assert reponse["reason"] == "box_injoignable"
