import type { Langue } from "./i18n";
import { masquerFonctions, resoudreLangue } from "./i18n-staff";

/**
 * Écran « Configuration portable » (spec 006, FR-059) : exporter la
 * configuration d'un espace en fichier, et importer un fichier exporté
 * ailleurs. Cinq langues, comme le reste du staff.
 */
export interface TraductionsConfigurationPortable {
  titrePage: string;
  surtitre: string;
  titre: string;
  description: string;
  exportTitre: string;
  exportAide: string;
  exportBouton: string;
  exportContient: string[];
  exportExclut: string;
  importTitre: string;
  importAide: string;
  importFichier: string;
  importBouton: string;
  importLimite: string;
  importErreurs: string;
  importAvertissements: string;
  importSource: (slug: string, date: string) => string;
  importResume: (crees: number, modifies: number, inchanges: number) => string;
  importZones: (n: number) => string;
  importFiscalChange: string;
  importFiscalInchange: string;
  importModules: (n: number) => string;
  importAucunChangement: string;
  importConfirmer: string;
  importOptionFiscal: string;
  importOptionModules: string;
  importOptionReglages: string;
  importOptionStrict: string;
  importApplique: (crees: number, modifies: number) => string;
  importRien: string;
  importDiffTitre: string;
  colLogement: string;
  colAction: string;
  colChamps: string;
  actionCreer: string;
  actionModifier: string;
  actionInchange: string;
  retour: string;
  erreurInattendue: string;
}

const FR: TraductionsConfigurationPortable = {
  titrePage: "Configuration portable — LCD Parc",
  surtitre: "Espace hôte · Configuration",
  titre: "Exporter et importer la configuration",
  description:
    "Emportez les réglages de votre espace dans un fichier, et réappliquez-les sur une autre installation. Seuls les réglages voyagent : aucune donnée de client, aucune réservation, aucun secret.",
  exportTitre: "Exporter",
  exportAide:
    "Télécharge un fichier JSON versionné qui décrit la configuration de cet espace. Il peut être réimporté ici ou sur une autre machine.",
  exportBouton: "Télécharger la configuration",
  exportContient: [
    "logements : code, nom, buffer, cutoff, stratégie de prix, langue du guide, zone",
    "zones opérationnelles : nom, couleur, description",
    "fiscalité : TVA, taxe de séjour, préfixe de facture, mentions",
    "réglages de plateforme : seuils d’alerte, cadences, escalade",
    "modules activés de l’espace",
  ],
  exportExclut:
    "Jamais exportés : comptes et e-mails, réservations, factures, messages, mot de passe Wi-Fi, codes d’accès, clés API, thème publié.",
  importTitre: "Importer",
  importAide:
    "Choisissez un fichier exporté depuis LCD. L’aperçu montre ce qui changerait avant toute écriture ; rien n’est appliqué sans votre confirmation.",
  importFichier: "Fichier de configuration (.json)",
  importBouton: "Prévisualiser l’import",
  importLimite: "2 Mo maximum.",
  importErreurs: "Le fichier est refusé :",
  importAvertissements: "Avertissements :",
  importSource: (slug, date) =>
    `Fichier exporté depuis « ${slug} » le ${date}.`,
  importResume: (crees, modifies, inchanges) =>
    `${crees} logement(s) à créer, ${modifies} à modifier, ${inchanges} inchangé(s).`,
  importZones: (n) => `${n} zone(s) à créer.`,
  importFiscalChange: "La fiscalité serait remplacée par celle du fichier.",
  importFiscalInchange: "Fiscalité identique.",
  importModules: (n) => `${n} module(s) changeraient.`,
  importAucunChangement:
    "Rien à appliquer : cet espace a déjà cette configuration.",
  importConfirmer: "Appliquer la configuration",
  importOptionFiscal: "Remplacer aussi la fiscalité",
  importOptionModules: "Appliquer aussi les modules",
  importOptionReglages: "Appliquer aussi les réglages de plateforme",
  importOptionStrict:
    "Mode strict : refuser les logements absents de cet espace",
  importApplique: (crees, modifies) =>
    `Import appliqué : ${crees} logement(s) créé(s), ${modifies} modifié(s).`,
  importRien: "Import sans effet : aucune écriture.",
  importDiffTitre: "Ce que l’import changerait",
  colLogement: "Logement",
  colAction: "Action",
  colChamps: "Champs modifiés",
  actionCreer: "Créer",
  actionModifier: "Modifier",
  actionInchange: "Inchangé",
  retour: "Retour aux réglages groupés",
  erreurInattendue: "Erreur inattendue. Réessayez.",
};

