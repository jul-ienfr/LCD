"""Tests d'acceptation — scénario d'ouverture de porte, de bout en bout.

Ces tests rejouent le parcours du contrat `contracts/ouverture.contract.md`
côté Home Assistant : un script de garde réel, le service `lcd.ouvrir_porte`,
puis l'événement signé reçu par v2 (simulé par `aioclient_mock`).

Ils vérifient ce qu'un test unitaire ne voit pas :

- le corps envoyé à v2 se vérifie avec la MÊME fonction de signature que v2
  (HMAC-SHA256 sur le corps exact) ;
- les cinq issues du contrat produisent le bon couple `(outcome, reason)` ;
- un refus est toujours audité : aucun chemin silencieux ;
- une ouverture réussie ne produit jamais deux événements (pas de rejeu).
"""

from __future__ import annotations

import hashlib
import hmac
import json

import pytest

from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component

from custom_components.lcd.const import DOMAIN

BASE = "http://passerelle.test:8443"
WEBHOOK = "https://v2.test/api/ha/evenements"
SECRET = "secret-acceptation"


@pytest.fixture(autouse=True)
def _custom_integrations(enable_custom_integrations):
    """Sans ce drapeau, le harnais n'installe pas `custom_components.lcd`."""
    return


def verifier_signature(secret: str, corps: bytes, entete: str) -> bool:
    """Reproduit le contrôle de `POST /api/ha/evenements` (v2).

    C'est volontairement une ré-implémentation indépendante : si elle était
    importée du même module que l'émetteur, un bug de format passerait
    inaperçu des deux côtés.
    """
    attendu = "sha256=" + hmac.new(secret.encode(), corps, hashlib.sha256).hexdigest()
    return hmac.compare_digest(attendu.encode(), entete.encode())


async def _box(
    hass: HomeAssistant,
    aioclient_mock,
    *,
    bouton: str = "button.intercom_hall",
    presses: list[str] | None = None,
):
    """Configure l'intégration + un script de garde réel + le bouton matériel.

    `button.press` est enregistré ici, pour tous les tests : sans lui, le script
    de garde échouerait à la dernière étape et TOUTES les ouvertures
    ressortiraient « refusées », ce qui rendrait les tests complaisants.
    """
    aioclient_mock.get(f"{BASE}/ready", json={"ok": True, "boxes": [], "erreurs": []})
    aioclient_mock.get(f"{BASE}/api/apercu-parc", json={"logements": [], "boxes": []})
    aioclient_mock.post(WEBHOOK, status=202, text='{"ok":true}')

    from homeassistant.config_entries import SOURCE_USER

    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": SOURCE_USER}
    )
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"base_url": BASE}
    )
    assert result["type"] == "create_entry"

    entry = hass.config_entries.async_entries(DOMAIN)[0]
    hass.config_entries.async_update_entry(
        entry,
        options={
            "site_code": "site_santa_severa",
            "webhook_url": WEBHOOK,
            "webhook_secret": SECRET,
        },
    )
    await hass.async_block_till_done()

    # Script de garde : reproduit la logique de `scripts/unlock_garde.yaml`.
    # Il RETOURNE un verdict (`stop` + `response_variable`), il ne lève pas :
    # Home Assistant avale l'erreur d'un script top-level, et un service qui
    # s'y fierait annoncerait « ouverte » sur un refus.
    assert await async_setup_component(
        hass,
        "script",
        {
            "script": {
                "unlock_garde": {
                    "fields": {"confirme": {"required": True}},
                    "sequence": [
                        {
                            "if": [
                                {
                                    "condition": "template",
                                    "value_template": "{{ not confirme }}",
                                }
                            ],
                            "then": [
                                {
                                    "variables": {
                                        "verdict": {
                                            "ok": False,
                                            "reason": "confirmation_requise",
                                        }
                                    }
                                },
                                {"stop": "confirmation", "response_variable": "verdict"},
                            ],
                        },
                        {
                            "if": [
                                {
                                    "condition": "template",
                                    "value_template": (
                                        "{{ not is_state("
                                        "'input_boolean.lcd_ouverture_activee', 'on') }}"
                                    ),
                                }
                            ],
                            "then": [
                                {
                                    "variables": {
                                        "verdict": {
                                            "ok": False,
                                            "reason": "garde_refusee",
                                        }
                                    }
                                },
                                {"stop": "disabled", "response_variable": "verdict"},
                            ],
                        },
                        {
                            "action": "button.press",
                            "target": {"entity_id": bouton},
                        },
                        {"variables": {"verdict": {"ok": True}}},
                        {"stop": "ouverture", "response_variable": "verdict"},
                    ],
                }
            }
        },
    )
    hass.states.async_set("input_boolean.lcd_ouverture_activee", "on")
    hass.states.async_set(bouton, "unknown")
    await hass.async_block_till_done()

    # Le stub est posé APRES le setup du script : la séquence doit trouver un
    # service `button.press` au moment où elle s'exécute, pas au chargement.
    async def _presse(call):
        if presses is None:
            return
        cible = call.data["entity_id"]
        # HA normalise `entity_id` en liste dès qu'il passe par le service.
        presses.extend(cible if isinstance(cible, list) else [cible])

    hass.services.async_register("button", "press", _presse)
    await hass.async_block_till_done()
    return entry


