import { LANGUES_PUBLIQUES, type LanguePublique } from "@/domain/page-publique";

/**
 * Dictionnaire de la page d'aide publique (`/aide`).
 *
 * Contrat (tâche T042 du plan 004) :
 * - les six langues de `LANGUES_PUBLIQUES` sont présentes, avec **exactement
 *   les mêmes clés et la même forme** (listes de même longueur) et aucune
 *   valeur vide (`tests/ergonomie/i18n-aide.test.ts`) ;
 * - `traductionsAide()` replie sur le français pour toute langue inconnue ;
 * - aucun JavaScript n'est requis : le serveur rend la langue demandée.
 */

/** Une ligne du tableau des rôles. */
export interface LigneRoleAide {
  role: string;
  acces: string;
}

/** Une ligne du tableau des espaces (`chemin` reste technique, non traduit). */
export interface LigneEspaceAide {
  chemin: string;
  roles: string;
  contenu: string;
}

export interface TraductionsAide {
  /** Code BCP-47 : `Intl`, `og:locale`, `hreflang`. */
  locale: string;
  /** Nom de la langue, pour le sélecteur. */
  langue: string;
  /** Balise `title`, `{nom}` remplacé par l'identité du tenant. */
  metaTitre: string;
  metaDescription: string;
  filAriane: string;
  accueil: string;
  aide: string;
  choisirLangue: string;
  surtitre: string;
  titre: string;
  intro: string;
  rolesTitre: string;
  rolesEntetes: string[];
  roles: LigneRoleAide[];
  rolesNote: string;
  espacesTitre: string;
  espacesEntetes: string[];
  espaces: LigneEspaceAide[];
  horsLigneTitre: string;
  horsLigneTexte1: string;
  horsLigneTexte2: string;
  limitesTitre: string;
  limites: string[];
  piedMentions: string;
  piedReserver: string;
  piedAvis: string;
  retourAccueil: string;
}

