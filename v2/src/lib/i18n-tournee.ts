import type { Langue } from "./i18n";
import { resoudreLangue } from "./i18n-staff";

export interface TraductionsTournee {
  titrePage: string;
  titre: (date: string) => string;
  aide: string;
  aucune: string;
  filtre: string;
  tous: string;
  afficher: string;
  retour: string;
  arrivee: string;
  depart: string;
  trajet: (minutes: number) => string;
  retard: string;
  fin: (heure: string) => string;
  totalTrajet: (minutes: number) => string;
  ordre: (n: number) => string;
}

const FR: TraductionsTournee = {
  titrePage: "Tournée — LCD Parc",
  titre: (date) => `Tournée du ${date}`,
  aide: "Ordre proposé selon les zones, les adresses et les heures de rendez-vous. Les temps de trajet sont estimés ; les rendez-vous fixes sont conservés.",
  aucune: "Aucune intervention à ordonner pour ce jour.",
  filtre: "Prestataire",
  tous: "Tous",
  afficher: "Afficher",
  retour: "Retour aux missions",
  arrivee: "Arrivée",
  depart: "Départ",
  trajet: (minutes) => `Trajet ${minutes} min`,
  retard: "En retard",
  fin: (heure) => `Fin estimée ${heure}`,
  totalTrajet: (minutes) => `Trajets ${minutes} min`,
  ordre: (n) => `Étape ${n}`,
};

const EN: TraductionsTournee = {
  titrePage: "Route — LCD Parc",
  titre: (date) => `Route for ${date}`,
  aide: "Suggested order by zone, address and appointment time. Travel times are estimates; fixed appointments are kept.",
  aucune: "No task to order for this day.",
  filtre: "Provider",
  tous: "All",
  afficher: "Show",
  retour: "Back to tasks",
  arrivee: "Arrival",
  depart: "Departure",
  trajet: (minutes) => `Travel ${minutes} min`,
  retard: "Late",
  fin: (heure) => `Estimated end ${heure}`,
  totalTrajet: (minutes) => `Travel ${minutes} min`,
  ordre: (n) => `Stop ${n}`,
};

const ES: TraductionsTournee = {
  titrePage: "Ruta — LCD Parc",
  titre: (date) => `Ruta del ${date}`,
  aide: "Orden propuesto por zonas, direcciones y horas de cita. Los tiempos de trayecto son estimados; las citas fijas se respetan.",
  aucune: "Ninguna intervención que ordenar este día.",
  filtre: "Prestador",
  tous: "Todos",
  afficher: "Mostrar",
  retour: "Volver a las misiones",
  arrivee: "Llegada",
  depart: "Salida",
  trajet: (minutes) => `Trayecto ${minutes} min`,
  retard: "Con retraso",
  fin: (heure) => `Fin estimada ${heure}`,
  totalTrajet: (minutes) => `Trayectos ${minutes} min`,
  ordre: (n) => `Parada ${n}`,
};

const IT: TraductionsTournee = {
  titrePage: "Giro — LCD Parc",
  titre: (date) => `Giro del ${date}`,
  aide: "Ordine proposto per zone, indirizzi e orari degli appuntamenti. I tempi di viaggio sono stimati; gli appuntamenti fissi sono rispettati.",
  aucune: "Nessun intervento da ordinare per questo giorno.",
  filtre: "Prestatore",
  tous: "Tutti",
  afficher: "Mostra",
  retour: "Torna alle missioni",
  arrivee: "Arrivo",
  depart: "Partenza",
  trajet: (minutes) => `Viaggio ${minutes} min`,
  retard: "In ritardo",
  fin: (heure) => `Fine stimata ${heure}`,
  totalTrajet: (minutes) => `Viaggi ${minutes} min`,
  ordre: (n) => `Tappa ${n}`,
};

const DE: TraductionsTournee = {
  titrePage: "Tour — LCD Parc",
  titre: (date) => `Tour am ${date}`,
  aide: "Vorgeschlagene Reihenfolge nach Zonen, Adressen und Terminen. Fahrzeiten sind geschätzt; feste Termine bleiben erhalten.",
  aucune: "Keine Aufgabe für diesen Tag.",
  filtre: "Dienstleister",
  tous: "Alle",
  afficher: "Anzeigen",
  retour: "Zurück zu den Aufgaben",
  arrivee: "Ankunft",
  depart: "Abfahrt",
  trajet: (minutes) => `Fahrt ${minutes} Min.`,
  retard: "Verspätet",
  fin: (heure) => `Voraussichtliches Ende ${heure}`,
  totalTrajet: (minutes) => `Fahrten ${minutes} Min.`,
  ordre: (n) => `Stopp ${n}`,
};

const PAR_LANGUE: Record<Langue, TraductionsTournee> = {
  fr: FR,
  en: EN,
  es: ES,
  it: IT,
  de: DE,
};

export function traductionsTournee(langue: string | null | undefined): TraductionsTournee {
  return PAR_LANGUE[resoudreLangue(langue)];
}
