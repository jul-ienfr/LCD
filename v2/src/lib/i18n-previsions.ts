/**
 * FR-058 — Traductions de l'écran Prévisions de revenus (/hote/previsions).
 */
import type { Langue } from "./i18n";
import { resoudreLangue } from "./i18n-staff";

export interface TraductionsPrevisions {
  titrePage: string;
  titre: (mois: string) => string;
  description: string;
  retour: string;
  horizon: string;
  afficher: string;
  filtrer: string;
  precedent: string;
  courant: string;
  suivant: string;
  kpiCaReserve: string;
  kpiCaTotal: string;
  kpiUpsells: string;
  kpiOccupation: string;
  kpiAdr: string;
  kpiRevpar: string;
  kpiReste: string;
  tableauTitre: string;
  colMois: string;
  colDispo: string;
  colReservees: string;
  colRestantes: string;
  colOccupation: string;
  colCa: string;
  colUpsells: string;
  colTotal: string;
  colPotentiel: string;
  upsellsTitre: string;
  upsellTaux: string;
  upsellParSejour: string;
  upsellHistorique: string;
  upsellAucun: string;
  hypothesesTitre: string;
  multiEntitesTitre: string;
  multiEntitesTexte: string;
  nuits: (n: number) => string;
  sejours: (n: number) => string;
  horizonMois: (n: number) => string;
}

const FR: TraductionsPrevisions = {
  titrePage: "Prévisions — LCD Parc",
  titre: (mois) => `Prévisions de revenus — ${mois}`,
  description:
    "Projection du chiffre d'affaires sur les réservations connues, les nuits encore libres et le rendement des extras.",
  retour: "Retour aux rapports",
  horizon: "Horizon",
  afficher: "Afficher",
  filtrer: "Filtrer",
  precedent: "Mois précédent",
  courant: "Mois courant",
  suivant: "Mois suivant",
  kpiCaReserve: "CA réservé",
  kpiCaTotal: "CA projeté",
  kpiUpsells: "Upsells projetés",
  kpiOccupation: "Occupation prévue",
  kpiAdr: "ADR",
  kpiRevpar: "RevPAR",
  kpiReste: "Nuits à vendre",
  tableauTitre: "Détail mensuel",
  colMois: "Mois",
  colDispo: "Nuits dispo.",
  colReservees: "Réservées",
  colRestantes: "À vendre",
  colOccupation: "Occupation",
  colCa: "CA hébergement",
  colUpsells: "Upsells",
  colTotal: "Total",
  colPotentiel: "Potentiel",
  upsellsTitre: "Rendement des upsells",
  upsellTaux: "Taux d'attache",
  upsellParSejour: "CA moyen par séjour",
  upsellHistorique: "Historique de référence",
  upsellAucun:
    "Aucun upsell confirmé sur la fenêtre de référence : la projection reste à zéro.",
  hypothesesTitre: "Hypothèses de calcul",
  multiEntitesTitre: "Multi-entités",
  multiEntitesTexte:
    "Chaque espace reste strictement isolé (RLS + tenant_id) : une entité juridique par espace. La consolidation de plusieurs entités sous un même groupe est un futur documenté, à décider (T-14) ; aucune donnée n'est mélangée entre espaces.",
  nuits: (n) => `${n} nuit${n > 1 ? "s" : ""}`,
  sejours: (n) => `${n} séjour${n > 1 ? "s" : ""}`,
  horizonMois: (n) => `${n} mois`,
};

