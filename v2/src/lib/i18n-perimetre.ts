import type { Langue } from "./i18n";
import { masquerFonctions, resoudreLangue } from "./i18n-staff";

export interface TraductionsPerimetre {
  titrePage: string;
  surtitre: string;
  titre: string;
  description: string;
  retour: string;
  utilisateurs: string;
  groupes: string;
  aucunePortee: string;
  toutLeParc: string;
  restreinte: string;
  portee: string;
  porteeAide: string;
  enregistrerPortee: string;
  droitsDirects: string;
  droitsDirectsAide: string;
  logement: string;
  niveau: string;
  lecture: string;
  gestion: string;
  ajouter: string;
  aucunDroit: string;
  retirer: string;
  viaGroupe: (groupe: string) => string;
  groupesTitre: string;
  groupesAide: string;
  nomGroupe: string;
  descriptionGroupe: string;
  creerGroupe: string;
  aucunGroupe: string;
  membres: (nombre: number) => string;
  logementsDroits: (nombre: number) => string;
  actif: string;
  inactif: string;
  ajouterMembre: string;
  ajouterLogement: string;
  supprimerGroupe: string;
  confirmerSuppression: string;
  supprimer: string;
  enregistrer: string;
  okPortee: string;
  okDroit: string;
  okRetrait: string;
  okGroupe: string;
  okGroupeSupprime: string;
  erreurInattendue: string;
  erreurGroupe: string;
  adminNote: string;
  porteeForcee: string;
}

const FR: TraductionsPerimetre = {
  titrePage: "Périmètre des logements — Espace hôte",
  surtitre: "Administration · Accès",
  titre: "Périmètre des logements",
  description:
    "Qui voit et gère quoi. Un compte « tout le parc » garde l’accès historique ; un compte restreint ne voit que les logements nommés, directement ou par ses groupes. L’administrateur n’est jamais restreint.",
  retour: "Retour à l’administration",
  utilisateurs: "Comptes",
  groupes: "Groupes",
  aucunePortee: "Aucun compte staff dans cet espace.",
  toutLeParc: "Tout le parc",
  restreinte: "Restreinte",
  portee: "Portée",
  porteeAide:
    "« Restreinte » masque au compte tous les logements non nommés. Le changement prend effet à sa prochaine page.",
  enregistrerPortee: "Enregistrer la portée",
  droitsDirects: "Droits directs",
  droitsDirectsAide:
    "Un droit direct ne dépend d’aucun groupe : il survit à un changement d’équipe.",
  logement: "Logement",
  niveau: "Niveau",
  lecture: "Lecture",
  gestion: "Gestion",
  ajouter: "Ajouter",
  aucunDroit: "Aucun logement attribué directement.",
  retirer: "Retirer",
  viaGroupe: (groupe) => `via le groupe ${groupe}`,
  groupesTitre: "Groupes",
  groupesAide:
    "Un groupe réunit des comptes et les logements qu’ils gèrent. Désactiver un groupe retire ses droits sans effacer sa composition.",
  nomGroupe: "Nom du groupe",
  descriptionGroupe: "Description (facultative)",
  creerGroupe: "Créer le groupe",
  aucunGroupe: "Aucun groupe pour l’instant.",
  membres: (nombre) => `${nombre} membre${nombre > 1 ? "s" : ""}`,
  logementsDroits: (nombre) => `${nombre} logement${nombre > 1 ? "s" : ""}`,
  actif: "Actif",
  inactif: "Inactif",
  ajouterMembre: "Ajouter un membre",
  ajouterLogement: "Ajouter un logement",
  supprimerGroupe: "Supprimer le groupe",
  confirmerSuppression: "Supprimer ce groupe ? Ses droits disparaissent.",
  supprimer: "Supprimer",
  enregistrer: "Enregistrer",
  okPortee: "Portée enregistrée.",
  okDroit: "Droit accordé.",
  okRetrait: "Droit retiré.",
  okGroupe: "Groupe enregistré.",
  okGroupeSupprime: "Groupe supprimé.",
  erreurInattendue: "Erreur inattendue. Réessayez.",
  erreurGroupe: "Ce nom de groupe est déjà pris dans cet espace.",
  adminNote:
    "Un administrateur voit et gère toujours tout le parc : la portée ne s’applique qu’aux autres comptes.",
  porteeForcee:
    "Ce compte est administrateur : sa portée reste « tout le parc ».",
};

