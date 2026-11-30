import { resoudreLangue } from "./i18n-staff";
import type { Langue } from "./i18n";

export interface TraductionsVerificationsIdentite {
  titrePage: string;
  titre: string;
  description: string;
  retour: string;
  kpiTotal: string;
  kpiVerifiees: string;
  kpiRefusees: string;
  kpiEnAttente: string;
  filtreStatut: string;
  tous: string;
  nonVerifiee: string;
  verifiee: string;
  refusee: string;
  filtrer: string;
  reinitialiser: string;
  colVoyageur: string;
  colSejour: string;
  colLogement: string;
  colStatut: string;
  colControle: string;
  colActions: string;
  verifier: string;
  refuser: string;
  motif: string;
  motifPlaceholder: string;
  confirmerRefus: string;
  annuler: string;
  aucun: string;
  okVerifiee: string;
  okRefusee: string;
  erreur: string;
  noteAucuneCopie: string;
  nonVerifieeAide: string;
}

const FR: TraductionsVerificationsIdentite = {
  titrePage: "Vérifications d’identité",
  titre: "Contrôle des pièces d’identité",
  description:
    "Contrôlez la pièce d’identité de chaque voyageur à l’arrivée, puis marquez sa fiche de police. Aucune copie n’est conservée.",
  retour: "Retour au tableau de bord",
  kpiTotal: "Fiches à contrôler",
  kpiVerifiees: "Identités vérifiées",
  kpiRefusees: "Refusées",
  kpiEnAttente: "En attente",
  filtreStatut: "Statut",
  tous: "Toutes",
  nonVerifiee: "Non vérifiée",
  verifiee: "Vérifiée",
  refusee: "Refusée",
  filtrer: "Filtrer",
  reinitialiser: "Réinitialiser",
  colVoyageur: "Voyageur",
  colSejour: "Séjour",
  colLogement: "Logement",
  colStatut: "Statut",
  colControle: "Contrôle",
  colActions: "Actions",
  verifier: "Marquer vérifiée",
  refuser: "Refuser",
  motif: "Motif du refus",
  motifPlaceholder: "Ex. : pièce expirée, nom différent de la réservation…",
  confirmerRefus: "Confirmer le refus",
  annuler: "Annuler",
  aucun: "Aucune fiche de police sur cette période.",
  okVerifiee: "Identité marquée comme vérifiée.",
  okRefusee: "Identité refusée et motif enregistré.",
  erreur:
    "La décision n’a pas pu être enregistrée. Vérifiez que la fiche est complète et que le motif fait au moins 3 caractères.",
  noteAucuneCopie:
    "Minimisation RGPD : seuls le statut, l’auteur et l’horodatage du contrôle sont conservés avec la fiche, purgée après 6 mois. Aucune copie de pièce d’identité n’est stockée.",
  nonVerifieeAide:
    "La fiche doit être complète (nom, prénoms, naissance, nationalité, domicile, téléphone) avant validation.",
};

const EN: TraductionsVerificationsIdentite = {
  titrePage: "ID checks",
  titre: "Identity document checks",
  description:
    "Check each guest’s identity document on arrival, then mark their police form. No copy is kept.",
  retour: "Back to dashboard",
  kpiTotal: "Forms to check",
  kpiVerifiees: "Verified identities",
  kpiRefusees: "Refused",
  kpiEnAttente: "Pending",
  filtreStatut: "Status",
  tous: "All",
  nonVerifiee: "Not verified",
  verifiee: "Verified",
  refusee: "Refused",
  filtrer: "Filter",
  reinitialiser: "Reset",
  colVoyageur: "Guest",
  colSejour: "Stay",
  colLogement: "Property",
  colStatut: "Status",
  colControle: "Check",
  colActions: "Actions",
  verifier: "Mark verified",
  refuser: "Refuse",
  motif: "Refusal reason",
  motifPlaceholder: "E.g. expired document, name differs from the booking…",
  confirmerRefus: "Confirm refusal",
  annuler: "Cancel",
  aucun: "No police form in this period.",
  okVerifiee: "Identity marked as verified.",
  okRefusee: "Identity refused and reason recorded.",
  erreur:
    "The decision could not be saved. Check that the form is complete and the reason is at least 3 characters.",
  noteAucuneCopie:
    "GDPR minimisation: only the status, author and timestamp of the check are kept with the form, purged after 6 months. No identity document copy is stored.",
  nonVerifieeAide:
    "The form must be complete (surname, given names, birth, nationality, address, phone) before validation.",
};

const ES: TraductionsVerificationsIdentite = {
  titrePage: "Verificaciones de identidad",
  titre: "Control de documentos de identidad",
  description:
    "Compruebe el documento de identidad de cada huésped a su llegada y marque su ficha policial. No se conserva ninguna copia.",
  retour: "Volver al panel",
  kpiTotal: "Fichas por controlar",
  kpiVerifiees: "Identidades verificadas",
  kpiRefusees: "Rechazadas",
  kpiEnAttente: "Pendientes",
  filtreStatut: "Estado",
  tous: "Todas",
  nonVerifiee: "No verificada",
  verifiee: "Verificada",
  refusee: "Rechazada",
  filtrer: "Filtrar",
  reinitialiser: "Restablecer",
  colVoyageur: "Huésped",
  colSejour: "Estancia",
  colLogement: "Alojamiento",
  colStatut: "Estado",
  colControle: "Control",
  colActions: "Acciones",
  verifier: "Marcar verificada",
  refuser: "Rechazar",
  motif: "Motivo del rechazo",
  motifPlaceholder: "Ej.: documento caducado, nombre distinto al de la reserva…",
  confirmerRefus: "Confirmar rechazo",
  annuler: "Cancelar",
  aucun: "Ninguna ficha policial en este periodo.",
  okVerifiee: "Identidad marcada como verificada.",
  okRefusee: "Identidad rechazada y motivo registrado.",
  erreur:
    "No se pudo guardar la decisión. Compruebe que la ficha está completa y que el motivo tiene al menos 3 caracteres.",
  noteAucuneCopie:
    "Minimización RGPD: solo se conservan el estado, el autor y la fecha del control con la ficha, eliminada a los 6 meses. No se almacena ninguna copia del documento.",
  nonVerifieeAide:
    "La ficha debe estar completa (apellidos, nombre, nacimiento, nacionalidad, domicilio, teléfono) antes de validarla.",
};

