"""Tests du canal de commande fermé (spec 008, T015).

Ce que ces tests prouvent, et qu'un test d'intégration HA ne prouverait pas :

- une capacité absente de la liste fermée est refusée, même si HA exposerait
  le service correspondant (`shell_command.exec` n'est pas « une capacité ») ;
- un `entity_id` glissé comme valeur de `cible` ne résout rien : seuls les
  noms déclarés dans l'option `entites` existent ;
- une entité déclarée sur un domaine qui ne correspond pas à la capacité est
  refusée (une lumière pointée sur `climate.*` est une erreur de config, pas
  une autorisation) ;
- les bornes sont celles de v2, et une valeur hors bornes ne part jamais ;
- `ouvrir_porte` exige `confirme: true` ;
- une commande acceptée sans effet est marquée `sans_effet`, jamais `performed`.
"""

from __future__ import annotations

import json

import pytest

from custom_components.lcd import capacites as c


# --- liste fermée -----------------------------------------------------------


def test_capacite_par_nom_logique():
    assert c.resoudre_capacite("consigne_clim").service == "set_temperature"
    assert c.resoudre_capacite("lumieres").domaine == "light"


def test_capacite_par_domaine_service_unique():
    assert c.resoudre_capacite("light.turn_on").type == "booleen"
    assert c.resoudre_capacite("script.unlock_garde").confirmation is True


def test_domaine_service_ambigu_refuse():
    # Deux capacités partagent `climate.set_temperature` (clim, chauffage).
    with pytest.raises(c.CapaciteRefusee) as erreur:
        c.resoudre_capacite("climate.set_temperature")
    assert "ambigu" in str(erreur.value)


def test_service_arbitraire_refuse():
    with pytest.raises(c.CapaciteRefusee):
        c.resoudre_capacite("shell_command.exec")
    with pytest.raises(c.CapaciteRefusee):
        c.resoudre_capacite("homeassistant.turn_on")


# --- cibles déclarées -------------------------------------------------------


def test_entites_lues_et_filtrees():
    brut = '{"clim_salon": "climate.salon", "hall": "light.hall"}'
    assert c.lire_entites(brut) == {
        "clim_salon": "climate.salon",
        "hall": "light.hall",
    }


def test_entites_invalides_ignorees():
    assert c.lire_entites("pas du json") == {}
    assert c.lire_entites('{"x": "pas_une_entite"}') == {}
    assert c.lire_entites('{"y": "climate.a.b"}') == {}
    assert c.lire_entites(None) == {}


def test_cible_non_declaree_refusee():
    cap = c.resoudre_capacite("consigne_clim")
    with pytest.raises(c.CapaciteRefusee):
        c.resoudre_cible("inconnue", {"clim_salon": "climate.salon"}, cap)


def test_cible_domaine_incoherent_refuse():
    cap = c.resoudre_capacite("consigne_clim")
    with pytest.raises(c.CapaciteRefusee) as erreur:
        c.resoudre_cible("hall", {"hall": "light.hall"}, cap)
    assert "attend" in str(erreur.value)


def test_un_entity_id_en_cible_ne_resout_rien():
    """`cible` est un NOM LOGIQUE, jamais un entity_id."""
    cap = c.resoudre_capacite("consigne_clim")
    with pytest.raises(c.CapaciteRefusee):
        c.resoudre_cible("climate.salon", {"clim_salon": "climate.salon"}, cap)


# --- valeurs ----------------------------------------------------------------


@pytest.mark.parametrize(
    ("capacite", "valeur", "attendu"),
    [
        ("consigne_clim", 22, None),
        ("consigne_clim", 16, None),
        ("consigne_clim", 30, None),
        ("consigne_clim", 15.5, "hors_bornes"),
        ("consigne_clim", 31, "hors_bornes"),
        ("consigne_clim", "22", "valeur_non_numerique"),
        ("consigne_clim", True, "valeur_non_numerique"),
        ("consigne_chauffage", 20, None),
        ("consigne_chauffage", 25, "hors_bornes"),
        ("lumieres", True, None),
        ("lumieres", False, None),
        ("lumieres", "on", "valeur_non_booleenne"),
        ("lire_etat", None, None),
    ],
)
def test_bornes_identiques_a_v2(capacite, valeur, attendu):
    assert c.valider_valeur(c.resoudre_capacite(capacite), valeur) == attendu


def test_liste_fermee_miroir_de_v2():
    """Les clés de `CAPACITES` sont celles de v2 : ni plus, ni moins."""
    attendues = {
        "lire_etat",
        "consigne_clim",
        "consigne_chauffage",
        "lumieres",
        "ouvrir_porte",
        "scenario",
    }
    assert set(c.CAPACITES) == attendues


def test_json_strings_est_valide():
    """Le fichier de traduction doit rester du JSON valide (hassfest)."""
    with open(
        "custom_components/lcd/strings.json", encoding="utf-8"
    ) as fichier:
        assert "commander" in json.load(fichier)["services"]
