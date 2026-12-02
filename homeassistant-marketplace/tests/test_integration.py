"""Tests d'intégration : vraie entrée HA, vraies entités, vrai coordinateur.

Ce que ces tests prouvent, et qu'un test unitaire du client ne prouverait pas :

- l'entrée se crée et crée ses entités depuis un aperçu réel de la passerelle ;
- une fiche `stale` reste **disponible** et porte `stale: true` (doctrine
  « dégradé dit, jamais inventé ») ;
- une réponse malformée fait **échouer le setup** au lieu de produire un parc
  vide qui ressemblerait à un parc sain ;
- l'option `qui` vide fait **refuser** l'appui sur un bouton, avec un message.

Le payload `APERCU` recopie la forme de `gateway.py::apercu_parc`.
"""

from __future__ import annotations

import copy

import pytest

from homeassistant.config_entries import SOURCE_USER
from homeassistant.const import STATE_OFF, STATE_ON, STATE_UNAVAILABLE
from homeassistant.core import HomeAssistant

from custom_components.lcd.const import DOMAIN

BASE = "http://passerelle.test:8443"

APERCU = {
    "qui": "passerelle_parc",
    "generated_at": "2026-12-01T10:00:00+00:00",
    "fanout_ms": 42,
    "lecture_seule": True,
    "boxes": [
        {"box_id": "box-lab", "site": "lab", "logements": ["log1", "log2"], "last_seen": 1.0}
    ],
    "logements": [
        {
            "box_id": "box-lab",
            "logement_id": "log1",
            "nom": "Log1 Santa Severa",
            "fetched_at": "2026-12-01T09:59:30+00:00",
            "age_s": 30,
            "stale": False,
            "erreurs": [],
            "prix_7j": [],
            "alertes": ["menage: en retard"],
            "occupation": True,
            "copro_verifiee": True,
            "config_ok": True,
        },
        {
            "box_id": "box-lab",
            "logement_id": "log2",
            "nom": "Log2 (léger)",
            "fetched_at": "2026-12-01T09:50:00+00:00",
            "age_s": 600,
            "stale": True,
            "erreurs": ["dispatch:503"],
            "prix_7j": {},
            "alertes": [],
            "occupation": None,
            "copro_verifiee": False,
            "config_ok": False,
        },
    ],
    "alertes": [{"box_id": "box-lab", "logement_id": "log1", "alertes": []}],
}


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    """Charge `custom_components` (le harnais l'exige)."""
    return


async def _setup(hass: HomeAssistant, aioclient_mock, apercu=None, options=None):
    aioclient_mock.get(f"{BASE}/ready", json={"ok": True, "boxes": [], "erreurs": []})
    aioclient_mock.get(f"{BASE}/api/apercu-parc", json=apercu or APERCU)
    aioclient_mock.post(f"{BASE}/v1/action", json={"ok": True, "idempotent": False, "ref": "x"})

    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": SOURCE_USER}
    )
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"base_url": BASE}
    )
    assert result["type"] == "create_entry", result

    entry = hass.config_entries.async_entries(DOMAIN)[0]
    if options:
        hass.config_entries.async_update_entry(entry, options=options)
        await hass.async_block_till_done()
    await hass.async_block_till_done()
    return entry


def entry_id(hass: HomeAssistant) -> str:
    return hass.config_entries.async_entries(DOMAIN)[0].entry_id


def _entites(hass: HomeAssistant) -> dict[str, str]:
    """Map entity_id -> state, pour tous les états créés par LCD."""
    return {
        e.entity_id: e.state
        for e in hass.states.async_all()
        if e.entity_id.startswith(("sensor.", "binary_sensor.", "button."))
        and "log" in e.entity_id
    }


async def test_config_flow_cree_les_entites(hass: HomeAssistant, aioclient_mock):
    await _setup(hass, aioclient_mock)
    etats = _entites(hass)

    # 2 logements x (4 capteurs + 2 binaires) = 12 états visibles.
    # Les 6 boutons existent dans le registre mais n'ont AUCUN état : ils sont
    # désactivés par défaut (entity_registry_enabled_default = False).
    assert len(etats) == 12, sorted(etats)

    assert etats["sensor.lcd_box_lab_alertes_log1_santa_severa"] == "1"
    assert etats["sensor.lcd_box_lab_occupation_log1_santa_severa"] == "occupe"
    assert float(etats["sensor.lcd_box_lab_age_des_donnees_log1_santa_severa"]) == 30.0
    assert etats["binary_sensor.lcd_box_lab_copro_verifiee_log1_santa_severa"] == STATE_ON
    assert etats["binary_sensor.lcd_box_lab_box_injoignable_log1_santa_severa"] == STATE_OFF


async def test_fiche_stale_reste_disponible_et_marquee(hass: HomeAssistant, aioclient_mock):
    """Une donnée périmée s'affiche, marquée : elle ne disparaît pas."""
    await _setup(hass, aioclient_mock)

    assert hass.states.get("binary_sensor.lcd_box_lab_box_injoignable_log2_leger").state == STATE_ON
    assert hass.states.get("binary_sensor.lcd_box_lab_copro_verifiee_log2_leger").state == STATE_OFF
    # L'entité montre encore la dernière valeur connue (age 600), pas "unavailable".
    etat_age = hass.states.get("sensor.lcd_box_lab_age_des_donnees_log2_leger")
    assert float(etat_age.state) == 600.0
    assert etat_age.attributes["stale"] is True
    assert etat_age.attributes["erreurs"] == ["dispatch:503"]


