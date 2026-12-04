import { resoudreLangue } from "./i18n-staff";
import type { Langue } from "./i18n";

/**
 * Dictionnaire « contrôle HA » (spec 008, T034) — cinq langues.
 *
 * Règle de rédaction : toute chaîne qui accompagne une valeur dit son ÂGE ou
 * son absence. « 21 °C » sans « il y a 4 min » est un mensonge par omission,
 * parce que le logement se pilote aussi depuis la box.
 */
export interface TraductionsHa {
  titre: string;
  description: string;
  choixLogement: string;
  aucunLogement: string;
  aucunLogementAide: string;
  boxNonRattachee: string;
  horsFenetre: string;
  horsFenetreAide: string;
  sejourAnnule: string;
  sejourCloture: string;
  etats: string;
  aucunEtat: string;
  jamaisRecu: string;
  ageSecondes: (n: number) => string;
  ageMinutes: (n: number) => string;
  ageHeures: (n: number) => string;
  perime: string;
  perimeAide: string;
  consignes: string;
  clim: string;
  chauffage: string;
  lumieres: string;
  allumer: string;
  eteindre: string;
  scenario: string;
  lancer: string;
  porte: string;
  ouvrirPorte: string;
  ouvrirPorteAide: string;
  confirmer: string;
  annuler: string;
  appliquer: string;
  enCours: string;
  fait: string;
  sansEffet: string;
  sansEffetAide: string;
  refuse: string;
  refuseNonAutorise: string;
  refuseHorsFenetre: string;
  refuseQuota: string;
  echec: string;
  echecBox: string;
  lectureSeule: string;
  lectureSeuleAide: string;
  cibleInconnue: string;
  politiqueTitre: string;
  politiqueAide: string;
  politiqueGrille: string;
  politiquePleineNuit: string;
  politiqueDegressif: string;
  politiqueRemise: string;
  politiqueRemiseAide: string;
  politiqueRemiseSansEffet: string;
  enregistrer: string;
}

const FR: TraductionsHa = {
  titre: "Home Assistant",
  description:
    "Pilotez les équipements du logement. Chaque valeur affiche son âge : le logement se commande aussi depuis la box, donc un état a toujours quelques secondes de retard.",
  choixLogement: "Logement",
  aucunLogement: "Aucun logement",
  aucunLogementAide:
    "Rattachez un logement à un site pour pouvoir le piloter depuis ici.",
  boxNonRattachee: "Aucune box rattachée",
  horsFenetre: "Hors séjour",
  horsFenetreAide:
    "Le séjour n'est pas en cours : les informations restent visibles, mais le logement n'est plus pilotable.",
  sejourAnnule: "Séjour annulé",
  sejourCloture: "Séjour clôturé",
  etats: "Derniers états connus",
  aucunEtat: "Aucun état reçu",
  jamaisRecu: "Jamais reçu",
  ageSecondes: (n) => `il y a ${n} s`,
  ageMinutes: (n) => `il y a ${n} min`,
  ageHeures: (n) => `il y a ${n} h`,
  perime: "périmé",
  perimeAide:
    "Cette valeur date de plus de 5 minutes. Elle reste affichée parce qu'elle reste utile, mais elle ne décrit peut-être plus l'état réel.",
  consignes: "Consignes",
  clim: "Climatisation",
  chauffage: "Chauffage",
  lumieres: "Lumières",
  allumer: "Allumer",
  eteindre: "Éteindre",
  scenario: "Scénario",
  lancer: "Lancer",
  porte: "Porte",
  ouvrirPorte: "Ouvrir",
  ouvrirPorteAide:
    "L'ouverture est enregistrée avec votre nom. Elle n'est pas réversible.",
  confirmer: "Confirmer",
  annuler: "Annuler",
  appliquer: "Appliquer",
  enCours: "En cours…",
  fait: "Fait",
  sansEffet: "Sans effet",
  sansEffetAide:
    "La box a accepté la commande mais l'état n'a pas bougé. Vérifiez l'équipement : une climatisation en mode manuel ignore la consigne.",
  refuse: "Refusé",
  refuseNonAutorise: "Vous n'avez pas ce droit sur ce logement.",
  refuseHorsFenetre: "Le séjour n'est pas en cours.",
  refuseQuota: "Trop de commandes en peu de temps. Réessayez dans un moment.",
  echec: "Échec",
  echecBox: "La box n'a pas répondu.",
  lectureSeule: "Lecture seule",
  lectureSeuleAide:
    "Vous consultez les états, mais vous ne pouvez pas commander ce logement.",
  cibleInconnue: "Équipement non déclaré",
  politiqueTitre: "Politique de prolongation",
  politiqueAide: "Ce que coûte une nuit AJOUTÉE à un séjour existant. Ce réglage ne change pas le prix d'une nuit réservée, et ne s'applique jamais rétroactivement.",
  politiqueGrille: "Grille courante",
  politiquePleineNuit: "Pleine nuit, prix affiché",
  politiqueDegressif: "Prix dégressif",
  politiqueRemise: "Remise",
  politiqueRemiseAide: "Une prolongation ne refait ni le ménage ni l'arrivée : elle peut coûter moins qu'une nuit initiale. Bornée à 50 %.",
  politiqueRemiseSansEffet: "Sans effet tant que la politique n'est pas « Prix dégressif ».",
  enregistrer: "Enregistrer",
};

