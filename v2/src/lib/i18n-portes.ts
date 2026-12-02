import { resoudreLangue, masquerFonctions } from "./i18n-staff";
import type { Langue } from "./i18n";

/**
 * Dictionnaire « portes » (spec 007) — français, english, español, italiano,
 * deutsch. Aucune chaîne visible en dur dans les écrans.
 */
export interface TraductionsPortes {
  titrePage: string;
  espace: string;
  titre: string;
  description: string;
  aucunSite: string;
  aucunSiteAide: string;
  creerSite: string;
  code: string;
  nom: string;
  boxId: string;
  baseUrl: string;
  baseUrlAide: string;
  jetonRef: string;
  jetonRefAide: string;
  runtime: string;
  enregistrer: string;
  intercoms: string;
  aucunIntercom: string;
  ajouterIntercom: string;
  deviceApiId: string;
  deviceApiIdAide: string;
  modele: string;
  audio: string;
  video: string;
  libelle: string;
  portes: string;
  aucunePorte: string;
  ajouterPorte: string;
  type: string;
  gacheImmeuble: string;
  gacheLogement: string;
  portail: string;
  scriptCible: string;
  scriptCibleAide: string;
  profilGarde: string;
  gardeStandard: string;
  gardeStrict: string;
  gardeLibre: string;
  profilIndicatif: string;
  logementsAutorises: string;
  aucunLogementAssocie: string;
  inutilisee: string;
  associer: string;
  rechercherLogement: string;
  chercher: string;
  aucunResultat: string;
  associerAide: string;
  ouvrir: string;
  ouvrirPourLogement: string;
  ouvrirQuestion: (logement: string, porte: string) => string;
  ouvrirAide: string;
  ouvrirConfirmerBouton: string;
  annuler: string;
  ouvrirConfirmer: string;
  enLigne: string;
  horsLigne: string;
  videoIndisponible: string;
  snapshotIndisponible: string;
  erreurInattendue: string;
  okSiteCree: string;
  okIntercomCree: string;
  okPorteCreee: string;
  okAssocie: string;
  erreurCodePris: string;
  erreurDevicePris: string;
  erreurUrlHttps: string;
  erreurType: string;
  erreurChampsRequis: string;
  ouvrirSucces: string;
  ouvrirCooldown: string;
  ouvrirNonAutorise: string;
  ouvrirBoxInjoignable: string;
  ouvrirGardeRefusee: string;
  ouvrirConfirmationRequise: string;
  ouvrirPorteInactive: string;
  certitudeProfil: string;
}