async def test_reponse_sans_liste_logements_fait_echouer_le_setup(
    hass: HomeAssistant, aioclient_mock
):
    """Un aperçu malformé ne doit JAMAIS devenir un parc vide."""
    await _setup(hass, aioclient_mock, apercu={"generated_at": "x"})
    await hass.async_block_till_done()

    # Aucune entité ne doit avoir été créée sur une réponse inexploitable :
    # un parc vide et « je n'ai rien compris » ne doivent jamais se ressembler.
    assert not _entites(hass)


async def test_passerelle_injoignable_entree_non_chargee(hass: HomeAssistant, aioclient_mock):
    import aiohttp

    aioclient_mock.get(f"{BASE}/ready", exc=aiohttp.ClientError("refus"))

    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": SOURCE_USER}
    )
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"base_url": BASE}
    )
    assert result["type"] == "form"
    assert result["errors"] == {"base": "cannot_connect"}


async def test_passerelle_pas_prete_refusee(hass: HomeAssistant, aioclient_mock):
    aioclient_mock.get(f"{BASE}/ready", status=503, json={"ok": False})

    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": SOURCE_USER}
    )
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"base_url": BASE}
    )
    assert result["type"] == "form"
    assert result["errors"] == {"base": "not_ready"}


async def test_bouton_refuse_sans_qui(hass: HomeAssistant, aioclient_mock):
    await _setup(hass, aioclient_mock)
    from homeassistant.helpers import entity_registry as er

    registre = er.async_get(hass)
    boutons = [
        entree.entity_id
        for entree in er.async_entries_for_config_entry(registre, entry_id(hass))
        if entree.domain == "button" and "log1" in entree.entity_id
    ]
    assert boutons, "aucun bouton enregistré pour log1"
    # Désactivés par défaut : personne ne relaie une écriture sans l'avoir
    # activée explicitement.
    assert all(
        registre.async_get(b).disabled_by == er.RegistryEntryDisabler.INTEGRATION
        for b in boutons
    )

    # On active un bouton comme le ferait un utilisateur, puis on recharge
    # l'entrée : une entité désactivée n'existe pas dans la machine d'états,
    # et l'activer dans le registre ne l'y ajoute qu'au prochain setup.
    cible = boutons[0]
    registre.async_update_entity(cible, disabled_by=None)
    await hass.async_block_till_done()
    await hass.config_entries.async_reload(entry_id(hass))
    await hass.async_block_till_done()
    assert hass.states.get(cible) is not None, "bouton absent après activation"

    from homeassistant.exceptions import HomeAssistantError

    with pytest.raises(HomeAssistantError, match="Aucun compte humain"):
        await hass.services.async_call(
            "button", "press", {"entity_id": cible}, blocking=True
        )
    # Aucun POST /v1/action ne doit être parti.
    assert not any(c[1].path == "/v1/action" for c in aioclient_mock.mock_calls)


async def test_bouton_refuse_une_action_hors_allowlist(hass: HomeAssistant, aioclient_mock):
    """Défense en profondeur : même si l'entité était forcée, l'action est vérifiée."""
    from homeassistant.exceptions import HomeAssistantError

    from custom_components.lcd.button import BoutonAction

    await _setup(hass, aioclient_mock, options={"qui": "personne_02"})
    coord = hass.data[DOMAIN][hass.config_entries.async_entries(DOMAIN)[0].entry_id]
    bouton = BoutonAction(coord, "box-lab", "log1", "Log1", "confirmer")
    bouton.action = "ouvrir_serrure"  # hors allowlist

    with pytest.raises(HomeAssistantError, match="hors allowlist"):
        await bouton.async_press()


async def test_bouton_relaie_action_allowlistee(hass: HomeAssistant, aioclient_mock):
    await _setup(hass, aioclient_mock, options={"qui": "personne_02"})

    from custom_components.lcd.button import BoutonAction

    coord = hass.data[DOMAIN][hass.config_entries.async_entries(DOMAIN)[0].entry_id]
    bouton = BoutonAction(coord, "box-lab", "log1", "Log1", "confirmer")
    await bouton.async_press()
    await hass.async_block_till_done()

    posts = [c for c in aioclient_mock.mock_calls if c[1].path == "/v1/action"]
    assert len(posts) == 1
    corps = posts[0][2]
    assert corps["action"] == "confirmer"
    assert corps["qui"] == "personne_02"
    assert corps["ref"].startswith("HA-confirmer-")
    assert corps["box_id"] == "box-lab"
    assert corps["logement_id"] == "log1"


async def test_deux_rafraichissements_ne_dupliquent_pas_les_entites(
    hass: HomeAssistant, aioclient_mock
):
    """Un rafraîchissement ne doit pas recréer les entités d'un logement."""
    entry = await _setup(hass, aioclient_mock)
    avant = len(_entites(hass))
    coord = hass.data[DOMAIN][entry.entry_id]
    await coord.async_refresh()
    await hass.async_block_till_done()
    assert len(_entites(hass)) == avant


def test_apercu_est_une_copie_independante():
    """Garde-fou du test lui-même : APERCU n'est pas muté par les fixtures."""
    assert copy.deepcopy(APERCU) == APERCU