const EN: TraductionsHa = {
  titre: "Home Assistant",
  description:
    "Control the dwelling's equipment. Every value shows its age: the dwelling can also be operated from the box, so a state is always a few seconds behind.",
  choixLogement: "Dwelling",
  aucunLogement: "No dwelling",
  aucunLogementAide: "Attach a dwelling to a site to control it from here.",
  boxNonRattachee: "No box attached",
  horsFenetre: "Outside stay",
  horsFenetreAide:
    "The stay is not active: information remains visible, but the dwelling can no longer be controlled.",
  sejourAnnule: "Stay cancelled",
  sejourCloture: "Stay closed",
  etats: "Last known states",
  aucunEtat: "No state received",
  jamaisRecu: "Never received",
  ageSecondes: (n) => `${n}s ago`,
  ageMinutes: (n) => `${n} min ago`,
  ageHeures: (n) => `${n} h ago`,
  perime: "stale",
  perimeAide:
    "This value is over 5 minutes old. It is still shown because it remains useful, but it may no longer reflect the actual state.",
  consignes: "Setpoints",
  clim: "Air conditioning",
  chauffage: "Heating",
  lumieres: "Lights",
  allumer: "Turn on",
  eteindre: "Turn off",
  scenario: "Scene",
  lancer: "Run",
  porte: "Door",
  ouvrirPorte: "Open",
  ouvrirPorteAide: "The opening is recorded under your name. It cannot be undone.",
  confirmer: "Confirm",
  annuler: "Cancel",
  appliquer: "Apply",
  enCours: "In progress…",
  fait: "Done",
  sansEffet: "No effect",
  sansEffetAide:
    "The box accepted the command but the state did not change. Check the equipment: air conditioning in manual mode ignores the setpoint.",
  refuse: "Refused",
  refuseNonAutorise: "You do not have this right on this dwelling.",
  refuseHorsFenetre: "The stay is not active.",
  refuseQuota: "Too many commands in a short time. Try again shortly.",
  echec: "Failed",
  echecBox: "The box did not respond.",
  lectureSeule: "Read only",
  lectureSeuleAide: "You can view states, but you cannot control this dwelling.",
  cibleInconnue: "Equipment not declared",
  politiqueTitre: "Extension pricing",
  politiqueAide: "What an extra night costs on an existing stay. This setting does not change the price of a booked night, and never applies retroactively.",
  politiqueGrille: "Current grid",
  politiquePleineNuit: "Full night, displayed price",
  politiqueDegressif: "Degressive price",
  politiqueRemise: "Discount",
  politiqueRemiseAide: "An extension repeats neither cleaning nor check-in, so it can cost less than a first night. Capped at 50%.",
  politiqueRemiseSansEffet: "No effect unless the policy is « Degressive price ».",
  enregistrer: "Save",
};