const FR: TraductionsPortes = {
  titrePage: "Portes et intercoms",
  espace: "Espace hôte",
  titre: "Portes et intercoms",
  description:
    "Déclarez la box d'un site, l'intercom Ring qu'elle contient, puis les portes et les logements autorisés à les ouvrir.",
  aucunSite: "Aucun site déclaré.",
  aucunSiteAide:
    "Un site porte une box Home Assistant. Commencez par en déclarer un.",
  creerSite: "Déclarer un site",
  code: "Code",
  nom: "Nom",
  boxId: "Identifiant de box",
  baseUrl: "Adresse de la box",
  baseUrlAide:
    "HTTPS obligatoire : le micro du talk ne fonctionne qu'en contexte sécurisé.",
  jetonRef: "Référence du jeton",
  jetonRefAide:
    "Nom de l'entrée au coffre (vault), jamais le jeton lui-même.",
  runtime: "Moteur",
  enregistrer: "Enregistrer",
  intercoms: "Intercoms",
  aucunIntercom: "Aucun intercom déclaré sur ce site.",
  ajouterIntercom: "Déclarer un intercom",
  deviceApiId: "Identifiant d'appareil Ring",
  deviceApiIdAide:
    "Entier exposé par l'intégration (attribut device_id), stable et unique par site.",
  modele: "Modèle",
  audio: "Audio seul",
  video: "Audio et vidéo",
  libelle: "Libellé",
  portes: "Portes",
  aucunePorte: "Aucune porte déclarée sur ce site.",
  ajouterPorte: "Déclarer une porte",
  type: "Type",
  gacheImmeuble: "Gâche d'immeuble",
  gacheLogement: "Gâche de logement",
  portail: "Portail",
  scriptCible: "Script d'ouverture",
  scriptCibleAide:
    "Nom du script Home Assistant, jamais un identifiant d'entité.",
  profilGarde: "Profil de garde",
  gardeStandard: "Standard",
  gardeStrict: "Strict",
  gardeLibre: "Libre",
  profilIndicatif:
    "Indicatif : le garde-fou Home Assistant applique encore un cooldown global, pas un cooldown par porte.",
  logementsAutorises: "Logements autorisés",
  aucunLogementAssocie: "Aucun logement associé : porte inutilisée.",
  inutilisee: "Inutilisée",
  associer: "Associer des logements",
  rechercherLogement: "Chercher un logement (code ou nom)",
  chercher: "Chercher",
  aucunResultat: "Aucun logement ne correspond.",
  associerAide:
    "Remplace l'ensemble des autorisations de cette porte. Laissez vide pour la rendre inutilisée.",
  ouvrir: "Ouvrir",
  ouvrirPourLogement: "Ouvrir pour le logement",
  ouvrirQuestion: (logement, porte) =>
    `Ouvrir la porte « ${porte} » pour ${logement} ?`,
  ouvrirAide:
    "L'ouverture est enregistrée avec votre nom. Vérifiez que la personne est bien attendue.",
  ouvrirConfirmerBouton: "Confirmer l'ouverture",
  annuler: "Annuler",
  ouvrirConfirmer: "Confirmer l'ouverture de la porte",
  enLigne: "En ligne",
  horsLigne: "Hors ligne",
  videoIndisponible: "Vidéo indisponible sur ce modèle.",
  snapshotIndisponible:
    "Capture d'image indisponible : limitation de la pile média sur cette version de Home Assistant.",
  erreurInattendue: "Erreur inattendue. Réessayez.",
  okSiteCree: "Site déclaré.",
  okIntercomCree: "Intercom déclaré.",
  okPorteCreee: "Porte déclarée.",
  okAssocie: "Autorisations enregistrées.",
  erreurCodePris: "Ce code est déjà utilisé sur ce site.",
  erreurDevicePris: "Cet appareil est déjà déclaré sur ce site.",
  erreurUrlHttps: "L'adresse de la box doit commencer par https://.",
  erreurType: "Type inconnu.",
  erreurChampsRequis: "Renseignez tous les champs obligatoires.",
  ouvrirSucces: "Porte ouverte.",
  ouvrirCooldown: "Trop tôt : le délai entre deux ouvertures court encore.",
  ouvrirNonAutorise: "Ce logement n'est pas autorisé à ouvrir cette porte.",
  ouvrirBoxInjoignable: "La box est injoignable.",
  ouvrirGardeRefusee: "Le garde-fou a refusé l'ouverture.",
  ouvrirConfirmationRequise: "Confirmez l'ouverture.",
  ouvrirPorteInactive: "Cette porte est inactive.",
  certitudeProfil: "Le profil de garde est indicatif.",
};