const EN: TraductionsPerimetre = {
  titrePage: "Property scope — Staff area",
  surtitre: "Administration · Access",
  titre: "Property scope",
  description:
    "Who sees and manages what. An “all properties” account keeps the historic access; a restricted account only sees the named properties, directly or through its groups. Administrators are never restricted.",
  retour: "Back to administration",
  utilisateurs: "Accounts",
  groupes: "Groups",
  aucunePortee: "No staff account in this space.",
  toutLeParc: "All properties",
  restreinte: "Restricted",
  portee: "Scope",
  porteeAide:
    "“Restricted” hides every unnamed property from the account. The change applies on its next page load.",
  enregistrerPortee: "Save scope",
  droitsDirects: "Direct rights",
  droitsDirectsAide:
    "A direct right depends on no group: it survives a team change.",
  logement: "Property",
  niveau: "Level",
  lecture: "Read",
  gestion: "Manage",
  ajouter: "Add",
  aucunDroit: "No property assigned directly.",
  retirer: "Remove",
  viaGroupe: (groupe) => `via the ${groupe} group`,
  groupesTitre: "Groups",
  groupesAide:
    "A group gathers accounts and the properties they manage. Disabling a group removes its rights without erasing its members.",
  nomGroupe: "Group name",
  descriptionGroupe: "Description (optional)",
  creerGroupe: "Create group",
  aucunGroupe: "No group yet.",
  membres: (nombre) => `${nombre} member${nombre > 1 ? "s" : ""}`,
  logementsDroits: (nombre) => `${nombre} propert${nombre > 1 ? "ies" : "y"}`,
  actif: "Active",
  inactif: "Inactive",
  ajouterMembre: "Add a member",
  ajouterLogement: "Add a property",
  supprimerGroupe: "Delete group",
  confirmerSuppression: "Delete this group? Its rights disappear.",
  supprimer: "Delete",
  enregistrer: "Save",
  okPortee: "Scope saved.",
  okDroit: "Right granted.",
  okRetrait: "Right removed.",
  okGroupe: "Group saved.",
  okGroupeSupprime: "Group deleted.",
  erreurInattendue: "Unexpected error. Try again.",
  erreurGroupe: "This group name is already used in this space.",
  adminNote:
    "An administrator always sees and manages every property: the scope only applies to other accounts.",
  porteeForcee: "This account is an administrator: its scope stays “all properties”.",
};