const EN: TraductionsConfigurationPortable = {
  titrePage: "Portable configuration — LCD Parc",
  surtitre: "Host space · Configuration",
  titre: "Export and import configuration",
  description:
    "Take your workspace settings with you in a file, and apply them to another installation. Only settings travel: no customer data, no booking, no secret.",
  exportTitre: "Export",
  exportAide:
    "Downloads a versioned JSON file describing this workspace configuration. It can be imported here or on another machine.",
  exportBouton: "Download configuration",
  exportContient: [
    "properties: code, name, buffer, cutoff, pricing strategy, guide language, area",
    "operational areas: name, colour, description",
    "tax settings: VAT, tourist tax, invoice prefix, legal notes",
    "platform settings: alert thresholds, schedules, escalation",
    "enabled modules of the workspace",
  ],
  exportExclut:
    "Never exported: accounts and e-mails, bookings, invoices, messages, Wi-Fi password, access codes, API keys, published theme.",
  importTitre: "Import",
  importAide:
    "Pick a file exported from LCD. The preview shows what would change before anything is written; nothing is applied without your confirmation.",
  importFichier: "Configuration file (.json)",
  importBouton: "Preview import",
  importLimite: "2 MB maximum.",
  importErreurs: "File rejected:",
  importAvertissements: "Warnings:",
  importSource: (slug, date) => `File exported from “${slug}” on ${date}.`,
  importResume: (crees, modifies, inchanges) =>
    `${crees} property(ies) to create, ${modifies} to update, ${inchanges} unchanged.`,
  importZones: (n) => `${n} area(s) to create.`,
  importFiscalChange: "Tax settings would be replaced by the file’s.",
  importFiscalInchange: "Tax settings identical.",
  importModules: (n) => `${n} module(s) would change.`,
  importAucunChangement:
    "Nothing to apply: this workspace already has this configuration.",
  importConfirmer: "Apply configuration",
  importOptionFiscal: "Replace tax settings too",
  importOptionModules: "Apply modules too",
  importOptionReglages: "Apply platform settings too",
  importOptionStrict: "Strict mode: reject properties missing here",
  importApplique: (crees, modifies) =>
    `Import applied: ${crees} property(ies) created, ${modifies} updated.`,
  importRien: "Import had no effect: nothing written.",
  importDiffTitre: "What the import would change",
  colLogement: "Property",
  colAction: "Action",
  colChamps: "Changed fields",
  actionCreer: "Create",
  actionModifier: "Update",
  actionInchange: "Unchanged",
  retour: "Back to bulk settings",
  erreurInattendue: "Unexpected error. Try again.",
};

const ES: TraductionsConfigurationPortable = {
  titrePage: "Configuración portátil — LCD Parc",
  surtitre: "Área anfitrión · Configuración",
  titre: "Exportar e importar la configuración",
  description:
    "Lleve los ajustes de su espacio en un archivo y aplíquelos en otra instalación. Solo viajan los ajustes: ningún dato de cliente, ninguna reserva, ningún secreto.",
  exportTitre: "Exportar",
  exportAide:
    "Descarga un archivo JSON versionado que describe la configuración de este espacio. Se puede importar aquí o en otra máquina.",
  exportBouton: "Descargar la configuración",
  exportContient: [
    "alojamientos: código, nombre, margen, cutoff, estrategia de precio, idioma de la guía, zona",
    "zonas operativas: nombre, color, descripción",
    "fiscalidad: IVA, tasa turística, prefijo de factura, menciones",
    "ajustes de plataforma: umbrales de alerta, cadencias, escalado",
    "módulos activos del espacio",
  ],
  exportExclut:
    "Nunca se exportan: cuentas y correos, reservas, facturas, mensajes, contraseña Wi-Fi, códigos de acceso, claves API, tema publicado.",
  importTitre: "Importar",
  importAide:
    "Elija un archivo exportado desde LCD. La vista previa muestra lo que cambiaría antes de escribir nada; nada se aplica sin su confirmación.",
  importFichier: "Archivo de configuración (.json)",
  importBouton: "Previsualizar la importación",
  importLimite: "2 MB máximo.",
  importErreurs: "Archivo rechazado:",
  importAvertissements: "Avisos:",
  importSource: (slug, date) => `Archivo exportado desde «${slug}» el ${date}.`,
  importResume: (crees, modifies, inchanges) =>
    `${crees} alojamiento(s) por crear, ${modifies} por modificar, ${inchanges} sin cambios.`,
  importZones: (n) => `${n} zona(s) por crear.`,
  importFiscalChange: "La fiscalidad se reemplazaría por la del archivo.",
  importFiscalInchange: "Fiscalidad idéntica.",
  importModules: (n) => `${n} módulo(s) cambiarían.`,
  importAucunChangement:
    "Nada que aplicar: este espacio ya tiene esta configuración.",
  importConfirmer: "Aplicar la configuración",
  importOptionFiscal: "Reemplazar también la fiscalidad",
  importOptionModules: "Aplicar también los módulos",
  importOptionReglages: "Aplicar también los ajustes de plataforma",
  importOptionStrict: "Modo estricto: rechazar alojamientos ausentes aquí",
  importApplique: (crees, modifies) =>
    `Importación aplicada: ${crees} alojamiento(s) creado(s), ${modifies} modificado(s).`,
  importRien: "Importación sin efecto: no se escribió nada.",
  importDiffTitre: "Lo que cambiaría la importación",
  colLogement: "Alojamiento",
  colAction: "Acción",
  colChamps: "Campos modificados",
  actionCreer: "Crear",
  actionModifier: "Modificar",
  actionInchange: "Sin cambios",
  retour: "Volver a los ajustes en bloque",
  erreurInattendue: "Error inesperado. Inténtelo de nuevo.",
};