const FR: TraductionsAide = {
  locale: "fr-FR",
  langue: "Français",
  metaTitre: "Aide — {nom}",
  metaDescription:
    "Rôles, espaces, fonctionnement hors ligne et limites connues de la plateforme LCD.",
  filAriane: "Fil d’Ariane",
  accueil: "Accueil",
  aide: "Aide",
  choisirLangue: "Choisir la langue",
  surtitre: "Centre d’aide",
  titre: "Comment fonctionne la plateforme",
  intro:
    "Un seul système pour l’hôte, le voyageur, le propriétaire et le prestataire. Les pages publiques et l’espace voyageur restent consultables sans JavaScript ; les formulaires sont de vrais formulaires HTML.",
  rolesTitre: "Les 7 rôles",
  rolesEntetes: ["Rôle", "Accès"],
  roles: [
    {
      role: "Super-administrateur",
      acces:
        "Apparence globale, supervision de la plateforme et journal d’audit, en plus des droits d’administration.",
    },
    {
      role: "Administrateur",
      acces:
        "Paramétrage de l’établissement, utilisateurs, sécurité, intégrations, facturation et pilotage complet.",
    },
    {
      role: "Hôte",
      acces:
        "Logements, planning, prix, ménage, messages, avis, états des lieux et opérations du quotidien.",
    },
    {
      role: "Comptable",
      acces:
        "Factures, paiements, exports comptables et paramètres fiscaux, sans accès aux autres modules.",
    },
    {
      role: "Prestataire",
      acces:
        "Missions assignées, pointage, photos avant/après et clôture des interventions.",
    },
    {
      role: "Propriétaire",
      acces:
        "Relevé de ses logements, charges, commissions et documents, en lecture seule, plus, selon la visibilité réglée pour chaque logement par le mandat : aucune intervention partagée si les preuves sont masquées ; un résumé des interventions (date, type, état de la preuve) si le niveau est résumé ; le détail complet (pointages réels, durée/écarts et motif de refus le cas échéant) ainsi que les photos de preuve si le niveau est détail et photos.",
    },
    {
      role: "Commercial",
      acces:
        "Prospects, pipeline, simulateur de rentabilité et offres, sans accès à l’exploitation.",
    },
  ],
  rolesNote:
    "Un utilisateur peut cumuler plusieurs rôles. Les droits sont revérifiés à chaque action côté serveur, pas seulement à l’affichage.",
  espacesTitre: "Les espaces",
  espacesEntetes: ["Adresse", "Rôles", "Contenu"],
  espaces: [
    {
      chemin: "/hote",
      roles: "Administrateur, hôte, comptable",
      contenu:
        "Tableau de bord : indicateurs, arrivées et départs, tâches du jour, raccourcis.",
    },
    {
      chemin: "/hote/logements",
      roles: "Administrateur, hôte",
      contenu:
        "Fiches logements, équipements, accès, propriétaires et conformité des annonces.",
    },
    {
      chemin: "/hote/planning",
      roles: "Administrateur, hôte",
      contenu:
        "Calendrier des séjours, blocages, imports ICS et résolution des conflits.",
    },
    {
      chemin: "/hote/menage",
      roles: "Administrateur, hôte",
      contenu:
        "Ménages à faire, checklists, preuves photo, temps pointé et clôture.",
    },
    {
      chemin: "/presta",
      roles: "Administrateur, hôte, prestataire",
      contenu:
        "Interventions assignées : pointage du début et de la fin, photos avant/après, soumission de la preuve et suivi des refus à corriger.",
    },
    {
      chemin: "/proprio",
      roles: "Administrateur, hôte, propriétaire",
      contenu:
        "Relevé de mandat et relevés archivés, plus les interventions du logement — et leurs photos — quand la visibilité réglée par le mandat les ouvre. Lecture seule.",
    },
    {
      chemin: "/reserver",
      roles: "Public",
      contenu: "Demande de réservation directe, devis et disponibilités.",
    },
    {
      chemin: "/voyageur",
      roles: "Voyageur (lien signé)",
      contenu:
        "Guide du séjour, accès, messages, incidents et questionnaire de départ, sans compte.",
    },
    {
      chemin: "/supervision/apparence",
      roles: "Super-administrateur",
      contenu:
        "Thème global unique, identité, aperçu signé, publication et retour arrière.",
    },
  ],
  horsLigneTitre: "Hors ligne et vieux téléphones",
  horsLigneTexte1:
    "L’espace voyageur et les pages publiques sont rendus côté serveur : ils s’affichent sans JavaScript et sans installation. Une fois la page ouverte, le contenu déjà chargé reste consultable si le réseau tombe ; les écritures rejouables sont mises en file avec une référence stable pour éviter les doublons au retour du réseau.",
  horsLigneTexte2:
    "Les documents sensibles (contrats, factures, liens voyageur) reposent sur des liens signés à durée limitée : ne les transférez pas à des tiers.",
  limitesTitre: "Ce qui est réel — et les limites",
  limites: [
    "Les réservations, contrats, factures, paiements, ménages et incidents sont enregistrés en base et tracés dans le journal d’audit.",
    "Aucune écriture n’est envoyée automatiquement aux plateformes de réservation : les calendriers ICS sont importés en lecture seule et les conflits sont signalés.",
    "Aucun encaissement de carte bancaire n’est réalisé par la plateforme : les cautions et paiements sont suivis, pas débités.",
    "L’envoi d’e-mails dépend de la configuration de l’établissement ; il peut être désactivé.",
    "L’instance est mono-établissement et n’utilise pas encore de canal de synchronisation bidirectionnel avec les OTA.",
  ],
  piedMentions: "Mentions légales & CGV",
  piedReserver: "Réserver un séjour",
  piedAvis: "Donner mon avis sur le site",
  retourAccueil: "Retour à l’accueil",
};

