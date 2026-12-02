# Phase 0 — Research: Intercom Ring et portes

**Feature**: `007-intercom-ring-lcd` | **Date**: 2026-12-01

Chaque inconnue est résolue par lecture de code ou marquée comme non résolue avec sa vérification.

---

## R1 — Comment identifier un intercom de façon stable ?

**Réponse : `device_api_id` (entier Ring).**

L'intégration SysriX l'utilise déjà comme clé partout : `unique_id = f"ring_sprechanlage_{device.device_api_id}"`, `SessionTracker` indexé par `device_api_id`, `device_id` exposé en attribut de la caméra (`camera.py:extra_state_attributes`). Les noms d'entités, eux, dépendent de `device.name` (allemand, modifiable) et l'intégration ne crée aucun `device_info` : les entités ne sont donc rattachées à aucun appareil du registre HA.

**Conséquence** : la colonne d'identité est `device_api_id int`, avec unicité `(site_id, device_api_id)`.

**Non résolu** : la stabilité après un re-pairing Ring (suppression puis réajout de l'appareil au compte). À vérifier sur une instance réelle avant de s'y fier pour un identifiant définitif. Plan B documenté : stocker aussi `compte_ring_ref` et accepter une réassociation manuelle.

## R2 — Le talk gère-t-il plusieurs intercoms sur une box ?

**Réponse : oui, déjà.**

`find_intercoms(hass)` (`__init__.py`) parcourt tous les `config_entries` du domaine `ring` et retourne tous les appareils dont `kind in ("intercom_handset_audio", "intercom_handset_video")`. `async_setup_platform` en crée un par appareil, filtré par un `set` d'ids déjà ajoutés. Aucun travail d'adaptation nécessaire pour N intercoms.

**Conséquence** : aucune tâche côté SysriX pour le multi-intercom. La limite n'est pas le code mais le **compte Ring** : une box détient tous les comptes configurés, donc tous leurs intercoms sont visibles par tous les logements servis par cette box.

## R3 — L'intégration SysriX refuse-t-elle une seconde session ?

**Réponse : non.**

`SessionTracker.add()` ajoute au `set` sans contrôle (`session.py`). Le `binary_sensor` expose `sitzungen` (nombre de sessions) mais rien ne refuse. La contrainte « un seul canal de parole » est donc laissée à Ring lui-même : un second appareil peut ouvrir une session, et c'est Ring qui tranche.

**Conséquence** : si LCD veut garantir « le second appareil est éconduit » (exigence héritée de RING FR-006), c'est une tâche dans le dépôt SysriX, hors périmètre de cette feature. Notre spec ne dépend pas de ce comportement.

## R4 — Que se passe-t-il si un onglet disparaît sans raccrocher ?

**Réponse : rien de côté HA.**

La caméra est créée avec `keep_alive_timeout=None` (`camera.py:158`) et la session n'est libérée que par `on_close_callback` de Ring ou par `close_webrtc_session` appelé par HA. Si le navigateur disparaît brutalement et que Ring ne détecte pas la coupure, `_sessions` reste non vide.

**Conséquence** : ne pas s'appuyer sur `binary_sensor.<...>_gespraech_aktiv` pour décider qu'un intercom est libre. Notre feature ne l'utilise pas.

## R5 — Où vit la configuration box aujourd'hui, et comment migrer ?

**Réponse : variable d'environnement globale.**

`runtime-box-http.ts` lit `BOX_RUNTIME_CONFIG` (JSON `{boxId: {baseUrl, token, type, statusPath, commandPath}}`) ; `/api/box/heartbeat` valide un `BOX_TOKEN` unique. Aucune table. Le port `RuntimeBox` n'est instancié nulle part hors tests (`grep creerRuntimeBox` : uniquement `tests/infrastructure/runtime-box-http.test.ts`).

**Conséquence** : la migration est purement additive. La table `sites` devient la source, `BOX_RUNTIME_CONFIG` reste le repli. Le jour où aucun site n'est déclaré, le comportement actuel est strictement conservé.

## R6 — Comment l'audit d'ouverture s'inscrit-il dans l'existant ?

**Réponse : `audit_logs` convient sans changement de schéma.**

Colonnes disponibles : `tenant_id`, `qui`, `action`, `cible`, `ref`, `payload` (jsonb), `created_at`. Rétention : index dédié `audit_logs_date_idx`, purge déjà prévue par la spec 006 (FR-015). Les 30 jours exigés (FR-013) sont donc un paramétrage de purge existant, pas un nouveau mécanisme.

**Conséquence** : `action: "porte.ouverture"`, `cible: <code porte>`, `ref: <code logement>`, `payload: {outcome, reason, source}`.

## R7 — V2 sait-il recevoir un webhook entrant ?

**Réponse : oui, mais seulement de Stripe et des fournisseurs.**

`src/routes/api/stripe/webhook/+server.ts` vérifie une signature Stripe ; `src/routes/api/fournisseurs/[code]/webhook/+server.ts` gère les fournisseurs. Le helper d'**émission** existe (`src/infrastructure/adapters/webhook-http.ts`, en-tête `X-LCD-Signature`), son pendant de **réception** n'existe pas comme module partagé.

**Conséquence** : FR-014 demande une route `api/ha/evenements` et un helper de vérification HMAC. Le format `sha256=<hex>` de l'émetteur est réutilisé pour que les deux côtés soient symétriques.

## R8 — Le garde-fou Ring est-il adressable par porte ?

**Réponse : non, en l'état.**

`ha/scripts/unlock_guarded.yaml:307` fixe `door_key: "front"` dans les variables du script, et `unlock_evaluate` dérive `timer.<key>_unlock_cooldown` / `input_datetime.<key>_last_unlock_at` de cette clé. Les entités de politique (`input_boolean.auto_unlock_enabled`, `input_number.unlock_cooldown_seconds`, `input_datetime.auto_unlock_window_*`, `input_text.auto_unlock_weekdays`) sont globales, pas par porte. `<DOOR_BUTTON>` n'est pas résolu.

**Conséquence** : côté LCD, l'objet logique visé est `logX_ouvrir_<porte>` ; sa traduction en `script.unlock_*` doit passer par un **script d'entrée paramétré** à créer dans le dépôt RING (tâche hors de ce dépôt, listée dans `tasks.md` phase 6). Tant qu'il n'existe pas, le mapping de test vise un script factice.

## R9 — La carte SysriX peut-elle contourner le garde-fou ?

**Réponse : oui, par configuration.**

`ring_intercom_talk_ha_card` accepte `tuer_action` = « script, button, lock, switch or any service », avec `tuer_bestaetigen: true` par défaut. Rien n'empêche de pointer `button.front_door_open` (le bouton Ring brut), ce qui saute cooldown, kill-switch et audit.

**Conséquence** : règle de configuration à écrire dans le contrat : `tuer_action` ne peut désigner qu'un script qui appelle `script.unlock_front`. Aucune garantie logicielle tant que la carte n'est pas modifiée ; c'est une règle de déploiement.

## R10 — Une porte sans Ring est-elle modélisable ?

**Réponse : oui, si `porte` ne dépend pas de `intercom` de façon obligatoire.**

Le plan LCD retient Shelly Uni + relais sur parlophone, ou Nuki Opener, comme alternatives. Dans les deux cas il n'y a pas de `device_api_id` Ring.

**Conséquence** : `portes.intercom_id` est **nullable**. Une porte sans intercom porte directement `site_id` + un `script_cible` (nom de script HA, pas d'`entity_id` d'appareil). Cela satisfait US6 sans branche de code : la résolution lit `intercom` si présent, sinon le script du site.

## R11 — Faut-il un champ « assistant » distinct de « box » ?

**Réponse : non, un seul concept suffit pour cette feature.**

Le mot « assistant » recouvre deux choses dans LCD : la box domotique (qui porte les entités) et la pipeline conversationnelle (`voix.yaml`, `input_select.logX_llm_backend`). La seconde est déjà préfixée par logement côté HA et n'intervient pas dans l'ouverture d'une porte. Introduire un second concept ici créerait une ambiguïté sans bénéfice.

**Conséquence** : la table s'appelle `sites` et sa colonne `box_id`. Si le besoin d'appairer la pipeline voix à un logement revient, c'est une feature séparée.

## R12 — RLS : comment les 4 tables s'inscrivent-elles dans l'existant ?

**Réponse : même schéma que les tables existantes.**

Les tables V2 portent `tenant_id uuid not null references tenants(id) on delete cascade`, index `(tenant_id, …)`, et une politique RLS appliquée par migration (modèle `0001_rls.sql`, `0118_zone_tenant.sql`). `withTenant()` pose le contexte.

**Conséquence** : chaque nouvelle table suit ce modèle à l'identique. La vérification d'appartenance `(logement, porte)` est faite dans la requête de résolution, sous RLS, donc un `box_id` d'un autre tenant ne peut pas être atteint même en le devinant (C2 du plan).

## R13 — Les 122 migrations et le journal Drizzle sont-ils cohérents pour un ajout ?

**Réponse : oui, numérotation séquentielle jusqu'à `0121`.**

La nouvelle migration est `0122`. Elle est purement additive : 4 `CREATE TABLE`, 1 `ALTER TABLE logements ADD COLUMN site_id`, index, politique RLS. Aucune modification de table existante hors cette colonne nullable. `npm run db:check` valide la cohérence du journal.

## R14 — Que faire du snapshot et de la vidéo ?

**Rien.** Le snapshot est indisponible sur HA ≥ 2026.10 (limitation amont `aiortc`/PyAV 19, documentée par RING R14) et le modèle audio ne l'a jamais eu. La vidéo est fournie ou non par le modèle d'intercom, et n'a pas besoin d'être modélisée pour ouvrir une porte. Le champ `kind` sert uniquement à afficher « vidéo indisponible » honnêtement (US2 scénario 4).