const EN: TraductionsPortes = {
  titrePage: "Doors and intercoms",
  espace: "Host area",
  titre: "Doors and intercoms",
  description:
    "Declare a site's box, the Ring intercom it holds, then the doors and the homes allowed to open them.",
  aucunSite: "No site declared.",
  aucunSiteAide:
    "A site holds a Home Assistant box. Start by declaring one.",
  creerSite: "Declare a site",
  code: "Code",
  nom: "Name",
  boxId: "Box identifier",
  baseUrl: "Box address",
  baseUrlAide:
    "HTTPS required: the talk microphone only works in a secure context.",
  jetonRef: "Token reference",
  jetonRefAide: "Vault entry name, never the token itself.",
  runtime: "Engine",
  enregistrer: "Save",
  intercoms: "Intercoms",
  aucunIntercom: "No intercom declared on this site.",
  ajouterIntercom: "Declare an intercom",
  deviceApiId: "Ring device identifier",
  deviceApiIdAide:
    "Integer exposed by the integration (device_id attribute), stable and unique per site.",
  modele: "Model",
  audio: "Audio only",
  video: "Audio and video",
  libelle: "Label",
  portes: "Doors",
  aucunePorte: "No door declared on this site.",
  ajouterPorte: "Declare a door",
  type: "Type",
  gacheImmeuble: "Building latch",
  gacheLogement: "Unit latch",
  portail: "Gate",
  scriptCible: "Opening script",
  scriptCibleAide: "Home Assistant script name, never an entity id.",
  profilGarde: "Guard profile",
  gardeStandard: "Standard",
  gardeStrict: "Strict",
  gardeLibre: "Open",
  profilIndicatif:
    "Indicative: the Home Assistant guard still applies a global cooldown, not a per-door one.",
  logementsAutorises: "Allowed homes",
  aucunLogementAssocie: "No home associated: door unused.",
  inutilisee: "Unused",
  associer: "Associate homes",
  rechercherLogement: "Search a home (code or name)",
  chercher: "Search",
  aucunResultat: "No home matches.",
  associerAide:
    "Replaces all authorisations for this door. Leave empty to make it unused.",
  ouvrir: "Open",
  ouvrirPourLogement: "Open for the home",
  ouvrirQuestion: (logement, porte) =>
    `Open the door "${porte}" for ${logement}?`,
  ouvrirAide:
    "The opening is recorded under your name. Check that the person is expected.",
  ouvrirConfirmerBouton: "Confirm opening",
  annuler: "Cancel",
  ouvrirConfirmer: "Confirm opening the door",
  enLigne: "Online",
  horsLigne: "Offline",
  videoIndisponible: "Video unavailable on this model.",
  snapshotIndisponible:
    "Snapshot unavailable: media stack limitation on this Home Assistant version.",
  erreurInattendue: "Unexpected error. Try again.",
  okSiteCree: "Site declared.",
  okIntercomCree: "Intercom declared.",
  okPorteCreee: "Door declared.",
  okAssocie: "Authorisations saved.",
  erreurCodePris: "This code is already used on this site.",
  erreurDevicePris: "This device is already declared on this site.",
  erreurUrlHttps: "The box address must start with https://.",
  erreurType: "Unknown type.",
  erreurChampsRequis: "Fill in all required fields.",
  ouvrirSucces: "Door opened.",
  ouvrirCooldown: "Too soon: the cooldown between two openings is still running.",
  ouvrirNonAutorise: "This home is not allowed to open this door.",
  ouvrirBoxInjoignable: "The box is unreachable.",
  ouvrirGardeRefusee: "The guard refused the opening.",
  ouvrirConfirmationRequise: "Confirm the opening.",
  ouvrirPorteInactive: "This door is inactive.",
  certitudeProfil: "The guard profile is indicative.",
};