const EN: TraductionsAide = {
  locale: "en-GB",
  langue: "English",
  metaTitre: "Help — {nom}",
  metaDescription:
    "Roles, areas, offline behaviour and known limits of the LCD platform.",
  filAriane: "Breadcrumb",
  accueil: "Home",
  aide: "Help",
  choisirLangue: "Choose language",
  surtitre: "Help centre",
  titre: "How the platform works",
  intro:
    "One system for the host, the guest, the owner and the service provider. Public pages and the guest area remain readable without JavaScript; forms are real HTML forms.",
  rolesTitre: "The 7 roles",
  rolesEntetes: ["Role", "Access"],
  roles: [
    {
      role: "Super administrator",
      acces:
        "Global appearance, platform oversight and audit log, in addition to administrator rights.",
    },
    {
      role: "Administrator",
      acces:
        "Property settings, users, security, integrations, billing and full management.",
    },
    {
      role: "Host",
      acces:
        "Properties, calendar, prices, cleaning, messages, reviews, condition reports and day-to-day operations.",
    },
    {
      role: "Accountant",
      acces:
        "Invoices, payments, accounting exports and tax settings, without access to other modules.",
    },
    {
      role: "Service provider",
      acces:
        "Assigned jobs, time tracking, before/after photos and closing of interventions.",
    },
    {
      role: "Owner",
      acces:
        "Statement for their properties, costs, commissions and documents, read-only, plus, depending on the visibility set for each property by the mandate: no shared interventions if evidence is hidden; a summary of interventions (date, type, evidence status) if the level is summary; full details (actual times, duration/deviations and refusal reason where applicable) and evidence photos if the level is detail and photos.",
    },
    {
      role: "Sales",
      acces:
        "Prospects, pipeline, profitability simulator and offers, without access to operations.",
    },
  ],
  rolesNote:
    "A user may hold several roles. Rights are rechecked on every server-side action, not only in the interface.",
  espacesTitre: "The areas",
  espacesEntetes: ["Address", "Roles", "Content"],
  espaces: [
    {
      chemin: "/hote",
      roles: "Administrator, host, accountant",
      contenu:
        "Dashboard: key figures, arrivals and departures, today's tasks, shortcuts.",
    },
    {
      chemin: "/hote/logements",
      roles: "Administrator, host",
      contenu:
        "Property profiles, amenities, access, owners and listing compliance.",
    },
    {
      chemin: "/hote/planning",
      roles: "Administrator, host",
      contenu:
        "Stay calendar, blocks, ICS imports and conflict resolution.",
    },
    {
      chemin: "/hote/menage",
      roles: "Administrator, host",
      contenu:
        "Cleaning to do, checklists, photo evidence, tracked time and closing.",
    },
    {
      chemin: "/presta",
      roles: "Administrator, host, service provider",
      contenu:
        "Assigned jobs: clocking start and end, before/after photos, evidence submission and follow-up of refusals to fix.",
    },
    {
      chemin: "/proprio",
      roles: "Administrator, host, owner",
      contenu:
        "Mandate statement and archived statements, plus the property's interventions — and their photos — when the visibility set by the mandate opens them. Read-only.",
    },
    {
      chemin: "/reserver",
      roles: "Public",
      contenu: "Direct booking request, quotes and availability.",
    },
    {
      chemin: "/voyageur",
      roles: "Guest (signed link)",
      contenu:
        "Stay guide, access, messages, incidents and departure questionnaire, without an account.",
    },
    {
      chemin: "/supervision/apparence",
      roles: "Super administrator",
      contenu:
        "Single global theme, identity, signed preview, publishing and rollback.",
    },
  ],
  horsLigneTitre: "Offline and old phones",
  horsLigneTexte1:
    "The guest area and public pages are rendered on the server: they display without JavaScript and without installation. Once the page is open, the content already loaded stays readable if the network drops; replayable writes are queued with a stable reference to avoid duplicates when the network returns.",
  horsLigneTexte2:
    "Sensitive documents (contracts, invoices, guest links) rely on signed links with a limited lifetime: do not forward them to third parties.",
  limitesTitre: "What is real — and the limits",
  limites: [
    "Bookings, contracts, invoices, payments, cleaning and incidents are stored in the database and traced in the audit log.",
    "Nothing is written automatically to booking platforms: ICS calendars are imported read-only and conflicts are flagged.",
    "The platform does not collect card payments: deposits and payments are tracked, not charged.",
    "Email sending depends on the property's configuration; it can be disabled.",
    "The instance is single-property and does not yet use a two-way synchronisation channel with OTAs.",
  ],
  piedMentions: "Legal notice & terms",
  piedReserver: "Book a stay",
  piedAvis: "Give feedback on the site",
  retourAccueil: "Back to home",
};

