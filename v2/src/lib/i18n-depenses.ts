import type { Langue } from "./i18n";
import { masquerFonctions, resoudreLangue } from "./i18n-staff";

export interface TraductionsDepenses {
  titrePage: string;
  espace: string;
  titre: string;
  description: string;
  formulaireTitre: string;
  listeTitre: string;
  periode: string;
  du: string;
  au: string;
  filtrer: string;
  imputation: string;
  proprietaire: string;
  logement: string;
  categorie: string;
  libelle: string;
  montant: string;
  date: string;
  justificatif: string;
  justificatifAide: string;
  note: string;
  enregistrer: string;
  aucune: string;
  colDate: string;
  colLibelle: string;
  colCategorie: string;
  colImputation: string;
  colMontant: string;
  colJustificatif: string;
  total: string;
  supprimer: string;
  confirmerSupprimer: string;
  okEnregistre: string;
  okSupprime: string;
  erreur: string;
  imputations: { bien: string; proprietaire: string; espace: string };
  categories: Record<string, string>;
}

const FR: TraductionsDepenses = {
  titrePage: "Dépenses",
  espace: "Comptabilité",
  titre: "Dépenses",
  description:
    "Saisissez les dépenses avec leur justificatif et leur imputation. Les dépenses imputées à un bien ou à son propriétaire entrent dans le relevé propriétaire.",
  formulaireTitre: "Nouvelle dépense",
  listeTitre: "Dépenses de la période",
  periode: "Période",
  du: "Du",
  au: "Au",
  filtrer: "Filtrer",
  imputation: "Imputation",
  proprietaire: "Propriétaire",
  logement: "Logement",
  categorie: "Catégorie",
  libelle: "Libellé",
  montant: "Montant (€)",
  date: "Date",
  justificatif: "Justificatif",
  justificatifAide: "PDF, image ou justificatif scanné (10 Mo maximum).",
  note: "Note",
  enregistrer: "Enregistrer la dépense",
  aucune: "Aucune dépense sur la période.",
  colDate: "Date",
  colLibelle: "Libellé",
  colCategorie: "Catégorie",
  colImputation: "Imputation",
  colMontant: "Montant",
  colJustificatif: "Justificatif",
  total: "Total de la période",
  supprimer: "Supprimer",
  confirmerSupprimer: "Confirmer la suppression",
  okEnregistre: "Dépense enregistrée.",
  okSupprime: "Dépense supprimée.",
  erreur: "Enregistrement impossible : vérifiez les champs.",
  imputations: {
    bien: "Bien (logement)",
    proprietaire: "Propriétaire",
    espace: "Espace (général)",
  },
  categories: {
    entretien: "Entretien",
    menage: "Ménage",
    fournitures: "Fournitures",
    energie: "Énergie",
    assurance: "Assurance",
    taxe: "Taxe",
    travaux: "Travaux",
    commission: "Commission",
    autre: "Autre",
  },
};

const EN: TraductionsDepenses = {
  titrePage: "Expenses",
  espace: "Accounting",
  titre: "Expenses",
  description:
    "Record expenses with their receipt and allocation. Expenses allocated to a property or its owner feed the owner statement.",
  formulaireTitre: "New expense",
  listeTitre: "Expenses for the period",
  periode: "Period",
  du: "From",
  au: "To",
  filtrer: "Filter",
  imputation: "Allocation",
  proprietaire: "Owner",
  logement: "Property",
  categorie: "Category",
  libelle: "Description",
  montant: "Amount (€)",
  date: "Date",
  justificatif: "Receipt",
  justificatifAide: "PDF, image or scanned receipt (10 MB maximum).",
  note: "Note",
  enregistrer: "Save expense",
  aucune: "No expense for this period.",
  colDate: "Date",
  colLibelle: "Description",
  colCategorie: "Category",
  colImputation: "Allocation",
  colMontant: "Amount",
  colJustificatif: "Receipt",
  total: "Period total",
  supprimer: "Delete",
  confirmerSupprimer: "Confirm deletion",
  okEnregistre: "Expense saved.",
  okSupprime: "Expense deleted.",
  erreur: "Could not save: check the fields.",
  imputations: {
    bien: "Property",
    proprietaire: "Owner",
    espace: "Business (general)",
  },
  categories: {
    entretien: "Maintenance",
    menage: "Cleaning",
    fournitures: "Supplies",
    energie: "Utilities",
    assurance: "Insurance",
    taxe: "Tax",
    travaux: "Works",
    commission: "Commission",
    autre: "Other",
  },
};