const IT: TraductionsVerificationsIdentite = {
  titrePage: "Verifiche d’identità",
  titre: "Controllo dei documenti d’identità",
  description:
    "Controlla il documento d’identità di ogni ospite all’arrivo, poi contrassegna la sua scheda di polizia. Nessuna copia viene conservata.",
  retour: "Torna alla dashboard",
  kpiTotal: "Schede da controllare",
  kpiVerifiees: "Identità verificate",
  kpiRefusees: "Rifiutate",
  kpiEnAttente: "In attesa",
  filtreStatut: "Stato",
  tous: "Tutte",
  nonVerifiee: "Non verificata",
  verifiee: "Verificata",
  refusee: "Rifiutata",
  filtrer: "Filtra",
  reinitialiser: "Reimposta",
  colVoyageur: "Ospite",
  colSejour: "Soggiorno",
  colLogement: "Alloggio",
  colStatut: "Stato",
  colControle: "Controllo",
  colActions: "Azioni",
  verifier: "Segna verificata",
  refuser: "Rifiuta",
  motif: "Motivo del rifiuto",
  motifPlaceholder: "Es.: documento scaduto, nome diverso dalla prenotazione…",
  confirmerRefus: "Conferma rifiuto",
  annuler: "Annulla",
  aucun: "Nessuna scheda di polizia in questo periodo.",
  okVerifiee: "Identità contrassegnata come verificata.",
  okRefusee: "Identità rifiutata e motivo registrato.",
  erreur:
    "Impossibile salvare la decisione. Verifica che la scheda sia completa e che il motivo abbia almeno 3 caratteri.",
  noteAucuneCopie:
    "Minimizzazione GDPR: con la scheda vengono conservati solo stato, autore e data del controllo, eliminata dopo 6 mesi. Nessuna copia del documento viene memorizzata.",
  nonVerifieeAide:
    "La scheda deve essere completa (cognome, nome, nascita, nazionalità, domicilio, telefono) prima della convalida.",
};

const DE: TraductionsVerificationsIdentite = {
  titrePage: "Identitätsprüfungen",
  titre: "Prüfung der Ausweisdokumente",
  description:
    "Prüfen Sie bei der Ankunft das Ausweisdokument jedes Gastes und markieren Sie anschließend dessen Meldeschein. Es wird keine Kopie aufbewahrt.",
  retour: "Zurück zum Dashboard",
  kpiTotal: "Zu prüfende Scheine",
  kpiVerifiees: "Verifizierte Identitäten",
  kpiRefusees: "Abgelehnt",
  kpiEnAttente: "Ausstehend",
  filtreStatut: "Status",
  tous: "Alle",
  nonVerifiee: "Nicht verifiziert",
  verifiee: "Verifiziert",
  refusee: "Abgelehnt",
  filtrer: "Filtern",
  reinitialiser: "Zurücksetzen",
  colVoyageur: "Gast",
  colSejour: "Aufenthalt",
  colLogement: "Unterkunft",
  colStatut: "Status",
  colControle: "Prüfung",
  colActions: "Aktionen",
  verifier: "Als verifiziert markieren",
  refuser: "Ablehnen",
  motif: "Ablehnungsgrund",
  motifPlaceholder: "Z. B. abgelaufenes Dokument, Name weicht von der Buchung ab…",
  confirmerRefus: "Ablehnung bestätigen",
  annuler: "Abbrechen",
  aucun: "Kein Meldeschein in diesem Zeitraum.",
  okVerifiee: "Identität als verifiziert markiert.",
  okRefusee: "Identität abgelehnt und Grund gespeichert.",
  erreur:
    "Die Entscheidung konnte nicht gespeichert werden. Prüfen Sie, ob der Schein vollständig und der Grund mindestens 3 Zeichen lang ist.",
  noteAucuneCopie:
    "DSGVO-Minimierung: Mit dem Schein werden nur Status, Prüfer und Zeitpunkt der Prüfung aufbewahrt, Löschung nach 6 Monaten. Es wird keine Kopie des Ausweises gespeichert.",
  nonVerifieeAide:
    "Der Schein muss vollständig sein (Name, Vornamen, Geburt, Staatsangehörigkeit, Anschrift, Telefon), bevor er validiert wird.",
};

const DICTIONNAIRES: Record<Langue, TraductionsVerificationsIdentite> = {
  fr: FR,
  en: EN,
  es: ES,
  it: IT,
  de: DE,
};

export function traductionsVerificationsIdentite(
  langue: string,
): TraductionsVerificationsIdentite {
  return DICTIONNAIRES[resoudreLangue(langue)];
}