const ES: TraductionsHa = {
  titre: "Home Assistant",
  description:
    "Controle los equipos de la vivienda. Cada valor muestra su antigüedad: la vivienda también se maneja desde la caja, así que un estado siempre llega unos segundos tarde.",
  choixLogement: "Vivienda",
  aucunLogement: "Ninguna vivienda",
  aucunLogementAide:
    "Vincule una vivienda a un sitio para poder controlarla desde aquí.",
  boxNonRattachee: "Sin caja vinculada",
  horsFenetre: "Fuera de la estancia",
  horsFenetreAide:
    "La estancia no está en curso: la información sigue visible, pero la vivienda ya no se puede controlar.",
  sejourAnnule: "Estancia cancelada",
  sejourCloture: "Estancia cerrada",
  etats: "Últimos estados conocidos",
  aucunEtat: "Ningún estado recibido",
  jamaisRecu: "Nunca recibido",
  ageSecondes: (n) => `hace ${n} s`,
  ageMinutes: (n) => `hace ${n} min`,
  ageHeures: (n) => `hace ${n} h`,
  perime: "obsoleto",
  perimeAide:
    "Este valor tiene más de 5 minutos. Se sigue mostrando porque sigue siendo útil, pero puede que ya no describa el estado real.",
  consignes: "Consignas",
  clim: "Aire acondicionado",
  chauffage: "Calefacción",
  lumieres: "Luces",
  allumer: "Encender",
  eteindre: "Apagar",
  scenario: "Escena",
  lancer: "Ejecutar",
  porte: "Puerta",
  ouvrirPorte: "Abrir",
  ouvrirPorteAide:
    "La apertura se registra con su nombre. No se puede deshacer.",
  confirmer: "Confirmar",
  annuler: "Cancelar",
  appliquer: "Aplicar",
  enCours: "En curso…",
  fait: "Hecho",
  sansEffet: "Sin efecto",
  sansEffetAide:
    "La caja aceptó la orden pero el estado no cambió. Revise el equipo: un aire acondicionado en modo manual ignora la consigna.",
  refuse: "Rechazado",
  refuseNonAutorise: "No tiene este derecho sobre esta vivienda.",
  refuseHorsFenetre: "La estancia no está en curso.",
  refuseQuota: "Demasiadas órdenes en poco tiempo. Inténtelo de nuevo.",
  echec: "Fallo",
  echecBox: "La caja no respondió.",
  lectureSeule: "Solo lectura",
  lectureSeuleAide:
    "Puede consultar los estados, pero no controlar esta vivienda.",
  cibleInconnue: "Equipo no declarado",
  politiqueTitre: "Precio de la prolongación",
  politiqueAide: "Lo que cuesta una noche AÑADIDA a una estancia existente. Este ajuste no cambia el precio de una noche reservada y nunca se aplica retroactivamente.",
  politiqueGrille: "Tarifa actual",
  politiquePleineNuit: "Noche completa, precio mostrado",
  politiqueDegressif: "Precio decreciente",
  politiqueRemise: "Descuento",
  politiqueRemiseAide: "Una prolongación no repite ni limpieza ni llegada: puede costar menos que una primera noche. Limitado al 50 %.",
  politiqueRemiseSansEffet: "Sin efecto mientras la política no sea « Precio decreciente ».",
  enregistrer: "Guardar",
};