const ES: TraductionsPortes = {
  titrePage: "Puertas e intercomunicadores",
  espace: "Área del anfitrión",
  titre: "Puertas e intercomunicadores",
  description:
    "Declare la caja de un sitio, el intercomunicador Ring que contiene y después las puertas y los alojamientos autorizados a abrirlas.",
  aucunSite: "Ningún sitio declarado.",
  aucunSiteAide:
    "Un sitio aloja una caja Home Assistant. Empiece declarando uno.",
  creerSite: "Declarar un sitio",
  code: "Código",
  nom: "Nombre",
  boxId: "Identificador de caja",
  baseUrl: "Dirección de la caja",
  baseUrlAide:
    "HTTPS obligatorio: el micrófono del interfono solo funciona en contexto seguro.",
  jetonRef: "Referencia del token",
  jetonRefAide: "Nombre de la entrada en la caja fuerte, nunca el token.",
  runtime: "Motor",
  enregistrer: "Guardar",
  intercoms: "Intercomunicadores",
  aucunIntercom: "Ningún intercomunicador declarado en este sitio.",
  ajouterIntercom: "Declarar un intercomunicador",
  deviceApiId: "Identificador de dispositivo Ring",
  deviceApiIdAide:
    "Entero expuesto por la integración (atributo device_id), estable y único por sitio.",
  modele: "Modelo",
  audio: "Solo audio",
  video: "Audio y vídeo",
  libelle: "Etiqueta",
  portes: "Puertas",
  aucunePorte: "Ninguna puerta declarada en este sitio.",
  ajouterPorte: "Declarar una puerta",
  type: "Tipo",
  gacheImmeuble: "Pestillo de edificio",
  gacheLogement: "Pestillo de vivienda",
  portail: "Portal",
  scriptCible: "Script de apertura",
  scriptCibleAide: "Nombre del script de Home Assistant, nunca un entity_id.",
  profilGarde: "Perfil de protección",
  gardeStandard: "Estándar",
  gardeStrict: "Estricto",
  gardeLibre: "Libre",
  profilIndicatif:
    "Indicativo: la protección de Home Assistant aún aplica un cooldown global, no por puerta.",
  logementsAutorises: "Alojamientos autorizados",
  aucunLogementAssocie: "Ningún alojamiento asociado: puerta sin uso.",
  inutilisee: "Sin uso",
  associer: "Asociar alojamientos",
  rechercherLogement: "Buscar un alojamiento (código o nombre)",
  chercher: "Buscar",
  aucunResultat: "Ningún alojamiento coincide.",
  associerAide:
    "Reemplaza todas las autorizaciones de esta puerta. Déjelo vacío para dejarla sin uso.",
  ouvrir: "Abrir",
  ouvrirPourLogement: "Abrir para el alojamiento",
  ouvrirQuestion: (logement, porte) =>
    `¿Abrir la puerta «${porte}» para ${logement}?`,
  ouvrirAide:
    "La apertura se registra con su nombre. Compruebe que la persona es esperada.",
  ouvrirConfirmerBouton: "Confirmar la apertura",
  annuler: "Cancelar",
  ouvrirConfirmer: "Confirmar la apertura de la puerta",
  enLigne: "En línea",
  horsLigne: "Sin conexión",
  videoIndisponible: "Vídeo no disponible en este modelo.",
  snapshotIndisponible:
    "Captura no disponible: limitación de la pila multimedia en esta versión de Home Assistant.",
  erreurInattendue: "Error inesperado. Inténtelo de nuevo.",
  okSiteCree: "Sitio declarado.",
  okIntercomCree: "Intercomunicador declarado.",
  okPorteCreee: "Puerta declarada.",
  okAssocie: "Autorizaciones guardadas.",
  erreurCodePris: "Este código ya se usa en este sitio.",
  erreurDevicePris: "Este dispositivo ya está declarado en este sitio.",
  erreurUrlHttps: "La dirección de la caja debe empezar por https://.",
  erreurType: "Tipo desconocido.",
  erreurChampsRequis: "Rellene todos los campos obligatorios.",
  ouvrirSucces: "Puerta abierta.",
  ouvrirCooldown: "Demasiado pronto: el intervalo entre aperturas sigue activo.",
  ouvrirNonAutorise: "Este alojamiento no está autorizado a abrir esta puerta.",
  ouvrirBoxInjoignable: "La caja no responde.",
  ouvrirGardeRefusee: "La protección rechazó la apertura.",
  ouvrirConfirmationRequise: "Confirme la apertura.",
  ouvrirPorteInactive: "Esta puerta está inactiva.",
  certitudeProfil: "El perfil de protección es indicativo.",
};