const EN: TraductionsPrevisions = {
  titrePage: "Forecast — LCD Parc",
  titre: (mois) => `Revenue forecast — ${mois}`,
  description:
    "Revenue projection from known bookings, nights still available and extra upsell yield.",
  retour: "Back to reports",
  horizon: "Horizon",
  afficher: "Show",
  filtrer: "Filter",
  precedent: "Previous month",
  courant: "Current month",
  suivant: "Next month",
  kpiCaReserve: "Booked revenue",
  kpiCaTotal: "Projected revenue",
  kpiUpsells: "Projected upsells",
  kpiOccupation: "Expected occupancy",
  kpiAdr: "ADR",
  kpiRevpar: "RevPAR",
  kpiReste: "Nights to sell",
  tableauTitre: "Monthly detail",
  colMois: "Month",
  colDispo: "Nights available",
  colReservees: "Booked",
  colRestantes: "To sell",
  colOccupation: "Occupancy",
  colCa: "Lodging revenue",
  colUpsells: "Upsells",
  colTotal: "Total",
  colPotentiel: "Potential",
  upsellsTitre: "Upsell yield",
  upsellTaux: "Attach rate",
  upsellParSejour: "Average revenue per stay",
  upsellHistorique: "Reference history",
  upsellAucun:
    "No confirmed upsell in the reference window: the projection stays at zero.",
  hypothesesTitre: "Calculation assumptions",
  multiEntitesTitre: "Multiple entities",
  multiEntitesTexte:
    "Each workspace stays strictly isolated (RLS + tenant_id): one legal entity per workspace. Consolidating several entities under one group is a documented future, to be decided (T-14); no data is mixed between workspaces.",
  nuits: (n) => `${n} night${n > 1 ? "s" : ""}`,
  sejours: (n) => `${n} stay${n > 1 ? "s" : ""}`,
  horizonMois: (n) => `${n} months`,
};

const ES: TraductionsPrevisions = {
  titrePage: "Previsiones — LCD Parc",
  titre: (mois) => `Previsión de ingresos — ${mois}`,
  description:
    "Proyección de ingresos a partir de las reservas conocidas, las noches aún libres y el rendimiento de los extras.",
  retour: "Volver a los informes",
  horizon: "Horizonte",
  afficher: "Mostrar",
  filtrer: "Filtrar",
  precedent: "Mes anterior",
  courant: "Mes actual",
  suivant: "Mes siguiente",
  kpiCaReserve: "Ingresos reservados",
  kpiCaTotal: "Ingresos previstos",
  kpiUpsells: "Extras previstos",
  kpiOccupation: "Ocupación prevista",
  kpiAdr: "ADR",
  kpiRevpar: "RevPAR",
  kpiReste: "Noches por vender",
  tableauTitre: "Detalle mensual",
  colMois: "Mes",
  colDispo: "Noches disp.",
  colReservees: "Reservadas",
  colRestantes: "Por vender",
  colOccupation: "Ocupación",
  colCa: "Ingresos alojamiento",
  colUpsells: "Extras",
  colTotal: "Total",
  colPotentiel: "Potencial",
  upsellsTitre: "Rendimiento de extras",
  upsellTaux: "Tasa de adhesión",
  upsellParSejour: "Ingreso medio por estancia",
  upsellHistorique: "Histórico de referencia",
  upsellAucun:
    "Ningún extra confirmado en la ventana de referencia: la proyección queda en cero.",
  hypothesesTitre: "Hipótesis de cálculo",
  multiEntitesTitre: "Múltiples entidades",
  multiEntitesTexte:
    "Cada espacio permanece estrictamente aislado (RLS + tenant_id): una entidad jurídica por espacio. La consolidación de varias entidades en un mismo grupo es un futuro documentado, por decidir (T-14); no se mezclan datos entre espacios.",
  nuits: (n) => `${n} noche${n > 1 ? "s" : ""}`,
  sejours: (n) => `${n} estancia${n > 1 ? "s" : ""}`,
  horizonMois: (n) => `${n} meses`,
};