const ES: TraductionsPerimetre = {
  titrePage: "Perímetro de alojamientos — Área profesional",
  surtitre: "Administración · Accesos",
  titre: "Perímetro de alojamientos",
  description:
    "Quién ve y gestiona qué. Una cuenta «todo el parque» conserva el acceso histórico; una cuenta restringida solo ve los alojamientos nombrados, directamente o por sus grupos. El administrador nunca está restringido.",
  retour: "Volver a la administración",
  utilisateurs: "Cuentas",
  groupes: "Grupos",
  aucunePortee: "Ninguna cuenta del personal en este espacio.",
  toutLeParc: "Todo el parque",
  restreinte: "Restringida",
  portee: "Alcance",
  porteeAide:
    "«Restringida» oculta a la cuenta todo alojamiento no nombrado. El cambio se aplica en su próxima página.",
  enregistrerPortee: "Guardar el alcance",
  droitsDirects: "Derechos directos",
  droitsDirectsAide:
    "Un derecho directo no depende de ningún grupo: sobrevive a un cambio de equipo.",
  logement: "Alojamiento",
  niveau: "Nivel",
  lecture: "Lectura",
  gestion: "Gestión",
  ajouter: "Añadir",
  aucunDroit: "Ningún alojamiento asignado directamente.",
  retirer: "Retirar",
  viaGroupe: (groupe) => `mediante el grupo ${groupe}`,
  groupesTitre: "Grupos",
  groupesAide:
    "Un grupo reúne cuentas y los alojamientos que gestionan. Desactivar un grupo retira sus derechos sin borrar su composición.",
  nomGroupe: "Nombre del grupo",
  descriptionGroupe: "Descripción (opcional)",
  creerGroupe: "Crear el grupo",
  aucunGroupe: "Ningún grupo por ahora.",
  membres: (nombre) => `${nombre} miembro${nombre > 1 ? "s" : ""}`,
  logementsDroits: (nombre) =>
    `${nombre} alojamiento${nombre > 1 ? "s" : ""}`,
  actif: "Activo",
  inactif: "Inactivo",
  ajouterMembre: "Añadir un miembro",
  ajouterLogement: "Añadir un alojamiento",
  supprimerGroupe: "Eliminar el grupo",
  confirmerSuppression: "¿Eliminar este grupo? Sus derechos desaparecen.",
  supprimer: "Eliminar",
  enregistrer: "Guardar",
  okPortee: "Alcance guardado.",
  okDroit: "Derecho concedido.",
  okRetrait: "Derecho retirado.",
  okGroupe: "Grupo guardado.",
  okGroupeSupprime: "Grupo eliminado.",
  erreurInattendue: "Error inesperado. Inténtelo de nuevo.",
  erreurGroupe: "Este nombre de grupo ya existe en este espacio.",
  adminNote:
    "Un administrador siempre ve y gestiona todo el parque: el alcance solo se aplica a las demás cuentas.",
  porteeForcee:
    "Esta cuenta es administradora: su alcance sigue siendo «todo el parque».",
};

const IT: TraductionsPerimetre = {
  titrePage: "Perimetro degli immobili — Area professionale",
  surtitre: "Amministrazione · Accessi",
  titre: "Perimetro degli immobili",
  description:
    "Chi vede e gestisce cosa. Un account «tutto il parco» mantiene l’accesso storico; un account ristretto vede solo gli immobili indicati, direttamente o tramite i suoi gruppi. L’amministratore non è mai ristretto.",
  retour: "Torna all’amministrazione",
  utilisateurs: "Account",
  groupes: "Gruppi",
  aucunePortee: "Nessun account staff in questo spazio.",
  toutLeParc: "Tutto il parco",
  restreinte: "Ristretta",
  portee: "Ambito",
  porteeAide:
    "«Ristretta» nasconde all’account ogni immobile non indicato. La modifica si applica alla pagina successiva.",
  enregistrerPortee: "Salva l’ambito",
  droitsDirects: "Diritti diretti",
  droitsDirectsAide:
    "Un diritto diretto non dipende da alcun gruppo: sopravvive a un cambio di squadra.",
  logement: "Immobile",
  niveau: "Livello",
  lecture: "Lettura",
  gestion: "Gestione",
  ajouter: "Aggiungi",
  aucunDroit: "Nessun immobile assegnato direttamente.",
  retirer: "Rimuovi",
  viaGroupe: (groupe) => `tramite il gruppo ${groupe}`,
  groupesTitre: "Gruppi",
  groupesAide:
    "Un gruppo riunisce account e gli immobili che gestiscono. Disattivare un gruppo ne rimuove i diritti senza cancellarne la composizione.",
  nomGroupe: "Nome del gruppo",
  descriptionGroupe: "Descrizione (facoltativa)",
  creerGroupe: "Crea il gruppo",
  aucunGroupe: "Nessun gruppo per ora.",
  membres: (nombre) => `${nombre} membro${nombre > 1 ? "i" : ""}`,
  logementsDroits: (nombre) => `${nombre} immobil${nombre > 1 ? "i" : "e"}`,
  actif: "Attivo",
  inactif: "Inattivo",
  ajouterMembre: "Aggiungi un membro",
  ajouterLogement: "Aggiungi un immobile",
  supprimerGroupe: "Elimina il gruppo",
  confirmerSuppression: "Eliminare questo gruppo? I suoi diritti spariscono.",
  supprimer: "Elimina",
  enregistrer: "Salva",
  okPortee: "Ambito salvato.",
  okDroit: "Diritto concesso.",
  okRetrait: "Diritto rimosso.",
  okGroupe: "Gruppo salvato.",
  okGroupeSupprime: "Gruppo eliminato.",
  erreurInattendue: "Errore inatteso. Riprova.",
  erreurGroupe: "Questo nome di gruppo è già usato in questo spazio.",
  adminNote:
    "Un amministratore vede e gestisce sempre tutto il parco: l’ambito vale solo per gli altri account.",
  porteeForcee:
    "Questo account è amministratore: il suo ambito resta «tutto il parco».",
};

