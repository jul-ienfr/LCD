import type { Langue } from "./i18n";
import { masquerFonctions, resoudreLangue } from "./i18n-staff";

export interface TraductionsZones {
  titrePage: string;
  espace: string;
  titre: string;
  description: string;
  formulaireTitre: string;
  nom: string;
  couleur: string;
  descriptionChamp: string;
  enregistrer: string;
  listeTitre: string;
  aucune: string;
  colNom: string;
  colCouleur: string;
  colDescription: string;
  colLogements: string;
  supprimer: string;
  confirmerSupprimer: string;
  assignationTitre: string;
  colLogement: string;
  colZone: string;
  sansZone: string;
  enregistrerLogement: string;
  okEnregistre: string;
  okSupprime: string;
  erreur: string;
}

const FR: TraductionsZones = {
  titrePage: "Zones opérationnelles",
  espace: "Exploitation",
  titre: "Zones opérationnelles",
  description:
    "Regroupez vos logements par secteur. Le planning, le dispatch, l’annuaire des prestataires et les rapports utilisent ces zones comme filtre.",
  formulaireTitre: "Nouvelle zone",
  nom: "Nom",
  couleur: "Couleur",
  descriptionChamp: "Description",
  enregistrer: "Créer la zone",
  listeTitre: "Zones",
  aucune: "Aucune zone définie.",
  colNom: "Nom",
  colCouleur: "Couleur",
  colDescription: "Description",
  colLogements: "Logements",
  supprimer: "Supprimer",
  confirmerSupprimer: "Confirmer la suppression",
  assignationTitre: "Rattachement des logements",
  colLogement: "Logement",
  colZone: "Zone",
  sansZone: "Sans zone",
  enregistrerLogement: "Enregistrer",
  okEnregistre: "Enregistré.",
  okSupprime: "Zone supprimée.",
  erreur: "Enregistrement impossible : vérifiez les champs.",
};

const EN: TraductionsZones = {
  titrePage: "Operational zones",
  espace: "Operations",
  titre: "Operational zones",
  description:
    "Group your properties by area. Planning, dispatch, the provider directory and reports use these zones as a filter.",
  formulaireTitre: "New zone",
  nom: "Name",
  couleur: "Colour",
  descriptionChamp: "Description",
  enregistrer: "Create zone",
  listeTitre: "Zones",
  aucune: "No zone defined.",
  colNom: "Name",
  colCouleur: "Colour",
  colDescription: "Description",
  colLogements: "Properties",
  supprimer: "Delete",
  confirmerSupprimer: "Confirm deletion",
  assignationTitre: "Property assignment",
  colLogement: "Property",
  colZone: "Zone",
  sansZone: "No zone",
  enregistrerLogement: "Save",
  okEnregistre: "Saved.",
  okSupprime: "Zone deleted.",
  erreur: "Could not save: check the fields.",
};

const ES: TraductionsZones = {
  titrePage: "Zonas operativas",
  espace: "Operaciones",
  titre: "Zonas operativas",
  description:
    "Agrupe sus inmuebles por sector. La planificación, el reparto, el directorio de prestadores y los informes usan estas zonas como filtro.",
  formulaireTitre: "Nueva zona",
  nom: "Nombre",
  couleur: "Color",
  descriptionChamp: "Descripción",
  enregistrer: "Crear zona",
  listeTitre: "Zonas",
  aucune: "Ninguna zona definida.",
  colNom: "Nombre",
  colCouleur: "Color",
  colDescription: "Descripción",
  colLogements: "Inmuebles",
  supprimer: "Eliminar",
  confirmerSupprimer: "Confirmar eliminación",
  assignationTitre: "Asignación de inmuebles",
  colLogement: "Inmueble",
  colZone: "Zona",
  sansZone: "Sin zona",
  enregistrerLogement: "Guardar",
  okEnregistre: "Guardado.",
  okSupprime: "Zona eliminada.",
  erreur: "No se pudo guardar: revise los campos.",
};

const IT: TraductionsZones = {
  titrePage: "Zone operative",
  espace: "Operazioni",
  titre: "Zone operative",
  description:
    "Raggruppa gli immobili per settore. Pianificazione, assegnazione, elenco fornitori e rapporti usano queste zone come filtro.",
  formulaireTitre: "Nuova zona",
  nom: "Nome",
  couleur: "Colore",
  descriptionChamp: "Descrizione",
  enregistrer: "Crea zona",
  listeTitre: "Zone",
  aucune: "Nessuna zona definita.",
  colNom: "Nome",
  colCouleur: "Colore",
  colDescription: "Descrizione",
  colLogements: "Immobili",
  supprimer: "Elimina",
  confirmerSupprimer: "Conferma eliminazione",
  assignationTitre: "Assegnazione immobili",
  colLogement: "Immobile",
  colZone: "Zona",
  sansZone: "Senza zona",
  enregistrerLogement: "Salva",
  okEnregistre: "Salvato.",
  okSupprime: "Zona eliminata.",
  erreur: "Salvataggio impossibile: controllare i campi.",
};

const DE: TraductionsZones = {
  titrePage: "Betriebszonen",
  espace: "Betrieb",
  titre: "Betriebszonen",
  description:
    "Gruppieren Sie Unterkünfte nach Gebiet. Planung, Disposition, Dienstleisterverzeichnis und Berichte nutzen diese Zonen als Filter.",
  formulaireTitre: "Neue Zone",
  nom: "Name",
  couleur: "Farbe",
  descriptionChamp: "Beschreibung",
  enregistrer: "Zone erstellen",
  listeTitre: "Zonen",
  aucune: "Keine Zone definiert.",
  colNom: "Name",
  colCouleur: "Farbe",
  colDescription: "Beschreibung",
  colLogements: "Unterkünfte",
  supprimer: "Löschen",
  confirmerSupprimer: "Löschen bestätigen",
  assignationTitre: "Zuordnung der Unterkünfte",
  colLogement: "Unterkunft",
  colZone: "Zone",
  sansZone: "Ohne Zone",
  enregistrerLogement: "Speichern",
  okEnregistre: "Gespeichert.",
  okSupprime: "Zone gelöscht.",
  erreur: "Speichern nicht möglich: Felder prüfen.",
};

const DICTIONNAIRES: Record<Langue, TraductionsZones> = {
  fr: FR, en: EN, es: ES, it: IT, de: DE,
};

export function traductionsZones(langue: string): TraductionsZones {
  return masquerFonctions(DICTIONNAIRES[resoudreLangue(langue)]);
}