def _postes_webhook(aioclient_mock) -> list[tuple[bytes, dict, dict]]:
    """Corps brut, JSON décodé et en-têtes de chaque POST reçu par v2."""
    sortie = []
    for methode, url, data, entetes in aioclient_mock.mock_calls:
        if str(url).startswith(WEBHOOK):
            corps = data.encode() if isinstance(data, str) else data
            sortie.append((corps, json.loads(corps), entetes))
    return sortie


async def _ouvrir(hass, **champs):
    return await hass.services.async_call(
        DOMAIN,
        "ouvrir_porte",
        {"porte": "hall", "script_cible": "unlock_garde", **champs},
        blocking=True,
        return_response=True,
    )


async def test_acceptation_ouverture_reussie_et_signature_valide(
    hass: HomeAssistant, aioclient_mock
):
    """Le parcours nominal : confirme → script → événement signé valide."""
    await _box(hass, aioclient_mock)

    reponse = await _ouvrir(hass, logement_id="log1", confirme=True)

    assert reponse["outcome"] == "performed"
    assert reponse["reason"] == ""

    postes = _postes_webhook(aioclient_mock)
    assert len(postes) == 1, "une ouverture = exactement un événement"

    corps, evenement, entetes = postes[0]
    # La signature est vérifiable par la fonction de v2, sur le corps exact.
    assert verifier_signature(SECRET, corps, entetes["X-LCD-Signature"])
    assert entetes["X-LCD-Timestamp"].isdigit()

    assert evenement["type"] == "porte.ouverture"
    assert evenement["site"] == "site_santa_severa"
    assert evenement["porte"] == "hall"
    assert evenement["logement"] == "log1"
    assert evenement["outcome"] == "performed"
    assert evenement["reason"] == ""


async def test_acceptation_refus_sans_confirmation_est_audite(
    hass: HomeAssistant, aioclient_mock
):
    """Refus n°1 du contrat : `confirmation_requise`, et une ligne d'audit."""
    await _box(hass, aioclient_mock)

    reponse = await _ouvrir(hass, logement_id="log1")

    assert (reponse["outcome"], reponse["reason"]) == ("refused", "confirmation_requise")

    postes = _postes_webhook(aioclient_mock)
    assert len(postes) == 1, "un refus doit être audité"
    assert postes[0][1]["reason"] == "confirmation_requise"


async def test_acceptation_kill_switch_inactif_refuse(
    hass: HomeAssistant, aioclient_mock
):
    """Refus n°2 : la garde est inactive — fail-closed, donc refus."""
    await _box(hass, aioclient_mock)
    hass.states.async_set("input_boolean.lcd_ouverture_activee", "off")
    await hass.async_block_till_done()

    reponse = await _ouvrir(hass, logement_id="log1", confirme=True)

    assert (reponse["outcome"], reponse["reason"]) == ("refused", "garde_refusee")
    assert len(_postes_webhook(aioclient_mock)) == 1


async def test_acceptation_kill_switch_absent_refuse(
    hass: HomeAssistant, aioclient_mock
):
    """Fail-closed : sans kill-switch, on n'ouvre pas.

    C'est le piège classique : `condition: state` sur une entité absente
    laisse passer. On vérifie le contraire.
    """
    await _box(hass, aioclient_mock)
    hass.states.async_remove("input_boolean.lcd_ouverture_activee")
    await hass.async_block_till_done()

    reponse = await _ouvrir(hass, logement_id="log1", confirme=True)

    assert reponse["outcome"] == "refused"
    assert reponse["reason"] == "garde_refusee"


async def test_acceptation_script_absent_est_box_injoignable(
    hass: HomeAssistant, aioclient_mock
):
    """Un script qui n'existe pas n'est pas un refus métier : c'est une box muette."""
    await _box(hass, aioclient_mock)
    hass.services.async_remove("script", "unlock_garde")
    await hass.async_block_till_done()

    reponse = await _ouvrir(hass, logement_id="log1", confirme=True)

    assert (reponse["outcome"], reponse["reason"]) == ("failed", "box_injoignable")


async def test_acceptation_aucun_rejeu_en_cas_d_echec_webhook(
    hass: HomeAssistant, aioclient_mock
):
    """FR-011 : un échec d'audit ne déclenche jamais une seconde ouverture."""
    await _box(hass, aioclient_mock)
    aioclient_mock.clear_requests()
    import aiohttp

    aioclient_mock.post(WEBHOOK, exc=aiohttp.ClientError("v2 injoignable"))

    avant = len(aioclient_mock.mock_calls)
    reponse = await _ouvrir(hass, logement_id="log1", confirme=True)
    apres = len(aioclient_mock.mock_calls)

    assert reponse["outcome"] == "performed"
    # Un seul POST tenté, pas de boucle de réessai.
    assert apres - avant == 1, "un échec d'audit ne doit pas être rejoué"


async def test_acceptation_le_bouton_materiel_recoit_la_pression(
    hass: HomeAssistant, aioclient_mock
):
    """Le script de garde presse bien le bouton, une seule fois."""
    presses: list[str] = []
    await _box(hass, aioclient_mock, presses=presses)

    await _ouvrir(hass, logement_id="log1", confirme=True)

    assert presses == ["button.intercom_hall"]