const DE: TraductionsPerimetre = {
  titrePage: "Objektbereich — Profibereich",
  surtitre: "Verwaltung · Zugriff",
  titre: "Objektbereich",
  description:
    "Wer was sieht und verwaltet. Ein Konto „gesamter Bestand“ behält den bisherigen Zugriff; ein eingeschränktes Konto sieht nur die benannten Objekte, direkt oder über seine Gruppen. Administratoren sind nie eingeschränkt.",
  retour: "Zurück zur Verwaltung",
  utilisateurs: "Konten",
  groupes: "Gruppen",
  aucunePortee: "Kein Staff-Konto in diesem Bereich.",
  toutLeParc: "Gesamter Bestand",
  restreinte: "Eingeschränkt",
  portee: "Bereich",
  porteeAide:
    "„Eingeschränkt“ blendet für das Konto alle nicht benannten Objekte aus. Die Änderung greift ab der nächsten Seite.",
  enregistrerPortee: "Bereich speichern",
  droitsDirects: "Direkte Rechte",
  droitsDirectsAide:
    "Ein direktes Recht hängt an keiner Gruppe: es übersteht einen Teamwechsel.",
  logement: "Objekt",
  niveau: "Stufe",
  lecture: "Lesen",
  gestion: "Verwalten",
  ajouter: "Hinzufügen",
  aucunDroit: "Kein Objekt direkt zugewiesen.",
  retirer: "Entfernen",
  viaGroupe: (groupe) => `über die Gruppe ${groupe}`,
  groupesTitre: "Gruppen",
  groupesAide:
    "Eine Gruppe bündelt Konten und die Objekte, die sie verwalten. Eine deaktivierte Gruppe verliert ihre Rechte, ohne ihre Zusammensetzung zu löschen.",
  nomGroupe: "Gruppenname",
  descriptionGroupe: "Beschreibung (optional)",
  creerGroupe: "Gruppe anlegen",
  aucunGroupe: "Noch keine Gruppe.",
  membres: (nombre) => `${nombre} Mitglied${nombre > 1 ? "er" : ""}`,
  logementsDroits: (nombre) => `${nombre} Objekt${nombre > 1 ? "e" : ""}`,
  actif: "Aktiv",
  inactif: "Inaktiv",
  ajouterMembre: "Mitglied hinzufügen",
  ajouterLogement: "Objekt hinzufügen",
  supprimerGroupe: "Gruppe löschen",
  confirmerSuppression: "Diese Gruppe löschen? Ihre Rechte verschwinden.",
  supprimer: "Löschen",
  enregistrer: "Speichern",
  okPortee: "Bereich gespeichert.",
  okDroit: "Recht erteilt.",
  okRetrait: "Recht entzogen.",
  okGroupe: "Gruppe gespeichert.",
  okGroupeSupprime: "Gruppe gelöscht.",
  erreurInattendue: "Unerwarteter Fehler. Versuchen Sie es erneut.",
  erreurGroupe: "Dieser Gruppenname ist in diesem Bereich bereits vergeben.",
  adminNote:
    "Ein Administrator sieht und verwaltet immer den gesamten Bestand: der Bereich gilt nur für andere Konten.",
  porteeForcee:
    "Dieses Konto ist Administrator: sein Bereich bleibt „gesamter Bestand“.",
};

const DICTIONNAIRES: Record<Langue, TraductionsPerimetre> = {
  fr: FR,
  en: EN,
  es: ES,
  it: IT,
  de: DE,
};

export function traductionsPerimetre(langue: string): TraductionsPerimetre {
  return masquerFonctions(DICTIONNAIRES[resoudreLangue(langue)]);
}