const ES: TraductionsAide = {
  locale: "es-ES",
  langue: "Español",
  metaTitre: "Ayuda — {nom}",
  metaDescription:
    "Roles, espacios, funcionamiento sin conexión y límites conocidos de la plataforma LCD.",
  filAriane: "Ruta de navegación",
  accueil: "Inicio",
  aide: "Ayuda",
  choisirLangue: "Elegir idioma",
  surtitre: "Centro de ayuda",
  titre: "Cómo funciona la plataforma",
  intro:
    "Un solo sistema para el anfitrión, el huésped, el propietario y el proveedor. Las páginas públicas y el área del huésped siguen siendo consultables sin JavaScript; los formularios son formularios HTML reales.",
  rolesTitre: "Los 7 roles",
  rolesEntetes: ["Rol", "Acceso"],
  roles: [
    {
      role: "Superadministrador",
      acces:
        "Apariencia global, supervisión de la plataforma y registro de auditoría, además de los derechos de administración.",
    },
    {
      role: "Administrador",
      acces:
        "Configuración del establecimiento, usuarios, seguridad, integraciones, facturación y gestión completa.",
    },
    {
      role: "Anfitrión",
      acces:
        "Alojamientos, calendario, precios, limpieza, mensajes, opiniones, actas de estado y operaciones diarias.",
    },
    {
      role: "Contable",
      acces:
        "Facturas, pagos, exportaciones contables y parámetros fiscales, sin acceso a los demás módulos.",
    },
    {
      role: "Proveedor",
      acces:
        "Misiones asignadas, fichaje, fotos antes/después y cierre de las intervenciones.",
    },
    {
      role: "Propietario",
      acces:
        "Estado de sus alojamientos, gastos, comisiones y documentos, en solo lectura, y además, según la visibilidad fijada para cada alojamiento por el mandato: ninguna intervención compartida si las pruebas están ocultas; un resumen de las intervenciones (fecha, tipo, estado de la prueba) si el nivel es resumen; el detalle completo (fichajes reales, duración/desviaciones y motivo de rechazo en su caso) y las fotos de prueba si el nivel es detalle y fotos.",
    },
    {
      role: "Comercial",
      acces:
        "Prospectos, pipeline, simulador de rentabilidad y ofertas, sin acceso a la explotación.",
    },
  ],
  rolesNote:
    "Un usuario puede tener varios roles. Los derechos se verifican de nuevo en cada acción del servidor, no solo en la interfaz.",
  espacesTitre: "Los espacios",
  espacesEntetes: ["Dirección", "Roles", "Contenido"],
  espaces: [
    {
      chemin: "/hote",
      roles: "Administrador, anfitrión, contable",
      contenu:
        "Panel: indicadores, llegadas y salidas, tareas del día, accesos directos.",
    },
    {
      chemin: "/hote/logements",
      roles: "Administrador, anfitrión",
      contenu:
        "Fichas de alojamiento, equipamiento, accesos, propietarios y conformidad de los anuncios.",
    },
    {
      chemin: "/hote/planning",
      roles: "Administrador, anfitrión",
      contenu:
        "Calendario de estancias, bloqueos, importaciones ICS y resolución de conflictos.",
    },
    {
      chemin: "/hote/menage",
      roles: "Administrador, anfitrión",
      contenu:
        "Limpiezas pendientes, listas de control, pruebas fotográficas, tiempo fichado y cierre.",
    },
    {
      chemin: "/presta",
      roles: "Administrador, anfitrión, proveedor",
      contenu:
        "Intervenciones asignadas: fichaje de inicio y fin, fotos antes/después, envío de la prueba y seguimiento de los rechazos que hay que corregir.",
    },
    {
      chemin: "/proprio",
      roles: "Administrador, anfitrión, propietario",
      contenu:
        "Estado del mandato y estados archivados, además de las intervenciones del alojamiento — y sus fotos — cuando la visibilidad fijada por el mandato las abre. Solo lectura.",
    },
    {
      chemin: "/reserver",
      roles: "Público",
      contenu: "Solicitud de reserva directa, presupuesto y disponibilidad.",
    },
    {
      chemin: "/voyageur",
      roles: "Huésped (enlace firmado)",
      contenu:
        "Guía de la estancia, accesos, mensajes, incidencias y cuestionario de salida, sin cuenta.",
    },
    {
      chemin: "/supervision/apparence",
      roles: "Superadministrador",
      contenu:
        "Tema global único, identidad, vista previa firmada, publicación y reversión.",
    },
  ],
  horsLigneTitre: "Sin conexión y teléfonos antiguos",
  horsLigneTexte1:
    "El área del huésped y las páginas públicas se generan en el servidor: se muestran sin JavaScript y sin instalación. Una vez abierta la página, el contenido ya cargado sigue consultable si cae la red; las escrituras reejecutables se ponen en cola con una referencia estable para evitar duplicados al volver la red.",
  horsLigneTexte2:
    "Los documentos sensibles (contratos, facturas, enlaces del huésped) se basan en enlaces firmados de duración limitada: no los comparta con terceros.",
  limitesTitre: "Lo que es real — y los límites",
  limites: [
    "Las reservas, contratos, facturas, pagos, limpiezas e incidencias se guardan en la base de datos y se trazan en el registro de auditoría.",
    "No se envía nada automáticamente a las plataformas de reserva: los calendarios ICS se importan en solo lectura y los conflictos se señalan.",
    "La plataforma no realiza ningún cobro con tarjeta: las fianzas y los pagos se siguen, no se cargan.",
    "El envío de correos depende de la configuración del establecimiento; puede desactivarse.",
    "La instancia es de un solo establecimiento y aún no utiliza un canal de sincronización bidireccional con las OTA.",
  ],
  piedMentions: "Aviso legal y condiciones",
  piedReserver: "Reservar una estancia",
  piedAvis: "Dar mi opinión sobre el sitio",
  retourAccueil: "Volver al inicio",
};