const IT: TraductionsHa = {
  titre: "Home Assistant",
  description:
    "Controlla le dotazioni dell'alloggio. Ogni valore mostra la sua età: l'alloggio si comanda anche dalla box, quindi uno stato arriva sempre qualche secondo dopo.",
  choixLogement: "Alloggio",
  aucunLogement: "Nessun alloggio",
  aucunLogementAide:
    "Collega un alloggio a un sito per poterlo controllare da qui.",
  boxNonRattachee: "Nessuna box collegata",
  horsFenetre: "Fuori soggiorno",
  horsFenetreAide:
    "Il soggiorno non è in corso: le informazioni restano visibili, ma l'alloggio non è più comandabile.",
  sejourAnnule: "Soggiorno annullato",
  sejourCloture: "Soggiorno chiuso",
  etats: "Ultimi stati noti",
  aucunEtat: "Nessuno stato ricevuto",
  jamaisRecu: "Mai ricevuto",
  ageSecondes: (n) => `${n} s fa`,
  ageMinutes: (n) => `${n} min fa`,
  ageHeures: (n) => `${n} h fa`,
  perime: "obsoleto",
  perimeAide:
    "Questo valore ha più di 5 minuti. Resta mostrato perché è ancora utile, ma potrebbe non descrivere più lo stato reale.",
  consignes: "Impostazioni",
  clim: "Climatizzazione",
  chauffage: "Riscaldamento",
  lumieres: "Luci",
  allumer: "Accendi",
  eteindre: "Spegni",
  scenario: "Scenario",
  lancer: "Esegui",
  porte: "Porta",
  ouvrirPorte: "Apri",
  ouvrirPorteAide:
    "L'apertura viene registrata con il tuo nome. Non è reversibile.",
  confirmer: "Conferma",
  annuler: "Annulla",
  appliquer: "Applica",
  enCours: "In corso…",
  fait: "Fatto",
  sansEffet: "Senza effetto",
  sansEffetAide:
    "La box ha accettato il comando ma lo stato non è cambiato. Controlla l'apparecchio: un climatizzatore in modalità manuale ignora l'impostazione.",
  refuse: "Rifiutato",
  refuseNonAutorise: "Non hai questo diritto su questo alloggio.",
  refuseHorsFenetre: "Il soggiorno non è in corso.",
  refuseQuota: "Troppi comandi in poco tempo. Riprova tra poco.",
  echec: "Errore",
  echecBox: "La box non ha risposto.",
  lectureSeule: "Sola lettura",
  lectureSeuleAide: "Puoi consultare gli stati, ma non comandare questo alloggio.",
  cibleInconnue: "Dotazione non dichiarata",
  politiqueTitre: "Prezzo della proroga",
  politiqueAide: "Quanto costa una notte AGGIUNTA a un soggiorno esistente. Questa impostazione non cambia il prezzo di una notte prenotata e non si applica mai retroattivamente.",
  politiqueGrille: "Tariffa attuale",
  politiquePleineNuit: "Notte intera, prezzo mostrato",
  politiqueDegressif: "Prezzo decrescente",
  politiqueRemise: "Sconto",
  politiqueRemiseAide: "Una proroga non ripete né pulizia né arrivo: può costare meno di una prima notte. Limitato al 50 %.",
  politiqueRemiseSansEffet: "Nessun effetto finché la politica non è « Prezzo decrescente ».",
  enregistrer: "Salva",
};

