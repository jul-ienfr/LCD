"""Configuration de la batterie de tests LCD.

Trois ajustements d'environnement, plus un contournement d'un défaut du harnais
HA. Aucun ne touche le code testé.

1. **Sockets.** Le harnais HA coupe les sockets (`pytest_socket`) pour empêcher
   tout accès réseau accidentel. Sur Windows, la simple création d'une boucle
   d'événements en ouvre une (self-pipe) : la batterie ne démarrerait pas. On
   autorise la création, et la règle « pas de réseau » est tenue autrement :
   tous les appels HTTP passent par `aioclient_mock`, aucune requête réelle.
2. **Boucle d'événements.** Le harnais impose `HassEventLoopPolicy`, qui hérite
   de la politique par défaut : sur Windows 3.12 cela donne une boucle
   *Proactor*, que HA ne supporte pas (Linux en production). On force Selector.
3. **`set_event_loop_policy` est neutralisé** par le harnais : c'est pourquoi le
   réglage 2 passe par `pytest_configure`.
4. **Thread `_run_safe_shutdown_loop`** — voir la section dédiée plus bas.
"""

from __future__ import annotations

import asyncio
import datetime
import socket as _socket_mod
import sys
import threading
from collections.abc import Generator
from typing import Any

import pytest
import pytest_socket

pytest_plugins = ["pytest_homeassistant_custom_component"]

#: `socket.socketpair()` d'origine, capturé avant tout remplacement.
_VRAIE_PAIRE = _socket_mod.socketpair

if sys.platform == "win32":  # pragma: no cover - spécifique plateforme
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())


def pytest_configure(config) -> None:
    config.addinivalue_line(
        "markers", "enable_socket: autorise la création de sockets (boucle asyncio)"
    )
    if sys.platform != "win32":  # pragma: no cover
        return
    politique = asyncio.get_event_loop_policy()
    if hasattr(politique, "_loop_factory"):
        politique._loop_factory = asyncio.SelectorEventLoop  # noqa: SLF001


@pytest.fixture
def event_loop():
    """Boucle du test, créée sous le garde levé — puis le garde est rétabli.

    On ne peut pas se contenter d'appeler `enable_socket()` ailleurs : le
    garde de pytest-socket est reposé par le harnais au *setup* de chaque
    test, et `event_loop` est instancié juste après. La seule socket ouverte
    ici est le self-pipe d'asyncio ; toute autre création reste refusée par le
    garde dès que cette fixture a rendu sa boucle.
    """
    if sys.platform != "win32":  # pragma: no cover
        yield asyncio.SelectorEventLoop()
        return

    garde = _socket_mod.socket
    vrai = next(
        classe for classe in garde.__mro__ if classe.__module__ == "socket"
    )
    _socket_mod.socket = vrai
    try:
        boucle = asyncio.SelectorEventLoop()
    finally:
        _socket_mod.socket = garde
    yield boucle
    boucle.close()


@pytest.fixture(autouse=True)
def _sockets_pour_la_boucle():
    """Le garde de pytest-socket reste en place — c'est lui qui est voulu.

    La seule création tolérée est le self-pipe d'asyncio, fourni par la
    fixture `event_loop` ci-dessus. `aioclient_mock` intercepte aiohttp au
    niveau de la session : aucune requête réelle ne peut partir.
    """
    yield