const IT: TraductionsPrevisions = {
  titrePage: "Previsioni — LCD Parc",
  titre: (mois) => `Previsione dei ricavi — ${mois}`,
  description:
    "Proiezione dei ricavi dalle prenotazioni note, dalle notti ancora libere e dal rendimento degli extra.",
  retour: "Torna ai report",
  horizon: "Orizzonte",
  afficher: "Mostra",
  filtrer: "Filtra",
  precedent: "Mese precedente",
  courant: "Mese corrente",
  suivant: "Mese successivo",
  kpiCaReserve: "Ricavi prenotati",
  kpiCaTotal: "Ricavi previsti",
  kpiUpsells: "Extra previsti",
  kpiOccupation: "Occupazione prevista",
  kpiAdr: "ADR",
  kpiRevpar: "RevPAR",
  kpiReste: "Notti da vendere",
  tableauTitre: "Dettaglio mensile",
  colMois: "Mese",
  colDispo: "Notti disp.",
  colReservees: "Prenotate",
  colRestantes: "Da vendere",
  colOccupation: "Occupazione",
  colCa: "Ricavi alloggio",
  colUpsells: "Extra",
  colTotal: "Totale",
  colPotentiel: "Potenziale",
  upsellsTitre: "Rendimento degli extra",
  upsellTaux: "Tasso di adesione",
  upsellParSejour: "Ricavo medio per soggiorno",
  upsellHistorique: "Storico di riferimento",
  upsellAucun:
    "Nessun extra confermato nella finestra di riferimento: la proiezione resta a zero.",
  hypothesesTitre: "Ipotesi di calcolo",
  multiEntitesTitre: "Più entità",
  multiEntitesTexte:
    "Ogni spazio resta rigorosamente isolato (RLS + tenant_id): un'entità giuridica per spazio. La consolidazione di più entità in un unico gruppo è un futuro documentato, da decidere (T-14); nessun dato viene mescolato tra spazi.",
  nuits: (n) => `${n} notte${n > 1 ? "i" : ""}`,
  sejours: (n) => `${n} soggiorno${n > 1 ? "i" : ""}`,
  horizonMois: (n) => `${n} mesi`,
};

const DE: TraductionsPrevisions = {
  titrePage: "Prognose — LCD Parc",
  titre: (mois) => `Umsatzprognose — ${mois}`,
  description:
    "Umsatzprojektion aus bekannten Buchungen, noch freien Nächten und der Zusatzleistungsrendite.",
  retour: "Zurück zu den Berichten",
  horizon: "Zeitraum",
  afficher: "Anzeigen",
  filtrer: "Filtern",
  precedent: "Vorheriger Monat",
  courant: "Aktueller Monat",
  suivant: "Nächster Monat",
  kpiCaReserve: "Gebuchter Umsatz",
  kpiCaTotal: "Prognostizierter Umsatz",
  kpiUpsells: "Prognostizierte Extras",
  kpiOccupation: "Erwartete Auslastung",
  kpiAdr: "ADR",
  kpiRevpar: "RevPAR",
  kpiReste: "Zu verkaufende Nächte",
  tableauTitre: "Monatliche Details",
  colMois: "Monat",
  colDispo: "Verfügbare Nächte",
  colReservees: "Gebucht",
  colRestantes: "Zu verkaufen",
  colOccupation: "Auslastung",
  colCa: "Unterkunftsumsatz",
  colUpsells: "Extras",
  colTotal: "Gesamt",
  colPotentiel: "Potenzial",
  upsellsTitre: "Extras-Rendite",
  upsellTaux: "Anhangsrate",
  upsellParSejour: "Durchschnittlicher Umsatz pro Aufenthalt",
  upsellHistorique: "Referenzzeitraum",
  upsellAucun:
    "Keine bestätigten Extras im Referenzzeitraum: die Prognose bleibt bei null.",
  hypothesesTitre: "Berechnungsannahmen",
  multiEntitesTitre: "Mehrere Einheiten",
  multiEntitesTexte:
    "Jeder Bereich bleibt strikt isoliert (RLS + tenant_id): eine juristische Einheit pro Bereich. Die Konsolidierung mehrerer Einheiten unter einer Gruppe ist eine dokumentierte Zukunft, zu entscheiden (T-14); keine Daten werden zwischen Bereichen vermischt.",
  nuits: (n) => `${n} Nacht${n > 1 ? "nächte" : ""}`,
  sejours: (n) => `${n} Aufenthalt${n > 1 ? "e" : ""}`,
  horizonMois: (n) => `${n} Monate`,
};

const PAR_LANGUE: Record<Langue, TraductionsPrevisions> = {
  fr: FR,
  en: EN,
  es: ES,
  it: IT,
  de: DE,
};

export function traductionsPrevisions(
  langue: string | null | undefined,
): TraductionsPrevisions {
  return PAR_LANGUE[resoudreLangue(langue)];
}