const DE: TraductionsHa = {
  titre: "Home Assistant",
  description:
    "Steuern Sie die Geräte der Wohnung. Jeder Wert zeigt sein Alter: die Wohnung lässt sich auch an der Box bedienen, ein Zustand ist also immer einige Sekunden alt.",
  choixLogement: "Wohnung",
  aucunLogement: "Keine Wohnung",
  aucunLogementAide:
    "Verknüpfen Sie eine Wohnung mit einem Standort, um sie hier zu steuern.",
  boxNonRattachee: "Keine Box verknüpft",
  horsFenetre: "Außerhalb des Aufenthalts",
  horsFenetreAide:
    "Der Aufenthalt läuft nicht: die Informationen bleiben sichtbar, aber die Wohnung lässt sich nicht mehr steuern.",
  sejourAnnule: "Aufenthalt storniert",
  sejourCloture: "Aufenthalt beendet",
  etats: "Zuletzt bekannte Zustände",
  aucunEtat: "Kein Zustand empfangen",
  jamaisRecu: "Nie empfangen",
  ageSecondes: (n) => `vor ${n} s`,
  ageMinutes: (n) => `vor ${n} min`,
  ageHeures: (n) => `vor ${n} h`,
  perime: "veraltet",
  perimeAide:
    "Dieser Wert ist über 5 Minuten alt. Er bleibt sichtbar, weil er noch nützlich ist, beschreibt aber möglicherweise nicht mehr den tatsächlichen Zustand.",
  consignes: "Sollwerte",
  clim: "Klimaanlage",
  chauffage: "Heizung",
  lumieres: "Beleuchtung",
  allumer: "Einschalten",
  eteindre: "Ausschalten",
  scenario: "Szene",
  lancer: "Starten",
  porte: "Tür",
  ouvrirPorte: "Öffnen",
  ouvrirPorteAide:
    "Die Öffnung wird unter Ihrem Namen protokolliert. Sie ist nicht rückgängig zu machen.",
  confirmer: "Bestätigen",
  annuler: "Abbrechen",
  appliquer: "Anwenden",
  enCours: "Läuft…",
  fait: "Erledigt",
  sansEffet: "Ohne Wirkung",
  sansEffetAide:
    "Die Box hat den Befehl angenommen, aber der Zustand hat sich nicht geändert. Prüfen Sie das Gerät: eine Klimaanlage im Handbetrieb ignoriert den Sollwert.",
  refuse: "Abgelehnt",
  refuseNonAutorise: "Sie haben dieses Recht für diese Wohnung nicht.",
  refuseHorsFenetre: "Der Aufenthalt läuft nicht.",
  refuseQuota: "Zu viele Befehle in kurzer Zeit. Versuchen Sie es später.",
  echec: "Fehlgeschlagen",
  echecBox: "Die Box hat nicht geantwortet.",
  lectureSeule: "Nur Lesen",
  lectureSeuleAide:
    "Sie können Zustände sehen, diese Wohnung aber nicht steuern.",
  cibleInconnue: "Gerät nicht deklariert",
  politiqueTitre: "Preis der Verlängerung",
  politiqueAide: "Was eine ZUSÄTZLICHE Nacht zu einem bestehenden Aufenthalt kostet. Diese Einstellung ändert nicht den Preis einer gebuchten Nacht und gilt nie rückwirkend.",
  politiqueGrille: "Aktuelle Preisliste",
  politiquePleineNuit: "Volle Nacht, angezeigter Preis",
  politiqueDegressif: "Degressiver Preis",
  politiqueRemise: "Rabatt",
  politiqueRemiseAide: "Eine Verlängerung wiederholt weder Reinigung noch Anreise: sie kann weniger kosten als eine erste Nacht. Auf 50 % begrenzt.",
  politiqueRemiseSansEffet: "Ohne Wirkung, solange die Politik nicht „Degressiver Preis“ ist.",
  enregistrer: "Speichern",
};

const DICTIONNAIRES: Record<Langue, TraductionsHa> = {
  fr: FR,
  en: EN,
  es: ES,
  it: IT,
  de: DE,
};

export function traductionsHa(langue: string | null | undefined): TraductionsHa {
  return DICTIONNAIRES[resoudreLangue(langue)];
}

/** Âge lisible, en respectant les trois paliers d'affichage. */
export function formaterAge(d: TraductionsHa, ageS: number): string {
  if (ageS < 60) return d.ageSecondes(ageS);
  if (ageS < 3600) return d.ageMinutes(Math.floor(ageS / 60));
  return d.ageHeures(Math.floor(ageS / 3600));
}