# ---------------------------------------------------------------------------
# Thread `_run_safe_shutdown_loop` — défaut du harnais, pas du projet
# ---------------------------------------------------------------------------
# Home Assistant remplace `threading._shutdown` par `deadlock_safe_shutdown`
# (`homeassistant/runner.py:128`), qui démarre un thread nommé
# `_run_safe_shutdown_loop`. Ce thread vit toute la session de test.
#
# La fixture `verify_cleanup` du harnais vérifie, à la fin de CHAQUE test,
# qu'aucun thread n'a survécu, et n'admet que `_DummyThread` ou `waitpid-*`.
# Le thread d'arrêt n'est donc admis nulle part : le premier test qui instancie
# `hass` échoue en teardown, systématiquement, quel que soit le code testé.
#
# Correctif : on remplace `verify_cleanup` par une copie fidèle de celle du
# harnais, dont la seule différence est l'ajout de ce thread à l'ensemble
# admis. Toute autre fuite (tâche, minuterie, thread, route respx) reste
# signalée exactement comme avant.
#
# Ce que ce fichier copie doit rester aligné sur le harnais : à revérifier à
# chaque montée de version de `pytest-homeassistant-custom-component`.
# Signature et import : `pytest_homeassistant_custom_component/plugins.py:359`.
@pytest.fixture(autouse=True)
def verify_cleanup(  # noqa: PT004 - fixture de nettoyage, pas de valeur rendue
    event_loop: asyncio.AbstractEventLoop,
    expected_lingering_tasks: bool,
    expected_lingering_timers: bool,
) -> Generator[None]:
    """Copie de `verify_cleanup`, tolérante au thread d'arrêt de HA.

    Ne diffère du harnais qu'en un point : le thread `_run_safe_shutdown_loop`
    est admis. Tout le reste est identique, y compris les échecs sur tâche,
    minuterie et route respx résiduelles.
    """
    from homeassistant.core import HassJob
    from homeassistant.util import dt as dt_util
    from homeassistant.util.async_ import get_scheduled_timer_handles
    import respx

    from pytest_homeassistant_custom_component.plugins import (
        INSTANCES,
        _LOGGER,
        long_repr_strings,
    )

    threads_before = frozenset(threading.enumerate())
    tasks_before = asyncio.all_tasks(event_loop)
    yield

    event_loop.run_until_complete(event_loop.shutdown_default_executor())

    if len(INSTANCES) >= 2:
        count = len(INSTANCES)
        for inst in INSTANCES:
            inst.stop()
        pytest.exit(f"Detected non stopped instances ({count}), aborting test run")

    # Tâches résiduelles — comportement du harnais, inchangé.
    tasks = asyncio.all_tasks(event_loop) - tasks_before
    for task in tasks:
        if expected_lingering_tasks:
            _LOGGER.warning("Lingering task after test %r", task)
        else:
            pytest.fail(f"Lingering task after test {task!r}")
        task.cancel()
    if tasks:
        event_loop.run_until_complete(asyncio.wait(tasks))

    # Minuteries résiduelles — comportement du harnais, inchangé.
    for handle in get_scheduled_timer_handles(event_loop):
        if not handle.cancelled():
            with long_repr_strings():
                if expected_lingering_timers:
                    _LOGGER.warning("Lingering timer after test %r", handle)
                elif handle._args and isinstance(job := handle._args[-1], HassJob):
                    if job.cancel_on_shutdown:
                        continue
                    pytest.fail(f"Lingering timer after job {job!r}")
                else:
                    pytest.fail(f"Lingering timer after test {handle!r}")
                handle.cancel()

    # Threads — seule différence avec le harnais : `_run_safe_shutdown_loop`
    # est admis. Il est créé par HA au premier `hass` et vit toute la session.
    for thread in frozenset(threading.enumerate()) - threads_before:
        if isinstance(thread, threading._DummyThread):  # noqa: SLF001
            continue
        if (thread.name or "").startswith("waitpid-"):
            continue
        if "_run_safe_shutdown_loop" in (thread.name or ""):
            continue
        pytest.fail(f"Thread résiduel après le test : {thread!r}")

    try:
        assert dt_util.DEFAULT_TIME_ZONE is datetime.UTC
    finally:
        dt_util.DEFAULT_TIME_ZONE = datetime.UTC

    try:
        assert not respx.mock.routes, (
            "respx.mock routes not cleaned up, maybe the test needs to be "
            "decorated with @respx.mock"
        )
    finally:
        respx.mock.clear()