const IT: TraductionsAide = {
  locale: "it-IT",
  langue: "Italiano",
  metaTitre: "Aiuto — {nom}",
  metaDescription:
    "Ruoli, spazi, funzionamento offline e limiti noti della piattaforma LCD.",
  filAriane: "Percorso di navigazione",
  accueil: "Home",
  aide: "Aiuto",
  choisirLangue: "Scegli la lingua",
  surtitre: "Centro assistenza",
  titre: "Come funziona la piattaforma",
  intro:
    "Un unico sistema per host, viaggiatore, proprietario e fornitore. Le pagine pubbliche e l’area del viaggiatore restano consultabili senza JavaScript; i moduli sono veri moduli HTML.",
  rolesTitre: "I 7 ruoli",
  rolesEntetes: ["Ruolo", "Accesso"],
  roles: [
    {
      role: "Superamministratore",
      acces:
        "Aspetto globale, supervisione della piattaforma e registro di audit, oltre ai diritti di amministrazione.",
    },
    {
      role: "Amministratore",
      acces:
        "Configurazione della struttura, utenti, sicurezza, integrazioni, fatturazione e gestione completa.",
    },
    {
      role: "Host",
      acces:
        "Alloggi, calendario, prezzi, pulizie, messaggi, recensioni, verbali di stato e operazioni quotidiane.",
    },
    {
      role: "Contabile",
      acces:
        "Fatture, pagamenti, esportazioni contabili e parametri fiscali, senza accesso agli altri moduli.",
    },
    {
      role: "Fornitore",
      acces:
        "Incarichi assegnati, timbratura, foto prima/dopo e chiusura degli interventi.",
    },
    {
      role: "Proprietario",
      acces:
        "Estratto dei suoi alloggi, costi, provvigioni e documenti, in sola lettura, inoltre, secondo la visibilità impostata per ogni alloggio dal mandato: nessun intervento condiviso se le prove sono nascoste; un riepilogo degli interventi (data, tipo, stato della prova) se il livello è riepilogo; il dettaglio completo (timbrature reali, durata/scostamenti e motivo del rifiuto se del caso) e le foto di prova se il livello è dettaglio e foto.",
    },
    {
      role: "Commerciale",
      acces:
        "Potenziali clienti, pipeline, simulatore di redditività e offerte, senza accesso alla gestione operativa.",
    },
  ],
  rolesNote:
    "Un utente può cumulare più ruoli. I diritti vengono ricontrollati a ogni azione lato server, non solo nell’interfaccia.",
  espacesTitre: "Gli spazi",
  espacesEntetes: ["Indirizzo", "Ruoli", "Contenuto"],
  espaces: [
    {
      chemin: "/hote",
      roles: "Amministratore, host, contabile",
      contenu:
        "Pannello: indicatori, arrivi e partenze, attività del giorno, scorciatoie.",
    },
    {
      chemin: "/hote/logements",
      roles: "Amministratore, host",
      contenu:
        "Schede alloggio, dotazioni, accessi, proprietari e conformità degli annunci.",
    },
    {
      chemin: "/hote/planning",
      roles: "Amministratore, host",
      contenu:
        "Calendario dei soggiorni, blocchi, importazioni ICS e risoluzione dei conflitti.",
    },
    {
      chemin: "/hote/menage",
      roles: "Amministratore, host",
      contenu:
        "Pulizie da fare, checklist, prove fotografiche, tempo timbrato e chiusura.",
    },
    {
      chemin: "/presta",
      roles: "Amministratore, host, fornitore",
      contenu:
        "Interventi assegnati: timbratura di inizio e fine, foto prima/dopo, invio della prova e follow-up dei rifiuti da correggere.",
    },
    {
      chemin: "/proprio",
      roles: "Amministratore, host, proprietario",
      contenu:
        "Estratto del mandato ed estratti archiviati, più gli interventi dell’alloggio — e le loro foto — quando la visibilità impostata dal mandato li apre. Sola lettura.",
    },
    {
      chemin: "/reserver",
      roles: "Pubblico",
      contenu: "Richiesta di prenotazione diretta, preventivo e disponibilità.",
    },
    {
      chemin: "/voyageur",
      roles: "Viaggiatore (link firmato)",
      contenu:
        "Guida del soggiorno, accessi, messaggi, incidenti e questionario di partenza, senza account.",
    },
    {
      chemin: "/supervision/apparence",
      roles: "Superamministratore",
      contenu:
        "Tema globale unico, identità, anteprima firmata, pubblicazione e ripristino.",
    },
  ],
  horsLigneTitre: "Offline e telefoni vecchi",
  horsLigneTexte1:
    "L’area del viaggiatore e le pagine pubbliche sono renderizzate sul server: si mostrano senza JavaScript e senza installazione. Una volta aperta la pagina, il contenuto già caricato resta consultabile se la rete cade; le scritture riproducibili vengono messe in coda con un riferimento stabile per evitare duplicati al ritorno della rete.",
  horsLigneTexte2:
    "I documenti sensibili (contratti, fatture, link del viaggiatore) si basano su link firmati a durata limitata: non trasmetterli a terzi.",
  limitesTitre: "Ciò che è reale — e i limiti",
  limites: [
    "Prenotazioni, contratti, fatture, pagamenti, pulizie e incidenti sono salvati nel database e tracciati nel registro di audit.",
    "Nessuna scrittura viene inviata automaticamente alle piattaforme di prenotazione: i calendari ICS sono importati in sola lettura e i conflitti vengono segnalati.",
    "La piattaforma non effettua alcun incasso con carta: cauzioni e pagamenti sono monitorati, non addebitati.",
    "L’invio di e-mail dipende dalla configurazione della struttura; può essere disattivato.",
    "L’istanza è mono-struttura e non utilizza ancora un canale di sincronizzazione bidirezionale con le OTA.",
  ],
  piedMentions: "Note legali e condizioni",
  piedReserver: "Prenota un soggiorno",
  piedAvis: "Dai la tua opinione sul sito",
  retourAccueil: "Torna alla home",
};