const IT: TraductionsPortes = {
  titrePage: "Porte e citofoni",
  espace: "Area host",
  titre: "Porte e citofoni",
  description:
    "Dichiari la centralina di un sito, il citofono Ring che contiene, poi le porte e gli alloggi autorizzati ad aprirle.",
  aucunSite: "Nessun sito dichiarato.",
  aucunSiteAide:
    "Un sito ospita una centralina Home Assistant. Inizi dichiarandone una.",
  creerSite: "Dichiara un sito",
  code: "Codice",
  nom: "Nome",
  boxId: "Identificativo centralina",
  baseUrl: "Indirizzo della centralina",
  baseUrlAide:
    "HTTPS obbligatorio: il microfono del citofono funziona solo in contesto sicuro.",
  jetonRef: "Riferimento del token",
  jetonRefAide: "Nome della voce nella cassaforte, mai il token stesso.",
  runtime: "Motore",
  enregistrer: "Salva",
  intercoms: "Citofoni",
  aucunIntercom: "Nessun citofono dichiarato su questo sito.",
  ajouterIntercom: "Dichiara un citofono",
  deviceApiId: "Identificativo dispositivo Ring",
  deviceApiIdAide:
    "Intero esposto dall'integrazione (attributo device_id), stabile e unico per sito.",
  modele: "Modello",
  audio: "Solo audio",
  video: "Audio e video",
  libelle: "Etichetta",
  portes: "Porte",
  aucunePorte: "Nessuna porta dichiarata su questo sito.",
  ajouterPorte: "Dichiara una porta",
  type: "Tipo",
  gacheImmeuble: "Elettroserratura condominiale",
  gacheLogement: "Elettroserratura alloggio",
  portail: "Cancello",
  scriptCible: "Script di apertura",
  scriptCibleAide: "Nome dello script Home Assistant, mai un entity_id.",
  profilGarde: "Profilo di protezione",
  gardeStandard: "Standard",
  gardeStrict: "Rigoroso",
  gardeLibre: "Libero",
  profilIndicatif:
    "Indicativo: la protezione Home Assistant applica ancora un cooldown globale, non per porta.",
  logementsAutorises: "Alloggi autorizzati",
  aucunLogementAssocie: "Nessun alloggio associato: porta inutilizzata.",
  inutilisee: "Inutilizzata",
  associer: "Associa alloggi",
  rechercherLogement: "Cerca un alloggio (codice o nome)",
  chercher: "Cerca",
  aucunResultat: "Nessun alloggio corrisponde.",
  associerAide:
    "Sostituisce tutte le autorizzazioni di questa porta. Lasci vuoto per renderla inutilizzata.",
  ouvrir: "Apri",
  ouvrirPourLogement: "Apri per l'alloggio",
  ouvrirQuestion: (logement, porte) =>
    `Aprire la porta «${porte}» per ${logement}?`,
  ouvrirAide:
    "L'apertura viene registrata con il suo nome. Verifichi che la persona sia attesa.",
  ouvrirConfirmerBouton: "Conferma l'apertura",
  annuler: "Annulla",
  ouvrirConfirmer: "Conferma l'apertura della porta",
  enLigne: "In linea",
  horsLigne: "Non in linea",
  videoIndisponible: "Video non disponibile su questo modello.",
  snapshotIndisponible:
    "Istantanea non disponibile: limite dello stack multimediale su questa versione di Home Assistant.",
  erreurInattendue: "Errore imprevisto. Riprovi.",
  okSiteCree: "Sito dichiarato.",
  okIntercomCree: "Citofono dichiarato.",
  okPorteCreee: "Porta dichiarata.",
  okAssocie: "Autorizzazioni salvate.",
  erreurCodePris: "Questo codice è già usato su questo sito.",
  erreurDevicePris: "Questo dispositivo è già dichiarato su questo sito.",
  erreurUrlHttps: "L'indirizzo della centralina deve iniziare con https://.",
  erreurType: "Tipo sconosciuto.",
  erreurChampsRequis: "Compili tutti i campi obbligatori.",
  ouvrirSucces: "Porta aperta.",
  ouvrirCooldown: "Troppo presto: l'intervallo tra due aperture è ancora attivo.",
  ouvrirNonAutorise: "Questo alloggio non è autorizzato ad aprire questa porta.",
  ouvrirBoxInjoignable: "La centralina non risponde.",
  ouvrirGardeRefusee: "La protezione ha rifiutato l'apertura.",
  ouvrirConfirmationRequise: "Confermi l'apertura.",
  ouvrirPorteInactive: "Questa porta è inattiva.",
  certitudeProfil: "Il profilo di protezione è indicativo.",
};