const ES: TraductionsDepenses = {
  titrePage: "Gastos",
  espace: "Contabilidad",
  titre: "Gastos",
  description:
    "Registre los gastos con su justificante y su imputación. Los gastos imputados a un inmueble o a su propietario entran en el estado del propietario.",
  formulaireTitre: "Nuevo gasto",
  listeTitre: "Gastos del periodo",
  periode: "Periodo",
  du: "Desde",
  au: "Hasta",
  filtrer: "Filtrar",
  imputation: "Imputación",
  proprietaire: "Propietario",
  logement: "Inmueble",
  categorie: "Categoría",
  libelle: "Descripción",
  montant: "Importe (€)",
  date: "Fecha",
  justificatif: "Justificante",
  justificatifAide: "PDF, imagen o justificante escaneado (10 MB máximo).",
  note: "Nota",
  enregistrer: "Guardar gasto",
  aucune: "Ningún gasto en el periodo.",
  colDate: "Fecha",
  colLibelle: "Descripción",
  colCategorie: "Categoría",
  colImputation: "Imputación",
  colMontant: "Importe",
  colJustificatif: "Justificante",
  total: "Total del periodo",
  supprimer: "Eliminar",
  confirmerSupprimer: "Confirmar eliminación",
  okEnregistre: "Gasto guardado.",
  okSupprime: "Gasto eliminado.",
  erreur: "No se pudo guardar: revise los campos.",
  imputations: {
    bien: "Inmueble",
    proprietaire: "Propietario",
    espace: "Negocio (general)",
  },
  categories: {
    entretien: "Mantenimiento",
    menage: "Limpieza",
    fournitures: "Suministros",
    energie: "Energía",
    assurance: "Seguro",
    taxe: "Impuesto",
    travaux: "Obras",
    commission: "Comisión",
    autre: "Otro",
  },
};

const IT: TraductionsDepenses = {
  titrePage: "Spese",
  espace: "Contabilità",
  titre: "Spese",
  description:
    "Registra le spese con giustificativo e imputazione. Le spese imputate a un immobile o al suo proprietario entrano nel rendiconto del proprietario.",
  formulaireTitre: "Nuova spesa",
  listeTitre: "Spese del periodo",
  periode: "Periodo",
  du: "Dal",
  au: "Al",
  filtrer: "Filtra",
  imputation: "Imputazione",
  proprietaire: "Proprietario",
  logement: "Immobile",
  categorie: "Categoria",
  libelle: "Descrizione",
  montant: "Importo (€)",
  date: "Data",
  justificatif: "Giustificativo",
  justificatifAide: "PDF, immagine o giustificativo scansionato (massimo 10 MB).",
  note: "Nota",
  enregistrer: "Salva spesa",
  aucune: "Nessuna spesa nel periodo.",
  colDate: "Data",
  colLibelle: "Descrizione",
  colCategorie: "Categoria",
  colImputation: "Imputazione",
  colMontant: "Importo",
  colJustificatif: "Giustificativo",
  total: "Totale del periodo",
  supprimer: "Elimina",
  confirmerSupprimer: "Conferma eliminazione",
  okEnregistre: "Spesa salvata.",
  okSupprime: "Spesa eliminata.",
  erreur: "Salvataggio impossibile: controllare i campi.",
  imputations: {
    bien: "Immobile",
    proprietaire: "Proprietario",
    espace: "Attività (generale)",
  },
  categories: {
    entretien: "Manutenzione",
    menage: "Pulizia",
    fournitures: "Forniture",
    energie: "Energia",
    assurance: "Assicurazione",
    taxe: "Imposta",
    travaux: "Lavori",
    commission: "Commissione",
    autre: "Altro",
  },
};

const DE: TraductionsDepenses = {
  titrePage: "Ausgaben",
  espace: "Buchhaltung",
  titre: "Ausgaben",
  description:
    "Erfassen Sie Ausgaben mit Beleg und Zuordnung. Ausgaben für eine Unterkunft oder deren Eigentümer fließen in die Eigentümerabrechnung ein.",
  formulaireTitre: "Neue Ausgabe",
  listeTitre: "Ausgaben des Zeitraums",
  periode: "Zeitraum",
  du: "Von",
  au: "Bis",
  filtrer: "Filtern",
  imputation: "Zuordnung",
  proprietaire: "Eigentümer",
  logement: "Unterkunft",
  categorie: "Kategorie",
  libelle: "Bezeichnung",
  montant: "Betrag (€)",
  date: "Datum",
  justificatif: "Beleg",
  justificatifAide: "PDF, Bild oder gescannter Beleg (maximal 10 MB).",
  note: "Notiz",
  enregistrer: "Ausgabe speichern",
  aucune: "Keine Ausgabe in diesem Zeitraum.",
  colDate: "Datum",
  colLibelle: "Bezeichnung",
  colCategorie: "Kategorie",
  colImputation: "Zuordnung",
  colMontant: "Betrag",
  colJustificatif: "Beleg",
  total: "Summe des Zeitraums",
  supprimer: "Löschen",
  confirmerSupprimer: "Löschen bestätigen",
  okEnregistre: "Ausgabe gespeichert.",
  okSupprime: "Ausgabe gelöscht.",
  erreur: "Speichern nicht möglich: Felder prüfen.",
  imputations: {
    bien: "Unterkunft",
    proprietaire: "Eigentümer",
    espace: "Betrieb (allgemein)",
  },
  categories: {
    entretien: "Instandhaltung",
    menage: "Reinigung",
    fournitures: "Material",
    energie: "Energie",
    assurance: "Versicherung",
    taxe: "Steuer",
    travaux: "Arbeiten",
    commission: "Provision",
    autre: "Sonstiges",
  },
};

const DICTIONNAIRES: Record<Langue, TraductionsDepenses> = {
  fr: FR, en: EN, es: ES, it: IT, de: DE,
};

export function traductionsDepenses(langue: string): TraductionsDepenses {
  return masquerFonctions(DICTIONNAIRES[resoudreLangue(langue)]);
}