const IT: TraductionsConfigurationPortable = {
  titrePage: "Configurazione portatile — LCD Parc",
  surtitre: "Area host · Configurazione",
  titre: "Esportare e importare la configurazione",
  description:
    "Porta con te le impostazioni del tuo spazio in un file e riapplicale su un’altra installazione. Viaggiano solo le impostazioni: nessun dato cliente, nessuna prenotazione, nessun segreto.",
  exportTitre: "Esporta",
  exportAide:
    "Scarica un file JSON versionato che descrive la configurazione di questo spazio. Può essere reimportato qui o su un’altra macchina.",
  exportBouton: "Scarica la configurazione",
  exportContient: [
    "alloggi: codice, nome, buffer, cutoff, strategia di prezzo, lingua della guida, zona",
    "zone operative: nome, colore, descrizione",
    "fiscalità: IVA, tassa di soggiorno, prefisso fattura, note legali",
    "impostazioni di piattaforma: soglie di allerta, cadenze, escalation",
    "moduli attivi dello spazio",
  ],
  exportExclut:
    "Mai esportati: account ed e-mail, prenotazioni, fatture, messaggi, password Wi-Fi, codici di accesso, chiavi API, tema pubblicato.",
  importTitre: "Importa",
  importAide:
    "Scegli un file esportato da LCD. L’anteprima mostra cosa cambierebbe prima di qualsiasi scrittura; nulla viene applicato senza la tua conferma.",
  importFichier: "File di configurazione (.json)",
  importBouton: "Anteprima dell’importazione",
  importLimite: "Massimo 2 MB.",
  importErreurs: "File rifiutato:",
  importAvertissements: "Avvisi:",
  importSource: (slug, date) => `File esportato da «${slug}» il ${date}.`,
  importResume: (crees, modifies, inchanges) =>
    `${crees} alloggio/i da creare, ${modifies} da modificare, ${inchanges} invariati.`,
  importZones: (n) => `${n} zona/e da creare.`,
  importFiscalChange: "La fiscalità sarebbe sostituita da quella del file.",
  importFiscalInchange: "Fiscalità identica.",
  importModules: (n) => `${n} modulo/i cambierebbero.`,
  importAucunChangement:
    "Niente da applicare: questo spazio ha già questa configurazione.",
  importConfirmer: "Applica la configurazione",
  importOptionFiscal: "Sostituisci anche la fiscalità",
  importOptionModules: "Applica anche i moduli",
  importOptionReglages: "Applica anche le impostazioni di piattaforma",
  importOptionStrict: "Modo rigoroso: rifiuta gli alloggi assenti qui",
  importApplique: (crees, modifies) =>
    `Importazione applicata: ${crees} alloggio/i creato/i, ${modifies} modificato/i.`,
  importRien: "Importazione senza effetto: nulla scritto.",
  importDiffTitre: "Cosa cambierebbe l’importazione",
  colLogement: "Alloggio",
  colAction: "Azione",
  colChamps: "Campi modificati",
  actionCreer: "Crea",
  actionModifier: "Modifica",
  actionInchange: "Invariato",
  retour: "Torna alle impostazioni in blocco",
  erreurInattendue: "Errore imprevisto. Riprova.",
};