const DE: TraductionsPortes = {
  titrePage: "Türen und Sprechanlagen",
  espace: "Gastgeberbereich",
  titre: "Türen und Sprechanlagen",
  description:
    "Erfassen Sie die Box eines Standorts, die darin enthaltene Ring-Sprechanlage, dann die Türen und die Wohnungen, die sie öffnen dürfen.",
  aucunSite: "Kein Standort erfasst.",
  aucunSiteAide:
    "Ein Standort umfasst eine Home-Assistant-Box. Beginnen Sie mit einem.",
  creerSite: "Standort erfassen",
  code: "Code",
  nom: "Name",
  boxId: "Box-Kennung",
  baseUrl: "Adresse der Box",
  baseUrlAide:
    "HTTPS erforderlich: das Sprechmikrofon funktioniert nur in sicherem Kontext.",
  jetonRef: "Token-Referenz",
  jetonRefAide: "Name des Tresoreintrags, niemals der Token selbst.",
  runtime: "Motor",
  enregistrer: "Speichern",
  intercoms: "Sprechanlagen",
  aucunIntercom: "Keine Sprechanlage an diesem Standort erfasst.",
  ajouterIntercom: "Sprechanlage erfassen",
  deviceApiId: "Ring-Geräteerkennung",
  deviceApiIdAide:
    "Ganzzahl aus der Integration (Attribut device_id), stabil und je Standort eindeutig.",
  modele: "Modell",
  audio: "Nur Audio",
  video: "Audio und Video",
  libelle: "Bezeichnung",
  portes: "Türen",
  aucunePorte: "Keine Tür an diesem Standort erfasst.",
  ajouterPorte: "Tür erfassen",
  type: "Typ",
  gacheImmeuble: "Haustüröffner",
  gacheLogement: "Wohnungstüröffner",
  portail: "Tor",
  scriptCible: "Öffnungsskript",
  scriptCibleAide: "Name des Home-Assistant-Skripts, niemals eine entity_id.",
  profilGarde: "Schutzprofil",
  gardeStandard: "Standard",
  gardeStrict: "Streng",
  gardeLibre: "Offen",
  profilIndicatif:
    "Hinweisend: die Home-Assistant-Sicherung wendet noch eine globale Sperrzeit an, keine pro Tür.",
  logementsAutorises: "Berechtigte Wohnungen",
  aucunLogementAssocie: "Keine Wohnung zugeordnet: Tür ungenutzt.",
  inutilisee: "Ungenutzt",
  associer: "Wohnungen zuordnen",
  rechercherLogement: "Wohnung suchen (Code oder Name)",
  chercher: "Suchen",
  aucunResultat: "Keine Wohnung gefunden.",
  associerAide:
    "Ersetzt alle Berechtigungen dieser Tür. Leer lassen, um sie ungenutzt zu machen.",
  ouvrir: "Öffnen",
  ouvrirPourLogement: "Für die Wohnung öffnen",
  ouvrirQuestion: (logement, porte) =>
    `Tür „${porte}“ für ${logement} öffnen?`,
  ouvrirAide:
    "Das Öffnen wird unter Ihrem Namen erfasst. Prüfen Sie, ob die Person erwartet wird.",
  ouvrirConfirmerBouton: "Öffnen bestätigen",
  annuler: "Abbrechen",
  ouvrirConfirmer: "Öffnen der Tür bestätigen",
  enLigne: "Online",
  horsLigne: "Offline",
  videoIndisponible: "Video bei diesem Modell nicht verfügbar.",
  snapshotIndisponible:
    "Standbild nicht verfügbar: Einschränkung des Medien-Stacks in dieser Home-Assistant-Version.",
  erreurInattendue: "Unerwarteter Fehler. Versuchen Sie es erneut.",
  okSiteCree: "Standort erfasst.",
  okIntercomCree: "Sprechanlage erfasst.",
  okPorteCreee: "Tür erfasst.",
  okAssocie: "Berechtigungen gespeichert.",
  erreurCodePris: "Dieser Code wird an diesem Standort bereits verwendet.",
  erreurDevicePris: "Dieses Gerät ist an diesem Standort bereits erfasst.",
  erreurUrlHttps: "Die Adresse der Box muss mit https:// beginnen.",
  erreurType: "Unbekannter Typ.",
  erreurChampsRequis: "Füllen Sie alle Pflichtfelder aus.",
  ouvrirSucces: "Tür geöffnet.",
  ouvrirCooldown: "Zu früh: die Sperrzeit zwischen zwei Öffnungen läuft noch.",
  ouvrirNonAutorise: "Diese Wohnung darf diese Tür nicht öffnen.",
  ouvrirBoxInjoignable: "Die Box ist nicht erreichbar.",
  ouvrirGardeRefusee: "Die Sicherung hat das Öffnen abgelehnt.",
  ouvrirConfirmationRequise: "Bestätigen Sie das Öffnen.",
  ouvrirPorteInactive: "Diese Tür ist inaktiv.",
  certitudeProfil: "Das Schutzprofil ist hinweisend.",
};

const DICTIONNAIRES: Record<Langue, TraductionsPortes> = {
  fr: FR,
  en: EN,
  es: ES,
  it: IT,
  de: DE,
};

export function traductionsPortes(langue: string): TraductionsPortes {
  return masquerFonctions(DICTIONNAIRES[resoudreLangue(langue)]);
}