const DE: TraductionsAide = {
  locale: "de-DE",
  langue: "Deutsch",
  metaTitre: "Hilfe — {nom}",
  metaDescription:
    "Rollen, Bereiche, Offline-Betrieb und bekannte Grenzen der LCD-Plattform.",
  filAriane: "Brotkrümelnavigation",
  accueil: "Startseite",
  aide: "Hilfe",
  choisirLangue: "Sprache wählen",
  surtitre: "Hilfecenter",
  titre: "So funktioniert die Plattform",
  intro:
    "Ein System für Gastgeber, Gast, Eigentümer und Dienstleister. Öffentliche Seiten und der Gästebereich bleiben ohne JavaScript lesbar; Formulare sind echte HTML-Formulare.",
  rolesTitre: "Die 7 Rollen",
  rolesEntetes: ["Rolle", "Zugriff"],
  roles: [
    {
      role: "Superadministrator",
      acces:
        "Globale Erscheinung, Plattformaufsicht und Audit-Log, zusätzlich zu den Administratorrechten.",
    },
    {
      role: "Administrator",
      acces:
        "Einstellungen der Unterkunft, Benutzer, Sicherheit, Integrationen, Abrechnung und vollständige Steuerung.",
    },
    {
      role: "Gastgeber",
      acces:
        "Unterkünfte, Kalender, Preise, Reinigung, Nachrichten, Bewertungen, Zustandsprotokolle und Tagesgeschäft.",
    },
    {
      role: "Buchhalter",
      acces:
        "Rechnungen, Zahlungen, Buchhaltungsexporte und Steuereinstellungen, ohne Zugriff auf andere Module.",
    },
    {
      role: "Dienstleister",
      acces:
        "Zugewiesene Aufträge, Zeiterfassung, Vorher-/Nachher-Fotos und Abschluss der Einsätze.",
    },
    {
      role: "Eigentümer",
      acces:
        "Abrechnung seiner Unterkünfte, Kosten, Provisionen und Dokumente, nur lesend, außerdem je nach im Mandat für jede Unterkunft eingestellter Sichtbarkeit: keine geteilten Einsätze, wenn Nachweise ausgeblendet sind; eine Zusammenfassung der Einsätze (Datum, Art, Status des Nachweises), wenn die Stufe Zusammenfassung ist; vollständige Details (tatsächliche Zeiten, Dauer/Abweichungen und ggf. Ablehnungsgrund) sowie Fotobeweise, wenn die Stufe Detail und Fotos ist.",
    },
    {
      role: "Vertrieb",
      acces:
        "Interessenten, Pipeline, Rentabilitätssimulator und Angebote, ohne Zugriff auf den Betrieb.",
    },
  ],
  rolesNote:
    "Ein Benutzer kann mehrere Rollen haben. Die Rechte werden bei jeder serverseitigen Aktion erneut geprüft, nicht nur in der Oberfläche.",
  espacesTitre: "Die Bereiche",
  espacesEntetes: ["Adresse", "Rollen", "Inhalt"],
  espaces: [
    {
      chemin: "/hote",
      roles: "Administrator, Gastgeber, Buchhalter",
      contenu:
        "Übersicht: Kennzahlen, An- und Abreisen, Tagesaufgaben, Verknüpfungen.",
    },
    {
      chemin: "/hote/logements",
      roles: "Administrator, Gastgeber",
      contenu:
        "Unterkunftsprofile, Ausstattung, Zugänge, Eigentümer und Konformität der Anzeigen.",
    },
    {
      chemin: "/hote/planning",
      roles: "Administrator, Gastgeber",
      contenu:
        "Aufenthaltskalender, Sperrzeiten, ICS-Importe und Konfliktlösung.",
    },
    {
      chemin: "/hote/menage",
      roles: "Administrator, Gastgeber",
      contenu:
        "Offene Reinigungen, Checklisten, Fotobelege, erfasste Zeit und Abschluss.",
    },
    {
      chemin: "/presta",
      roles: "Administrator, Gastgeber, Dienstleister",
      contenu:
        "Zugewiesene Einsätze: Stempeln von Beginn und Ende, Vorher-/Nachher-Fotos, Einreichen des Nachweises und Nachverfolgung abgelehnter Einsätze.",
    },
    {
      chemin: "/proprio",
      roles: "Administrator, Gastgeber, Eigentümer",
      contenu:
        "Mandatsabrechnung und archivierte Abrechnungen, dazu die Einsätze der Unterkunft — und deren Fotos — wenn die im Mandat eingestellte Sichtbarkeit sie öffnet. Nur lesend.",
    },
    {
      chemin: "/reserver",
      roles: "Öffentlich",
      contenu: "Direkte Buchungsanfrage, Angebote und Verfügbarkeiten.",
    },
    {
      chemin: "/voyageur",
      roles: "Gast (signierter Link)",
      contenu:
        "Aufenthaltsguide, Zugänge, Nachrichten, Vorfälle und Abreisefragebogen, ohne Konto.",
    },
    {
      chemin: "/supervision/apparence",
      roles: "Superadministrator",
      contenu:
        "Einziges globales Thema, Identität, signierte Vorschau, Veröffentlichung und Rücknahme.",
    },
  ],
  horsLigneTitre: "Offline und alte Telefone",
  horsLigneTexte1:
    "Der Gästebereich und die öffentlichen Seiten werden auf dem Server gerendert: Sie erscheinen ohne JavaScript und ohne Installation. Ist die Seite einmal geöffnet, bleibt der geladene Inhalt bei Netzausfall lesbar; wiederholbare Schreibvorgänge werden mit einer stabilen Referenz in die Warteschlange gestellt, damit bei Rückkehr des Netzes nichts doppelt entsteht.",
  horsLigneTexte2:
    "Sensible Dokumente (Verträge, Rechnungen, Gästelinks) beruhen auf signierten Links mit begrenzter Laufzeit: Geben Sie sie nicht an Dritte weiter.",
  limitesTitre: "Was real ist — und die Grenzen",
  limites: [
    "Buchungen, Verträge, Rechnungen, Zahlungen, Reinigungen und Vorfälle werden in der Datenbank gespeichert und im Audit-Log nachvollzogen.",
    "Es wird nichts automatisch an Buchungsplattformen geschrieben: ICS-Kalender werden nur lesend importiert und Konflikte werden gemeldet.",
    "Die Plattform zieht keine Kartenzahlungen ein: Kautionen und Zahlungen werden verfolgt, nicht abgebucht.",
    "Der E-Mail-Versand hängt von der Konfiguration der Unterkunft ab; er kann deaktiviert sein.",
    "Die Instanz ist einzelbetrieblich und nutzt noch keinen bidirektionalen Synchronisationskanal zu den OTAs.",
  ],
  piedMentions: "Impressum & AGB",
  piedReserver: "Aufenthalt buchen",
  piedAvis: "Rückmeldung zur Website geben",
  retourAccueil: "Zurück zur Startseite",
};