const DE: TraductionsConfigurationPortable = {
  titrePage: "Portable Konfiguration — LCD Parc",
  surtitre: "Gastgeberbereich · Konfiguration",
  titre: "Konfiguration exportieren und importieren",
  description:
    "Nehmen Sie die Einstellungen Ihres Bereichs in einer Datei mit und spielen Sie sie auf einer anderen Installation ein. Nur Einstellungen reisen: keine Kundendaten, keine Buchung, kein Geheimnis.",
  exportTitre: "Exportieren",
  exportAide:
    "Lädt eine versionierte JSON-Datei mit der Konfiguration dieses Bereichs herunter. Sie kann hier oder auf einer anderen Maschine importiert werden.",
  exportBouton: "Konfiguration herunterladen",
  exportContient: [
    "Unterkünfte: Code, Name, Puffer, Cutoff, Preisstrategie, Guide-Sprache, Zone",
    "operative Zonen: Name, Farbe, Beschreibung",
    "Steuern: MwSt., Kurtaxe, Rechnungspräfix, rechtliche Hinweise",
    "Plattform-Einstellungen: Alarmschwellen, Zeitpläne, Eskalation",
    "aktive Module des Bereichs",
  ],
  exportExclut:
    "Nie exportiert: Konten und E-Mails, Buchungen, Rechnungen, Nachrichten, WLAN-Passwort, Zugangscodes, API-Schlüssel, veröffentlichtes Theme.",
  importTitre: "Importieren",
  importAide:
    "Wählen Sie eine aus LCD exportierte Datei. Die Vorschau zeigt, was sich ändern würde, bevor etwas geschrieben wird; nichts wird ohne Ihre Bestätigung angewendet.",
  importFichier: "Konfigurationsdatei (.json)",
  importBouton: "Importvorschau",
  importLimite: "Höchstens 2 MB.",
  importErreurs: "Datei abgelehnt:",
  importAvertissements: "Hinweise:",
  importSource: (slug, date) =>
    `Datei exportiert aus „${slug}“ am ${date}.`,
  importResume: (crees, modifies, inchanges) =>
    `${crees} Unterkunft/Unterkünfte anzulegen, ${modifies} zu ändern, ${inchanges} unverändert.`,
  importZones: (n) => `${n} Zone(n) anzulegen.`,
  importFiscalChange: "Die Steuereinstellungen würden durch die der Datei ersetzt.",
  importFiscalInchange: "Steuereinstellungen identisch.",
  importModules: (n) => `${n} Modul(e) würden sich ändern.`,
  importAucunChangement:
    "Nichts anzuwenden: Dieser Bereich hat bereits diese Konfiguration.",
  importConfirmer: "Konfiguration anwenden",
  importOptionFiscal: "Auch Steuereinstellungen ersetzen",
  importOptionModules: "Auch Module anwenden",
  importOptionReglages: "Auch Plattform-Einstellungen anwenden",
  importOptionStrict: "Strenger Modus: hier fehlende Unterkünfte ablehnen",
  importApplique: (crees, modifies) =>
    `Import angewendet: ${crees} Unterkunft/Unterkünfte angelegt, ${modifies} geändert.`,
  importRien: "Import ohne Wirkung: nichts geschrieben.",
  importDiffTitre: "Was der Import ändern würde",
  colLogement: "Unterkunft",
  colAction: "Aktion",
  colChamps: "Geänderte Felder",
  actionCreer: "Anlegen",
  actionModifier: "Ändern",
  actionInchange: "Unverändert",
  retour: "Zurück zu den Sammel-Einstellungen",
  erreurInattendue: "Unerwarteter Fehler. Erneut versuchen.",
};

const DICTIONNAIRES: Record<Langue, TraductionsConfigurationPortable> = {
  fr: FR,
  en: EN,
  es: ES,
  it: IT,
  de: DE,
};

export function traductionsConfigurationPortable(
  langue: string,
): TraductionsConfigurationPortable {
  return masquerFonctions(DICTIONNAIRES[resoudreLangue(langue)]);
}