const NL: TraductionsAide = {
  locale: "nl-NL",
  langue: "Nederlands",
  metaTitre: "Hulp — {nom}",
  metaDescription:
    "Rollen, ruimtes, offline werking en bekende beperkingen van het LCD-platform.",
  filAriane: "Kruimelpad",
  accueil: "Home",
  aide: "Hulp",
  choisirLangue: "Taal kiezen",
  surtitre: "Helpcentrum",
  titre: "Hoe het platform werkt",
  intro:
    "Eén systeem voor de gastheer, de gast, de eigenaar en de dienstverlener. De openbare pagina's en de gastenruimte blijven leesbaar zonder JavaScript; formulieren zijn echte HTML-formulieren.",
  rolesTitre: "De 7 rollen",
  rolesEntetes: ["Rol", "Toegang"],
  roles: [
    {
      role: "Superbeheerder",
      acces:
        "Globale vormgeving, toezicht op het platform en auditlogboek, naast de beheerdersrechten.",
    },
    {
      role: "Beheerder",
      acces:
        "Instellingen van de vestiging, gebruikers, beveiliging, integraties, facturatie en volledige aansturing.",
    },
    {
      role: "Gastheer",
      acces:
        "Woningen, planning, prijzen, schoonmaak, berichten, beoordelingen, staatbeschrijvingen en dagelijkse werkzaamheden.",
    },
    {
      role: "Boekhouder",
      acces:
        "Facturen, betalingen, boekhoudexports en fiscale instellingen, zonder toegang tot de andere modules.",
    },
    {
      role: "Dienstverlener",
      acces:
        "Toegewezen opdrachten, tijdsregistratie, foto's voor/na en afsluiting van de interventies.",
    },
    {
      role: "Eigenaar",
      acces:
        "Overzicht van zijn woningen, kosten, commissies en documenten, alleen-lezen, en daarnaast, afhankelijk van de zichtbaarheid die het mandaat per woning instelt: geen gedeelde interventies als de bewijzen verborgen zijn; een samenvatting van de interventies (datum, type, status van het bewijs) als het niveau samenvatting is; de volledige details (werkelijke tijden, duur/afwijkingen en indien van toepassing de reden van weigering) en de bewijsfoto's als het niveau detail en foto's is.",
    },
    {
      role: "Verkoop",
      acces:
        "Prospecten, pipeline, rentabiliteitssimulator en aanbiedingen, zonder toegang tot de exploitatie.",
    },
  ],
  rolesNote:
    "Een gebruiker kan meerdere rollen hebben. De rechten worden bij elke actie aan de serverzijde opnieuw gecontroleerd, niet alleen in de interface.",
  espacesTitre: "De ruimtes",
  espacesEntetes: ["Adres", "Rollen", "Inhoud"],
  espaces: [
    {
      chemin: "/hote",
      roles: "Beheerder, gastheer, boekhouder",
      contenu:
        "Dashboard: kerncijfers, aankomsten en vertrekken, taken van de dag, snelkoppelingen.",
    },
    {
      chemin: "/hote/logements",
      roles: "Beheerder, gastheer",
      contenu:
        "Woningfiches, voorzieningen, toegang, eigenaars en conformiteit van de advertenties.",
    },
    {
      chemin: "/hote/planning",
      roles: "Beheerder, gastheer",
      contenu:
        "Kalender van de verblijven, blokkades, ICS-imports en conflicthantering.",
    },
    {
      chemin: "/hote/menage",
      roles: "Beheerder, gastheer",
      contenu:
        "Openstaande schoonmaak, checklists, fotobewijzen, geregistreerde tijd en afsluiting.",
    },
    {
      chemin: "/presta",
      roles: "Beheerder, gastheer, dienstverlener",
      contenu:
        "Toegewezen interventies: in- en uitklokken, foto's voor/na, indienen van het bewijs en opvolging van te corrigeren weigeringen.",
    },
    {
      chemin: "/proprio",
      roles: "Beheerder, gastheer, eigenaar",
      contenu:
        "Mandaatoverzicht en gearchiveerde overzichten, plus de interventies van de woning — en hun foto's — wanneer de door het mandaat ingestelde zichtbaarheid ze opent. Alleen-lezen.",
    },
    {
      chemin: "/reserver",
      roles: "Openbaar",
      contenu: "Rechtstreeks boekingsverzoek, offerte en beschikbaarheid.",
    },
    {
      chemin: "/voyageur",
      roles: "Gast (ondertekende link)",
      contenu:
        "Gids van het verblijf, toegang, berichten, incidenten en vertrekvragenlijst, zonder account.",
    },
    {
      chemin: "/supervision/apparence",
      roles: "Superbeheerder",
      contenu:
        "Eén globaal thema, identiteit, ondertekende preview, publicatie en terugdraaien.",
    },
  ],
  horsLigneTitre: "Offline en oude telefoons",
  horsLigneTexte1:
    "De gastenruimte en de openbare pagina's worden op de server gerenderd: ze verschijnen zonder JavaScript en zonder installatie. Zodra de pagina open is, blijft de geladen inhoud leesbaar als het netwerk wegvalt; herhaalbare schrijfacties worden in de wachtrij gezet met een stabiele referentie om duplicaten bij terugkeer van het netwerk te voorkomen.",
  horsLigneTexte2:
    "Gevoelige documenten (contracten, facturen, gastlinks) berusten op ondertekende links met beperkte geldigheid: geef ze niet door aan derden.",
  limitesTitre: "Wat echt is — en de beperkingen",
  limites: [
    "Boekingen, contracten, facturen, betalingen, schoonmaak en incidenten worden in de database opgeslagen en in het auditlogboek gevolgd.",
    "Er wordt niets automatisch naar boekingsplatformen geschreven: ICS-kalenders worden alleen-lezen geïmporteerd en conflicten worden gemeld.",
    "Het platform int geen betalingen met kaart: waarborgen en betalingen worden gevolgd, niet afgeschreven.",
    "Het versturen van e-mails hangt af van de configuratie van de vestiging; het kan uitgeschakeld zijn.",
    "De instantie is voor één vestiging en gebruikt nog geen tweerichtingskanaal voor synchronisatie met de OTA's.",
  ],
  piedMentions: "Juridische informatie & voorwaarden",
  piedReserver: "Een verblijf boeken",
  piedAvis: "Mijn mening over de site geven",
  retourAccueil: "Terug naar home",
};

/** Les six langues publiées, dans l'ordre de `LANGUES_PUBLIQUES`. */
export const AIDE: Record<LanguePublique, TraductionsAide> = {
  fr: FR,
  en: EN,
  it: IT,
  es: ES,
  de: DE,
  nl: NL,
};

const CONNUES = new Set<string>(LANGUES_PUBLIQUES);

/**
 * Traductions de l'aide pour une langue quelconque.
 * Toute valeur absente ou inconnue replie sur le français.
 */
export function traductionsAide(langue: unknown): TraductionsAide {
  return typeof langue === "string" && CONNUES.has(langue)
    ? AIDE[langue as LanguePublique]
    : AIDE.fr;
}
